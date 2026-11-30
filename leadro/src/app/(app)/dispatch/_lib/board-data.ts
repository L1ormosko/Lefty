import { UNASSIGNED_STATUSES } from "@/lib/job-attention";
import type { Actor } from "@/server/core";
import { getDispatchSettings, getEligibilityOverview, listRecommendations, listRecommendationsQuerySchema, type RecommendationView } from "@/server/dispatch";
import { listJobs, listJobsQuerySchema } from "@/server/jobs";
import { listShifts, listShiftsQuerySchema } from "@/server/shifts";
import { localDay } from "../../../_lib/format";
import { loadEmployeeNames, startOf, toJobRows, type JobRow } from "../../../_lib/job-rows";
import { lanesFromJobs, type DayLane } from "../../_components/DayTimeline";

/**
 * The dispatch board's read model (§5.5): unassigned work, today's work per technician, who is on shift, and for the
 * selected job the dispatch engine's latest recommendation (or, in manual mode, who is eligible). All service reads
 * with the viewer's actor; nothing is ranked or filtered here beyond grouping rows by technician.
 */

/** A technician's row on the board's timeline (the shared Home / dispatch lane). */
export type TechnicianLane = DayLane;

export interface SelectedJob {
  job: JobRow;
  mode: string | null;
  /** The newest recommendation still awaiting a decision, if any. */
  recommendation: RecommendationView | null;
  /** Manual mode (or no recommendation): who passes every hard rule now, with names. */
  eligible: Array<{ id: string; name: string }>;
  blockedCount: number;
}

export interface BoardData {
  unassigned: JobRow[];
  lanes: TechnicianLane[];
  names: Map<string, string>;
  selected: SelectedJob | null;
}

async function loadSelected(actor: Actor, job: JobRow, names: Map<string, string>): Promise<SelectedJob> {
  const [settings, recommendations, overview] = await Promise.all([
    getDispatchSettings(actor).catch(() => null),
    listRecommendations(actor, job.id, listRecommendationsQuerySchema.parse({ limit: "5" })).catch(() => null),
    getEligibilityOverview(actor, job.id).catch(() => null),
  ]);
  const pending = recommendations?.data.find((row) => row.status === "PENDING") ?? null;
  return {
    job,
    mode: settings?.mode ?? null,
    recommendation: pending,
    eligible: (overview?.eligibleEmployeeIds ?? []).map((id) => ({ id, name: names.get(id) ?? "" })).filter((entry) => entry.name !== ""),
    blockedCount: overview?.blocked.length ?? 0,
  };
}

export async function loadBoard(actor: Actor, timeZone: string, selectedJobId: string | undefined, now: Date = new Date(), locale?: string): Promise<BoardData> {
  const day = localDay(timeZone, now);
  const names = await loadEmployeeNames(actor);
  const [todayPage, unassignedPage, shifts] = await Promise.all([
    listJobs(actor, listJobsQuerySchema.parse({ limit: "200", scheduledFrom: day.start.toISOString(), scheduledTo: day.end.toISOString() })),
    listJobs(actor, listJobsQuerySchema.parse({ limit: "50", unassigned: "true", status: UNASSIGNED_STATUSES.join(",") })),
    listShifts(actor, listShiftsQuerySchema.parse({ status: "ACTIVE", limit: "200" })).catch(() => null),
  ]);
  const [today, unassigned] = await Promise.all([toJobRows(actor, todayPage.data, names), toJobRows(actor, unassignedPage.data, names)]);
  const onShift = new Set((shifts?.data ?? []).map((shift) => String(shift.employeeId)));

  // A lane per technician with work today or an open shift, sorted by name; jobs in time order.
  const lanes = lanesFromJobs(today, names, onShift, locale);

  const sortedUnassigned = unassigned.sort((a, b) => (startOf(a)?.getTime() ?? Infinity) - (startOf(b)?.getTime() ?? Infinity));
  const selectedRow = selectedJobId ? (sortedUnassigned.find((job) => job.id === selectedJobId) ?? today.find((job) => job.id === selectedJobId)) : sortedUnassigned[0];
  return {
    unassigned: sortedUnassigned,
    lanes,
    names,
    selected: selectedRow ? await loadSelected(actor, selectedRow, names) : null,
  };
}
