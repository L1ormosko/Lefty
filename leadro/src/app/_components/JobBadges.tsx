import { AlertTriangleIcon, Badge, ClockIcon, Pill, cx, type PillTone } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { isRunningLate, minutesLate } from "@/lib/job-attention";
import type { JobStatusValue } from "@/lib/job-lifecycle";

/**
 * How a job's status reads on the office and field screens (display only; the lifecycle lives in the jobs service):
 * green when done, sun while the technician is on it, coral when something needs fixing, a teal tint when it is booked,
 * grey when nothing will happen. Always a word in the pill, never colour alone.
 */
const STATUS_PILL: Record<JobStatusValue, PillTone> = {
  CREATED: "problem",
  PENDING_ASSIGNMENT: "problem",
  ASSIGNED: "planned",
  SCHEDULED: "planned",
  EN_ROUTE: "field",
  ARRIVED: "field",
  IN_PROGRESS: "field",
  COMPLETED: "done",
  AWAITING_REVIEW: "planned",
  CLOSED: "done",
  CANCELLED: "idle",
  CUSTOMER_UNAVAILABLE: "problem",
  RESCHEDULED: "planned",
  FAILED: "problem",
  ON_HOLD: "idle",
  REQUIRES_RETURN_VISIT: "planned",
};

export function jobPillTone(status: JobStatusValue | null): PillTone {
  return status ? STATUS_PILL[status] : "idle";
}

/** A job's status as a pill (word + colour). */
export function JobStatusBadge({ status, t }: { status: JobStatusValue | null; t: TranslateFn }) {
  if (!status) return null;
  return <Pill tone={jobPillTone(status)}>{t(`JOB.STATUS.${status}`)}</Pill>;
}

/**
 * The one pill a list row needs: "25 min late" when the technician should be there by now, else the status. Late wins
 * because it is the thing to act on.
 */
export function JobStatePill({ job, t, now }: { job: { status: JobStatusValue | null; start: Date | null }; t: TranslateFn; now: Date }) {
  if (isRunningLate(job, now)) return <Pill tone="problem">{t("JOBS.LATE_BY", { minutes: minutesLate(job, now) })}</Pill>;
  return <JobStatusBadge status={job.status} t={t} />;
}

/** Only HIGH and URGENT are worth a badge; normal work carries no extra noise. */
export function PriorityBadge({ priority, t }: { priority: string | null; t: TranslateFn }) {
  if (priority !== "HIGH" && priority !== "URGENT") return null;
  return (
    <Badge variant={priority === "URGENT" ? "danger" : "warning"} icon={<AlertTriangleIcon width={12} height={12} />}>
      {t(`JOB.PRIORITY.${priority}`)}
    </Badge>
  );
}

/** "Running late · 25 min" marker. */
export function LateBadge({ minutes, t }: { minutes: number; t: TranslateFn }) {
  return (
    <Pill tone="problem">
      <ClockIcon width={12} height={12} />
      {t("JOBS.LATE_BY", { minutes })}
    </Pill>
  );
}

// Literal class names (Tailwind only generates classes it can see in the source).
const KIND_CLASSES = ["bg-kind-1", "bg-kind-2", "bg-kind-3", "bg-kind-4", "bg-kind-5", "bg-kind-6"] as const;
const KIND_BORDERS = ["border-kind-1", "border-kind-2", "border-kind-3", "border-kind-4", "border-kind-5", "border-kind-6"] as const;

function kindIndex(jobTypeId: string | null): number {
  if (!jobTypeId) return 0;
  let hash = 0;
  for (const char of jobTypeId) hash = (hash * 33 + (char.codePointAt(0) ?? 0)) >>> 0;
  return hash % KIND_CLASSES.length;
}

/** Background class of a job type's colour: the same type always gets the same colour on every screen. */
export const jobKindClass = (jobTypeId: string | null): string => KIND_CLASSES[kindIndex(jobTypeId)];
/** Border colour class of the same. */
export const jobKindBorder = (jobTypeId: string | null): string => KIND_BORDERS[kindIndex(jobTypeId)];

/** The thin vertical colour bar of a job type next to a visit (decorative: the title names the work). */
export function TypeBar({ jobTypeId, className }: { jobTypeId: string | null; className?: string }) {
  return <span aria-hidden="true" className={cx("block w-1 shrink-0 self-stretch rounded-full", jobKindClass(jobTypeId), className)} />;
}
