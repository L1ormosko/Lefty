import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getJobRoute } from "@/app/api/v1/background-jobs/[id]/route";
import { POST as retryRoute } from "@/app/api/v1/background-jobs/[id]/retry/route";
import { GET as listJobsRoute } from "@/app/api/v1/background-jobs/route";
import { POST as disableRoute } from "@/app/api/v1/background-jobs/schedules/[key]/disable/route";
import { POST as enableRoute } from "@/app/api/v1/background-jobs/schedules/[key]/enable/route";
import { GET as listSchedulesRoute } from "@/app/api/v1/background-jobs/schedules/route";
import { enqueueJobInTx, ensureDefaultSchedules, JobError, registerJobHandler, runSchedulerTick, runWorkerPass } from "@/server/background-jobs";
import { withTenant } from "@/server/db";
import "@/server/job-handlers";
import { buildWorld, disconnect, type World } from "../authz/fixtures";
import { auditEvents, call, sessionCookie } from "../org/org-helpers";
import { asQueueWorker, jobsOfType, loadJob, uniqueType } from "./fixtures";

let w: World;
let other: World;
let owner: string;
let technician: string;
let otherOwner: string;
let deadType: string;

beforeAll(async () => {
  w = await buildWorld("jobs-admin");
  other = await buildWorld("jobs-admin-other");
  owner = await sessionCookie(w.ceo, w.tenantId);
  technician = await sessionCookie(w.techA1, w.tenantId);
  otherOwner = await sessionCookie(other.ceo, other.tenantId);
  deadType = uniqueType("admin");
  registerJobHandler(deadType, { scope: "tenant", run: async () => { throw new JobError("record_gone", { permanent: true }); } });
}, 120_000);
afterAll(disconnect);

const enqueue = (tenantId: string, type: string, payload: Record<string, unknown> = {}) =>
  withTenant(tenantId, (tx) => enqueueJobInTx(tx, { tenantId, type, payload }));

describe("GET /api/v1/background-jobs and /{id}", () => {
  it("lists the tenant's own jobs only, newest first, with filters; never system jobs or lockedBy", async () => {
    const type = uniqueType("list");
    const mine = await enqueue(w.tenantId, type, { leadId: "lead_7" });
    const second = await enqueue(w.tenantId, type);
    const theirs = await enqueue(other.tenantId, type);
    const system = await asQueueWorker((tx) => enqueueJobInTx(tx, { tenantId: null, type }));

    const list = await call(listJobsRoute, "GET", "/api/v1/background-jobs", { cookie: owner, query: { type } });
    expect(list.status).toBe(200);
    expect(list.json.data.map((job: { id: string }) => job.id)).toEqual([second.id, mine.id]);
    expect(list.json.data[0]).not.toHaveProperty("lockedBy");
    expect(list.json.data[0]).not.toHaveProperty("tenantId");
    expect(list.json.data[0]).not.toHaveProperty("payload");
    expect(list.json.page).toHaveProperty("nextCursor");

    const paged = await call(listJobsRoute, "GET", "/api/v1/background-jobs", { cookie: owner, query: { type, limit: "1" } });
    expect(paged.json.data).toHaveLength(1);
    const next = await call(listJobsRoute, "GET", "/api/v1/background-jobs", { cookie: owner, query: { type, limit: "1", cursor: paged.json.page.nextCursor } });
    expect(next.json.data.map((job: { id: string }) => job.id)).toEqual([mine.id]);

    const queued = await call(listJobsRoute, "GET", "/api/v1/background-jobs", { cookie: owner, query: { type, status: "DEAD" } });
    expect(queued.json.data).toEqual([]);

    const detail = await call(getJobRoute, "GET", `/api/v1/background-jobs/${mine.id}`, { cookie: owner, params: { id: mine.id } });
    expect(detail.status).toBe(200);
    expect(detail.json.data).toMatchObject({ id: mine.id, type, status: "QUEUED", payload: { leadId: "lead_7" } });
    for (const hidden of [theirs.id, system.id]) {
      expect((await call(getJobRoute, "GET", `/api/v1/background-jobs/${hidden}`, { cookie: owner, params: { id: hidden } })).status).toBe(404);
    }
  });

  it("answers 400 for a bad filter, 401 without a session and 403 without the permission (audited)", async () => {
    expect((await call(listJobsRoute, "GET", "/api/v1/background-jobs", { cookie: owner, query: { status: "LOST" } })).status).toBe(400);
    expect((await call(listJobsRoute, "GET", "/api/v1/background-jobs", { cookie: owner, query: { lockedBy: "x" } })).status).toBe(400);
    expect((await call(listJobsRoute, "GET", "/api/v1/background-jobs")).status).toBe(401);
    expect((await call(listJobsRoute, "GET", "/api/v1/background-jobs", { cookie: technician })).status).toBe(403);
    const denials = await withTenant(w.tenantId, (tx) => tx.auditEvent.count({ where: { tenantId: w.tenantId, outcome: "DENIED", actorUserId: w.techA1.userId } }));
    expect(denials).toBeGreaterThan(0);
  });
});

describe("POST /api/v1/background-jobs/{id}/retry", () => {
  it("puts a DEAD job back in the queue with fresh attempts, audited with the reason", async () => {
    const { id } = await enqueue(w.tenantId, deadType);
    await runWorkerPass({ workerId: "admin-test", types: [deadType], tenantIds: [w.tenantId], skipScheduler: true });
    expect(await loadJob(id)).toMatchObject({ status: "DEAD", lastErrorCode: "record_gone", attempts: 1 });

    expect((await call(retryRoute, "POST", `/api/v1/background-jobs/${id}/retry`, { cookie: owner, params: { id }, body: {} })).status).toBe(400);
    expect((await call(retryRoute, "POST", `/api/v1/background-jobs/${id}/retry`, { cookie: technician, params: { id }, body: { reason: "Record restored" } })).status).toBe(403);
    expect((await call(retryRoute, "POST", `/api/v1/background-jobs/${id}/retry`, { cookie: otherOwner, params: { id }, body: { reason: "Record restored" } })).status).toBe(404);

    const retried = await call(retryRoute, "POST", `/api/v1/background-jobs/${id}/retry`, { cookie: owner, params: { id }, body: { reason: "Record restored" } });
    expect(retried.status).toBe(200);
    expect(retried.json.data).toMatchObject({ id, status: "QUEUED", attempts: 0, lastErrorCode: "record_gone" });
    const [audit] = await auditEvents(w.tenantId, "background_job.retry", id);
    expect(audit).toMatchObject({ reason: "Record restored", actorUserId: w.ceo.userId });

    const again = await call(retryRoute, "POST", `/api/v1/background-jobs/${id}/retry`, { cookie: owner, params: { id }, body: { reason: "Twice" } });
    expect(again.status).toBe(409);
    expect(again.json.error.code).toBe("INVALID_STATE_TRANSITION");
  });
});

describe("schedules", () => {
  it("lists the per-tenant defaults (not system-only ones) and switches one off and on for the tenant only", async () => {
    const list = await call(listSchedulesRoute, "GET", "/api/v1/background-jobs/schedules", { cookie: owner });
    expect(list.status).toBe(200);
    const keys = list.json.data.map((s: { key: string }) => s.key);
    expect(keys).toContain("follow_ups.due_sweep");
    expect(keys).not.toContain("outbox.dispatch");
    expect(list.json.data.find((s: { key: string }) => s.key === "training.sweep")).toMatchObject({ enabled: true, source: "DEFAULT", cron: "7 * * * *", lastJob: null });

    const path = "/api/v1/background-jobs/schedules/training.sweep/disable";
    const params = { key: "training.sweep" };
    expect((await call(disableRoute, "POST", path, { cookie: technician, params, body: { reason: "Pause it" } })).status).toBe(403);
    expect((await call(disableRoute, "POST", "/api/v1/background-jobs/schedules/outbox.dispatch/disable", { cookie: owner, params: { key: "outbox.dispatch" }, body: { reason: "Not this one" } })).status).toBe(404);
    expect((await call(disableRoute, "POST", "/api/v1/background-jobs/schedules/nope.nope/disable", { cookie: owner, params: { key: "nope.nope" }, body: { reason: "Not this one" } })).status).toBe(404);

    const disabled = await call(disableRoute, "POST", path, { cookie: owner, params, body: { reason: "Training is run by hand this month" } });
    expect(disabled.status).toBe(200);
    expect(disabled.json.data).toMatchObject({ key: "training.sweep", enabled: false, source: "TENANT" });
    expect(await auditEvents(w.tenantId, "scheduled_job_definition.disable", "training.sweep")).toHaveLength(1);
    // Repeating it changes and records nothing.
    await call(disableRoute, "POST", path, { cookie: owner, params, body: { reason: "Again" } });
    expect(await auditEvents(w.tenantId, "scheduled_job_definition.disable", "training.sweep")).toHaveLength(1);

    // The other tenant still follows the default.
    const theirs = await call(listSchedulesRoute, "GET", "/api/v1/background-jobs/schedules", { cookie: otherOwner });
    expect(theirs.json.data.find((s: { key: string }) => s.key === "training.sweep")).toMatchObject({ enabled: true, source: "DEFAULT" });

    const enabled = await call(enableRoute, "POST", "/api/v1/background-jobs/schedules/training.sweep/enable", { cookie: owner, params, body: { reason: "Back to normal" } });
    expect(enabled.json.data).toMatchObject({ enabled: true, source: "TENANT" });
    expect(await auditEvents(w.tenantId, "scheduled_job_definition.enable", "training.sweep")).toHaveLength(1);
  });

  it("the scheduler skips a tenant that switched a default off", async () => {
    const params = { key: "approvals.expiry_sweep" };
    await call(disableRoute, "POST", "/api/v1/background-jobs/schedules/approvals.expiry_sweep/disable", { cookie: owner, params, body: { reason: "Testing the switch" } });
    // Make the system definition due and tick it for these two tenants only.
    await ensureDefaultSchedules();
    await asQueueWorker((tx) =>
      tx.scheduledJobDefinition.updateMany({ where: { tenantId: null, key: "approvals.expiry_sweep" }, data: { nextRunAt: new Date(Date.now() - 60_000) } }),
    );
    await runSchedulerTick({ keys: ["approvals.expiry_sweep"], tenantIds: [w.tenantId, other.tenantId] });
    const jobs = (await jobsOfType("approvals.expiry_sweep")).filter((job) => job.tenantId === w.tenantId || job.tenantId === other.tenantId);
    expect(jobs.map((job) => job.tenantId)).toEqual([other.tenantId]);
  });
});
