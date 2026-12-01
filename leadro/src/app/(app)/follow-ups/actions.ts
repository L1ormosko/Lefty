"use server";

import { completeFollowUp, completeFollowUpSchema, updateFollowUp, updateFollowUpSchema } from "@/server/follow-ups";
import type { FormState } from "../../_lib/form-state";
import { optionalLocalInstant } from "../_lib/form-time";
import { formValues, parseWith, runAdminAction } from "../admin/_lib/admin-action";

/** Follow-up task actions: each ONE follow-ups service call (access to the task AND its target, the status machine, audit). */

const REVALIDATE = ["/follow-ups", "/customers", "/leads", "/recovery"];
const required = (value: string | undefined): string => value ?? "";

export async function completeFollowUpAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { followUpId, note } = formValues(data);
      await completeFollowUp(actor, ctx, required(followUpId), parseWith(completeFollowUpSchema, { note }));
      return t("FOLLOW_UPS.DONE_OK");
    },
  });
}

export async function rescheduleFollowUpAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    fieldErrors: { dueAt: "LEADS.ERROR_FOLLOW_UP" },
    run: async ({ actor, ctx, t }, data) => {
      const { followUpId, date, time, zone } = formValues(data);
      const dueAt = optionalLocalInstant(date, time, zone ?? "UTC", "dueAt");
      await updateFollowUp(actor, ctx, required(followUpId), parseWith(updateFollowUpSchema, { dueAt }));
      return t("FOLLOW_UPS.RESCHEDULED_OK");
    },
  });
}
