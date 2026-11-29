import { ASSIGNABLE_STATUSES, JOB_TRANSITIONS, RESCHEDULABLE_STATUSES, type JobStatusValue } from "@/lib/job-lifecycle";
import { can } from "@/server/authz";
import type { Actor } from "@/server/core";
import { getEligibilityOverview } from "@/server/dispatch";
import { getJob, listJobStatusHistory } from "@/server/jobs";
import { loadPeopleNames, toJobRows, type JobRow } from "../../_lib/job-rows";
import { loadForPage } from "../admin/_lib/page-guard";

/**
 * What the job drawer shows: the job (as the viewer may see it), its status trail, and which office actions to OFFER.
 * Offering is a convenience read from the viewer's capabilities and the lifecycle machine's own edge list; every action
 * is decided again by the jobs service when it runs.
 */

/** Steps the technician reports from the field app (and assignment, which has its own action): not offered as a manual status change. */
const FIELD_OR_ASSIGNMENT_TARGETS: readonly JobStatusValue[] = ["ASSIGNED", "PENDING_ASSIGNMENT", "SCHEDULED", "EN_ROUTE", "ARRIVED", "IN_PROGRESS", "COMPLETED"];

export interface StatusTrailEntry {
  id: string;
  from: string | null;
  to: string;
  /** Null = the system did it; undefined name = a person the viewer may not see. */
  actorName: string | null;
  bySystem: boolean;
  reason: string | null;
  at: Date;
}

export interface JobDetail {
  job: JobRow;
  trail: StatusTrailEntry[];
  mayAssign: boolean;
  mayReschedule: boolean;
  /** Status changes the lifecycle machine allows from here (minus field steps). Empty when the viewer may not edit. */
  nextStatuses: JobStatusValue[];
  /** Eligible technicians for the assign dialog, with names, when the viewer may see the eligibility overview. */
  eligible: Array<{ id: string; name: string }>;
  employeeNames: Map<string, string>;
}

/** Null when the job does not exist or is outside the viewer's scope (the page then shows nothing; the service decided). */
export async function loadJobDetail(actor: Actor, jobId: string): Promise<JobDetail | null> {
  const loaded = await loadForPage(() => getJob(actor, jobId)).catch(() => ({ denied: true as const }));
  if (loaded.denied) return null;
  const people = await loadPeopleNames(actor);
  const employeeNames = people.byEmployee;
  const [job] = await toJobRows(actor, [loaded.data], employeeNames);
  const [history, assign, edit] = await Promise.all([
    listJobStatusHistory(actor, jobId, { limit: 30 }).catch(() => null),
    can(actor, "jobs.assign"),
    can(actor, "jobs.edit"),
  ]);
  const assignable = job.status !== null && ASSIGNABLE_STATUSES.includes(job.status);
  let eligible: JobDetail["eligible"] = [];
  if (assign.allowed && assignable) {
    const overview = await getEligibilityOverview(actor, jobId).catch(() => null);
    eligible = (overview?.eligibleEmployeeIds ?? []).map((id) => ({ id, name: employeeNames.get(id) ?? "" })).filter((entry) => entry.name !== "");
  }
  const nextStatuses = edit.allowed && job.status ? JOB_TRANSITIONS.filter((rule) => rule.from === job.status && !FIELD_OR_ASSIGNMENT_TARGETS.includes(rule.to)).map((rule) => rule.to) : [];
  return {
    job,
    employeeNames,
    trail: (history?.data ?? []).map((row) => ({
      id: String(row.id),
      from: (row.fromStatus as string | null) ?? null,
      to: String(row.toStatus),
      actorName: row.actorUserId ? (people.byUser.get(String(row.actorUserId)) ?? null) : null,
      bySystem: row.actorType === "SYSTEM" || !row.actorUserId,
      reason: (row.reason as string | null) ?? null,
      at: new Date(row.occurredAt as string | Date),
    })),
    mayAssign: assign.allowed && assignable,
    mayReschedule: edit.allowed && job.status !== null && RESCHEDULABLE_STATUSES.includes(job.status) && job.assigneeIds.length > 0,
    nextStatuses: [...new Set(nextStatuses)],
    eligible,
  };
}
