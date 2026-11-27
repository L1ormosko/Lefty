import type { TenantTx } from "@/server/db";
import { assertPayload, DOTTED_KEY, type JobPayload } from "./payload";

/**
 * The transactional outbox (spec 15.2, 18.3; DECISIONS "Phase 7 Task 2"). A module that wants others to react to a business
 * change calls `emitDomainEventInTx` INSIDE the business transaction: the event exists if and only if the change commits.
 * The worker's `outbox.dispatch` job then hands every undelivered event to the subscribers registered for its type, one
 * `outbox.deliver` job per (event, subscriber), and stamps `dispatchedAt` once. Each delivery runs the subscriber inside
 * `withTenant(event.tenantId)` and is retried on its own, so one failing subscriber never blocks another.
 *
 * Delivery is at least once (a crash after the subscriber's work, before the job is marked SUCCEEDED, delivers again):
 * subscribers must be idempotent per event id (automation: one execution per rule version and event, unique).
 */

/** The event as a subscriber receives it. Ids only; the subscriber loads what it needs in the same transaction. */
export interface DomainEvent {
  id: string;
  tenantId: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  payload: JobPayload;
  /** Ids of the events that led to this one, root first (loop prevention, spec 15.2). */
  causationChain: string[];
  causedByRuleVersionId: string | null;
  correlationId: string | null;
  actorUserId: string | null;
  systemActor: string | null;
  occurredAt: Date;
}

/** At most 8 KB of ids (database CHECK `domain_event_payload_small`). */
export const MAX_EVENT_PAYLOAD_BYTES = 8192;
/** Hard stop of the database (`domain_event_causation_chain`); the automation engine sets a lower depth limit. */
export const MAX_CAUSATION_DEPTH = 16;

export interface EmitDomainEventInput {
  /** The tenant of the transaction (`withTenant`). */
  tenantId: string;
  /** A dotted catalog key, e.g. `job_outcome.reported`. */
  eventType: string;
  /** The model name of the record the event is about, e.g. `JobOutcome`. */
  aggregateType: string;
  aggregateId: string;
  payload?: Record<string, unknown>;
  /** A person, or a machine actor `system:<name>`; at most one. */
  actorUserId?: string | null;
  systemActor?: string | null;
  correlationId?: string | null;
  /**
   * The event this one is a consequence of (an automation action reacting to `parent`): the chain becomes
   * `parent.causationChain + parent.id`. `ruleVersionId` names the automation rule version whose action emitted it.
   */
  causedBy?: { parent: Pick<DomainEvent, "id" | "causationChain">; ruleVersionId?: string | null };
}

/** The causation chain of an event caused by `parent`. @throws Error past the database's hard depth limit */
export function causationChainFor(parent: Pick<DomainEvent, "id" | "causationChain">): string[] {
  const chain = [...parent.causationChain, parent.id];
  if (chain.length > MAX_CAUSATION_DEPTH) throw new Error(`causation chain deeper than ${MAX_CAUSATION_DEPTH}`);
  return chain;
}

/**
 * Writes a domain event in the caller's business transaction. @returns the event id and its causation chain
 * @throws Error for a programming error (bad type, payload with more than ids, chain too deep); it rolls the caller back
 */
export async function emitDomainEventInTx(tx: TenantTx, input: EmitDomainEventInput): Promise<{ id: string; causationChain: string[] }> {
  if (!DOTTED_KEY.test(input.eventType)) throw new Error(`emitDomainEventInTx: "${input.eventType}" is not a dotted event type`);
  const causationChain = input.causedBy ? causationChainFor(input.causedBy.parent) : [];
  const created = await tx.domainEventOutbox.create({
    data: {
      tenantId: input.tenantId,
      eventType: input.eventType,
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      payload: assertPayload(input.payload ?? {}, MAX_EVENT_PAYLOAD_BYTES),
      causationChain,
      causedByRuleVersionId: input.causedBy?.ruleVersionId ?? null,
      correlationId: input.correlationId ?? null,
      actorUserId: input.actorUserId ?? null,
      systemActor: input.systemActor ?? null,
    },
    select: { id: true },
  });
  return { id: created.id, causationChain };
}

export interface DomainEventSubscriber {
  /** Stable key, part of the delivery job's idempotency key: never rename a live subscriber. */
  key: string;
  /** Event types it receives, or "*" for every type. */
  eventTypes: readonly string[] | "*";
  /** Runs inside `withTenant(event.tenantId)`; throw to have the delivery retried (a JobError chooses the code). */
  handle: (tx: TenantTx, event: DomainEvent) => Promise<void>;
  /** Delivery attempts before the delivery job is dead-lettered. Default 5. */
  maxAttempts?: number;
}

const globalForSubscribers = globalThis as unknown as { leadroDomainEventSubscribers?: Map<string, DomainEventSubscriber> };
const subscribers = (globalForSubscribers.leadroDomainEventSubscribers ??= new Map<string, DomainEventSubscriber>());
const SUBSCRIBER_KEY = /^[a-z][a-z0-9_.]{0,62}$/;

/**
 * Subscribes to domain events (registered from `src/server/job-handlers.ts`). Idempotent for the same key and handler.
 * A subscriber sees events DISPATCHED after it was registered in the worker; events dispatched earlier are not replayed.
 */
export function registerDomainEventSubscriber(subscriber: DomainEventSubscriber): void {
  if (!SUBSCRIBER_KEY.test(subscriber.key)) throw new Error(`registerDomainEventSubscriber: bad key "${subscriber.key}"`);
  const existing = subscribers.get(subscriber.key);
  if (existing && existing.handle !== subscriber.handle) throw new Error(`registerDomainEventSubscriber: "${subscriber.key}" already registered`);
  subscribers.set(subscriber.key, subscriber);
}

export function subscribersFor(eventType: string): DomainEventSubscriber[] {
  return [...subscribers.values()]
    .filter((subscriber) => subscriber.eventTypes === "*" || subscriber.eventTypes.includes(eventType))
    .sort((a, b) => a.key.localeCompare(b.key));
}

export function getDomainEventSubscriber(key: string): DomainEventSubscriber | undefined {
  return subscribers.get(key);
}

/** Tests only. */
export function unregisterDomainEventSubscriber(key: string): void {
  subscribers.delete(key);
}
