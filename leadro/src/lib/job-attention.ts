import type { JobStatusValue } from "./job-lifecycle";

/**
 * What the office screens flag as "needs attention" on a job (UI pilot, docs/PLAN-ui.md). Pure display rules over facts
 * the jobs service already returns; they change no data and decide no permission. One place, so the Home page, the jobs
 * list and the dispatch board agree on what "running late" means.
 */

/** Minutes after the visit was due to start before a job counts as running late. */
export const LATE_GRACE_MINUTES = 15;

/** Statuses in which the technician has not arrived yet. */
export const NOT_ARRIVED_STATUSES: readonly JobStatusValue[] = ["ASSIGNED", "SCHEDULED", "EN_ROUTE"];

/** Statuses of work nobody has taken yet. */
export const UNASSIGNED_STATUSES: readonly JobStatusValue[] = ["CREATED", "PENDING_ASSIGNMENT", "RESCHEDULED"];

/** Statuses of a visit that is under way right now. */
export const ACTIVE_STATUSES: readonly JobStatusValue[] = ["EN_ROUTE", "ARRIVED", "IN_PROGRESS"];

/** Statuses of finished work. */
export const DONE_STATUSES: readonly JobStatusValue[] = ["COMPLETED", "AWAITING_REVIEW", "CLOSED"];

export interface AttentionFacts {
  status: JobStatusValue | null;
  /** The scheduled slot start, else the appointment window start. */
  start: Date | null;
}

/** The technician should be there by now (start + grace) and has not arrived. */
export function isRunningLate(job: AttentionFacts, now: Date = new Date()): boolean {
  if (!job.status || !job.start || !NOT_ARRIVED_STATUSES.includes(job.status)) return false;
  return now.getTime() > job.start.getTime() + LATE_GRACE_MINUTES * 60_000;
}

/** Minutes late (0 when not late), for "15 min late" labels. */
export function minutesLate(job: AttentionFacts, now: Date = new Date()): number {
  if (!isRunningLate(job, now) || !job.start) return 0;
  return Math.floor((now.getTime() - job.start.getTime()) / 60_000);
}

/** Display tone of a job status: colour of the badge, always shown with an icon and the status word. */
export type JobStatusTone = "success" | "warning" | "danger" | "info" | "neutral";

const TONES: Record<JobStatusValue, JobStatusTone> = {
  CREATED: "warning",
  PENDING_ASSIGNMENT: "warning",
  ASSIGNED: "neutral",
  SCHEDULED: "neutral",
  EN_ROUTE: "info",
  ARRIVED: "info",
  IN_PROGRESS: "info",
  COMPLETED: "success",
  AWAITING_REVIEW: "info",
  CLOSED: "success",
  CANCELLED: "neutral",
  CUSTOMER_UNAVAILABLE: "warning",
  RESCHEDULED: "warning",
  FAILED: "danger",
  ON_HOLD: "warning",
  REQUIRES_RETURN_VISIT: "warning",
};

export function jobStatusTone(status: JobStatusValue | null): JobStatusTone {
  return status ? TONES[status] : "neutral";
}
