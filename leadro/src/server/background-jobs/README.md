# background-jobs

The one DB-backed job queue, its worker and scheduler, and the transactional outbox (Phase 7 Task 2; spec §2 "background job
queues", §14.3 retries, §15.2 / §18.3 events). Decisions: `docs/DECISIONS.md` "Phase 7 Task 1" (tables, `queue_worker` RLS) and
"Phase 7 Task 2". Running it: `docs/OPERATIONS.md`.

Public API (`index.ts`):
- Enqueue: `enqueueJobInTx(tx, { tenantId, type, payload?, runAt?, priority?, maxAttempts?, idempotencyKey? })` inside the business
  transaction (`withTenant`). A repeated `idempotencyKey` (per tenant) is a no-op returning the existing job. Payloads are ids only.
- Handlers: `registerJobHandler(type, { scope: "tenant" | "system", run, maxAttempts?, priority? })`, called ONLY from
  `src/server/job-handlers.ts`. A tenant handler gets `tenantId` and `withTenantTx` (= `withTenant(job.tenantId)`); throw
  `JobError(code, { permanent })` to choose the stored code.
- Outbox: `emitDomainEventInTx(tx, { tenantId, eventType, aggregateType, aggregateId, payload?, actor, causedBy? })`;
  `registerDomainEventSubscriber({ key, eventTypes, handle(tx, event) })`; `causationChainFor(parent)`.
- Worker: `runWorker({ once?, types?, signal? })`, `runWorkerPass`, `runSchedulerTick`, `ensureDefaultSchedules`, `DEFAULT_SCHEDULES`.
- Admin (routes `/api/v1/background-jobs/**`): `listJobs`, `getJob`, `retryDeadJob`, `listSchedules`, `setScheduleEnabled`.

Internals: `queue-context.ts` (`withQueueWorker`, the ONLY place that sets `app.queue_worker`; not exported), `queue.ts` (claim with
`FOR UPDATE SKIP LOCKED`, heartbeat, success / failure / release, lock-expiry recovery), `execute.ts` (one attempt), `scheduler.ts`,
`schedules.ts` (defaults), `outbox-dispatch.ts` (`outbox.dispatch` system job, `outbox.deliver` tenant job). Pure: `src/lib/cron.ts`,
`src/lib/job-backoff.ts`.

Invariants:
1. A job / event exists iff the business transaction that enqueued / emitted it committed.
2. A job is held by at most one worker (SKIP LOCKED claim); every write after the claim requires `status RUNNING` and our `lockedBy`, so
   a worker whose lock expired can record nothing.
3. Handlers run outside the queue-worker context: tenant jobs only inside `withTenant(job.tenantId)`, system jobs with no tenant.
4. Failures store a stable code only (`lastErrorCode`); messages, stacks and provider responses never reach the row or the log.
5. Retries back off exponentially with jitter; out of attempts or permanent = DEAD (only an admin retry re-queues it).
6. One job per (schedule key, tenant, window): idempotency key `schedule:<key>:<window>`. Missed windows collapse into one run.
7. One delivery job per (event, subscriber): `outbox:<eventId>:<subscriber>`; `dispatchedAt` is stamped once, with them.
8. Delivery is AT LEAST ONCE: handlers and subscribers must be idempotent.
