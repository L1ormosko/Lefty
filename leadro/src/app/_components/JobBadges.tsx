import { AlertTriangleIcon, Badge, ClockIcon, StatusBadge } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { jobStatusTone } from "@/lib/job-attention";
import type { JobStatusValue } from "@/lib/job-lifecycle";

/** A job's status as colour + icon + word (never colour alone). */
export function JobStatusBadge({ status, t }: { status: JobStatusValue | null; t: TranslateFn }) {
  if (!status) return null;
  return <StatusBadge tone={jobStatusTone(status)} label={t(`JOB.STATUS.${status}`)} />;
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
    <Badge variant="danger" icon={<ClockIcon width={12} height={12} />}>
      {t("JOBS.LATE_BY", { minutes })}
    </Badge>
  );
}
