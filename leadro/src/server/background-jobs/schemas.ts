import { z } from "zod";
import { pageQuerySchema } from "@/server/core";

const STATUSES = ["QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "DEAD"] as const;
const dottedKey = z.string().regex(/^[a-z][a-z0-9_]{0,62}(\.[a-z][a-z0-9_]{0,62}){1,3}$/, "Must be a dotted key such as follow_ups.due_sweep.");

/** `GET /background-jobs` filters. Newest first. */
export const listJobsQuerySchema = pageQuerySchema
  .extend({
    status: z.enum(STATUSES).optional(),
    type: dottedKey.optional(),
    scheduleKey: z.string().regex(/^[a-z][a-z0-9_.]{0,200}$/).optional(),
    createdFrom: z.string().datetime().optional(),
    createdTo: z.string().datetime().optional(),
  })
  .strict();
export type ListJobsQuery = z.infer<typeof listJobsQuerySchema>;

export const jobIdParams = z.object({ id: z.string().min(1).max(64) }).strict();
export const scheduleKeyParams = z.object({ key: z.string().regex(/^[a-z][a-z0-9_.]{0,200}$/) }).strict();

/** A short reason is required for every manual intervention (audit, spec 21). */
export const reasonSchema = z.object({ reason: z.string().trim().min(3).max(500) }).strict();
export type ReasonInput = z.infer<typeof reasonSchema>;
