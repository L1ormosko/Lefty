import { Prisma } from "@prisma/client";
import { enqueueJobInTx } from "./enqueue";
import { JobError, QUEUE_ERROR_CODES } from "./errors";
import { getDomainEventSubscriber, subscribersFor, type DomainEvent } from "./outbox";
import type { JobPayload } from "./payload";
import { withQueueWorker } from "./queue-context";
import { registerJobHandler, type JobHandlerDefinition, type TenantJobContext } from "./registry";

export const OUTBOX_DISPATCH_JOB = "outbox.dispatch";
export const OUTBOX_DELIVER_JOB = "outbox.deliver";

const BATCH = 200;
const MAX_BATCHES_PER_RUN = 25;

/**
 * Hands up to `BATCH` undelivered events to their subscribers: one `outbox.deliver` job per (event, subscriber) with the
 * idempotency key `outbox:<eventId>:<subscriberKey>`, enqueued in the same transaction that stamps `dispatchedAt`. So an
 * event is marked dispatched exactly when its deliveries exist, and a crash in between redoes both (the keys make the
 * second enqueue a no-op). Events are locked with SKIP LOCKED: two dispatchers never hand out the same event.
 * An event without subscribers is simply marked dispatched. @returns events dispatched
 */
export async function dispatchOutboxBatch(options: { now?: Date; tenantIds?: readonly string[] } = {}): Promise<number> {
  const now = options.now ?? new Date();
  const tenantFilter = options.tenantIds ? Prisma.sql`AND "tenantId" = ANY(${[...options.tenantIds]}::text[])` : Prisma.empty;
  return withQueueWorker(async (tx) => {
    const events = await tx.$queryRaw<Array<{ id: string; tenantId: string; eventType: string }>>`
      SELECT "id", "tenantId", "eventType" FROM "DomainEventOutbox"
       WHERE "dispatchedAt" IS NULL ${tenantFilter}
       ORDER BY "occurredAt", "id"
       LIMIT ${BATCH}
       FOR UPDATE SKIP LOCKED`;
    for (const event of events) {
      for (const subscriber of subscribersFor(event.eventType)) {
        await enqueueJobInTx(tx, {
          tenantId: event.tenantId,
          type: OUTBOX_DELIVER_JOB,
          payload: { eventId: event.id, subscriber: subscriber.key },
          idempotencyKey: `outbox:${event.id}:${subscriber.key}`,
          maxAttempts: subscriber.maxAttempts,
          runAt: now,
        });
      }
      await tx.domainEventOutbox.update({ where: { id: event.id }, data: { dispatchedAt: now } });
    }
    return events.length;
  }, { timeoutMs: 60_000 });
}

/** The `outbox.dispatch` system job: dispatch batches until the outbox is drained (bounded per run). */
async function runOutboxDispatch(): Promise<void> {
  for (let batch = 0; batch < MAX_BATCHES_PER_RUN; batch += 1) {
    if ((await dispatchOutboxBatch()) < BATCH) return;
  }
}

function payloadString(payload: JobPayload, key: string): string {
  const value = payload[key];
  if (typeof value !== "string" || value === "") throw new JobError("invalid_payload", { permanent: true });
  return value;
}

/** The `outbox.deliver` tenant job: one event to one subscriber, inside `withTenant(event.tenantId)`. */
async function runOutboxDelivery(job: TenantJobContext): Promise<void> {
  const subscriber = getDomainEventSubscriber(payloadString(job.payload, "subscriber"));
  if (!subscriber) throw new JobError(QUEUE_ERROR_CODES.unknownSubscriber, { permanent: true });
  const eventId = payloadString(job.payload, "eventId");
  await job.withTenantTx(async (tx) => {
    const row = await tx.domainEventOutbox.findFirst({ where: { id: eventId, tenantId: job.tenantId } });
    if (!row) throw new JobError(QUEUE_ERROR_CODES.eventNotFound, { permanent: true });
    const event: DomainEvent = {
      id: row.id,
      tenantId: row.tenantId,
      eventType: row.eventType,
      aggregateType: row.aggregateType,
      aggregateId: row.aggregateId,
      payload: row.payload as JobPayload,
      causationChain: row.causationChain,
      causedByRuleVersionId: row.causedByRuleVersionId,
      correlationId: row.correlationId,
      actorUserId: row.actorUserId,
      systemActor: row.systemActor,
      occurredAt: row.occurredAt,
    };
    await subscriber.handle(tx, event);
  });
}

const dispatchHandler: JobHandlerDefinition = { scope: "system", priority: 10, maxAttempts: 3, run: runOutboxDispatch };
const deliverHandler: JobHandlerDefinition = { scope: "tenant", priority: 50, run: runOutboxDelivery };

/** Registers the queue's own handlers (the outbox). Idempotent; called from `src/server/job-handlers.ts`. */
export function registerOutboxJobHandlers(): void {
  registerJobHandler(OUTBOX_DISPATCH_JOB, dispatchHandler);
  registerJobHandler(OUTBOX_DELIVER_JOB, deliverHandler);
}
