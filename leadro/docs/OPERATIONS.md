# LEADRO Operations: the background worker and scheduler (Phase 7)

Code: `src/server/background-jobs` (README there), handler registrations `src/server/job-handlers.ts`, entry point `scripts/worker.ts`.
Design decisions: `DECISIONS.md` "Phase 7 Task 2".

## What it does

One process type, the **worker**, does all background work. Each pass:

1. **Scheduler tick**: every enabled `ScheduledJobDefinition` whose `nextRunAt` has come is turned into jobs for its window (one job per
   tenant for per-tenant defaults, one system job for system ones). Idempotent: key `schedule:<key>:<window>`.
2. **Lock recovery**: RUNNING jobs whose worker stopped heart-beating for 5 minutes become FAILED (`lock_expired`, retried) or DEAD.
3. **Jobs**: claims due jobs one at a time (`FOR UPDATE SKIP LOCKED`, priority then due time), runs the handler, records SUCCEEDED, FAILED
   (retry later with exponential backoff and jitter: 15-30 s, 30-60 s, 1-2 min, ... capped at 1 h) or DEAD (out of attempts, default 5, or a
   permanent error). Repeat until nothing is due, then sleep 2 s.

Without a running worker nothing in this list happens: no reminders, no retries of notification deliveries, no outbox delivery.

## Running it

```bash
npm run worker                         # run until SIGINT / SIGTERM (reads .env: DATABASE_URL)
npm run worker -- --once               # one pass, prints a JSON summary, exits (cron-driven ops, smoke tests)
npm run worker -- --types=outbox.dispatch,outbox.deliver   # a dedicated worker for some job types
npm run worker -- --poll-ms=500        # shorter idle sleep
```

- **Scale out** by starting more worker processes (any number, any hosts). Claims never overlap and the scheduler is idempotent, so two
  workers never run the same job and never create the same scheduled job twice. Each worker runs one job at a time.
- **Graceful shutdown**: the first SIGINT / SIGTERM lets the running job finish, then the process exits 0. A second signal exits at once
  (code 130); the job it held is retried by another worker after the 5-minute lock timeout.
- **Deploys**: start the new worker, then stop the old one with SIGTERM. A job type the old worker does not know is left due (logged) and
  the new worker runs it. A job claimed by a worker without its handler is dead-lettered as `unknown_job_type`; retry it from the admin API.
- Start-up writes the default schedules (`ensureDefaultSchedules`): missing ones are created, the job type and cron of existing ones follow
  the code, `enabled` is left alone.
- Logs: one JSON line per event on stdout / stderr (`LOG_LEVEL`), with job id, type and error code; never error messages.

## Default schedules (all enabled, UTC)

| Key | Job type | Cron | Scope | What it calls |
|---|---|---|---|---|
| `outbox.dispatch` | `outbox.dispatch` | `* * * * *` | system | hands undelivered domain events to subscribers |
| `notifications.delivery_retry` | `notifications.deliver_pending` | `*/5 * * * *` | per tenant | `deliverPending` (pending deliveries, due retries) |
| `follow_ups.due_sweep` | `follow_ups.due_sweep` | `*/15 * * * *` | per tenant | `sweepFollowUps` (due soon / overdue) |
| `approvals.expiry_sweep` | `approvals.expiry_sweep` | `*/15 * * * *` | per tenant | `expireDueApprovalRequests` |
| `training.sweep` | `training.sweep` | `7 * * * *` | per tenant | `sweepTraining` (overdue, expiring, expired) |
| `qualifications.expiry_sweep` | `qualifications.expiry_sweep` | `15 6 * * *` | per tenant | `sweepQualificationExpiry` |
| `development.training_recommendations` | `development.training_recommendations` | `30 6 * * *` | per tenant | `generateTrainingRecommendationsForTenant` |
| `location.retention_purge` | `location.retention_purge` | `45 3 * * *` | per tenant | `purgeExpiredCoordinates` (retention, spec 22.2) |

Per-tenant schedules fan out to every ACTIVE tenant. A tenant administrator (`background_jobs.manage`) can switch one off or on for their
tenant: `POST /api/v1/background-jobs/schedules/{key}/disable|enable` (audited). Windows missed while no worker ran collapse into one run.

## Inspecting and intervening

- Tenant administrators: `GET /api/v1/background-jobs?status=DEAD`, `GET /api/v1/background-jobs/{id}`, `POST .../{id}/retry` with a
  reason (`API_REFERENCE.md`). They see their tenant's jobs only.
- Operators (system jobs, every tenant): use `psql` as the app role inside a queue-worker transaction. The setting is the only way to see
  these tables across tenants; never set it in application code outside `background-jobs`.

```sql
BEGIN;
SELECT set_config('app.queue_worker', 'on', true);
SELECT status, type, count(*) FROM "BackgroundJob" GROUP BY 1, 2 ORDER BY 1, 2;
SELECT id, type, "tenantId", "lastErrorCode", "lastErrorAt" FROM "BackgroundJob" WHERE status = 'DEAD' ORDER BY "lastErrorAt" DESC LIMIT 50;
SELECT key, "tenantId", enabled, "lastWindow", "nextRunAt" FROM "ScheduledJobDefinition" ORDER BY key, "tenantId" NULLS FIRST;
SELECT count(*) FROM "DomainEventOutbox" WHERE "dispatchedAt" IS NULL;
-- Pause a system definition for everyone (the worker never re-enables it):
-- UPDATE "ScheduledJobDefinition" SET enabled = false WHERE "tenantId" IS NULL AND key = 'location.retention_purge';
-- Re-queue a dead system job:
-- UPDATE "BackgroundJob" SET status = 'QUEUED', attempts = 0, "runAt" = now() WHERE id = '<id>' AND status = 'DEAD';
COMMIT;
```

Retention: SUCCEEDED jobs may be deleted (the database refuses deleting any other status); outbox events are never deleted. A retention
sweep is Phase 8 work.

## Adding a job type

1. The owning module exports a function that does the work for one tenant (or ids in the payload) and is idempotent.
2. Register it in `src/server/job-handlers.ts` with `registerJobHandler(type, { scope, run })`.
3. Periodic: add a row to `DEFAULT_SCHEDULES` (`background-jobs/schedules.ts`) and to the table above. On demand: call
   `enqueueJobInTx(tx, ...)` inside the business transaction, with an idempotency key.
