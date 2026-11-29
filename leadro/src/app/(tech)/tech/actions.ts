"use server";

import { randomUUID } from "node:crypto";
import { arriveSchema, confirmArrival, startWork, startWorkSchema } from "@/server/arrival";
import { recordFieldNote, recordFieldNoteSchema } from "@/server/field-execution";
import { recordJobOutcome, recordOutcomeSchema } from "@/server/job-outcomes";
import { transitionJob, transitionJobSchema } from "@/server/jobs";
import { endShift, endShiftSchema, startShift, startShiftSchema } from "@/server/shifts";
import type { FormState } from "../../_lib/form-state";
import { formValues, parseWith, runAdminAction } from "../../(app)/admin/_lib/admin-action";

/**
 * The technician's own field steps (§5.10, §8): shift start/end, on the way, arrived, start work, finish the visit,
 * add a note. Each calls the SAME service the mobile API calls, with the technician's actor; the services check that the
 * job is theirs, the step is allowed now, and record the trail. A client event id makes a double tap harmless.
 *
 * Position: the page asks the browser for one; without it the technician's device said why (permission denied, GPS
 * off), which is sent as the location exception the services expect (§17.4) instead of a made-up position.
 */

const REVALIDATE = ["/tech", "/tech/jobs"];

/** `{ position }` or `{ exception }` from the hidden fields the location-aware button filled in. */
function locationOf(values: Record<string, string | undefined>): Record<string, unknown> {
  const latitude = Number(values.latitude);
  const longitude = Number(values.longitude);
  if (values.latitude && values.longitude && Number.isFinite(latitude) && Number.isFinite(longitude)) {
    return { position: { latitude, longitude, accuracyM: Number(values.accuracy ?? 50) || 50, deviceTime: values.deviceTime ?? new Date().toISOString() } };
  }
  return { exception: { code: values.exception ?? "GPS_DISABLED" } };
}

export async function startShiftAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      await startShift(actor, ctx, parseWith(startShiftSchema, { clientEventId: randomUUID(), ...locationOf(formValues(data)) }));
      return t("TECH.SHIFT_STARTED");
    },
  });
}

export async function endShiftAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      await endShift(actor, ctx, undefined, parseWith(endShiftSchema, { clientEventId: randomUUID(), ...locationOf(formValues(data)) }));
      return t("TECH.SHIFT_ENDED");
    },
  });
}

export async function onTheWayAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { jobId } = formValues(data);
      await transitionJob(actor, ctx, jobId ?? "", parseWith(transitionJobSchema, { toStatus: "EN_ROUTE", clientEventId: randomUUID() }));
      return t("TECH.ON_THE_WAY_OK");
    },
  });
}

export async function arrivedAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const values = formValues(data);
      await confirmArrival(actor, ctx, values.jobId ?? "", parseWith(arriveSchema, { trigger: "TECHNICIAN", clientEventId: randomUUID(), ...locationOf(values) }));
      return t("TECH.ARRIVED_OK");
    },
  });
}

export async function startWorkAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      await startWork(actor, ctx, formValues(data).jobId ?? "", parseWith(startWorkSchema, { clientEventId: randomUUID() }));
      return t("TECH.STARTED_OK");
    },
  });
}

/** Reports how the visit ended; the job's status follows the outcome (service rule). */
export async function finishVisitAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { jobId, outcome, lostReasonId, notes } = formValues(data);
      await recordJobOutcome(actor, ctx, jobId ?? "", parseWith(recordOutcomeSchema, { outcome, lostReasonId, notes, clientEventId: randomUUID() }));
      return t("TECH.FINISHED_OK");
    },
  });
}

export async function addNoteAction(_previous: FormState, formData: FormData): Promise<FormState> {
  return runAdminAction(formData, {
    revalidate: REVALIDATE,
    run: async ({ actor, ctx, t }, data) => {
      const { jobId, body } = formValues(data);
      await recordFieldNote(actor, ctx, jobId ?? "", parseWith(recordFieldNoteSchema, { kind: "NOTE", body, clientEventId: randomUUID() }));
      return t("TECH.NOTE_SAVED");
    },
  });
}
