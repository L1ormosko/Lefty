import { withTenant } from "@/server/db";
import { logger } from "@/server/logging";
import { classifyJobFailure, JobError, QUEUE_ERROR_CODES } from "./errors";
import { heartbeat, markFailed, markSucceeded, type ClaimedJob } from "./queue";
import { getJobHandler, type JobContextBase } from "./registry";

export const DEFAULT_HEARTBEAT_MS = 30_000;

export type JobRunResult = "SUCCEEDED" | "FAILED" | "DEAD" | "LOCK_LOST";

/**
 * Runs one claimed job to an outcome. The handler runs OUTSIDE the queue-worker context:
 *  - a tenant job gets `tenantId` and `withTenantTx` bound to `withTenant(job.tenantId)`, so its database work is
 *    limited to that tenant by RLS (a tenant job can never read or write another tenant's data);
 *  - a system job gets no tenant at all.
 * While it runs, the claim is kept alive by a heartbeat; a handler failure becomes a stable code (never the message).
 */
export async function runClaimedJob(job: ClaimedJob, workerId: string, options: { heartbeatMs?: number } = {}): Promise<JobRunResult> {
  const startedAt = new Date();
  const timer = setInterval(() => {
    heartbeat(job.id, workerId).catch((error: unknown) =>
      logger.error("background job heartbeat failed", { jobId: job.id, error: error instanceof Error ? error.name : "unknown" }),
    );
  }, options.heartbeatMs ?? DEFAULT_HEARTBEAT_MS);
  timer.unref?.();

  let failure: { code: string; permanent: boolean } | null = null;
  try {
    await invokeHandler(job, startedAt);
  } catch (error) {
    failure = classifyJobFailure(error);
    // The class name only: messages can carry personal data or provider responses (PII / secrets never reach logs).
    logger.warn("background job attempt failed", {
      jobId: job.id,
      type: job.type,
      attempt: job.attempts,
      code: failure.code,
      error: error instanceof Error ? error.name : "unknown",
    });
  } finally {
    clearInterval(timer);
  }

  if (failure === null) return (await markSucceeded(job.id, workerId)) ? "SUCCEEDED" : lockLost(job);
  const outcome = await markFailed(job, workerId, failure);
  return outcome ? outcome.status : lockLost(job);
}

function lockLost(job: ClaimedJob): JobRunResult {
  logger.warn("background job lock lost before its outcome was recorded", { jobId: job.id, type: job.type });
  return "LOCK_LOST";
}

async function invokeHandler(job: ClaimedJob, startedAt: Date): Promise<void> {
  const handler = getJobHandler(job.type);
  if (!handler) throw new JobError(QUEUE_ERROR_CODES.unknownJobType, { permanent: true });
  const base: JobContextBase = {
    jobId: job.id,
    type: job.type,
    payload: job.payload,
    attempt: job.attempts,
    maxAttempts: job.maxAttempts,
    scheduleKey: job.scheduleKey,
    scheduleWindow: job.scheduleWindow,
    startedAt,
  };
  if (handler.scope === "tenant") {
    const tenantId = job.tenantId;
    if (tenantId === null) throw new JobError(QUEUE_ERROR_CODES.invalidJobScope, { permanent: true });
    await handler.run({ ...base, tenantId, withTenantTx: (fn) => withTenant(tenantId, fn, { timeout: 60_000 }) });
    return;
  }
  if (job.tenantId !== null) throw new JobError(QUEUE_ERROR_CODES.invalidJobScope, { permanent: true });
  await handler.run(base);
}
