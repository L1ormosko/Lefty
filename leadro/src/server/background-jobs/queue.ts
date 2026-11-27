import { Prisma } from "@prisma/client";
import { DEFAULT_BACKOFF, retryDelayMs, type BackoffPolicy } from "@/lib/job-backoff";
import { logger } from "@/server/logging";
import { QUEUE_ERROR_CODES } from "./errors";
import type { JobPayload } from "./payload";
import { withQueueWorker } from "./queue-context";

/**
 * The queue's state changes, all on the queue-worker path (`withQueueWorker`). The database enforces the machine
 * (`background_job_status` trigger): QUEUED -> RUNNING -> SUCCEEDED | FAILED | DEAD | QUEUED (released); FAILED -> RUNNING
 * (retry) | DEAD; DEAD -> QUEUED (admin retry). Exactly the RUNNING job holds a lock (`lockedBy` + `lockedAt`), and every
 * exit from RUNNING releases it (`background_job_lock` CHECK).
 *
 * Every write after the claim is guarded by `status = 'RUNNING' AND lockedBy = <this worker>`: a worker whose lock expired
 * (and was recovered by another) can no longer record anything for that job.
 */

export interface ClaimedJob {
  id: string;
  tenantId: string | null;
  type: string;
  payload: JobPayload;
  /** Already incremented: 1 on the first attempt. */
  attempts: number;
  maxAttempts: number;
  scheduleKey: string | null;
  scheduleWindow: string | null;
  priority: number;
  runAt: Date;
}

export interface ClaimOptions {
  workerId: string;
  limit?: number;
  now?: Date;
  /** Only these job types (a dedicated worker, or a test that must not touch other jobs). */
  types?: readonly string[];
  /** Only jobs of these tenants (tests, or an operator draining one tenant). System jobs are excluded when set. */
  tenantIds?: readonly string[];
}

/**
 * Claims up to `limit` due jobs (QUEUED, or FAILED whose retry time has come) in priority, then due-time order, with
 * `FOR UPDATE SKIP LOCKED`: two workers claiming at the same moment lock disjoint rows, so a job is never handed out
 * twice. The claim and the RUNNING update are one statement in one short transaction; the handler runs after it commits.
 */
export async function claimJobs(options: ClaimOptions): Promise<ClaimedJob[]> {
  const now = options.now ?? new Date();
  const limit = options.limit ?? 1;
  const typeFilter = options.types ? Prisma.sql`AND "type" = ANY(${[...options.types]}::text[])` : Prisma.empty;
  const tenantFilter = options.tenantIds ? Prisma.sql`AND "tenantId" = ANY(${[...options.tenantIds]}::text[])` : Prisma.empty;
  const claimed = await withQueueWorker((tx) =>
    tx.$queryRaw<ClaimedJob[]>`
      UPDATE "BackgroundJob"
         SET "status" = 'RUNNING', "lockedBy" = ${options.workerId}, "lockedAt" = ${now}, "heartbeatAt" = ${now},
             "attempts" = "attempts" + 1, "updatedAt" = ${now}
       WHERE "id" IN (
         SELECT "id" FROM "BackgroundJob"
          WHERE "status" IN ('QUEUED', 'FAILED') AND "runAt" <= ${now} AND "attempts" < "maxAttempts"
            ${typeFilter} ${tenantFilter}
          ORDER BY "priority", "runAt", "id"
          LIMIT ${limit}
          FOR UPDATE SKIP LOCKED)
      RETURNING "id", "tenantId", "type", "payload", "attempts", "maxAttempts", "scheduleKey", "scheduleWindow", "priority", "runAt"`,
  );
  // RETURNING has no order: hand the jobs out in claim order.
  return claimed.sort((a, b) => a.priority - b.priority || a.runAt.getTime() - b.runAt.getTime() || a.id.localeCompare(b.id));
}

const ownLock = (jobId: string, workerId: string) => ({ id: jobId, status: "RUNNING" as const, lockedBy: workerId });
const releasedLock = { lockedBy: null, lockedAt: null, heartbeatAt: null };

/** Keeps the claim alive; false when the lock is no longer ours (recovered after expiry). */
export async function heartbeat(jobId: string, workerId: string, now: Date = new Date()): Promise<boolean> {
  const { count } = await withQueueWorker((tx) => tx.backgroundJob.updateMany({ where: ownLock(jobId, workerId), data: { heartbeatAt: now } }));
  return count === 1;
}

/** RUNNING -> SUCCEEDED. False when the lock was lost (the outcome is then not recorded by this worker). */
export async function markSucceeded(jobId: string, workerId: string, now: Date = new Date()): Promise<boolean> {
  const { count } = await withQueueWorker((tx) =>
    tx.backgroundJob.updateMany({ where: ownLock(jobId, workerId), data: { status: "SUCCEEDED", completedAt: now, ...releasedLock } }),
  );
  return count === 1;
}

export interface FailureOutcome {
  status: "FAILED" | "DEAD";
  /** When FAILED: the retry time. */
  runAt: Date | null;
}

/** What a failed attempt leads to: DEAD when permanent or out of attempts, else FAILED with a backoff retry time. */
export function nextAfterFailure(
  job: { attempts: number; maxAttempts: number },
  permanent: boolean,
  now: Date,
  policy: BackoffPolicy = DEFAULT_BACKOFF,
  random: () => number = Math.random,
): FailureOutcome {
  if (permanent || job.attempts >= job.maxAttempts) return { status: "DEAD", runAt: null };
  return { status: "FAILED", runAt: new Date(now.getTime() + retryDelayMs(job.attempts, policy, random)) };
}

/** RUNNING -> FAILED (retry later) or DEAD, with the stable code. False when the lock was lost. */
export async function markFailed(
  job: ClaimedJob,
  workerId: string,
  failure: { code: string; permanent: boolean },
  now: Date = new Date(),
): Promise<FailureOutcome | null> {
  const outcome = nextAfterFailure(job, failure.permanent, now);
  const { count } = await withQueueWorker((tx) =>
    tx.backgroundJob.updateMany({
      where: ownLock(job.id, workerId),
      data: {
        status: outcome.status,
        lastErrorCode: failure.code,
        lastErrorAt: now,
        ...(outcome.runAt ? { runAt: outcome.runAt } : {}),
        ...releasedLock,
      },
    }),
  );
  return count === 1 ? outcome : null;
}

/**
 * RUNNING -> QUEUED for jobs this worker holds but will not finish (graceful shutdown past its grace period). The attempt
 * is given back (`attempts - 1`): nothing ran to completion, so it should not count towards the dead letter.
 */
export async function releaseClaim(jobId: string, workerId: string): Promise<boolean> {
  const { count } = await withQueueWorker((tx) =>
    tx.backgroundJob.updateMany({ where: ownLock(jobId, workerId), data: { status: "QUEUED", attempts: { decrement: 1 }, ...releasedLock } }),
  );
  return count === 1;
}

/** A claim whose heartbeat is older than this is considered abandoned. */
export const DEFAULT_LOCK_TIMEOUT_MS = 5 * 60_000;

/**
 * Lock-expiry recovery: RUNNING jobs whose worker stopped heart-beating for `lockTimeoutMs` (crash, kill -9, lost
 * connection) become FAILED with `lock_expired` (retried with backoff) or DEAD when they used their last attempt. Rows
 * are locked with SKIP LOCKED, so concurrent recoverers never fight; a job whose worker is still alive keeps heart-beating
 * and is never touched. @returns how many jobs were recovered
 */
export async function recoverExpiredLocks(options: { now?: Date; lockTimeoutMs?: number; types?: readonly string[] } = {}): Promise<number> {
  const now = options.now ?? new Date();
  const cutoff = new Date(now.getTime() - (options.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS));
  const typeFilter = options.types ? Prisma.sql`AND "type" = ANY(${[...options.types]}::text[])` : Prisma.empty;
  return withQueueWorker(async (tx) => {
    const stale = await tx.$queryRaw<Array<{ id: string; attempts: number; maxAttempts: number; type: string }>>`
      SELECT "id", "attempts", "maxAttempts", "type" FROM "BackgroundJob"
       WHERE "status" = 'RUNNING' AND COALESCE("heartbeatAt", "lockedAt") < ${cutoff} ${typeFilter}
       ORDER BY "heartbeatAt"
       LIMIT 500
       FOR UPDATE SKIP LOCKED`;
    for (const job of stale) {
      const outcome = nextAfterFailure(job, false, now);
      await tx.backgroundJob.update({
        where: { id: job.id },
        data: {
          status: outcome.status,
          lastErrorCode: QUEUE_ERROR_CODES.lockExpired,
          lastErrorAt: now,
          ...(outcome.runAt ? { runAt: outcome.runAt } : {}),
          ...releasedLock,
        },
      });
      logger.warn("background job lock expired", { jobId: job.id, type: job.type, outcome: outcome.status });
    }
    return stale.length;
  });
}
