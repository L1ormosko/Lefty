import { ACTIVE_STATUSES, DONE_STATUSES, isRunningLate, minutesLate } from "@/lib/job-attention";
import { computeKpi } from "@/server/analytics";
import { approvalQueueQuerySchema, listApprovalQueue, listMyApprovalRequests, myApprovalsQuerySchema } from "@/server/approvals";
import type { Actor } from "@/server/core";
import { listJobs, listJobsQuerySchema } from "@/server/jobs";
import { listCases, listCasesQuerySchema } from "@/server/recovery";
import { listShifts, listShiftsQuerySchema } from "@/server/shifts";
import { localDay } from "../../_lib/format";
import { loadEmployeeNames, startOf, toJobRows, type JobRow } from "../../_lib/job-rows";

/**
 * Everything the manager Home shows, read through the services with the viewer's actor. Every block is optional: a block
 * the viewer may not see (403) or that fails comes back `null` and the page leaves it out, so one missing grant never
 * breaks the page. No number is computed here that a service or KPI already defines; the counts over today's list are
 * plain counts of the rows the viewer can see.
 */

export interface MoneyTotal {
  minor: bigint;
  currency: string;
}

export interface HomeData {
  today: JobRow[];
  unassigned: JobRow[];
  late: Array<{ job: JobRow; minutes: number }>;
  inProgressCount: number;
  doneTodayCount: number;
  /** `completed_jobs` KPI for today, when the viewer may see it. */
  completedToday: number | null;
  /** `completed_jobs` this week (Monday to today). */
  completedThisWeek: number | null;
  /** `sold_revenue` KPI for today, per currency (USD first). */
  soldToday: MoneyTotal | null;
  openRecoveryCases: Array<Record<string, unknown>> | null;
  approvalsWaiting: Array<Record<string, unknown>> | null;
  myPendingRequests: Array<Record<string, unknown>> | null;
  /** Employee id -> name for everyone the viewer may see (the technicians' day timeline). */
  names: Map<string, string>;
  /** Employees with an open shift now, when the viewer may list shifts. */
  onShift: Set<string> | null;
}

async function optional<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch {
    return null;
  }
}

const kpiNumber = (rows: Array<{ value: number | bigint | null }> | undefined): number | null => {
  const value = rows?.[0]?.value;
  return value === null || value === undefined ? 0 : Number(value);
};

/** Monday of the week that contains `isoDate`. */
function mondayOf(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00Z`);
  const weekday = (date.getUTCDay() + 6) % 7;
  return new Date(date.getTime() - weekday * 86_400_000).toISOString().slice(0, 10);
}

export async function loadHomeData(actor: Actor, timeZone: string, now: Date = new Date()): Promise<HomeData> {
  const day = localDay(timeZone, now);
  const [names, todayPage, unassignedPage, completedToday, completedThisWeek, sold, cases, queue, mine, shifts] = await Promise.all([
    loadEmployeeNames(actor),
    optional(() => listJobs(actor, listJobsQuerySchema.parse({ limit: "200", scheduledFrom: day.start.toISOString(), scheduledTo: day.end.toISOString() }))),
    optional(() => listJobs(actor, listJobsQuerySchema.parse({ limit: "50", unassigned: "true", status: "CREATED,PENDING_ASSIGNMENT,RESCHEDULED" }))),
    optional(async () => kpiNumber((await computeKpi(actor, "completed_jobs", { from: day.isoDate, to: day.isoDate, period: "TOTAL", groupBy: "TENANT" })).rows)),
    optional(async () => kpiNumber((await computeKpi(actor, "completed_jobs", { from: mondayOf(day.isoDate), to: day.isoDate, period: "TOTAL", groupBy: "TENANT" })).rows)),
    optional(async () => {
      const rows = (await computeKpi(actor, "sold_revenue", { from: day.isoDate, to: day.isoDate, period: "TOTAL", groupBy: "TENANT" })).rows;
      const row = rows.find((candidate) => candidate.currency === "USD") ?? rows[0];
      return { minor: BigInt(row?.value ?? 0), currency: row?.currency ?? "USD" };
    }),
    optional(async () => (await listCases(actor, listCasesQuerySchema.parse({ open: "true", limit: "10" }))).data),
    optional(async () => (await listApprovalQueue(actor, approvalQueueQuerySchema.parse({ limit: "10" }))).data),
    optional(async () => (await listMyApprovalRequests(actor, myApprovalsQuerySchema.parse({ status: "PENDING", limit: "10" }))).data),
    optional(async () => (await listShifts(actor, listShiftsQuerySchema.parse({ status: "ACTIVE", limit: "200" }))).data),
  ]);

  const [today, unassigned] = await Promise.all([toJobRows(actor, todayPage?.data ?? [], names), toJobRows(actor, unassignedPage?.data ?? [], names)]);
  const late = today
    .filter((job) => isRunningLate({ status: job.status, start: startOf(job) }, now))
    .map((job) => ({ job, minutes: minutesLate({ status: job.status, start: startOf(job) }, now) }))
    .sort((a, b) => b.minutes - a.minutes);

  return {
    today: today.sort((a, b) => (startOf(a)?.getTime() ?? 0) - (startOf(b)?.getTime() ?? 0)),
    unassigned: unassigned.sort((a, b) => (startOf(a)?.getTime() ?? Infinity) - (startOf(b)?.getTime() ?? Infinity)),
    late,
    inProgressCount: today.filter((job) => job.status !== null && ACTIVE_STATUSES.includes(job.status)).length,
    doneTodayCount: today.filter((job) => job.status !== null && DONE_STATUSES.includes(job.status)).length,
    completedToday,
    completedThisWeek,
    soldToday: sold,
    openRecoveryCases: cases,
    approvalsWaiting: queue,
    myPendingRequests: mine,
    names,
    onShift: shifts ? new Set(shifts.map((shift) => String(shift.employeeId))) : null,
  };
}
