import { authenticateRequest } from "@/server/auth";
import { requireTenantLevelPermission } from "@/server/authz";
import { listJobs, listJobsQuerySchema } from "@/server/background-jobs";
import { actorOf, defineRoute, respond } from "@/server/core";

/** GET /api/v1/background-jobs: the tenant's background jobs, newest first; filters `status`, `type`, `scheduleKey`, `createdFrom`, `createdTo`. System jobs are never listed. Permission: `background_jobs.view` (tenant-level). */
export const GET = defineRoute({
  schemas: { query: listJobsQuerySchema },
  authenticate: authenticateRequest,
  authorize: requireTenantLevelPermission("background_jobs.view"),
  handler: async ({ ctx, input }) => respond(200, await listJobs(actorOf(ctx), input.query)),
});
