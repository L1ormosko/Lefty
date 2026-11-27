import { hostname } from "node:os";
import { randomUUID } from "node:crypto";
import { logger } from "@/server/logging";
import { runClaimedJob, type JobRunResult } from "./execute";
import { claimJobs, recoverExpiredLocks, releaseClaim, DEFAULT_LOCK_TIMEOUT_MS } from "./queue";
import { ensureDefaultSchedules, runSchedulerTick } from "./scheduler";

/**
 * The worker loop behind `npm run worker` (docs/OPERATIONS.md). One pass = scheduler tick, lock-expiry recovery, then
 * claim-and-run jobs one at a time until none is due. Scale out by running more worker processes: claiming uses SKIP
 * LOCKED and the scheduler uses idempotency keys, so any number of workers can run side by side.
 */

export interface WorkerOptions {
  /** Defaults to `<host>:<pid>:<random>`; stored as `lockedBy` (never shown to tenants). */
  workerId?: string;
  /** Run one pass and return (tests, cron-driven operations). */
  once?: boolean;
  /** Sleep between passes when there was nothing to do. Default 2 s. */
  pollIntervalMs?: number;
  heartbeatMs?: number;
  lockTimeoutMs?: number;
  /** Most jobs run in one pass before the scheduler ticks again. Default 100. */
  maxJobsPerPass?: number;
  /** Only these job types (a dedicated worker). */
  types?: readonly string[];
  /** Only these tenants' jobs (tests); system jobs are then not run. */
  tenantIds?: readonly string[];
  /** Skip the scheduler tick (a worker that only runs jobs). */
  skipScheduler?: boolean;
  /** Tick only these scheduled definition keys (tests). */
  scheduleKeys?: readonly string[];
  /** Stop signal: the loop finishes the current job and returns. */
  signal?: AbortSignal;
}

export interface WorkerPassSummary {
  enqueuedBySchedule: number;
  recovered: number;
  results: Record<JobRunResult, number>;
}

export function defaultWorkerId(): string {
  return `${hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
}

const emptyResults = (): Record<JobRunResult, number> => ({ SUCCEEDED: 0, FAILED: 0, DEAD: 0, LOCK_LOST: 0 });

/** One pass of the loop. Exposed for `--once` and tests. */
export async function runWorkerPass(options: WorkerOptions & { workerId: string }): Promise<WorkerPassSummary> {
  const summary: WorkerPassSummary = { enqueuedBySchedule: 0, recovered: 0, results: emptyResults() };
  if (!options.skipScheduler) {
    summary.enqueuedBySchedule = (await runSchedulerTick({ tenantIds: options.tenantIds, keys: options.scheduleKeys })).enqueued;
  }
  summary.recovered = await recoverExpiredLocks({ lockTimeoutMs: options.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS, types: options.types });
  const maxJobs = options.maxJobsPerPass ?? 100;
  for (let run = 0; run < maxJobs && !options.signal?.aborted; run += 1) {
    const [job] = await claimJobs({ workerId: options.workerId, limit: 1, types: options.types, tenantIds: options.tenantIds });
    if (!job) break;
    if (options.signal?.aborted) {
      await releaseClaim(job.id, options.workerId);
      break;
    }
    summary.results[await runClaimedJob(job, options.workerId, { heartbeatMs: options.heartbeatMs })] += 1;
  }
  return summary;
}

const totalRun = (summary: WorkerPassSummary) => Object.values(summary.results).reduce((sum, count) => sum + count, 0);

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });
}

/**
 * Runs the worker until `signal` aborts (or for one pass with `once`). Writes the default schedules first. A failing pass
 * (database briefly unreachable) is logged and retried after the poll interval; it never kills the loop.
 */
export async function runWorker(options: WorkerOptions = {}): Promise<WorkerPassSummary> {
  const workerId = options.workerId ?? defaultWorkerId();
  const total: WorkerPassSummary = { enqueuedBySchedule: 0, recovered: 0, results: emptyResults() };
  if (!options.skipScheduler) await ensureDefaultSchedules();
  logger.info("background worker started", { workerId, once: Boolean(options.once) });
  do {
    try {
      const pass = await runWorkerPass({ ...options, workerId });
      total.enqueuedBySchedule += pass.enqueuedBySchedule;
      total.recovered += pass.recovered;
      for (const key of Object.keys(pass.results) as JobRunResult[]) total.results[key] += pass.results[key];
      if (options.once) break;
      if (totalRun(pass) === 0) await sleep(options.pollIntervalMs ?? 2_000, options.signal);
    } catch (error) {
      logger.error("background worker pass failed", { workerId, error: error instanceof Error ? error.name : "unknown" });
      if (options.once) throw error;
      await sleep(options.pollIntervalMs ?? 2_000, options.signal);
    }
  } while (!options.signal?.aborted);
  logger.info("background worker stopped", { workerId, ...total.results });
  return total;
}
