import { expireDueApprovalRequests } from "@/server/approvals";
import { registerJobHandler, registerOutboxJobHandlers, type JobHandlerDefinition } from "@/server/background-jobs";
import { generateTrainingRecommendationsForTenant } from "@/server/development";
import { sweepFollowUps } from "@/server/follow-ups";
import { purgeExpiredCoordinates } from "@/server/location";
import { registerNotificationTargets } from "@/server/notification-targets";
import { deliverPending } from "@/server/notifications";
import { sweepQualificationExpiry } from "@/server/qualifications";
import { sweepTraining } from "@/server/training";

/**
 * The ONE place that tells the background worker what each job type means (Phase 7 Task 2), like
 * `notification-targets.ts` does for notification targets. Every handler here is a thin call into the owning module's
 * existing system entry point for ONE tenant (the scheduler fans a default schedule out into one job per tenant), so the
 * module keeps its rules and its idempotency; this file only wires them. Domain event subscribers
 * (`registerDomainEventSubscriber`) are registered here too (automation, integrations: later Phase 7 tasks).
 *
 * Job types must match `DEFAULT_SCHEDULES` (background-jobs/schedules.ts); a test checks every default has a handler.
 * Each call is idempotent (the registries live on `globalThis`).
 */

/** A per-tenant sweep: the module function opens `withTenant(job.tenantId)` itself. */
const tenantSweep = (run: (tenantId: string, now: Date) => Promise<unknown>): JobHandlerDefinition => ({
  scope: "tenant",
  run: async (job) => {
    await run(job.tenantId, job.startedAt);
  },
});

// Module-level constants so a repeated registration passes the same definition (idempotent).
const HANDLERS: ReadonlyArray<[string, JobHandlerDefinition]> = [
  ["notifications.deliver_pending", tenantSweep((tenantId, now) => deliverPending(tenantId, { now }))],
  ["follow_ups.due_sweep", tenantSweep(sweepFollowUps)],
  ["approvals.expiry_sweep", tenantSweep(expireDueApprovalRequests)],
  ["training.sweep", tenantSweep(sweepTraining)],
  ["qualifications.expiry_sweep", tenantSweep(sweepQualificationExpiry)],
  ["development.training_recommendations", tenantSweep((tenantId, now) => generateTrainingRecommendationsForTenant(tenantId, { now }))],
  ["location.retention_purge", tenantSweep(purgeExpiredCoordinates)],
];

export function registerJobHandlers(): void {
  // The sweeps raise notifications whose targets must be resolvable in the worker process too.
  registerNotificationTargets();
  registerOutboxJobHandlers();
  for (const [type, definition] of HANDLERS) registerJobHandler(type, definition);
}

registerJobHandlers();
