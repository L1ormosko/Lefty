"use server";

import type { MessageKey } from "@/lib/i18n";
import { ValidationError } from "@/server/core";
import { assignCase, assignCaseSchema, changeCaseStatus, changeCaseStatusSchema, recordAttempt, recordAttemptSchema, recoverCase, recoverCaseSchema } from "@/server/recovery";
import type { FormState } from "../../_lib/form-state";
import { formValues, parseWith, runAdminAction } from "../admin/_lib/admin-action";

/**
 * Actions of the recovery case drawer, each ONE recovery service call with the viewer's actor (`recovery.edit` /
 * `recovery.assign` over the case, the §9.5 status machine, the audit trail). No discount is ever offered or suggested
 * here (§9.6): the attempt form has no amount field at all.
 */

const REVALIDATE = ["/recovery", "/", "/follow-ups"];
const required = (value: string | undefined): string => value ?? "";

const RECOVERY_FIELD_ERRORS: Record<string, MessageKey> = {
  assigneeId: "RECOVERY_UI.ERROR_ASSIGNEE",
  reason: "RECOVERY_UI.ERROR_REASON",
  recoveredAmountMinor: "RECOVERY_UI.ERROR_AMOUNT",
  collectedAmountMinor: "RECOVERY_UI.ERROR_COLLECTED",
};

export async function logRecoveryAttemptAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    fieldErrors: RECOVERY_FIELD_ERRORS,
    run: async ({ actor, ctx, t }, data) => {
      const { caseId, channel, outcome, notes } = formValues(data);
      await recordAttempt(actor, ctx, required(caseId), parseWith(recordAttemptSchema, { channel, outcome, notes }));
      return t("LEADS.ATTEMPT_LOGGED");
    },
  });
}

export async function assignCaseAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    fieldErrors: RECOVERY_FIELD_ERRORS,
    run: async ({ actor, ctx, t }, data) => {
      const { caseId, assigneeId } = formValues(data);
      await assignCase(actor, ctx, required(caseId), parseWith(assignCaseSchema, { assigneeId: assigneeId === "none" ? null : assigneeId }));
      return t("LEADS.ASSIGNED_OK");
    },
  });
}

export async function changeCaseStatusAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    fieldErrors: RECOVERY_FIELD_ERRORS,
    run: async ({ actor, ctx, t }, data) => {
      const { caseId, status, reason } = formValues(data);
      await changeCaseStatus(actor, ctx, required(caseId), parseWith(changeCaseStatusSchema, { status, reason }));
      return t("LEADS.STATUS_CHANGED_OK");
    },
  });
}

/** "1,250.50" (a two-decimal currency, as the cases are) -> minor units as text, parsed by the service schema (§11.8: never floats). */
function minorOf(text: string | undefined, field: string): string | undefined {
  if (!text) return undefined;
  const match = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(text.replace(/[\s,$]/g, ""));
  if (!match) throw new ValidationError({ message: "Enter an amount.", field });
  return String(BigInt(match[1]) * 100n + BigInt((match[2] ?? "0").padEnd(2, "0")));
}

/** Confirms the recovery with the amount the customer actually agreed to (a fact, never the estimate). */
export async function recoverCaseAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    fieldErrors: RECOVERY_FIELD_ERRORS,
    run: async ({ actor, ctx, t }, data) => {
      const { caseId, amount, collected, note } = formValues(data);
      const input = parseWith(recoverCaseSchema, { recoveredAmountMinor: minorOf(amount, "recoveredAmountMinor"), collectedAmountMinor: minorOf(collected, "collectedAmountMinor"), note });
      await recoverCase(actor, ctx, required(caseId), input);
      return t("RECOVERY_UI.RECOVERED_OK");
    },
  });
}
