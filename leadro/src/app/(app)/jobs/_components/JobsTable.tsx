import { EmptyState, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { JobStatePill, PriorityBadge, TypeBar } from "../../../_components/JobBadges";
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
 * The jobs list: one dense row per job, built to scan (time, the job with its type colour, customer and place,
 * technician, one status pill — "25 min late" when that is what matters). The job title is the link to the drawer, so
 * the table stays a plain table for screen readers and the link carries the job's name.
 */
export function JobsTable({ rows, t, locale, timeZone, hrefOf, selectedId, emptyTitle, emptyDescription }: JobsTableProps) {
  const now = new Date();
  const header = "px-4 pb-2 pt-3 text-start text-xs font-medium text-ink-muted";
  return (
    <div className="overflow-x-auto rounded-panel border border-line bg-surface">
      {rows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <table className="w-full min-w-[56rem] border-collapse text-sm">
          <caption className="sr-only">{t("NAV.JOBS")}</caption>
          <thead className="border-b border-line">
            <tr>
              <th scope="col" className={cx(header, "w-40")}>{t("JOBS.COL_WHEN")}</th>
              <th scope="col" className={header}>{t("JOBS.COL_JOB")}</th>
              <th scope="col" className={header}>{t("JOBS.COL_CUSTOMER")}</th>
              <th scope="col" className={header}>{t("JOBS.TECHNICIAN")}</th>
              <th scope="col" className={cx(header, "w-36")}>{t("JOBS.COL_STATUS")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const start = startOf(row);
              const end = endOf(row);
              const selected = selectedId === row.id;
              return (
                <tr key={row.id} className={cx("border-t border-line/70 first:border-t-0", selected ? "bg-teal-50" : "hover:bg-surface-subtle")}>
                  <td className="whitespace-nowrap px-4 py-2.5 align-middle">
                    {start && end ? (
                      <>
                        <span className="block font-semibold text-ink">{formatClockRange(start, end, locale, timeZone)}</span>
                        <span className="block text-xs text-ink-muted">{formatShortDate(start, locale, timeZone)}</span>
                      </>
                    ) : (
                      <span className="text-ink-muted">{t("JOBS.NO_TIME_YET")}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    <span className="flex items-stretch gap-2.5">
                      <TypeBar jobTypeId={row.jobTypeId} />
                      <span className="min-w-0">
                        <a href={hrefOf(row)} dir="auto" aria-current={selected ? "true" : undefined} className="font-medium text-ink hover:text-teal-700 hover:underline rtl:text-right">
                          {row.title ?? t("JOBS.UNTITLED")}
                        </a>
                        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                          <span dir="ltr">#{row.number ?? "—"}</span>
                          <PriorityBadge priority={row.priority} t={t} />
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    <span className="block text-ink">{row.customerName ?? t("ADMIN.HIDDEN_FIELD")}</span>
                    <span className="block text-xs text-ink-muted">{row.address ? <bdi>{`${row.address.line1}, ${row.address.city}`}</bdi> : ""}</span>
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    {row.assigneeNames[0] ? (
                      <span className="text-ink">{row.assigneeNames.join(", ")}</span>
                    ) : row.assigneeIds.length > 0 ? (
                      <span className="text-ink-muted">{t("ADMIN.HIDDEN_FIELD")}</span>
                    ) : (
                      <span className="text-coral-ink">{t("JOBS.NOBODY_YET")}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    <JobStatePill job={{ status: row.status, start }} t={t} now={now} />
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
