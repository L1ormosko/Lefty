import type { BackgroundJobStatus, Prisma } from "@prisma/client";
import { nextCronInstant, parseCron } from "@/lib/cron";
import { auditContextFields, recordAudit } from "@/server/audit";
import { enforceInTx } from "@/server/authz";
import { InvalidStateTransitionError, NotFoundError, pageArgs, toPage, type Actor, type Page, type RequestContext } from "@/server/core";
import { withTenant, type TenantTx } from "@/server/db";
import { DEFAULT_SCHEDULES, defaultSchedule } from "./schedules";
import type { ListJobsQuery, ReasonInput } from "./schemas";

/**
 * Admin API of the queue (`background_jobs.view` / `.manage`, tenant-level). Everything runs in `withTenant(actor)`:
 * RLS limits it to the caller's tenant, so system jobs and definitions (no tenant) and other tenants' rows are never
 * visible, whatever the filters. `lockedBy` (an infrastructure host name) is never returned.
 */

const JOB_FIELDS = {
  id: true,
  type: true,
  status: true,
  priority: true,
  runAt: true,
  attempts: true,
  maxAttempts: true,
  lockedAt: true,
  heartbeatAt: true,
  lastErrorCode: true,
  lastErrorAt: true,
  completedAt: true,
  idempotencyKey: true,
  scheduleKey: true,
  scheduleWindow: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BackgroundJobSelect;

export type JobView = Prisma.BackgroundJobGetPayload<{ select: typeof JOB_FIELDS }>;
/** The detail adds the payload (ids only by construction). */
export type JobDetailView = JobView & { payload: Prisma.JsonValue };

/** `GET /background-jobs`: the tenant's jobs, newest first, filtered by status, type, schedule key and creation time. */
export async function listJobs(actor: Actor, query: ListJobsQuery): Promise<Page<JobView>> {
  return withTenant(actor.tenantId, async (tx) => {
    await enforceInTx(tx, actor, "background_jobs.view", {});
    const rows = await tx.backgroundJob.findMany({
      where: {
        tenantId: actor.tenantId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.type ? { type: query.type } : {}),
        ...(query.scheduleKey ? { scheduleKey: query.scheduleKey } : {}),
        ...(query.createdFrom || query.createdTo
          ? { createdAt: { ...(query.createdFrom ? { gte: new Date(query.createdFrom) } : {}), ...(query.createdTo ? { lt: new Date(query.createdTo) } : {}) } }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: JOB_FIELDS,
      ...pageArgs(query),
    });
    return toPage(rows, query.limit);
  });
}

/** `GET /background-jobs/{id}`. @throws NotFoundError (also for a system job or another tenant's job) */
export async function getJob(actor: Actor, jobId: string): Promise<JobDetailView> {
  return withTenant(actor.tenantId, async (tx) => {
    await enforceInTx(tx, actor, "background_jobs.view", {});
    const job = await tx.backgroundJob.findFirst({ where: { id: jobId, tenantId: actor.tenantId }, select: { ...JOB_FIELDS, payload: true } });
    if (!job) throw new NotFoundError();
    return job;
  });
}

/**
 * `POST /background-jobs/{id}/retry`: DEAD -> QUEUED, due now, with a fresh set of attempts (`attempts` 0). The last
 * error code stays on the row as the history of why it died. Audited with the reason.
 * @throws NotFoundError, InvalidStateTransitionError (not DEAD)
 */
export async function retryDeadJob(actor: Actor, ctx: RequestContext, jobId: string, input: ReasonInput): Promise<JobView> {
  return withTenant(actor.tenantId, async (tx) => {
    await enforceInTx(tx, actor, "background_jobs.manage", {});
    // Row lock: a concurrent retry (or a worker) sees the committed state, never a half-made decision.
    const locked = await tx.$queryRaw<Array<{ status: BackgroundJobStatus; attempts: number }>>`
      SELECT "status", "attempts" FROM "BackgroundJob" WHERE "id" = ${jobId} AND "tenantId" = ${actor.tenantId} FOR UPDATE`;
    if (locked.length === 0) throw new NotFoundError();
    if (locked[0].status !== "DEAD") throw new InvalidStateTransitionError({ message: "Only a dead job can be retried." });
    const updated = await tx.backgroundJob.update({
      where: { id: jobId },
      data: { status: "QUEUED", attempts: 0, runAt: new Date() },
      select: JOB_FIELDS,
    });
    await recordAudit(tx, {
      ...auditContextFields(ctx),
      action: "background_job.retry",
      targetType: "BackgroundJob",
      targetId: jobId,
      previousValue: { status: "DEAD", attempts: locked[0].attempts, lastErrorCode: updated.lastErrorCode },
      newValue: { status: "QUEUED", attempts: 0, type: updated.type },
      reason: input.reason,
    });
    return updated;
  });
}

export interface ScheduleView {
  key: string;
  jobType: string;
  cron: string;
  timeZone: string;
  summary: string;
  /** Whether it runs for this tenant. */
  enabled: boolean;
  /** DEFAULT = follows the platform default; TENANT = this tenant switched it on or off itself. */
  source: "DEFAULT" | "TENANT";
  /** The latest job this schedule created for the tenant. */
  lastJob: { id: string; status: BackgroundJobStatus; scheduleWindow: string | null; createdAt: Date } | null;
}

const TENANT_SCHEDULES = DEFAULT_SCHEDULES.filter((schedule) => schedule.scope === "tenant");

async function scheduleViews(tx: TenantTx, tenantId: string): Promise<ScheduleView[]> {
  const own = await tx.scheduledJobDefinition.findMany({ where: { tenantId }, select: { key: true, enabled: true } });
  const ownByKey = new Map(own.map((row) => [row.key, row]));
  const views: ScheduleView[] = [];
  for (const schedule of TENANT_SCHEDULES) {
    const override = ownByKey.get(schedule.key);
    const lastJob = await tx.backgroundJob.findFirst({
      where: { tenantId, scheduleKey: schedule.key },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, status: true, scheduleWindow: true, createdAt: true },
    });
    views.push({
      key: schedule.key,
      jobType: schedule.jobType,
      cron: schedule.cron,
      timeZone: "UTC",
      summary: schedule.summary,
      enabled: override ? override.enabled : true,
      source: override ? "TENANT" : "DEFAULT",
      lastJob,
    });
  }
  return views;
}

/** `GET /background-jobs/schedules`: the periodic jobs that run per tenant, as they apply to the caller's tenant. */
export async function listSchedules(actor: Actor): Promise<ScheduleView[]> {
  return withTenant(actor.tenantId, async (tx) => {
    await enforceInTx(tx, actor, "background_jobs.view", {});
    return scheduleViews(tx, actor.tenantId);
  });
}

/**
 * `POST /background-jobs/schedules/{key}/enable|disable`: switches a default schedule on or off for the caller's tenant
 * by writing the tenant's own definition row (same key, job type and cron as the default). The scheduler then follows
 * that row for this tenant. Repeating the current state changes nothing and records nothing.
 * @throws NotFoundError (unknown key, or a system-only schedule)
 */
export async function setScheduleEnabled(actor: Actor, ctx: RequestContext, key: string, enabled: boolean, input: ReasonInput): Promise<ScheduleView> {
  const schedule = defaultSchedule(key);
  if (!schedule || schedule.scope !== "tenant") throw new NotFoundError();
  return withTenant(actor.tenantId, async (tx) => {
    await enforceInTx(tx, actor, "background_jobs.manage", {});
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`schedule:${actor.tenantId}:${key}`}))`;
    const existing = await tx.scheduledJobDefinition.findFirst({ where: { tenantId: actor.tenantId, key }, select: { id: true, enabled: true } });
    const wasEnabled = existing ? existing.enabled : true;
    if (wasEnabled !== enabled) {
      // Re-enabling starts from the next window, not from windows missed while it was off.
      const next = nextCronInstant(parseCron(schedule.cron), Date.now(), "UTC");
      const nextRunAt = next === null ? null : new Date(next);
      if (!existing) {
        await tx.scheduledJobDefinition.create({
          data: { tenantId: actor.tenantId, key, jobType: schedule.jobType, cron: schedule.cron, timeZone: "UTC", enabled, nextRunAt },
        });
      } else {
        await tx.scheduledJobDefinition.update({ where: { id: existing.id }, data: { enabled, ...(enabled ? { nextRunAt } : {}) } });
      }
      await recordAudit(tx, {
        ...auditContextFields(ctx),
        action: enabled ? "scheduled_job_definition.enable" : "scheduled_job_definition.disable",
        targetType: "ScheduledJobDefinition",
        targetId: key,
        previousValue: { enabled: wasEnabled },
        newValue: { enabled },
        reason: input.reason,
      });
    }
    const views = await scheduleViews(tx, actor.tenantId);
    return views.find((view) => view.key === key) as ScheduleView; // the key is a tenant default, so it is in the list
  });
}
