import type { TenantTx } from "@/server/db";
import { DOTTED_KEY, type JobPayload } from "./payload";

/**
 * The job handler registry: owning modules teach the queue what a job type means (`registerJobHandler`). The map lives on
 * `globalThis` (ARCHITECTURE "Registries on globalThis"): Next.js bundles routes and instrumentation separately, and the
 * worker script loads the same modules again. Registrations are made in ONE place, `src/server/job-handlers.ts`.
 */

/** What a handler is told about the job it runs. Ids only: load the records it names inside your own transaction. */
export interface JobContextBase {
  jobId: string;
  type: string;
  payload: JobPayload;
  /** 1 on the first attempt. */
  attempt: number;
  maxAttempts: number;
  /** The scheduled definition and window that enqueued the job, when the scheduler did. */
  scheduleKey: string | null;
  scheduleWindow: string | null;
  /** When the worker started this attempt. */
  startedAt: Date;
}

/**
 * A tenant job: `tenantId` is the job's tenant and `withTenantTx` opens `withTenant(job.tenantId)`, the only database
 * context a handler should use for tenant data (module entry points such as `sweepFollowUps(tenantId)` open the same
 * context themselves). A handler must never touch another tenant.
 */
export interface TenantJobContext extends JobContextBase {
  tenantId: string;
  withTenantTx: <T>(fn: (tx: TenantTx) => Promise<T>) => Promise<T>;
}

/** A system job (no tenant): queue maintenance such as the outbox dispatcher. No tenant data is reachable from it. */
export type SystemJobContext = JobContextBase;

interface HandlerOptions {
  /** Attempts before the job is dead-lettered (1-25). Default 5. */
  maxAttempts?: number;
  /** Lower = claimed first (0-1000). Default 100. */
  priority?: number;
}

export type JobHandlerDefinition =
  | (HandlerOptions & { scope: "tenant"; run: (job: TenantJobContext) => Promise<void> })
  | (HandlerOptions & { scope: "system"; run: (job: SystemJobContext) => Promise<void> });

const globalForRegistry = globalThis as unknown as { leadroJobHandlers?: Map<string, JobHandlerDefinition> };
const handlers = (globalForRegistry.leadroJobHandlers ??= new Map<string, JobHandlerDefinition>());

export const DEFAULT_MAX_ATTEMPTS = 5;
export const DEFAULT_PRIORITY = 100;

/**
 * Registers the handler of `type` (a dotted key such as `follow_ups.due_sweep`). Idempotent for the same definition
 * object; registering a DIFFERENT handler for a type that already has one throws (two modules claiming one job type is a
 * bug). Handlers MUST be idempotent: delivery is at least once (a crash after the work but before the success is recorded
 * runs the job again).
 */
export function registerJobHandler(type: string, definition: JobHandlerDefinition): void {
  if (!DOTTED_KEY.test(type)) throw new Error(`registerJobHandler: "${type}" is not a dotted key`);
  const existing = handlers.get(type);
  if (existing && existing !== definition && existing.run !== definition.run) {
    throw new Error(`registerJobHandler: "${type}" already has a handler`);
  }
  const maxAttempts = definition.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 25) throw new Error("registerJobHandler: maxAttempts must be 1-25");
  handlers.set(type, definition);
}

export function getJobHandler(type: string): JobHandlerDefinition | undefined {
  return handlers.get(type);
}

export function registeredJobTypes(): string[] {
  return [...handlers.keys()].sort();
}

/** Tests only: forget one registration. */
export function unregisterJobHandler(type: string): void {
  handlers.delete(type);
}
