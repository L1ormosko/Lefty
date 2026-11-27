import { authenticateRequest } from "@/server/auth";
import { requireTenantLevelPermission } from "@/server/authz";
import { reasonSchema, scheduleKeyParams, setScheduleEnabled } from "@/server/background-jobs";
import { actorOf, defineRoute, ok } from "@/server/core";

/** POST /api/v1/background-jobs/schedules/{key}/disable: `{ reason }`; the scheduler stops creating this job for this tenant. Audited when it changes. Permission: `background_jobs.manage` (tenant-level). */
export const POST = defineRoute({
  schemas: { params: scheduleKeyParams, body: reasonSchema },
  authenticate: authenticateRequest,
  authorize: requireTenantLevelPermission("background_jobs.manage"),
  handler: async ({ ctx, input }) => ok(await setScheduleEnabled(actorOf(ctx), ctx, input.params.key, false, input.body)),
});
