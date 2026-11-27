import { isValidCron } from "@/lib/cron";

/**
 * The default periodic jobs (DECISIONS "Phase 7 Task 2"). `ensureDefaultSchedules` writes them as SYSTEM definitions
 * (`tenantId` null); the scheduler fans a tenant-scope definition out into one job per active tenant and window. A tenant
 * may switch a default off (or back on) for itself through the admin API, which stores a tenant row for the same key.
 *
 * All defaults are ENABLED: nothing runs until a worker runs (`npm run worker`), every handler is idempotent, and each one
 * only does what the owning module already did when called by hand (sweeps, retries, the outbox). Times are UTC.
 *
 * `jobType` must have a handler registered in `src/server/job-handlers.ts` (a test checks it).
 */
export interface DefaultSchedule {
  key: string;
  jobType: string;
  cron: string;
  /** "tenant" = one job per active tenant per window; "system" = one system job per window. */
  scope: "tenant" | "system";
  /** For readers of the admin API and OPERATIONS.md. */
  summary: string;
}

export const DEFAULT_SCHEDULES: readonly DefaultSchedule[] = [
  { key: "outbox.dispatch", jobType: "outbox.dispatch", cron: "* * * * *", scope: "system", summary: "Hand undelivered domain events to their subscribers." },
  { key: "notifications.delivery_retry", jobType: "notifications.deliver_pending", cron: "*/5 * * * *", scope: "tenant", summary: "Send pending notification deliveries and due retries." },
  { key: "follow_ups.due_sweep", jobType: "follow_ups.due_sweep", cron: "*/15 * * * *", scope: "tenant", summary: "Notify follow-up tasks that are due soon or overdue." },
  { key: "approvals.expiry_sweep", jobType: "approvals.expiry_sweep", cron: "*/15 * * * *", scope: "tenant", summary: "Expire approval requests past their deadline." },
  { key: "training.sweep", jobType: "training.sweep", cron: "7 * * * *", scope: "tenant", summary: "Notify overdue training assignments and expiring or expired completions." },
  { key: "qualifications.expiry_sweep", jobType: "qualifications.expiry_sweep", cron: "15 6 * * *", scope: "tenant", summary: "Notify employees of credentials that expire soon or have expired." },
  { key: "development.training_recommendations", jobType: "development.training_recommendations", cron: "30 6 * * *", scope: "tenant", summary: "Generate rule-based training recommendations for active employees." },
  { key: "location.retention_purge", jobType: "location.retention_purge", cron: "45 3 * * *", scope: "tenant", summary: "Remove raw coordinates older than the tenant's retention period." },
];

for (const schedule of DEFAULT_SCHEDULES) {
  if (!isValidCron(schedule.cron)) throw new Error(`DEFAULT_SCHEDULES: invalid cron for ${schedule.key}`);
}

export function defaultSchedule(key: string): DefaultSchedule | undefined {
  return DEFAULT_SCHEDULES.find((schedule) => schedule.key === key);
}

/** The window label stored on the job and the definition: the fire instant in UTC to the minute, e.g. "2026-11-28T09:00Z". */
export function windowLabel(instantMs: number): string {
  return `${new Date(instantMs).toISOString().slice(0, 16)}Z`;
}

/** The scheduler's idempotency key (contract of Phase 7 Task 1): one job per definition key, tenant and window. */
export function scheduleIdempotencyKey(key: string, window: string): string {
  return `schedule:${key}:${window}`;
}
