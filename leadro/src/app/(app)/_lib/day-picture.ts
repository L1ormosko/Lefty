import { ACTIVE_STATUSES, DONE_STATUSES, NOT_ARRIVED_STATUSES, UNASSIGNED_STATUSES } from "@/lib/job-attention";
import { startOf, type JobRow } from "../../_lib/job-rows";

/**
 * The shape of today, for the Home header sentence and the progress bar of the day: every visit on today's schedule the
 * viewer can see falls in exactly one part. Plain counts of rows (no KPI definition is involved); cancelled visits are
 * left out, they are no longer part of the day.
 */
export interface DayPicture {
  total: number;
  done: number;
  /** On the way, on site or working. */
  inField: number;
  /** Booked with a technician, not started yet (and anything paused or waiting for review). */
  planned: number;
  /** No technician yet. */
  unassigned: number;
}

export function dayPicture(today: JobRow[]): DayPicture {
  const picture: DayPicture = { total: 0, done: 0, inField: 0, planned: 0, unassigned: 0 };
  for (const job of today) {
    if (!job.status || job.status === "CANCELLED") continue;
    picture.total += 1;
    if (DONE_STATUSES.includes(job.status)) picture.done += 1;
    else if (ACTIVE_STATUSES.includes(job.status)) picture.inField += 1;
    else if (UNASSIGNED_STATUSES.includes(job.status) || job.assigneeIds.length === 0) picture.unassigned += 1;
    else picture.planned += 1;
  }
  return picture;
}

/**
 * "In the field now": the visits around this moment (started within the last two hours or starting within the next two),
 * in time order; earlier in the day when nothing is close to now. At most `limit`.
 */
export function aroundNow(today: JobRow[], now: Date, limit = 7): JobRow[] {
  const visible = today.filter((job) => job.status !== "CANCELLED" && startOf(job));
  const near = visible.filter((job) => Math.abs((startOf(job) as Date).getTime() - now.getTime()) <= 2 * 3_600_000);
  if (near.length === 0) return visible.slice(0, limit);
  // What is happening right now comes first: technicians who should already be there, then visits on site, then on the
  // way; the rest by closeness to now.
  const weight = (job: JobRow) => {
    if (!job.status) return 0;
    if (NOT_ARRIVED_STATUSES.includes(job.status) && (startOf(job) as Date) <= now) return 3;
    if (job.status === "ARRIVED" || job.status === "IN_PROGRESS") return 2;
    return ACTIVE_STATUSES.includes(job.status) ? 1 : 0;
  };
  const distance = (job: JobRow) => Math.abs((startOf(job) as Date).getTime() - now.getTime());
  const ranked = [...near].sort((a, b) => weight(b) - weight(a) || distance(a) - distance(b));
  const chosen = new Set(ranked.slice(0, limit));
  return near.filter((job) => chosen.has(job));
}
