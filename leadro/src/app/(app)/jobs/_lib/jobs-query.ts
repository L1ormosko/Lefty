import { JOB_STATUSES, type JobStatusValue } from "@/lib/job-lifecycle";
import { listJobsQuerySchema } from "@/server/jobs";

type ListJobsQuery = ReturnType<typeof listJobsQuerySchema.parse>;
import { localDay } from "../../../_lib/format";
import { queryParam } from "../../admin/_lib/page-guard";

/**
 * The jobs list URL is its state: `view` (all | today | unassigned | late), `q`, `status`, `date`, `unit`, `tech`,
 * `cursor`, and `job` (the open drawer). This file turns it into the `listJobs` query the service validates.
 */

export const JOB_VIEWS = ["all", "today", "unassigned", "late"] as const;
export type JobView = (typeof JOB_VIEWS)[number];

export interface JobsFilters {
  view: JobView;
  q?: string;
  status?: JobStatusValue;
  date?: string;
  unit?: string;
  tech?: string;
  cursor?: string;
  job?: string;
}

export type SearchParams = Record<string, string | string[] | undefined>;

export function readFilters(params: SearchParams): JobsFilters {
  const view = JOB_VIEWS.find((candidate) => candidate === queryParam(params, "view")) ?? "all";
  const status = JOB_STATUSES.find((candidate) => candidate === queryParam(params, "status"));
  const date = queryParam(params, "date");
  return {
    view,
    q: queryParam(params, "q"),
    status,
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
    unit: queryParam(params, "unit"),
    tech: queryParam(params, "tech"),
    cursor: queryParam(params, "cursor"),
    job: queryParam(params, "job"),
  };
}

/** `/jobs?...` with the given filters (empty values dropped); used by tabs, the pager and the drawer. */
export function jobsHref(filters: Partial<JobsFilters>, path = "/jobs"): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value && !(key === "view" && value === "all")) query.set(key, value);
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/** The service query for the filters. "today" and "late" both read today's scheduled work (late is filtered after). */
export function toListQuery(filters: JobsFilters, timeZone: string, now: Date = new Date()): ListJobsQuery {
  // Today and late are one day of work: read it whole (sorted by time on the page). Other views page by 25.
  const wholeDay = filters.view === "today" || filters.view === "late";
  const raw: Record<string, string> = { limit: wholeDay ? "200" : "25" };
  if (filters.cursor && !wholeDay) raw.cursor = filters.cursor;
  if (filters.q) raw.q = filters.q;
  if (filters.status) raw.status = filters.status;
  if (filters.unit) raw.orgUnitId = filters.unit;
  if (filters.tech) raw.assignedEmployeeId = filters.tech;
  if (filters.view === "unassigned") {
    raw.unassigned = "true";
    raw.status = filters.status ?? "CREATED,PENDING_ASSIGNMENT,RESCHEDULED";
  }
  const day = filters.view === "today" || filters.view === "late" ? localDay(timeZone, now) : null;
  const picked = filters.date ? { start: localDayOf(filters.date, timeZone).start, end: localDayOf(filters.date, timeZone).end } : day;
  if (picked) {
    raw.scheduledFrom = picked.start.toISOString();
    raw.scheduledTo = picked.end.toISOString();
  }
  return listJobsQuerySchema.parse(raw);
}

function localDayOf(isoDate: string, timeZone: string) {
  // Noon UTC of that date is inside the same calendar day in every US zone; localDay then snaps to its boundaries.
  return localDay(timeZone, new Date(`${isoDate}T12:00:00Z`));
}
