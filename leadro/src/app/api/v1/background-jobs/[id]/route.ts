import { authenticateRequest } from "@/server/auth";
import { requireTenantLevelPermission } from "@/server/authz";
import { getJob, jobIdParams } from "@/server/background-jobs";
import { actorOf, defineRoute, ok } from "@/server/core";

/** GET /api/v1/background-jobs/{id}: one job of the tenant with its payload (ids only); 404 for a system job or another tenant's. Permission: `background_jobs.view` (tenant-level). */
export const GET = defineRoute({
  schemas: { params: jobIdParams },
  authenticate: authenticateRequest,
  authorize: requireTenantLevelPermission("background_jobs.view"),
  handler: async ({ ctx, input }) => ok(await getJob(actorOf(ctx), input.params.id)),
});
