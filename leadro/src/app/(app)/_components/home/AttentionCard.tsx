import type { ReactNode } from "react";
import { AlertTriangleIcon, Badge, Card, CheckCircleIcon, ClockIcon, CurrencyIcon, EmptyState, RefreshIcon, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { LateBadge, PriorityBadge } from "../../../_components/JobBadges";
import { addressLine, startOf, type JobRow } from "../../../_lib/job-rows";
import { formatClock, formatShortDate } from "../../../_lib/format";
import type { HomeData } from "../../_lib/home-data";

interface AttentionItem {
  key: string;
  icon: ReactNode;
  tone: "danger" | "warning" | "brand";
  title: string;
  /** Facts shown under the title, each isolated (names and addresses are often left-to-right in a Hebrew page). */
  meta: Array<string | null>;
  badge?: ReactNode;
  href?: string;
  actionLabel?: string;
}

const toneClasses = { danger: "bg-danger-soft text-danger", warning: "bg-warning-soft text-warning", brand: "bg-brand-50 text-brand-700" };

const jobTitle = (job: JobRow, t: TranslateFn) => `#${job.number ?? "—"} · ${job.title ?? t("JOBS.UNTITLED")}`;

/** Builds the list in order of urgency: late arrivals, unassigned work, recovery cases, approvals. At most eight rows. */
function buildItems(data: HomeData, t: TranslateFn, locale: string, timeZone: string): AttentionItem[] {
  const when = (job: JobRow) => {
    const start = startOf(job);
    return start ? `${formatShortDate(start, locale, timeZone)}, ${formatClock(start, locale, timeZone)}` : t("JOBS.NO_TIME_YET");
  };
  const items: AttentionItem[] = [];
  for (const { job, minutes } of data.late) {
    items.push({
      key: `late-${job.id}`,
      icon: <ClockIcon />,
      tone: "danger",
      title: jobTitle(job, t),
      meta: [job.assigneeNames.join(", ") || null, job.customerName, addressLine(job.address)],
      badge: <LateBadge minutes={minutes} t={t} />,
      href: `/jobs?job=${job.id}`,
      actionLabel: t("HOME.ACTION_OPEN"),
    });
  }
  for (const job of data.unassigned.slice(0, 4)) {
    items.push({
      key: `unassigned-${job.id}`,
      icon: <AlertTriangleIcon />,
      tone: "warning",
      title: jobTitle(job, t),
      meta: [t("HOME.NO_TECHNICIAN_YET"), when(job), job.address?.city ?? null],
      badge: <PriorityBadge priority={job.priority} t={t} />,
      href: `/dispatch?job=${job.id}`,
      actionLabel: t("HOME.ACTION_ASSIGN"),
    });
  }
  for (const recoveryCase of (data.openRecoveryCases ?? []).slice(0, 2)) {
    const recommendation = typeof recoveryCase.recommendation === "string" ? recoveryCase.recommendation.toUpperCase() : null;
    items.push({
      key: `case-${String(recoveryCase.id)}`,
      icon: <RefreshIcon />,
      tone: "brand",
      title: t("HOME.RECOVERY_CASE", { number: String(recoveryCase.number ?? "") }),
      meta: [recommendation ? t(`RECOVERY.RECOMMENDATION.${recommendation}`) : null, t(`RECOVERY.STATUS.${String(recoveryCase.status)}`)],
      badge: <Badge>{t(`RECOVERY.PRIORITY.${String(recoveryCase.priority)}`)}</Badge>,
    });
  }
  const approvals = [...(data.approvalsWaiting ?? []), ...(data.myPendingRequests ?? [])];
  for (const request of approvals.slice(0, 2)) {
    const mine = (data.myPendingRequests ?? []).includes(request);
    items.push({
      key: `approval-${String(request.id)}`,
      icon: <CurrencyIcon />,
      tone: "brand",
      title: t(`APPROVAL.SUBJECT.${String(request.subjectType)}`),
      meta: [mine ? t("HOME.APPROVAL_YOURS") : t("HOME.APPROVAL_FOR_YOU"), typeof request.reason === "string" ? request.reason : null],
      badge: <Badge variant="warning">{t("APPROVAL.STATUS.PENDING")}</Badge>,
    });
  }
  return items.slice(0, 8);
}

/** "Needs attention": the few things a manager should act on now, each with its next step. */
export function AttentionCard({ data, t, locale, timeZone }: { data: HomeData; t: TranslateFn; locale: string; timeZone: string }) {
  const items = buildItems(data, t, locale, timeZone);
  return (
    <Card title={t("HOME.ATTENTION_TITLE")} description={t("HOME.ATTENTION_DESCRIPTION")} flush>
      {items.length === 0 ? (
        <EmptyState icon={<CheckCircleIcon width={22} height={22} />} title={t("HOME.ATTENTION_EMPTY_TITLE")} description={t("HOME.ATTENTION_EMPTY_DESCRIPTION")} />
      ) : (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.key} className="flex items-center gap-4 px-5 py-3.5">
              <span className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", toneClasses[item.tone])}>{item.icon}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium text-ink">{item.title}</p>
                  {item.badge}
                </div>
                <p className="mt-0.5 truncate text-xs text-ink-muted">
                  {item.meta
                    .filter((part): part is string => Boolean(part))
                    .map((part, index) => (
                      <span key={index}>
                        {index > 0 ? " · " : null}
                        <bdi>{part}</bdi>
                      </span>
                    ))}
                </p>
              </div>
              {item.href ? (
                <a href={item.href} className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50">
                  {item.actionLabel}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
