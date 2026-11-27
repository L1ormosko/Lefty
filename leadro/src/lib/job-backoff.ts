/**
 * Retry delays of background jobs (Phase 7 Task 2). Pure: no Prisma, no Next.
 *
 * Exponential backoff with "equal jitter": the n-th failed attempt waits between half and all of
 * `min(maxDelay, baseDelay * 2^(n-1))`. The random half spreads retries of many jobs that failed together (an outage) so they
 * do not all come back in the same second; the fixed half guarantees the delay still grows.
 */

export interface BackoffPolicy {
  /** Delay before the first retry, before jitter. */
  baseDelayMs: number;
  /** Cap of the exponential part. */
  maxDelayMs: number;
}

export const DEFAULT_BACKOFF: BackoffPolicy = { baseDelayMs: 30_000, maxDelayMs: 60 * 60_000 };

/**
 * Milliseconds to wait after failed attempt number `attempt` (1 = the first attempt failed).
 * @param random a number in [0, 1); injectable so tests are deterministic
 */
export function retryDelayMs(attempt: number, policy: BackoffPolicy = DEFAULT_BACKOFF, random: () => number = Math.random): number {
  const exponent = Math.max(0, Math.min(attempt - 1, 30));
  const ceiling = Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** exponent);
  const half = ceiling / 2;
  return Math.round(half + random() * half);
}
