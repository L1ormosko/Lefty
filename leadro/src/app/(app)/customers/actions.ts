"use server";

import { addNote, createNoteSchema, resolveDuplicateFlag, resolveDuplicateSchema } from "@/server/customers";
import type { FormState } from "../../_lib/form-state";
import { formValues, parseWith, runAdminAction } from "../admin/_lib/admin-action";

/**
 * Actions of the customer page. Each is one customers service call with the viewer's actor (permission, scope, the
 * append-only notes rule and the "flag, never merge" duplicate rule are the service's).
 */

const required = (value: string | undefined): string => value ?? "";

/** Adds a note (notes are append-only: a correction is a new note). */
export async function addCustomerNoteAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: ["/customers"],
    run: async ({ actor, ctx, t }, data) => {
      const { customerId, body } = formValues(data);
      await addNote(actor, ctx, required(customerId), parseWith(createNoteSchema, { body }));
      return t("CUSTOMERS.NOTE_SAVED");
    },
  });
}

/** Records the decision on a possible duplicate pair (nothing is merged, §6.4). */
export async function resolveCustomerDuplicateAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: ["/customers"],
    run: async ({ actor, ctx, t }, data) => {
      const { flagId, resolution, note } = formValues(data);
      await resolveDuplicateFlag(actor, ctx, required(flagId), parseWith(resolveDuplicateSchema, { resolution, note }));
      return t("LEADS.DUPLICATE_DECIDED");
    },
  });
}
