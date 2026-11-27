import { authenticateRequest } from "@/server/auth";
import { requireTenantLevelPermission } from "@/server/authz";
import { reasonSchema, scheduleKeyParams, setScheduleEnabled } from "@/server/background-jobs";
import { actorOf, defineRoute, ok } from "@/server/core";

/** POST /api/v1/background-jobs/schedules/{key}/enable: `{ reason }`; the schedule runs for this tenant again from its next window. Audited when it changes. Permission: `background_jobs.manage` (tenant-level). */
export const POST = defineRoute({
  schemas: { params: scheduleKeyParams, body: reasonSchema },
  authenticate: authenticateRequest,
  authorize: requireTenantLevelPermission("background_jobs.manage"),
  handler: async ({ ctx, input }) => ok(await setScheduleEnabled(actorOf(ctx), ctx, input.params.key, true, input.body)),
});
