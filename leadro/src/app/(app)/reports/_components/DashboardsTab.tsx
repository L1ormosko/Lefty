import { DatePicker, EmptyState, buttonClass, cx, focusRing } from "@/components/ui";
import type { MessageKey, TranslateFn } from "@/lib/i18n";
import { listDashboards } from "@/server/analytics";
import type { Actor } from "@/server/core";
import { DashboardPanels } from "../../_components/dashboards/DashboardPanels";
import { loadDashboardPair, loadSourceNames, loadUnitNames } from "../../_lib/dashboard-data";
import { formatDateRange } from "../../_lib/kpi-display";
import { AccessDenied } from "../../admin/_components/AdminPage";
import { loadForPage } from "../../admin/_lib/page-guard";

const isDate = (value: string | undefined): value is string => value !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** The order people read dashboards in, top-down (spec 13.1-13.3); the service decides which of them the viewer gets. */
const ORDER = ["executive", "operational", "finance", "lead", "state_regional", "city_branch"];

/**
 * Dashboards (spec Part 13): a picker of the dashboards the viewer may open (`listDashboards`) and the chosen one rendered
 * from `getDashboard` as panels. The range is in the URL (`from` / `to`, tenant-local dates); without one the dashboard's
 * own default range applies.
 */
export async function DashboardsTab({ actor, t, locale, dashboard, from, to }: { actor: Actor; t: TranslateFn; locale: string; dashboard?: string; from?: string; to?: string }) {
  const available = (await listDashboards(actor)).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  if (available.length === 0) {
    return (
      <div className="rounded-panel border border-line bg-surface">
        <EmptyState title={t("REPORTS.NO_DASHBOARDS_TITLE")} description={t("REPORTS.NO_DASHBOARDS_DESCRIPTION")} />
      </div>
    );
  }
  const current = available.find((entry) => entry.id === dashboard) ?? available[0];
  if (!current) return null;
  const range = isDate(from) && isDate(to) && from <= to ? { from, to } : {};
  const loaded = await loadForPage(() => loadDashboardPair(actor, current.id, range));
  if (loaded.denied) return <AccessDenied t={t} />;
  const { total, series } = loaded.data;
  const [unitNames, sourceNames] = await Promise.all([loadUnitNames(actor), current.family === "LEAD" || current.family === "EXECUTIVE" ? loadSourceNames(actor) : Promise.resolve(new Map<string, string>())]);
  const hrefOf = (id: string) => `/reports?dashboard=${id}${range.from ? `&from=${range.from}&to=${range.to}` : ""}`;

  return (
    <div className="space-y-6">
      <nav aria-label={t("REPORTS.DASHBOARDS")} className="flex flex-wrap gap-2">
        {available.map((entry) => (
          <a
            key={entry.id}
            href={hrefOf(entry.id)}
            aria-current={entry.id === current.id ? "page" : undefined}
            className={cx(
              "inline-flex h-9 items-center rounded-full border px-4 text-sm",
              focusRing,
              entry.id === current.id ? "border-deep bg-deep font-semibold text-white" : "border-line bg-surface text-ink hover:border-line-strong",
            )}
          >
            {t(entry.labelKey as MessageKey)}
          </a>
        ))}
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <h2 className="text-xl font-semibold text-ink">{t(current.labelKey as MessageKey)}</h2>
          <p className="mt-1 text-sm text-ink-muted">
            <bdi>{formatDateRange(total.from, total.to, locale)}</bdi>
            {" · "}
            {t("REPORTS.SCOPE_NOTE")}
          </p>
        </div>
        <form action="/reports" method="get" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="dashboard" value={current.id} />
          <div className="w-40">
            <label htmlFor="range-from" className="mb-1 block text-xs text-ink-muted">{t("REPORTS.FROM")}</label>
            <DatePicker id="range-from" name="from" defaultValue={total.from} />
          </div>
          <div className="w-40">
            <label htmlFor="range-to" className="mb-1 block text-xs text-ink-muted">{t("REPORTS.TO")}</label>
            <DatePicker id="range-to" name="to" defaultValue={total.to} />
          </div>
          <button type="submit" className={buttonClass("secondary")}>{t("REPORTS.APPLY_RANGE")}</button>
        </form>
      </div>

      <DashboardPanels total={total} series={series} t={t} locale={locale} unitNames={unitNames} sourceNames={sourceNames} />
    </div>
  );
}
