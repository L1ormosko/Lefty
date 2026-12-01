"use server";

import { assignDataChallengeReviewer, assignDataChallengeSchema, rejectDataChallenge, rejectDataChallengeSchema, upholdDataChallenge, upholdDataChallengeSchema } from "@/server/data-challenges";
import { assignTraining, assignTrainingSchema, createCourse, createCourseSchema } from "@/server/training";
import type { FormState } from "../../_lib/form-state";
import { formValues, parseWith, runAdminAction } from "../admin/_lib/admin-action";

/**
 * Team actions (spec 5.8): each parses with the API's own schema and calls ONE service with the viewer's actor (who may assign
 * training, manage the catalog or decide a challenge, over which employees, is the service's decision).
 */

const REVALIDATE = ["/team"];

/** Assigns a course to an employee (optional due date and note). */
export async function assignTrainingAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { employeeId, courseId, dueDate, note } = formValues(data);
      await assignTraining(actor, ctx, parseWith(assignTrainingSchema, { employeeId, courseId, dueDate, note }));
      return t("PEOPLE.TRAINING_ASSIGNED");
    },
  });
}

/** Adds a course to the catalog (HR). Validity in days; empty = the completion does not expire. */
export async function createCourseAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { code, name, category, description, validityDays } = formValues(data);
      await createCourse(actor, ctx, parseWith(createCourseSchema, { code, name, category, description, validityDays: validityDays ? Number(validityDays) : undefined }));
      return t("PEOPLE.COURSE_CREATED");
    },
  });
}

/** Takes a challenge for review (the reviewer is the viewer). */
export async function takeChallengeAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { challengeId } = formValues(data);
      await assignDataChallengeReviewer(actor, ctx, challengeId ?? "", parseWith(assignDataChallengeSchema, { reviewerUserId: actor.userId }));
      return t("PEOPLE.CHALLENGE_TAKEN");
    },
  });
}

/** Upholds a challenge with a note shown next to the data (the record itself is corrected in its own module). */
export async function upholdChallengeAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { challengeId, resolution } = formValues(data);
      await upholdDataChallenge(actor, ctx, challengeId ?? "", parseWith(upholdDataChallengeSchema, { resolutionKind: "ANNOTATED", resolution }));
      return t("PEOPLE.CHALLENGE_UPHELD");
    },
  });
}

/** Rejects a challenge with the reason the employee will read. */
export async function rejectChallengeAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { challengeId, reason } = formValues(data);
      await rejectDataChallenge(actor, ctx, challengeId ?? "", parseWith(rejectDataChallengeSchema, { reason }));
      return t("PEOPLE.CHALLENGE_REJECTED");
    },
  });
}
