import { Avatar, EmptyState, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { isRunningLate, minutesLate } from "@/lib/job-attention";
import { JobStatusBadge, LateBadge, PriorityBadge } from "../../../_components/JobBadges";
import { formatClockRange, formatShortDate } from "../../../_lib/format";
import { endOf, startOf, type JobRow } from "../../../_lib/job-rows";

export interface JobsTableProps {
  rows: JobRow[];
  t: TranslateFn;
  locale: string;
  timeZone: string;
  /** Link that opens a row's drawer (keeps the filters). */
  hrefOf: (row: JobRow) => string;
  selectedId?: string;
  emptyTitle: string;
  emptyDescription: string;
}

/**
 * The jobs list: one row per job, scannable (time, job, customer and place, technician, status). The whole row is one
 * link to the drawer, so the table stays a plain table for screen readers and the link carries the job's name.
 */
export function JobsTable({ rows, t, locale, timeZone, hrefOf, selectedId, emptyTitle, emptyDescription }: JobsTableProps) {
  const now = new Date();
  const header = "border-b border-line px-4 py-2.5 text-start text-xs font-semibold uppercase tracking-wide text-ink-muted";
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
      {rows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <table className="w-full min-w-[56rem] border-collapse text-sm">
          <caption className="sr-only">{t("NAV.JOBS")}</caption>
          <thead className="bg-surface-subtle">
            <tr>
              <th scope="col" className={header}>{t("JOBS.COL_WHEN")}</th>
              <th scope="col" className={header}>{t("JOBS.COL_JOB")}</th>
              <th scope="col" className={header}>{t("JOBS.COL_CUSTOMER")}</th>
              <th scope="col" className={header}>{t("JOBS.TECHNICIAN")}</th>
              <th scope="col" className={header}>{t("JOBS.COL_STATUS")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const start = startOf(row);
              const end = endOf(row);
              const late = isRunningLate({ status: row.status, start }, now);
              return (
                <tr key={row.id} className={cx("border-t border-line first:border-t-0 hover:bg-surface-subtle", selectedId === row.id && "bg-brand-50/60")}>
                  <td className="whitespace-nowrap px-4 py-3 align-top">
                    {start && end ? (
                      <>
                        <span className="block font-medium tabular-nums text-ink">{formatClockRange(start, end, locale, timeZone)}</span>
                        <span className="block text-xs text-ink-muted">{formatShortDate(start, locale, timeZone)}</span>
                      </>
                    ) : (
                      <span className="text-ink-muted">{t("JOBS.NO_TIME_YET")}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <a href={hrefOf(row)} className="font-medium text-ink hover:text-brand-700 hover:underline">
                      {row.title ?? t("JOBS.UNTITLED")}
                    </a>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                      <span dir="ltr">#{row.number ?? "—"}</span>
                      <PriorityBadge priority={row.priority} t={t} />
                    </span>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <span className="block text-ink">{row.customerName ?? t("ADMIN.HIDDEN_FIELD")}</span>
                    <span className="block text-xs text-ink-muted">{row.address ? <bdi>{`${row.address.line1}, ${row.address.city}`}</bdi> : ""}</span>
                  </td>
                  <td className="px-4 py-3 align-top">
                    {row.assigneeNames[0] ? (
                      <span className="flex items-center gap-2">
                        <Avatar name={row.assigneeNames[0]} size="sm" />
                        <span className="text-ink">{row.assigneeNames.join(", ")}</span>
                      </span>
                    ) : row.assigneeIds.length > 0 ? (
                      <span className="text-ink-muted">{t("ADMIN.HIDDEN_FIELD")}</span>
                    ) : (
                      <span className="text-ink-muted">{t("JOBS.NOBODY_YET")}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <JobStatusBadge status={row.status} t={t} />
                      {late ? <LateBadge minutes={minutesLate({ status: row.status, start }, now)} t={t} /> : null}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
