import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  causationChainFor,
  emitDomainEventInTx,
  JobError,
  OUTBOX_DELIVER_JOB,
  registerDomainEventSubscriber,
  registerOutboxJobHandlers,
  runWorkerPass,
  type DomainEvent,
} from "@/server/background-jobs";
import { dispatchOutboxBatch } from "@/server/background-jobs/outbox-dispatch";
import { withTenant } from "@/server/db";
import { asQueueWorker, disconnect, twoTenants } from "./fixtures";

let A: string;
let B: string;

beforeAll(async () => {
  ({ A, B } = await twoTenants("outbox"));
  registerOutboxJobHandlers();
});
afterAll(disconnect);

const uniqueEventType = (label: string) => `test_${label}.e${randomBytes(5).toString("hex")}`;
const uniqueSubscriber = (label: string) => `test_${label}_${randomBytes(4).toString("hex")}`;

const emit = (tenantId: string, eventType: string, extra: Partial<Parameters<typeof emitDomainEventInTx>[1]> = {}) =>
  withTenant(tenantId, (tx) => emitDomainEventInTx(tx, { tenantId, eventType, aggregateType: "Job", aggregateId: "job_1", ...extra }));

const loadEvent = (id: string) => asQueueWorker((tx) => tx.domainEventOutbox.findUniqueOrThrow({ where: { id } }));
const deliveriesOf = (eventId: string) =>
  asQueueWorker((tx) => tx.backgroundJob.findMany({ where: { type: OUTBOX_DELIVER_JOB, payload: { path: ["eventId"], equals: eventId } }, orderBy: { idempotencyKey: "asc" } }));
const deliver = (tenantIds: string[]) => runWorkerPass({ workerId: "outbox-test", types: [OUTBOX_DELIVER_JOB], tenantIds, skipScheduler: true });

describe("emitDomainEventInTx", () => {
  it("writes the event in the business transaction only", async () => {
    const eventType = uniqueEventType("emit");
    const { id, causationChain } = await emit(A, eventType, { payload: { jobId: "job_1" }, actorUserId: null, systemActor: "system:test" });
    expect(causationChain).toEqual([]);
    expect(await loadEvent(id)).toMatchObject({ tenantId: A, eventType, aggregateType: "Job", payload: { jobId: "job_1" }, dispatchedAt: null, systemActor: "system:test" });
    await expect(
      withTenant(A, async (tx) => {
        await emitDomainEventInTx(tx, { tenantId: A, eventType, aggregateType: "Job", aggregateId: "job_2" });
        throw new Error("rolled back");
      }),
    ).rejects.toThrow("rolled back");
    expect(await asQueueWorker((tx) => tx.domainEventOutbox.count({ where: { eventType } }))).toBe(1);
  });

  it("refuses payloads with more than ids and bad event types", async () => {
    await expect(emit(A, uniqueEventType("bad"), { payload: { customer: { name: "Ann" } } })).rejects.toThrow(/id, a number/);
    await expect(emit(A, uniqueEventType("bad"), { payload: { token: "abc" } })).rejects.toThrow(/looks like a secret/);
    await expect(emit(A, "Job Created")).rejects.toThrow(/dotted/);
  });

  it("carries the causation chain root first and stops at the hard depth limit", () => {
    expect(causationChainFor({ id: "e2", causationChain: ["e1"] })).toEqual(["e1", "e2"]);
    const deep = { id: "e17", causationChain: Array.from({ length: 16 }, (_, i) => `e${i + 1}`) };
    expect(() => causationChainFor(deep)).toThrow(/deeper than 16/);
  });
});

describe("dispatch and delivery", () => {
  it("fans an event out to every subscriber of its type, inside the event's tenant, once", async () => {
    const eventType = uniqueEventType("fanout");
    const received: Array<{ subscriber: string; event: DomainEvent; setting: string }> = [];
    const subscriber = (key: string) => ({
      key,
      eventTypes: [eventType],
      handle: async (tx: Parameters<DomainEventSubscriberHandle>[0], event: DomainEvent) => {
        const [{ setting }] = await tx.$queryRaw<Array<{ setting: string }>>`SELECT current_setting('app.tenant_id', true) AS setting`;
        received.push({ subscriber: key, event, setting });
      },
    });
    const first = uniqueSubscriber("first");
    const second = uniqueSubscriber("second");
    const other = uniqueSubscriber("other");
    registerDomainEventSubscriber(subscriber(first));
    registerDomainEventSubscriber(subscriber(second));
    registerDomainEventSubscriber({ key: other, eventTypes: [uniqueEventType("unrelated")], handle: async () => undefined });

    const { id } = await emit(A, eventType, { payload: { jobId: "job_9" } });
    expect(await dispatchOutboxBatch({ tenantIds: [A] })).toBeGreaterThanOrEqual(1);
    const dispatched = await loadEvent(id);
    expect(dispatched.dispatchedAt).not.toBeNull();
    const deliveries = await deliveriesOf(id);
    expect(deliveries.map((job) => job.idempotencyKey).sort()).toEqual([`outbox:${id}:${first}`, `outbox:${id}:${second}`].sort());
    expect(deliveries.every((job) => job.tenantId === A)).toBe(true);

    // Dispatching again finds nothing new for this event (dispatched once).
    await dispatchOutboxBatch({ tenantIds: [A] });
    expect(await deliveriesOf(id)).toHaveLength(2);

    await deliver([A]);
    const forEvent = received.filter((entry) => entry.event.id === id);
    expect(forEvent.map((entry) => entry.subscriber).sort()).toEqual([first, second].sort());
    expect(forEvent.every((entry) => entry.setting === A && entry.event.tenantId === A && entry.event.payload.jobId === "job_9")).toBe(true);
    expect((await deliveriesOf(id)).every((job) => job.status === "SUCCEEDED")).toBe(true);
  });

  it("marks an event without subscribers dispatched and delivers nothing", async () => {
    const { id } = await emit(B, uniqueEventType("lonely"));
    await dispatchOutboxBatch({ tenantIds: [B] });
    expect((await loadEvent(id)).dispatchedAt).not.toBeNull();
    expect(await deliveriesOf(id)).toHaveLength(0);
  });

  it("retries a failing subscriber on its own without blocking the others", async () => {
    const eventType = uniqueEventType("failing");
    let healthyCalls = 0;
    const healthy = uniqueSubscriber("healthy");
    const broken = uniqueSubscriber("broken");
    registerDomainEventSubscriber({ key: healthy, eventTypes: [eventType], handle: async () => void (healthyCalls += 1) });
    registerDomainEventSubscriber({ key: broken, eventTypes: [eventType], maxAttempts: 2, handle: async () => { throw new JobError("downstream_unavailable"); } });
    const { id } = await emit(B, eventType);
    await dispatchOutboxBatch({ tenantIds: [B] });
    await deliver([B]);
    const byKey = new Map((await deliveriesOf(id)).map((job) => [job.idempotencyKey, job]));
    expect(byKey.get(`outbox:${id}:${healthy}`)?.status).toBe("SUCCEEDED");
    expect(byKey.get(`outbox:${id}:${broken}`)).toMatchObject({ status: "FAILED", lastErrorCode: "downstream_unavailable", maxAttempts: 2 });
    expect(healthyCalls).toBe(1);
  });

  it("lets a subscriber emit a follow-up event that carries the causation chain", async () => {
    const rootType = uniqueEventType("root");
    const childType = uniqueEventType("child");
    const key = uniqueSubscriber("chain");
    registerDomainEventSubscriber({
      key,
      eventTypes: [rootType, childType],
      handle: async (tx, event) => {
        if (event.causationChain.length >= 2) return;
        await emitDomainEventInTx(tx, {
          tenantId: event.tenantId,
          eventType: childType,
          aggregateType: event.aggregateType,
          aggregateId: event.aggregateId,
          systemActor: "system:automation",
          causedBy: { parent: event },
        });
      },
    });
    const root = await emit(A, rootType);
    for (let round = 0; round < 3; round += 1) {
      await dispatchOutboxBatch({ tenantIds: [A] });
      await deliver([A]);
    }
    const children = await asQueueWorker((tx) => tx.domainEventOutbox.findMany({ where: { eventType: childType }, orderBy: { occurredAt: "asc" } }));
    expect(children).toHaveLength(2);
    expect(children[0].causationChain).toEqual([root.id]);
    expect(children[1].causationChain).toEqual([root.id, children[0].id]);
  });
});

type DomainEventSubscriberHandle = Parameters<typeof registerDomainEventSubscriber>[0]["handle"];
