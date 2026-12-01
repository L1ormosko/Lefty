import { EmptyState, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { formatRelativeTime } from "../../../_lib/format";
import { isFollowUpDue, leadName, type LeadRow, type LeadSourceFacts } from "../_lib/lead-rows";
import { LeadStatusPill } from "./LeadBadges";

export interface LeadsTableProps {
  rows: LeadRow[];
  sources: Map<string, LeadSourceFacts>;
  ownerNames: Map<string, string>;
  t: TranslateFn;
  locale: string;
  timeZone: string;
  hrefOf: (row: LeadRow) => string;
  selectedId?: string;
  emptyTitle: string;
  emptyDescription: string;
}

/**
 * The lead queue: one row per lead, built to scan (who and what, where it came from, how old it is, when to call next,
 * who owns it, one status pill). The contact's name is the link to the drawer. A follow-up that is due reads in coral.
 */
export function LeadsTable({ rows, sources, ownerNames, t, locale, timeZone, hrefOf, selectedId, emptyTitle, emptyDescription }: LeadsTableProps) {
  const now = new Date();
  const header = "px-4 pb-2 pt-3 text-start text-xs font-medium text-ink-muted";
  return (
    <div className="overflow-x-auto rounded-panel border border-line bg-surface">
      {rows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <table className="w-full min-w-[60rem] border-collapse text-sm">
          <caption className="sr-only">{t("NAV.LEADS")}</caption>
          <thead className="border-b border-line">
            <tr>
              <th scope="col" className={header}>{t("LEADS.COL_LEAD")}</th>
              <th scope="col" className={cx(header, "w-40")}>{t("LEAD.SOURCE")}</th>
              <th scope="col" className={cx(header, "w-32")}>{t("LEADS.COL_RECEIVED")}</th>
              <th scope="col" className={cx(header, "w-40")}>{t("LEAD.FOLLOW_UP")}</th>
              <th scope="col" className={cx(header, "w-40")}>{t("LEAD.OWNER")}</th>
              <th scope="col" className={cx(header, "w-40")}>{t("LEAD.STATUS")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const selected = selectedId === row.id;
              const source = row.sourceId ? sources.get(row.sourceId) : undefined;
              const due = isFollowUpDue(row, now);
              return (
                <tr key={row.id} className={cx("border-t border-line/70 first:border-t-0", selected ? "bg-teal-50" : "hover:bg-surface-subtle")}>
                  <td className="px-4 py-2.5 align-middle">
                    <a href={hrefOf(row)} aria-current={selected ? "true" : undefined} className="font-medium text-ink hover:text-teal-700 hover:underline">
                      <bdi>{leadName(row)}</bdi>
                    </a>
                    <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
                      <span dir="ltr" className="shrink-0">#{row.number ?? "—"}</span>
                      {row.requestedWork ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span dir="auto" className="truncate">{row.requestedWork}</span>
                        </>
                      ) : null}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 align-middle text-ink">{source ? t(`LEAD.SOURCE_TYPE_${source.type}`) : <span className="text-ink-muted">{t("LEADS.NO_SOURCE")}</span>}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 align-middle text-ink-muted">{row.createdAt ? formatRelativeTime(row.createdAt, locale, timeZone, now) : "—"}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 align-middle">
                    {row.nextFollowUpAt ? (
                      <span className={due ? "font-medium text-coral-ink" : "text-ink"}>
                        {due ? `${t("LEADS.DUE")} · ` : ""}
                        {formatRelativeTime(row.nextFollowUpAt, locale, timeZone, now)}
                      </span>
                    ) : (
                      <span className="text-ink-muted">{t("LEADS.NOT_SET")}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    {row.ownerId ? (
                      <span className="text-ink">{ownerNames.get(row.ownerId) ?? t("ADMIN.HIDDEN_FIELD")}</span>
                    ) : (
                      <span className="text-ink-muted">{t("LEAD.NO_OWNER")}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    <LeadStatusPill status={row.status} t={t} />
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
