import { ACTIVE_STATUSES } from "@/lib/job-attention";
import type { Actor } from "@/server/core";
import { listMyJobs, listMyJobsQuerySchema } from "@/server/jobs";
import { getCurrentShift } from "@/server/shifts";
import { localDay } from "../../_lib/format";
import { startOf, toJobRows, type JobRow } from "../../_lib/job-rows";

/**
 * The technician's day, read with their own actor: their open shift and their own jobs (`listMyJobs`: assigned to them,
 * soonest first, finished work hidden). "Current" is the visit under way; "next" the first one not started yet.
 */
export interface MyDay {
  shift: { startedAt: Date } | null;
  jobs: JobRow[];
  today: JobRow[];
  current: JobRow | null;
  next: JobRow | null;
}

export async function loadMyDay(actor: Actor, timeZone: string, now: Date = new Date()): Promise<MyDay> {
  const [shift, page] = await Promise.all([getCurrentShift(actor).catch(() => null), listMyJobs(actor, listMyJobsQuerySchema.parse({ limit: "50" }))]);
  const jobs = await toJobRows(actor, page.data, new Map());
  const day = localDay(timeZone, now);
  const today = jobs.filter((job) => {
    const start = startOf(job);
    return start !== null && start >= day.start && start < day.end;
  });
  const current = jobs.find((job) => job.status !== null && ACTIVE_STATUSES.includes(job.status)) ?? null;
  const next = jobs.find((job) => job !== current && (job.status === "SCHEDULED" || job.status === "ASSIGNED")) ?? null;
  return {
    shift: shift ? { startedAt: new Date(shift.startedAt as string | Date) } : null,
    jobs,
    today,
    current,
    next,
  };
}
