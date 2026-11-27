import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enqueueJobInTx, JobError, registerJobHandler, runWorkerPass } from "@/server/background-jobs";
import { runClaimedJob } from "@/server/background-jobs/execute";
import { claimJobs, heartbeat, markSucceeded, nextAfterFailure, recoverExpiredLocks, releaseClaim } from "@/server/background-jobs/queue";
import { prisma, withTenant } from "@/server/db";
import { asQueueWorker, disconnect, inSeconds, jobsOfType, loadJob, sleep, twoTenants, uniqueType } from "./fixtures";

let A: string;
let B: string;

beforeAll(async () => {
  ({ A, B } = await twoTenants("queue"));
});
afterAll(disconnect);

const enqueue = (tenantId: string, type: string, extra: Partial<Parameters<typeof enqueueJobInTx>[1]> = {}) =>
  withTenant(tenantId, (tx) => enqueueJobInTx(tx, { tenantId, type, ...extra }));

describe("enqueueJobInTx", () => {
  it("creates the job with the business transaction, and not when it rolls back", async () => {
    const type = uniqueType("enqueue");
    const { id } = await enqueue(A, type, { payload: { leadId: "lead_1", count: 2, ids: ["a", "b"] } });
    expect(await loadJob(id)).toMatchObject({ tenantId: A, type, status: "QUEUED", attempts: 0, maxAttempts: 5, priority: 100, payload: { leadId: "lead_1" } });

    await expect(
      withTenant(A, async (tx) => {
        await enqueueJobInTx(tx, { tenantId: A, type });
        throw new Error("business rule failed");
      }),
    ).rejects.toThrow("business rule failed");
    expect(await jobsOfType(type)).toHaveLength(1);
  });

  it("is a no-op for a repeated idempotency key (per tenant) and keeps the caller's transaction usable", async () => {
    const type = uniqueType("idem");
    const result = await withTenant(A, async (tx) => {
      const first = await enqueueJobInTx(tx, { tenantId: A, type, idempotencyKey: "lead_1:assigned" });
      const second = await enqueueJobInTx(tx, { tenantId: A, type, idempotencyKey: "lead_1:assigned" });
      const stillUsable = await tx.backgroundJob.count({ where: { type } });
      return { first, second, stillUsable };
    });
    expect(result.first.created).toBe(true);
    expect(result.second).toEqual({ id: result.first.id, created: false });
    expect(result.stillUsable).toBe(1);
    const otherTenant = await enqueue(B, type, { idempotencyKey: "lead_1:assigned" });
    expect(otherTenant.created).toBe(true);
  });

  it("refuses payloads that are more than ids, and bad types", async () => {
    const type = uniqueType("payload");
    await expect(enqueue(A, type, { payload: { customer: { name: "Ann" } } })).rejects.toThrow(/flat list|id, a number/);
    await expect(enqueue(A, type, { payload: { apiKey: "k" } })).rejects.toThrow(/looks like a secret/);
    await expect(enqueue(A, type, { payload: { note: "x".repeat(5000) } })).rejects.toThrow(/larger than/);
    await expect(enqueue(A, "NotDotted")).rejects.toThrow(/dotted/);
    // RLS: a tenant transaction cannot enqueue for another tenant, nor a system job.
    await expect(withTenant(A, (tx) => enqueueJobInTx(tx, { tenantId: B, type }))).rejects.toThrow(/row-level security/);
    await expect(withTenant(A, (tx) => enqueueJobInTx(tx, { tenantId: null, type }))).rejects.toThrow(/row-level security/);
  });
});

describe("claiming", () => {
  it("never hands the same job to two workers claiming at the same moment", async () => {
    const type = uniqueType("claim");
    for (let i = 0; i < 20; i += 1) await enqueue(A, type);
    const [first, second] = await Promise.all([
      claimJobs({ workerId: "w1", limit: 15, types: [type] }),
      claimJobs({ workerId: "w2", limit: 15, types: [type] }),
    ]);
    const ids = [...first, ...second].map((job) => job.id);
    expect(ids).toHaveLength(20);
    expect(new Set(ids).size).toBe(20);
    const rows = await jobsOfType(type);
    expect(rows.every((row) => row.status === "RUNNING" && row.attempts === 1 && row.lockedBy !== null && row.heartbeatAt !== null)).toBe(true);
  });

  it("claims by priority, then due time, and skips jobs that are not due yet", async () => {
    const type = uniqueType("order");
    const late = await enqueue(A, type, { priority: 100 });
    const urgent = await enqueue(A, type, { priority: 5 });
    await enqueue(A, type, { runAt: inSeconds(3600) });
    const claimed = await claimJobs({ workerId: "w", limit: 10, types: [type] });
    expect(claimed.map((job) => job.id)).toEqual([urgent.id, late.id]);
  });

  it("two concurrent workers run every job exactly once", async () => {
    const type = uniqueType("concurrent");
    const runs: string[] = [];
    registerJobHandler(type, {
      scope: "tenant",
      run: async (job) => {
        runs.push(job.jobId);
        await sleep(5);
      },
    });
    const created = [];
    for (let i = 0; i < 30; i += 1) created.push((await enqueue(i % 2 === 0 ? A : B, type)).id);
    const pass = (workerId: string) => runWorkerPass({ workerId, types: [type], skipScheduler: true });
    const [one, two] = await Promise.all([pass("worker-one"), pass("worker-two")]);
    expect(one.results.SUCCEEDED + two.results.SUCCEEDED).toBe(30);
    expect(one.results.SUCCEEDED).toBeGreaterThan(0);
    expect(two.results.SUCCEEDED).toBeGreaterThan(0);
    expect(runs.sort()).toEqual([...created].sort());
    const rows = await jobsOfType(type);
    expect(rows.every((row) => row.status === "SUCCEEDED" && row.attempts === 1 && row.lockedBy === null && row.completedAt !== null)).toBe(true);
  });
});

describe("retries, backoff and the dead letter", () => {
  it("retries a failing job with growing backoff, then dead-letters it with a stable code", async () => {
    const type = uniqueType("retry");
    let calls = 0;
    registerJobHandler(type, {
      scope: "tenant",
      maxAttempts: 3,
      run: async () => {
        calls += 1;
        // A message with personal data: it must never reach the job row.
        throw new Error("could not reach ann@example.com at +1 555 0100");
      },
    });
    const { id } = await enqueue(A, type);
    expect((await loadJob(id)).maxAttempts).toBe(3);

    const before = Date.now();
    let [job] = await claimJobs({ workerId: "w", types: [type] });
    expect(await runClaimedJob(job, "w")).toBe("FAILED");
    let row = await loadJob(id);
    expect(row).toMatchObject({ status: "FAILED", attempts: 1, lastErrorCode: "handler_error", lockedBy: null, lockedAt: null });
    const firstDelay = row.runAt.getTime() - before;
    expect(firstDelay).toBeGreaterThanOrEqual(14_000);
    expect(firstDelay).toBeLessThanOrEqual(31_000);
    expect(JSON.stringify(row)).not.toMatch(/example\.com|555/);

    // Not due yet: nothing to claim now; due at its retry time.
    expect(await claimJobs({ workerId: "w", types: [type] })).toHaveLength(0);
    [job] = await claimJobs({ workerId: "w", types: [type], now: inSeconds(40) });
    expect(job.attempts).toBe(2);
    expect(await runClaimedJob(job, "w")).toBe("FAILED");
    [job] = await claimJobs({ workerId: "w", types: [type], now: inSeconds(3600) });
    expect(await runClaimedJob(job, "w")).toBe("DEAD");
    row = await loadJob(id);
    expect(row).toMatchObject({ status: "DEAD", attempts: 3, lastErrorCode: "handler_error", lockedBy: null });
    expect(calls).toBe(3);
    expect(await claimJobs({ workerId: "w", types: [type], now: inSeconds(86_400) })).toHaveLength(0);
  });

  it("computes the backoff from the attempt number and stops at maxAttempts", () => {
    const now = new Date("2026-11-28T10:00:00Z");
    const after = (attempts: number) => nextAfterFailure({ attempts, maxAttempts: 5 }, false, now, undefined, () => 0);
    expect(after(1).runAt?.toISOString()).toBe("2026-11-28T10:00:15.000Z");
    expect(after(2).runAt?.toISOString()).toBe("2026-11-28T10:00:30.000Z");
    expect(after(4).runAt?.toISOString()).toBe("2026-11-28T10:02:00.000Z");
    expect(after(5)).toEqual({ status: "DEAD", runAt: null });
    expect(nextAfterFailure({ attempts: 1, maxAttempts: 5 }, true, now)).toEqual({ status: "DEAD", runAt: null });
  });

  it("dead-letters at once on a permanent JobError, an unknown type, or a scope mismatch", async () => {
    const permanent = uniqueType("permanent");
    registerJobHandler(permanent, { scope: "tenant", run: async () => { throw new JobError("record_gone", { permanent: true }); } });
    const p = await enqueue(A, permanent);
    const unknown = uniqueType("unknown");
    const u = await enqueue(A, unknown);
    const systemOnly = uniqueType("systemonly");
    registerJobHandler(systemOnly, { scope: "system", run: async () => undefined });
    const s = await enqueue(A, systemOnly);
    const tenantOnly = uniqueType("tenantonly");
    registerJobHandler(tenantOnly, { scope: "tenant", run: async () => undefined });
    const t = await asQueueWorker((tx) => enqueueJobInTx(tx, { tenantId: null, type: tenantOnly }));

    await runWorkerPass({ workerId: "w", types: [permanent, unknown, systemOnly, tenantOnly], skipScheduler: true });
    expect(await loadJob(p.id)).toMatchObject({ status: "DEAD", attempts: 1, lastErrorCode: "record_gone" });
    expect(await loadJob(u.id)).toMatchObject({ status: "DEAD", lastErrorCode: "unknown_job_type" });
    expect(await loadJob(s.id)).toMatchObject({ status: "DEAD", lastErrorCode: "invalid_job_scope" });
    expect(await loadJob(t.id)).toMatchObject({ status: "DEAD", lastErrorCode: "invalid_job_scope" });
  });

  it("refuses a JobError code that is not a stable snake_case code", () => {
    expect(() => new JobError("Could not send to ann@example.com")).toThrow(/snake_case/);
  });
});

describe("heartbeat and lock expiry", () => {
  it("keeps the claim alive while the handler runs", async () => {
    const type = uniqueType("heartbeat");
    let seen: { lockedAt: Date | null; heartbeatAt: Date | null } | null = null;
    registerJobHandler(type, {
      scope: "tenant",
      run: async (job) => {
        await sleep(150);
        seen = await loadJob(job.jobId);
      },
    });
    const { id } = await enqueue(A, type);
    const [job] = await claimJobs({ workerId: "hb", types: [type] });
    expect(await runClaimedJob(job, "hb", { heartbeatMs: 20 })).toBe("SUCCEEDED");
    expect(seen).not.toBeNull();
    const observed = seen as unknown as { lockedAt: Date; heartbeatAt: Date };
    expect(observed.heartbeatAt.getTime()).toBeGreaterThan(observed.lockedAt.getTime());
    expect(await loadJob(id)).toMatchObject({ status: "SUCCEEDED", heartbeatAt: null, lockedBy: null });
  });

  it("recovers an abandoned claim as FAILED lock_expired (DEAD on the last attempt); the old worker can no longer finish it", async () => {
    const type = uniqueType("expiry");
    const retryable = await enqueue(A, type, { maxAttempts: 3 });
    const last = await enqueue(A, type, { maxAttempts: 1 });
    await claimJobs({ workerId: "crashed", limit: 2, types: [type] });

    // Still alive within the timeout: untouched.
    expect(await recoverExpiredLocks({ types: [type], now: inSeconds(60) })).toBe(0);
    expect(await recoverExpiredLocks({ types: [type], now: inSeconds(600) })).toBe(2);
    expect(await loadJob(retryable.id)).toMatchObject({ status: "FAILED", lastErrorCode: "lock_expired", lockedBy: null });
    expect(await loadJob(last.id)).toMatchObject({ status: "DEAD", lastErrorCode: "lock_expired" });

    expect(await heartbeat(retryable.id, "crashed")).toBe(false);
    expect(await markSucceeded(retryable.id, "crashed")).toBe(false);
    expect((await loadJob(retryable.id)).status).toBe("FAILED");
  });

  it("releases a claim on shutdown without counting the attempt", async () => {
    const type = uniqueType("release");
    const { id } = await enqueue(A, type);
    const [job] = await claimJobs({ workerId: "stopping", types: [type] });
    expect(await releaseClaim(job.id, "someone-else")).toBe(false);
    expect(await releaseClaim(job.id, "stopping")).toBe(true);
    expect(await loadJob(id)).toMatchObject({ status: "QUEUED", attempts: 0, lockedBy: null });
  });
});

describe("tenant context of a job", () => {
  it("runs a tenant job inside withTenant(job.tenantId): its database work sees only that tenant", async () => {
    const type = uniqueType("isolation");
    const marker = await withTenant(B, (tx) => tx.user.create({ data: { tenantId: B, email: `marker-${Date.now()}@queue.test`, status: "ACTIVE" } }));
    const seen: Array<{ tenantId: string; setting: string; markerVisible: number; jobsVisible: string[] }> = [];
    registerJobHandler(type, {
      scope: "tenant",
      run: async (job) => {
        const result = await job.withTenantTx(async (tx) => {
          const [{ setting }] = await tx.$queryRaw<Array<{ setting: string }>>`SELECT current_setting('app.tenant_id', true) AS setting`;
          const [{ worker }] = await tx.$queryRaw<Array<{ worker: string | null }>>`SELECT current_setting('app.queue_worker', true) AS worker`;
          expect(worker === null || worker === "").toBe(true);
          const markerVisible = await tx.user.count({ where: { id: marker.id } });
          const jobs = await tx.backgroundJob.findMany({ where: { type }, select: { tenantId: true } });
          return { setting, markerVisible, jobsVisible: [...new Set(jobs.map((j) => j.tenantId as string))] };
        });
        seen.push({ tenantId: job.tenantId, ...result });
      },
    });
    await enqueue(A, type);
    await enqueue(B, type);
    await runWorkerPass({ workerId: "iso", types: [type], skipScheduler: true });
    const ofA = seen.find((entry) => entry.tenantId === A);
    const ofB = seen.find((entry) => entry.tenantId === B);
    expect(ofA).toMatchObject({ setting: A, markerVisible: 0, jobsVisible: [A] });
    expect(ofB).toMatchObject({ setting: B, markerVisible: 1, jobsVisible: [B] });
  });

  it("keeps the queue tables invisible outside the queue-worker path", async () => {
    const type = uniqueType("hidden");
    await enqueue(A, type);
    expect(await prisma.backgroundJob.count({ where: { type } })).toBe(0);
    expect(await withTenant(B, (tx) => tx.backgroundJob.count({ where: { type } }))).toBe(0);
  });
});
