"use server";

import {
  approveRecommendation,
  approveRecommendationSchema,
  generateRecommendation,
  modifyRecommendation,
  modifyRecommendationSchema,
} from "@/server/dispatch";
import type { FormState } from "../../_lib/form-state";
import { formValues, parseWith, runAdminAction } from "../admin/_lib/admin-action";

/**
 * Dispatch board actions. Generating a recommendation stores the engine's ranking (it never assigns); approving the top
 * candidate or choosing another one is the dispatcher's decision, made by the dispatch service (eligibility, audit,
 * the assignment itself). Thin wrappers, like every other page action.
 */

const REVALIDATE = ["/dispatch", "/jobs", "/"];

export async function generateRecommendationAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      await generateRecommendation(actor, ctx, formValues(data).jobId ?? "");
      return t("DISPATCH_BOARD.RECOMMENDED_OK");
    },
  });
}

/** Approves the recommendation's top candidate (assignment method RECOMMENDATION_APPROVED). */
export async function approveRecommendationAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { recommendationId, reason } = formValues(data);
      await approveRecommendation(actor, ctx, recommendationId ?? "", parseWith(approveRecommendationSchema, { reason }));
      return t("JOBS.ASSIGNED_OK");
    },
  });
}

/** Chooses another candidate than the top one; the reason is required so the decision stays explainable. */
export async function chooseOtherCandidateAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { recommendationId, employeeId, reason } = formValues(data);
      await modifyRecommendation(actor, ctx, recommendationId ?? "", parseWith(modifyRecommendationSchema, { employeeId, reason }));
      return t("JOBS.ASSIGNED_OK");
    },
  });
}
