import { authenticateRequest } from "@/server/auth";
import { requireTenantLevelPermission } from "@/server/authz";
import { jobIdParams, reasonSchema, retryDeadJob } from "@/server/background-jobs";
import { actorOf, defineRoute, ok } from "@/server/core";

/** POST /api/v1/background-jobs/{id}/retry: `{ reason }`; a DEAD job goes back to the queue (QUEUED, due now, attempts reset); 409 for any other status. Audited. Permission: `background_jobs.manage` (tenant-level). */
export const POST = defineRoute({
  schemas: { params: jobIdParams, body: reasonSchema },
  authenticate: authenticateRequest,
  authorize: requireTenantLevelPermission("background_jobs.manage"),
  handler: async ({ ctx, input }) => ok(await retryDeadJob(actorOf(ctx), ctx, input.params.id, input.body)),
});
