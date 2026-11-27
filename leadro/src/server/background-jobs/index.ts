// Enqueue (inside the business transaction) and the handler registry
export { enqueueJobInTx, MAX_JOB_PAYLOAD_BYTES } from "./enqueue";
export type { EnqueueJobInput, EnqueuedJob } from "./enqueue";
export { registerJobHandler, registeredJobTypes } from "./registry";
export type { JobHandlerDefinition, TenantJobContext, SystemJobContext } from "./registry";
export { JobError } from "./errors";
export type { JobPayload, PayloadValue } from "./payload";

// Transactional outbox
export { emitDomainEventInTx, registerDomainEventSubscriber, causationChainFor, MAX_CAUSATION_DEPTH } from "./outbox";
export type { DomainEvent, DomainEventSubscriber, EmitDomainEventInput } from "./outbox";
export { registerOutboxJobHandlers, OUTBOX_DISPATCH_JOB, OUTBOX_DELIVER_JOB } from "./outbox-dispatch";

// Worker and scheduler (the `npm run worker` entry point; nothing else should call these)
export { runWorker, runWorkerPass, defaultWorkerId } from "./worker";
export type { WorkerOptions, WorkerPassSummary } from "./worker";
export { runSchedulerTick, ensureDefaultSchedules } from "./scheduler";
export type { SchedulerTickResult } from "./scheduler";
export { DEFAULT_SCHEDULES } from "./schedules";
export type { DefaultSchedule } from "./schedules";

// Admin API (background_jobs.view / .manage)
export { listJobs, getJob, retryDeadJob, listSchedules, setScheduleEnabled } from "./admin";
export type { JobView, JobDetailView, ScheduleView } from "./admin";
export { listJobsQuerySchema, jobIdParams, scheduleKeyParams, reasonSchema } from "./schemas";
export type { ListJobsQuery, ReasonInput } from "./schemas";
