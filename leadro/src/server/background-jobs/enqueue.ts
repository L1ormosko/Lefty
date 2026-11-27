import type { TenantTx } from "@/server/db";
import { assertPayload, DOTTED_KEY } from "./payload";
import { DEFAULT_MAX_ATTEMPTS, DEFAULT_PRIORITY, getJobHandler } from "./registry";

/** At most 4 KB of ids (database CHECK `background_job_payload_small`). */
export const MAX_JOB_PAYLOAD_BYTES = 4096;

export interface EnqueueJobInput {
  /** The tenant of the transaction (`withTenant`); RLS refuses any other. Null only on the queue-worker path (system jobs). */
  tenantId: string | null;
  type: string;
  /** Ids and small scalars only. */
  payload?: Record<string, unknown>;
  /** Not before this instant. Default: now. */
  runAt?: Date;
  /** Default: the handler's registration, else 100. */
  priority?: number;
  /** Default: the handler's registration, else 5. */
  maxAttempts?: number;
  /**
   * Enqueueing the same key twice (per tenant; system jobs share one namespace) is a no-op that returns the existing job.
   * Use the business event: `<module>:<recordId>:<what>`.
   */
  idempotencyKey?: string;
  /** Scheduler only. */
  schedule?: { key: string; window: string };
}

export interface EnqueuedJob {
  id: string;
  /** False when a job with the same idempotency key already existed (whatever its status). */
  created: boolean;
}

/**
 * Adds a job inside the CALLER's transaction, so the job exists if and only if the business change commits (no
 * "committed but never processed" gap and no "job for a rolled-back change"). The worker picks it up at `runAt`.
 * @throws Error for a programming error (bad type, payload with more than ids); it rolls the caller's transaction back.
 */
export async function enqueueJobInTx(tx: TenantTx, input: EnqueueJobInput): Promise<EnqueuedJob> {
  if (!DOTTED_KEY.test(input.type)) throw new Error(`enqueueJobInTx: "${input.type}" is not a dotted job type`);
  if (input.idempotencyKey !== undefined && (input.idempotencyKey.length < 1 || input.idempotencyKey.length > 200)) {
    throw new Error("enqueueJobInTx: the idempotency key must be 1-200 characters");
  }
  const handler = getJobHandler(input.type);
  const data = {
    tenantId: input.tenantId,
    type: input.type,
    payload: assertPayload(input.payload ?? {}, MAX_JOB_PAYLOAD_BYTES),
    runAt: input.runAt ?? new Date(),
    priority: input.priority ?? handler?.priority ?? DEFAULT_PRIORITY,
    maxAttempts: input.maxAttempts ?? handler?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
    idempotencyKey: input.idempotencyKey ?? null,
    scheduleKey: input.schedule?.key ?? null,
    scheduleWindow: input.schedule?.window ?? null,
  };
  if (data.idempotencyKey === null) {
    const job = await tx.backgroundJob.create({ data, select: { id: true } });
    return { id: job.id, created: true };
  }
  // ON CONFLICT DO NOTHING (the partial unique index `background_job_idempotency`, NULLS NOT DISTINCT): never an error,
  // never a second row, and the caller's transaction is not aborted by a unique violation.
  const { count } = await tx.backgroundJob.createMany({ data: [data], skipDuplicates: true });
  const existing = await tx.backgroundJob.findFirstOrThrow({
    where: { tenantId: input.tenantId, idempotencyKey: data.idempotencyKey },
    select: { id: true },
  });
  return { id: existing.id, created: count === 1 };
}
