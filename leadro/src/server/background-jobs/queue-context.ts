import { prisma, type TenantTx } from "@/server/db";

/**
 * The queue-worker database context (DECISIONS "Phase 7 Task 1": the `queue_worker` RLS policy). Inside it the
 * transaction sees and writes EVERY row of `BackgroundJob`, `ScheduledJobDefinition` and `DomainEventOutbox`, system rows
 * (no tenant) included, and nothing else beyond what RLS already allows (no tenant is set, so every other tenant-owned
 * table stays invisible).
 *
 * Tenant isolation: this is a privileged path. Only the worker internals of this module use it (claiming, completing,
 * recovering, scheduling, dispatching); it is NOT exported from `index.ts`, and request handlers must never set
 * `app.queue_worker`. A job's handler never runs here: it runs with `withTenant(job.tenantId)` (see `execute.ts`).
 * The setting is transaction-local (`is_local = true`), so it cannot leak to another request on a pooled connection.
 */
export async function withQueueWorker<T>(fn: (tx: TenantTx) => Promise<T>, options: { timeoutMs?: number } = {}): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.queue_worker', 'on', true)`;
      return fn(tx);
    },
    { maxWait: 10_000, timeout: options.timeoutMs ?? 30_000 },
  );
}
