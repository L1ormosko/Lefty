"use server";

import { ValidationError } from "@/server/core";
import { decideApprovalRequest, decideApprovalSchema } from "@/server/approvals";
import {
  assignFlagSchema,
  assignReviewFlag,
  requestAdjustment,
  requestAdjustmentSchema,
  requestRefund,
  requestRefundSchema,
  resolveFlagSchema,
  resolveReviewFlag,
} from "@/server/finance-adjustments";
import { recordManualPayment, recordPaymentSchema } from "@/server/payments";
import {
  assignExceptionSchema,
  assignReconciliationException,
  resolveExceptionSchema,
  resolveReconciliationException,
  startReconciliationRun,
  startRunSchema,
} from "@/server/reconciliation";
import { startOfLocalDay, endOfLocalDay } from "@/lib/zoned-time";
import type { FormState } from "../../_lib/form-state";
import { majorToMinor } from "../../_lib/money-input";
import { formValues, parseWith, runAdminAction } from "../admin/_lib/admin-action";
import { financeErrorMessage, jobIdOfNumber } from "./_lib/finance-data";

/**
 * Finance workspace actions (spec 5.7). Each one: re-authenticate, parse with the finance API's own Zod schema, call ONE
 * finance service with the viewer's actor (permission, scope, approval policy, separation of duties and the ledger are the
 * service's), translate a refusal. A typed job number is looked up through the jobs search first; a typed amount is turned
 * into minor units (text handling only). The form's `requestKey` (rendered once per form) is the service's idempotency key, so
 * a double submit records one payment / one request.
 */

const REVALIDATE = ["/finance", "/"];
const common = { revalidate: REVALIDATE, errorMessage: financeErrorMessage };

function amountOf(values: Record<string, string | undefined>, currency: string): string {
  const minor = majorToMinor(values.amount, currency);
  if (minor === null) throw new ValidationError({ message: "Enter an amount.", field: "amountMinor" });
  return minor;
}

/** Records a payment received by hand (cash, check, card terminal, bank transfer) on a job. */
export async function recordPaymentAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    ...common,
    run: async ({ actor, ctx, t }, data) => {
      const values = formValues(data);
      const jobId = values.jobId ?? (await jobIdOfNumber(actor, values.jobNumber));
      const input = parseWith(recordPaymentSchema, { jobId, method: values.method, amountMinor: amountOf(values, values.currency ?? "USD"), reference: values.reference, status: values.status ?? "RECEIVED" });
      await recordManualPayment(actor, ctx, input, values.requestKey ?? null);
      return t("FINANCE_UI.PAYMENT_RECORDED");
    },
  });
}

/** Approves or rejects one request of the viewer's queue (a rejection needs a comment; the service applies the policy). */
export async function decideApprovalAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    ...common,
    run: async ({ actor, ctx, t }, data) => {
      const { requestId, decision, comment } = formValues(data);
      await decideApprovalRequest(actor, ctx, requestId ?? "", parseWith(decideApprovalSchema, { decision, comment }));
      return t(decision === "REJECT" ? "FINANCE_UI.REJECTED_OK" : "FINANCE_UI.APPROVED_OK");
    },
  });
}

/** Requests a refund of a received payment (an approval request opens when a policy applies). */
export async function requestRefundAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    ...common,
    run: async ({ actor, ctx, t }, data) => {
      const values = formValues(data);
      const result = await requestRefund(actor, ctx, parseWith(requestRefundSchema, { paymentId: values.paymentId, amountMinor: amountOf(values, values.currency ?? "USD"), reason: values.reason }), values.requestKey ?? null);
      return t(result.approvalRequired ? "FINANCE_UI.REFUND_WAITING" : "FINANCE_UI.REFUND_APPROVED");
    },
  });
}

/** Requests a credit or a debit on a job with a reason (posted at once without a policy, else waits for approval). */
export async function requestAdjustmentAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    ...common,
    run: async ({ actor, ctx, t }, data) => {
      const values = formValues(data);
      const jobId = values.jobId ?? (await jobIdOfNumber(actor, values.jobNumber));
      const amount = amountOf(values, values.currency ?? "USD");
      const signed = values.direction === "CREDIT" ? `-${amount}` : amount;
      const result = await requestAdjustment(actor, ctx, parseWith(requestAdjustmentSchema, { jobId, amountMinor: signed, reasonCode: values.reasonCode, reason: values.reason }), values.requestKey ?? null);
      return t(result.approvalRequired ? "FINANCE_UI.ADJUSTMENT_WAITING" : "FINANCE_UI.ADJUSTMENT_POSTED");
    },
  });
}

/** Starts a reconciliation run over a period of one currency (dates in the viewer's zone, the end date included). */
export async function startRunAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    ...common,
    run: async ({ actor, ctx, t, timeZone }, data) => {
      const { from, to, currency } = formValues(data);
      if (!from || !to) throw new ValidationError({ message: "Choose the period.", field: "periodStart" });
      const input = parseWith(startRunSchema, {
        currency,
        periodStart: new Date(startOfLocalDay(from, timeZone)).toISOString(),
        periodEnd: new Date(endOfLocalDay(to, timeZone)).toISOString(),
      });
      await startReconciliationRun(actor, ctx, input);
      return t("FINANCE_UI.RUN_DONE");
    },
  });
}

/** Gives a reconciliation exception to a person (the viewer by default). */
export async function assignExceptionAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    ...common,
    run: async ({ actor, ctx, t }, data) => {
      const { exceptionId, assignedToId, note } = formValues(data);
      await assignReconciliationException(actor, ctx, exceptionId ?? "", parseWith(assignExceptionSchema, { assignedToId: assignedToId ?? actor.userId, note }));
      return t("FINANCE_UI.ASSIGNED_OK");
    },
  });
}

/** Resolves a reconciliation exception with the reason (kept on the exception and its audit trail). */
export async function resolveExceptionAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    ...common,
    run: async ({ actor, ctx, t }, data) => {
      const { exceptionId, reason } = formValues(data);
      await resolveReconciliationException(actor, ctx, exceptionId ?? "", parseWith(resolveExceptionSchema, { reason }));
      return t("FINANCE_UI.RESOLVED_OK");
    },
  });
}

/** Takes a finance review flag (assigns it to the viewer or the chosen person). */
export async function assignFlagAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    ...common,
    run: async ({ actor, ctx, t }, data) => {
      const { flagId, assigneeUserId } = formValues(data);
      await assignReviewFlag(actor, ctx, flagId ?? "", parseWith(assignFlagSchema, { assigneeUserId: assigneeUserId ?? actor.userId }));
      return t("FINANCE_UI.ASSIGNED_OK");
    },
  });
}

/** Resolves a finance review flag with the reason. */
export async function resolveFlagAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    ...common,
    run: async ({ actor, ctx, t }, data) => {
      const { flagId, resolutionReason } = formValues(data);
      await resolveReviewFlag(actor, ctx, flagId ?? "", parseWith(resolveFlagSchema, { resolutionReason }));
      return t("FINANCE_UI.RESOLVED_OK");
    },
  });
}
