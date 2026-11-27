import { authenticateRequest } from "@/server/auth";
import { requireTenantLevelPermission } from "@/server/authz";
import { listSchedules } from "@/server/background-jobs";
import { actorOf, defineRoute, ok } from "@/server/core";

/** GET /api/v1/background-jobs/schedules: the periodic jobs that run per tenant (key, job type, cron, enabled for this tenant, DEFAULT or TENANT, latest job). Permission: `background_jobs.view` (tenant-level). */
export const GET = defineRoute({
  authenticate: authenticateRequest,
  authorize: requireTenantLevelPermission("background_jobs.view"),
  handler: async ({ ctx }) => ok(await listSchedules(actorOf(ctx))),
});
