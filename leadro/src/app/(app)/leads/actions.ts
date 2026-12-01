"use server";

import type { MessageKey } from "@/lib/i18n";
import {
  assignLead,
  assignLeadSchema,
  changeLeadStatus,
  changeLeadStatusSchema,
  closeInteraction,
  closeInteractionSchema,
  convertLead,
  convertLeadSchema,
  createInteraction,
  createInteractionSchema,
  resolveLeadDuplicateFlag,
  resolveLeadDuplicateSchema,
} from "@/server/leads";
import type { FormState } from "../../_lib/form-state";
import { optionalLocalInstant } from "../_lib/form-time";
import { formValues, parseWith, runAdminAction } from "../admin/_lib/admin-action";

/**
 * Actions of the lead drawer. Each is: re-authenticate, parse with the leads API's own Zod schema, call ONE leads service
 * with the viewer's actor (permission, scope, the status machine, the §25.1 conflict rules and the audit trail are
 * decided there), translate a refusal. `runAdminAction` is the shared plumbing.
 */

const REVALIDATE = ["/leads", "/follow-ups", "/customers"];
const required = (value: string | undefined): string => value ?? "";
const checked = (value: string | undefined): boolean => value === "on" || value === "true";

/** Texts for the refusals people can act on in these dialogs. */
const LEAD_FIELD_ERRORS: Record<string, MessageKey> = {
  confirmOpenContactAttempt: "LEADS.ERROR_OPEN_ATTEMPT",
  confirmOutsideServiceArea: "LEADS.ERROR_OUTSIDE_AREA",
  employeeId: "LEADS.ERROR_EMPLOYEE",
  customerId: "LEADS.ERROR_NO_CUSTOMER",
  serviceAddressId: "LEADS.ERROR_NO_ADDRESS",
  jobTypeId: "LEADS.ERROR_NO_JOB_TYPE",
  appointmentWindowEnd: "LEADS.ERROR_WINDOW",
  followUpAt: "LEADS.ERROR_FOLLOW_UP",
  occurredAt: "LEADS.ERROR_FOLLOW_UP",
  duplicateOfLeadId: "LEADS.ERROR_DUPLICATE_OF",
};

/** Records a contact attempt (open while no outcome is chosen, §25.1) and, optionally, the next follow-up. */
export async function logContactAttemptAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    fieldErrors: LEAD_FIELD_ERRORS,
    run: async ({ actor, ctx, t }, data) => {
      const { leadId, channel, outcome, body, followUpDate, followUpTime, zone } = formValues(data);
      const followUpAt = optionalLocalInstant(followUpDate, followUpTime, zone ?? "UTC", "followUpAt");
      const input = parseWith(createInteractionSchema, { kind: "CONTACT_ATTEMPT", direction: "OUTBOUND", channel, outcome, body, followUpAt });
      await createInteraction(actor, ctx, required(leadId), input);
      return t(outcome ? "LEADS.ATTEMPT_LOGGED" : "LEADS.ATTEMPT_STARTED");
    },
  });
}

/** Finishes an open contact attempt with its outcome. */
export async function finishContactAttemptAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    fieldErrors: LEAD_FIELD_ERRORS,
    run: async ({ actor, ctx, t }, data) => {
      const { leadId, interactionId, outcome, body, followUpDate, followUpTime, zone } = formValues(data);
      const followUpAt = optionalLocalInstant(followUpDate, followUpTime, zone ?? "UTC", "followUpAt");
      await closeInteraction(actor, ctx, required(leadId), required(interactionId), parseWith(closeInteractionSchema, { outcome, body, followUpAt }));
      return t("LEADS.ATTEMPT_LOGGED");
    },
  });
}

/** Gives the lead an owner (first assignment or reassignment), with the §25.1 confirmations when the person gives them. */
export async function assignLeadAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    fieldErrors: LEAD_FIELD_ERRORS,
    run: async ({ actor, ctx, t }, data) => {
      const { leadId, employeeId, reason, confirmOpenContactAttempt, confirmOutsideServiceArea } = formValues(data);
      const input = parseWith(assignLeadSchema, {
        employeeId,
        reason,
        confirmOpenContactAttempt: checked(confirmOpenContactAttempt),
        confirmOutsideServiceArea: checked(confirmOutsideServiceArea),
      });
      await assignLead(actor, ctx, required(leadId), input);
      return t("LEADS.ASSIGNED_OK");
    },
  });
}

/** Moves the lead through the status machine (the service refuses moves that do not exist or need their own action). */
export async function changeLeadStatusAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    fieldErrors: LEAD_FIELD_ERRORS,
    run: async ({ actor, ctx, t }, data) => {
      const { leadId, status, reason, duplicateOfLeadId } = formValues(data);
      await changeLeadStatus(actor, ctx, required(leadId), parseWith(changeLeadStatusSchema, { status, reason, duplicateOfLeadId: status === "DUPLICATE" ? duplicateOfLeadId : undefined }));
      return t("LEADS.STATUS_CHANGED_OK");
    },
  });
}

/** Converts the lead into a job at one of the customer's service addresses (the existing conversion service, §6.3). */
export async function convertLeadAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: [...REVALIDATE, "/jobs", "/dispatch", "/"],
    fieldErrors: LEAD_FIELD_ERRORS,
    run: async ({ actor, ctx, t }, data) => {
      const { leadId, target, description, priority, date, from, to, zone } = formValues(data);
      const [customerId, serviceAddressId] = (target ?? "").split("|");
      const timeZone = zone ?? "UTC";
      const start = optionalLocalInstant(date, from, timeZone, "appointmentWindowEnd");
      const end = date || to ? optionalLocalInstant(date, to, timeZone, "appointmentWindowEnd") : undefined;
      const input = parseWith(convertLeadSchema, {
        customerId: customerId || undefined,
        serviceAddressId: serviceAddressId || undefined,
        description,
        priority,
        appointmentWindowStart: start,
        appointmentWindowEnd: end,
      });
      const result = await convertLead(actor, ctx, required(leadId), input);
      return t("LEADS.CONVERTED_OK", { number: String(result.job.number) });
    },
  });
}

/** Records the person's decision on a possible duplicate (nothing is merged; §6.4). */
export async function resolveLeadDuplicateAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    fieldErrors: LEAD_FIELD_ERRORS,
    run: async ({ actor, ctx, t }, data) => {
      const { flagId, resolution, note } = formValues(data);
      await resolveLeadDuplicateFlag(actor, ctx, required(flagId), parseWith(resolveLeadDuplicateSchema, { resolution, note }));
      return t("LEADS.DUPLICATE_DECIDED");
    },
  });
}
