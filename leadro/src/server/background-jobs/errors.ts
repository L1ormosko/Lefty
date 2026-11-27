import { Prisma } from "@prisma/client";
import { AppError } from "@/server/core";
import { STABLE_CODE } from "./payload";

/**
 * Failure codes of background jobs. A job row stores a STABLE CODE only (`lastErrorCode`, CHECKed by the database):
 * never an exception message, a stack trace, SQL or a provider response, because those can carry personal data or
 * secrets. The full error goes to the log by its class name only.
 */

/**
 * Thrown by a handler to fail with a chosen code. `permanent: true` sends the job straight to DEAD (retrying cannot help:
 * the record is gone, the input is invalid); otherwise the queue retries with backoff until `maxAttempts`.
 */
export class JobError extends Error {
  readonly code: string;
  readonly permanent: boolean;

  constructor(code: string, options: { permanent?: boolean; cause?: unknown } = {}) {
    if (!STABLE_CODE.test(code)) throw new Error(`JobError code must be snake_case, got "${code}"`);
    super(code, { cause: options.cause });
    this.name = "JobError";
    this.code = code;
    this.permanent = options.permanent ?? false;
  }
}

/** Codes the queue itself writes. */
export const QUEUE_ERROR_CODES = {
  /** No handler is registered for the job's type in this worker (a deploy without the module, or a typo). */
  unknownJobType: "unknown_job_type",
  /** A tenant handler got a system job or the reverse. */
  invalidJobScope: "invalid_job_scope",
  /** The worker holding the job stopped heart-beating (crashed, killed, network cut). */
  lockExpired: "lock_expired",
  /** Anything that is not a JobError, an AppError or a database error. */
  handlerError: "handler_error",
  databaseError: "database_error",
  /** The outbox event or its subscriber disappeared. */
  unknownSubscriber: "unknown_subscriber",
  eventNotFound: "event_not_found",
} as const;

/** AppErrors that a retry cannot fix (the input or the record is wrong, not the moment). */
const PERMANENT_APP_ERRORS = new Set(["VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN", "INVALID_STATE_TRANSITION", "UNAUTHENTICATED"]);

/** Maps anything a handler threw to a stable code and whether retrying makes sense. */
export function classifyJobFailure(error: unknown): { code: string; permanent: boolean } {
  if (error instanceof JobError) return { code: error.code, permanent: error.permanent };
  if (error instanceof AppError) return { code: error.code.toLowerCase(), permanent: PERMANENT_APP_ERRORS.has(error.code) };
  if (
    error instanceof Prisma.PrismaClientKnownRequestError ||
    error instanceof Prisma.PrismaClientUnknownRequestError ||
    error instanceof Prisma.PrismaClientInitializationError ||
    error instanceof Prisma.PrismaClientRustPanicError
  ) {
    return { code: QUEUE_ERROR_CODES.databaseError, permanent: false };
  }
  return { code: QUEUE_ERROR_CODES.handlerError, permanent: false };
}
