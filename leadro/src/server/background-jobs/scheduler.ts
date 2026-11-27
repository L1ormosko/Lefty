import type { ScheduledJobDefinition } from "@prisma/client";
import { latestCronInstantUpTo, nextCronInstant, parseCron, type CronSchedule } from "@/lib/cron";
import type { TenantTx } from "@/server/db";
import { logger } from "@/server/logging";
import { enqueueJobInTx } from "./enqueue";
import { withQueueWorker } from "./queue-context";
import { getJobHandler } from "./registry";
import { DEFAULT_SCHEDULES, scheduleIdempotencyKey, windowLabel } from "./schedules";

/**
 * The scheduler: turns enabled `ScheduledJobDefinition` rows into jobs, one per definition and window.
 *
 * Idempotent and safe to run from several workers at once: due definitions are locked with `FOR UPDATE SKIP LOCKED`, and
 * every job carries the idempotency key `schedule:<key>:<window>` (unique per tenant), so a window can never produce two
 * jobs for the same tenant, even if two ticks race or a tick is retried after a crash.
 *
 * Windows missed while no worker ran collapse into ONE run, labelled with the latest missed window (a sweep run once
 * covers everything it missed). A definition seen for the first time (no `nextRunAt`) is scheduled for its next fire
 * time and does not run immediately.
 *
 * Effective definition per (tenant, key): the tenant's own row if it has one, else the system row. A system row whose
 * handler is tenant-scoped fans out to every ACTIVE tenant without a row of its own for that key.
 */

export interface SchedulerTickResult {
  /** Definitions that fired in this tick. */
  fired: number;
  /** Jobs created (duplicates of an existing window are not counted). */
  enqueued: number;
}

export interface SchedulerTickOptions {
  now?: Date;
  /** Only these definition keys (tests; an operator running one schedule). */
  keys?: readonly string[];
  /** Fan out to these tenants only (tests). */
  tenantIds?: readonly string[];
}

function parseOrNull(definition: ScheduledJobDefinition): CronSchedule | null {
  try {
    return parseCron(definition.cron);
  } catch {
    return null;
  }
}

/** One scheduler pass. Every due definition is handled in its own transaction, so one bad row cannot block the rest. */
export async function runSchedulerTick(options: SchedulerTickOptions = {}): Promise<SchedulerTickResult> {
  const now = options.now ?? new Date();
  const due = await withQueueWorker((tx) =>
    tx.scheduledJobDefinition.findMany({
      where: { enabled: true, OR: [{ nextRunAt: null }, { nextRunAt: { lte: now } }], ...(options.keys ? { key: { in: [...options.keys] } } : {}) },
      select: { id: true },
      orderBy: [{ nextRunAt: "asc" }, { id: "asc" }],
      take: 500,
    }),
  );
  const result: SchedulerTickResult = { fired: 0, enqueued: 0 };
  for (const { id } of due) {
    try {
      const enqueued = await withQueueWorker((tx) => fireDefinition(tx, id, now, options.tenantIds), { timeoutMs: 120_000 });
      if (enqueued !== null) {
        result.fired += 1;
        result.enqueued += enqueued;
      }
    } catch (error) {
      logger.error("scheduled job definition failed to fire", { definitionId: id, error: error instanceof Error ? error.name : "unknown" });
    }
  }
  return result;
}

/** Fires one definition if it is (still) due. @returns jobs created, or null when nothing fired */
async function fireDefinition(tx: TenantTx, definitionId: string, now: Date, tenantIds?: readonly string[]): Promise<number | null> {
  const locked = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "ScheduledJobDefinition" WHERE "id" = ${definitionId} AND "enabled" FOR UPDATE SKIP LOCKED`;
  if (locked.length === 0) return null; // another worker has it, or it was just disabled
  const definition = await tx.scheduledJobDefinition.findUniqueOrThrow({ where: { id: definitionId } });
  const schedule = parseOrNull(definition);
  if (!schedule) {
    logger.error("scheduled job definition has an unsupported cron expression", { key: definition.key });
    return null;
  }
  const nextRunAt = (afterMs: number) => {
    const next = nextCronInstant(schedule, afterMs, definition.timeZone);
    return next === null ? null : new Date(next);
  };
  if (definition.nextRunAt === null) {
    await tx.scheduledJobDefinition.update({ where: { id: definition.id }, data: { nextRunAt: nextRunAt(now.getTime()) } });
    return null;
  }
  if (definition.nextRunAt > now) return null;

  const handler = getJobHandler(definition.jobType);
  if (!handler) {
    // Leave the definition due: a worker that has the handler will fire it. Logged, never silently skipped.
    logger.warn("scheduled job has no registered handler in this worker", { key: definition.key, jobType: definition.jobType });
    return null;
  }
  const fireMs = latestCronInstantUpTo(schedule, definition.nextRunAt.getTime() - 1, now.getTime(), definition.timeZone) ?? definition.nextRunAt.getTime();
  const window = windowLabel(fireMs);
  const job = { type: definition.jobType, idempotencyKey: scheduleIdempotencyKey(definition.key, window), schedule: { key: definition.key, window } };

  let enqueued = 0;
  if (definition.tenantId !== null) {
    if (handler.scope === "tenant") enqueued += Number((await enqueueJobInTx(tx, { ...job, tenantId: definition.tenantId })).created);
  } else if (handler.scope === "system") {
    enqueued += Number((await enqueueJobInTx(tx, { ...job, tenantId: null })).created);
  } else {
    for (const tenantId of await fanOutTenants(tx, definition.key, tenantIds)) {
      enqueued += Number((await enqueueJobInTx(tx, { ...job, tenantId })).created);
    }
  }
  await tx.scheduledJobDefinition.update({
    where: { id: definition.id },
    data: { lastRunAt: now, lastWindow: window, nextRunAt: nextRunAt(now.getTime()) },
  });
  return enqueued;
}

/** Active tenants that follow the system definition of `key` (no tenant row of their own for it). */
async function fanOutTenants(tx: TenantTx, key: string, onlyTenantIds?: readonly string[]): Promise<string[]> {
  const tenants = await tx.tenant.findMany({
    where: { status: "ACTIVE", ...(onlyTenantIds ? { id: { in: [...onlyTenantIds] } } : {}) },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  const overridden = await tx.scheduledJobDefinition.findMany({ where: { key, tenantId: { not: null } }, select: { tenantId: true } });
  const skip = new Set(overridden.map((row) => row.tenantId));
  return tenants.map((tenant) => tenant.id).filter((id) => !skip.has(id));
}

/**
 * Writes the default system definitions (`DEFAULT_SCHEDULES`) that are missing, and keeps the existing ones' job type
 * and cron in step with the code (the code is the source of truth for defaults; `enabled` is the operator's and is never
 * changed here). Idempotent; the worker calls it at start-up and the seed calls it too.
 */
export async function ensureDefaultSchedules(now: Date = new Date()): Promise<void> {
  await withQueueWorker(async (tx) => {
    for (const schedule of DEFAULT_SCHEDULES) {
      const next = nextCronInstant(parseCron(schedule.cron), now.getTime(), "UTC");
      const nextRunAt = next === null ? null : new Date(next);
      await tx.scheduledJobDefinition.createMany({
        data: [{ tenantId: null, key: schedule.key, jobType: schedule.jobType, cron: schedule.cron, timeZone: "UTC", enabled: true, nextRunAt }],
        skipDuplicates: true,
      });
      const existing = await tx.scheduledJobDefinition.findFirstOrThrow({ where: { tenantId: null, key: schedule.key } });
      if (existing.cron !== schedule.cron || existing.jobType !== schedule.jobType || existing.timeZone !== "UTC") {
        await tx.scheduledJobDefinition.update({
          where: { id: existing.id },
          data: { cron: schedule.cron, jobType: schedule.jobType, timeZone: "UTC", nextRunAt },
        });
      }
    }
  });
}
