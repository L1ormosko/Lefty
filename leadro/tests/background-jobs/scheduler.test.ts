import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_SCHEDULES, ensureDefaultSchedules, registerJobHandler, registeredJobTypes, runSchedulerTick } from "@/server/background-jobs";
import { withTenant } from "@/server/db";
import "@/server/job-handlers";
import { asQueueWorker, disconnect, jobsOfType, twoTenants, uniqueType } from "./fixtures";

let A: string;
let B: string;

beforeAll(async () => {
  ({ A, B } = await twoTenants("sched"));
});
afterAll(disconnect);

const uniqueKey = (label: string) => `test_${label}_${randomBytes(4).toString("hex")}`;

/** A definition that is due at `nextRunAt` (cron every 15 minutes, UTC). */
async function defineSchedule(options: { key: string; jobType: string; tenantId?: string | null; enabled?: boolean; nextRunAt?: Date | null; cron?: string }) {
  const data = {
    tenantId: options.tenantId ?? null,
    key: options.key,
    jobType: options.jobType,
    cron: options.cron ?? "*/15 * * * *",
    enabled: options.enabled ?? true,
    nextRunAt: options.nextRunAt === undefined ? new Date("2026-11-28T09:00:00Z") : options.nextRunAt,
  };
  return options.tenantId ? withTenant(options.tenantId, (tx) => tx.scheduledJobDefinition.create({ data })) : asQueueWorker((tx) => tx.scheduledJobDefinition.create({ data }));
}

const loadDefinition = (id: string) => asQueueWorker((tx) => tx.scheduledJobDefinition.findUniqueOrThrow({ where: { id } }));

function tenantHandler(type: string) {
  registerJobHandler(type, { scope: "tenant", run: async () => undefined });
}

describe("the scheduler", () => {
  it("fans a system definition out into one job per tenant and window, idempotently", async () => {
    const type = uniqueType("fanout");
    tenantHandler(type);
    const key = uniqueKey("fanout");
    const definition = await defineSchedule({ key, jobType: type });
    const now = new Date("2026-11-28T09:07:00Z");

    const first = await runSchedulerTick({ now, keys: [key], tenantIds: [A, B] });
    expect(first).toEqual({ fired: 1, enqueued: 2 });
    const jobs = await jobsOfType(type);
    expect(jobs.map((job) => job.tenantId).sort()).toEqual([A, B].sort());
    expect(jobs.every((job) => job.idempotencyKey === `schedule:${key}:2026-11-28T09:00Z` && job.scheduleKey === key && job.scheduleWindow === "2026-11-28T09:00Z")).toBe(true);
    expect(await loadDefinition(definition.id)).toMatchObject({ lastWindow: "2026-11-28T09:00Z", lastRunAt: now, nextRunAt: new Date("2026-11-28T09:15:00Z") });

    // Same moment again: not due any more. Forcing it due again for the same window creates nothing new.
    expect(await runSchedulerTick({ now, keys: [key], tenantIds: [A, B] })).toEqual({ fired: 0, enqueued: 0 });
    await asQueueWorker((tx) => tx.scheduledJobDefinition.update({ where: { id: definition.id }, data: { nextRunAt: new Date("2026-11-28T09:00:00Z") } }));
    expect(await runSchedulerTick({ now, keys: [key], tenantIds: [A, B] })).toEqual({ fired: 1, enqueued: 0 });
    expect(await jobsOfType(type)).toHaveLength(2);
  });

  it("creates one job per tenant even when two ticks race", async () => {
    const type = uniqueType("race");
    tenantHandler(type);
    const key = uniqueKey("race");
    await defineSchedule({ key, jobType: type });
    const now = new Date("2026-11-28T09:01:00Z");
    const results = await Promise.all([1, 2, 3].map(() => runSchedulerTick({ now, keys: [key], tenantIds: [A, B] })));
    expect(results.reduce((sum, result) => sum + result.enqueued, 0)).toBe(2);
    expect(await jobsOfType(type)).toHaveLength(2);
  });

  it("collapses missed windows into the latest one", async () => {
    const type = uniqueType("missed");
    tenantHandler(type);
    const key = uniqueKey("missed");
    await defineSchedule({ key, jobType: type, nextRunAt: new Date("2026-11-28T06:00:00Z") });
    await runSchedulerTick({ now: new Date("2026-11-28T09:20:00Z"), keys: [key], tenantIds: [A] });
    const jobs = await jobsOfType(type);
    expect(jobs.map((job) => job.scheduleWindow)).toEqual(["2026-11-28T09:15Z"]);
  });

  it("only schedules a definition seen for the first time, and skips disabled ones", async () => {
    const type = uniqueType("first");
    tenantHandler(type);
    const fresh = await defineSchedule({ key: uniqueKey("fresh"), jobType: type, nextRunAt: null });
    const disabled = await defineSchedule({ key: uniqueKey("off"), jobType: type, enabled: false });
    const now = new Date("2026-11-28T09:07:00Z");
    expect(await runSchedulerTick({ now, keys: [fresh.key, disabled.key], tenantIds: [A] })).toEqual({ fired: 0, enqueued: 0 });
    expect((await loadDefinition(fresh.id)).nextRunAt).toEqual(new Date("2026-11-28T09:15:00Z"));
    expect(await jobsOfType(type)).toHaveLength(0);
  });

  it("follows a tenant's own row instead of the system row (switched off, or its own schedule)", async () => {
    const type = uniqueType("override");
    tenantHandler(type);
    const key = uniqueKey("override");
    await defineSchedule({ key, jobType: type });
    await defineSchedule({ key, jobType: type, tenantId: A, enabled: false });
    const now = new Date("2026-11-28T09:02:00Z");
    expect(await runSchedulerTick({ now, keys: [key], tenantIds: [A, B] })).toEqual({ fired: 1, enqueued: 1 });
    expect((await jobsOfType(type)).map((job) => job.tenantId)).toEqual([B]);

    const ownKey = uniqueKey("own");
    await defineSchedule({ key: ownKey, jobType: type, tenantId: A });
    expect(await runSchedulerTick({ now, keys: [ownKey], tenantIds: [A, B] })).toEqual({ fired: 1, enqueued: 1 });
    expect((await jobsOfType(type)).filter((job) => job.scheduleKey === ownKey).map((job) => job.tenantId)).toEqual([A]);
  });

  it("enqueues one system job for a system handler", async () => {
    const type = uniqueType("system");
    registerJobHandler(type, { scope: "system", run: async () => undefined });
    const key = uniqueKey("system");
    await defineSchedule({ key, jobType: type });
    expect(await runSchedulerTick({ now: new Date("2026-11-28T09:03:00Z"), keys: [key] })).toEqual({ fired: 1, enqueued: 1 });
    const [job] = await jobsOfType(type);
    expect(job).toMatchObject({ tenantId: null, idempotencyKey: `schedule:${key}:2026-11-28T09:00Z` });
  });

  it("leaves a definition due when this worker has no handler for it", async () => {
    const key = uniqueKey("nohandler");
    const definition = await defineSchedule({ key, jobType: uniqueType("nohandler") });
    expect(await runSchedulerTick({ now: new Date("2026-11-28T09:03:00Z"), keys: [key], tenantIds: [A] })).toEqual({ fired: 0, enqueued: 0 });
    expect((await loadDefinition(definition.id)).lastWindow).toBeNull();
  });
});

describe("default schedules", () => {
  it("are written once as enabled system definitions, and every job type has a registered handler", async () => {
    await ensureDefaultSchedules();
    await ensureDefaultSchedules();
    const rows = await asQueueWorker((tx) => tx.scheduledJobDefinition.findMany({ where: { tenantId: null, key: { in: DEFAULT_SCHEDULES.map((s) => s.key) } } }));
    expect(rows).toHaveLength(DEFAULT_SCHEDULES.length);
    for (const schedule of DEFAULT_SCHEDULES) {
      const row = rows.find((r) => r.key === schedule.key);
      expect(row).toMatchObject({ jobType: schedule.jobType, cron: schedule.cron, timeZone: "UTC" });
      expect(row?.nextRunAt).not.toBeNull();
      expect(registeredJobTypes()).toContain(schedule.jobType);
    }
    expect(DEFAULT_SCHEDULES.map((s) => s.key)).toEqual(
      expect.arrayContaining([
        "outbox.dispatch", "notifications.delivery_retry", "follow_ups.due_sweep", "training.sweep", "qualifications.expiry_sweep",
        "development.training_recommendations",
      ]),
    );
  });
});
