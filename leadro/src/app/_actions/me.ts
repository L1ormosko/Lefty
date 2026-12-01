"use server";

import { raiseDataChallenge, raiseDataChallengeSchema } from "@/server/data-challenges";
import type { FormState } from "../_lib/form-state";
import { formValues, parseWith, runAdminAction } from "../(app)/admin/_lib/admin-action";

/**
 * Self-service (spec 5.11): the employee challenges one of THEIR OWN records (a metric value, a training record, a coaching
 * note shared with them, a qualification). The data-challenges service checks the record is the caller's.
 */
export async function raiseChallengeAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: ["/me", "/tech/me"],
    run: async ({ actor, ctx, t }, data) => {
      const { targetType, targetId, statement } = formValues(data);
      await raiseDataChallenge(actor, ctx, parseWith(raiseDataChallengeSchema, { targetType, targetId, statement }));
      return t("ME.CHALLENGE_SENT");
    },
  });
}
