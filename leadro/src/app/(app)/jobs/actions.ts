"use server";

import { firstInstantAtOrAfterWall, wallMsOf } from "@/lib/zoned-time";
import { ValidationError } from "@/server/core";
import { assignJob, assignJobSchema, rescheduleJob, rescheduleJobSchema, transitionJob, transitionJobSchema } from "@/server/jobs";
import type { FormState } from "../../_lib/form-state";
import { formValues, parseWith, runAdminAction } from "../admin/_lib/admin-action";

/**
 * Office actions on one job (jobs list drawer and dispatch board). Each is: re-authenticate, parse with the jobs API's
 * own Zod schema, call ONE jobs service function with the viewer's actor (permission, scope, eligibility, the status
 * machine and the audit trail are decided there), translate a refusal. `runAdminAction` is the shared plumbing.
 */

const REVALIDATE = ["/jobs", "/dispatch", "/"];
const required = (value: string | undefined): string => value ?? "";

/** Gives the job to one technician (assign or reassign). `expectedAssignmentId` stops overwriting a colleague's change. */
export async function assignJobAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { jobId, employeeId, reason, expectedAssignmentId } = formValues(data);
      const input = parseWith(assignJobSchema, { employeeId, reason, expectedAssignmentId: expectedAssignmentId === "none" ? null : expectedAssignmentId });
      await assignJob(actor, ctx, required(jobId), input);
      return t("JOBS.ASSIGNED_OK");
    },
  });
}

/** "2026-11-30" + "09:30" in `zone` -> the instant (DST-safe, the shared zoned-time rules). */
function localInstant(date: string | undefined, time: string | undefined, zone: string, field: string): Date {
  const match = /^(\d{2}):(\d{2})$/.exec(time ?? "");
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !match) throw new ValidationError({ message: "Enter a date and a time.", field });
  return new Date(firstInstantAtOrAfterWall(wallMsOf(date, Number(match[1]) * 60 + Number(match[2])), zone));
}

/** Sets the dispatcher's slot (date, from, to) in the job's time zone; an ASSIGNED job becomes SCHEDULED (service rule). */
export async function rescheduleJobAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { jobId, date, from, to, zone, reason } = formValues(data);
      const timeZone = zone ?? "UTC";
      const start = localInstant(date, from, timeZone, "scheduledSlot");
      const end = localInstant(date, to, timeZone, "scheduledSlot");
      const input = parseWith(rescheduleJobSchema, { scheduledSlot: { start: start.toISOString(), end: end.toISOString() }, reason });
      await rescheduleJob(actor, ctx, required(jobId), input);
      return t("JOBS.RESCHEDULED_OK");
    },
  });
}

/** Moves the job to another status through the lifecycle machine (the service refuses edges that do not exist). */
export async function changeJobStatusAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { jobId, toStatus, reason } = formValues(data);
      await transitionJob(actor, ctx, required(jobId), parseWith(transitionJobSchema, { toStatus, reason }));
      return t("JOBS.STATUS_CHANGED_OK");
    },
  });
}
