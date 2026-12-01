import { Figure, FigurePanel, PageHeader, Tabs } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { listDashboards } from "@/server/analytics";
import { listApprovalQueue } from "@/server/approvals";
import { can } from "@/server/authz";
import type { Actor } from "@/server/core";
import { listReviewFlags } from "@/server/finance-adjustments";
import { listReconciliationExceptions } from "@/server/reconciliation";
import { formatCount } from "../../_lib/format";
import { requireFullSession } from "../../_lib/page-context";
import { DashboardPanels } from "../_components/dashboards/DashboardPanels";
import { loadDashboardPair, loadUnitNames } from "../_lib/dashboard-data";
import { formatDateRange } from "../_lib/kpi-display";
import { AccessDenied } from "../admin/_components/AdminPage";
import { forbiddenAsNull } from "../admin/_lib/options";
import { loadForPage, queryParam } from "../admin/_lib/page-guard";
import { holdsUnitScope } from "../navigation";
import { ApprovalsTab, FINANCE_SUBJECTS } from "./_components/ApprovalsTab";
import { CorrectionsTab, RequestAdjustmentDialog } from "./_components/CorrectionsTab";
import { FlagsTab } from "./_components/FlagsTab";
import { PaymentsTab, RecordPaymentDialog } from "./_components/PaymentsTab";
import { ReconciliationTab } from "./_components/ReconciliationTab";
import { loadJobChoice, visibleFinanceTabs, type FinanceTab } from "./_lib/finance-data";

type SearchParams = Record<string, string | string[] | undefined>;

/** Counts of what is waiting for the viewer (each from its own service; a section the viewer may not read is left out). */
async function waitingCounts(actor: Actor) {
  const [queues, exceptions, flags] = await Promise.all([
    forbiddenAsNull(Promise.all(FINANCE_SUBJECTS.map((subjectType) => listApprovalQueue(actor, { subjectType, limit: 100 })))),
    forbiddenAsNull(listReconciliationExceptions(actor, { state: "unresolved", limit: 100 })),
    forbiddenAsNull(listReviewFlags(actor, { status: "OPEN", limit: 100 })),
  ]);
  const count = (page: { data: unknown[]; page: { nextCursor: string | null } } | null) => (page ? { value: page.data.length, more: page.page.nextCursor !== null } : null);
  return {
    approvals: queues ? { value: queues.reduce((sum, page) => sum + page.data.length, 0), more: queues.some((page) => page.page.nextCursor !== null) } : null,
    exceptions: count(exceptions),
    flags: count(flags),
  };
}

/** Overview: what waits for the viewer, then the finance dashboard's totals and reconciliation figures (spec 13.3). */
async function OverviewTab({ actor, t, locale }: { actor: Actor; t: TranslateFn; locale: string }) {
  const [waiting, dashboards] = await Promise.all([waitingCounts(actor), listDashboards(actor)]);
  const finance = dashboards.find((entry) => entry.id === "finance");
  const pair = finance ? await loadForPage(() => loadDashboardPair(actor, "finance", {})) : null;
  const unitNames = pair && !pair.denied ? await loadUnitNames(actor) : new Map<string, string>();
  const shown = (entry: { value: number; more: boolean } | null) => (entry ? `${formatCount(entry.value, locale)}${entry.more ? "+" : ""}` : null);
  const cells = [
    waiting.approvals ? { id: "approvals", label: t("FINANCE_UI.WAITING_APPROVALS"), value: shown(waiting.approvals), hot: waiting.approvals.value > 0, href: "/finance?tab=approvals" } : null,
    waiting.exceptions ? { id: "exceptions", label: t("FINANCE_UI.WAITING_EXCEPTIONS"), value: shown(waiting.exceptions), hot: waiting.exceptions.value > 0, href: "/finance?tab=reconciliation" } : null,
    waiting.flags ? { id: "flags", label: t("FINANCE_UI.WAITING_FLAGS"), value: shown(waiting.flags), hot: waiting.flags.value > 0, href: "/finance?tab=flags&state=open" } : null,
  ].filter((cell) => cell !== null);

  return (
    <div className="space-y-8">
      {cells.length > 0 ? (
        <FigurePanel label={t("FINANCE_UI.WAITING_TITLE")} columns={cells.length === 2 ? 2 : 3}>
          {cells.map((cell) => (
            <Figure key={cell.id} label={cell.label} value={cell.value ?? "—"} hot={cell.hot} href={cell.href} />
          ))}
        </FigurePanel>
      ) : null}
      {pair && !pair.denied ? (
        <div className="space-y-2">
          <p className="text-sm text-ink-muted">
            {t("FINANCE_UI.DASHBOARD_RANGE")} <bdi>{formatDateRange(pair.data.total.from, pair.data.total.to, locale)}</bdi>
            {" · "}
            <a href="/reports?dashboard=finance" className="font-medium text-teal-700 hover:underline">{t("FINANCE_UI.OPEN_DASHBOARD")}</a>
          </p>
          <DashboardPanels total={pair.data.total} series={pair.data.series} t={t} locale={locale} unitNames={unitNames} sections={["totals", "reconciliation"]} />
        </div>
      ) : (
        <p className="rounded-panel border border-line bg-surface px-5 py-4 text-sm text-ink-muted">{t("FINANCE_UI.NO_DASHBOARD")}</p>
      )}
    </div>
  );
}

/**
 * Finance (spec 5.7): Overview, Payments, Approvals, Refunds & adjustments, Reconciliation and Review flags as link tabs
 * (`?tab=`). Each tab reads its own finance service with the viewer's grants; tabs the viewer cannot read are not offered.
 * The one primary action follows the tab (record a payment, request an adjustment).
 */
export default async function FinancePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { actor, t, locale, timeZone } = await requireFullSession();
  if (!(await holdsUnitScope(actor, "finance_payments.view"))) return <AccessDenied t={t} />;
  const params = await searchParams;
  const tabs = await visibleFinanceTabs(actor);
  const requested = queryParam(params, "tab") as FinanceTab | undefined;
  const tab: FinanceTab = requested && tabs.includes(requested) ? requested : "overview";
  const [mayRecord, mayAdjust] = await Promise.all([can(actor, "finance_payments.create"), can(actor, "finance_adjustments.create")]);
  const needsJob = tab === "corrections" ? mayAdjust.allowed : mayRecord.allowed;
  const choice = needsJob ? await loadJobChoice(actor, t, locale, timeZone) : null;
  const primary = !choice ? null : tab === "corrections" ? <RequestAdjustmentDialog t={t} choice={choice} /> : <RecordPaymentDialog t={t} choice={choice} />;
  const props = { actor, t, locale, timeZone };

  return (
    <div className="mx-auto max-w-[86rem] space-y-5">
      <PageHeader title={t("NAV.FINANCE")} description={t("FINANCE_UI.INTRO")} actions={primary} />
      <Tabs label={t("NAV.FINANCE")} items={tabs.map((id) => ({ id, label: t(`FINANCE_UI.TAB_${id.toUpperCase()}` as "FINANCE_UI.TAB_OVERVIEW"), href: id === "overview" ? "/finance" : `/finance?tab=${id}`, isCurrent: id === tab }))} />
      {tab === "overview" ? <OverviewTab actor={actor} t={t} locale={locale} /> : null}
      {tab === "payments" ? <PaymentsTab {...props} status={queryParam(params, "status")} cursor={queryParam(params, "cursor")} /> : null}
      {tab === "approvals" ? <ApprovalsTab {...props} /> : null}
      {tab === "corrections" ? <CorrectionsTab {...props} /> : null}
      {tab === "reconciliation" ? <ReconciliationTab {...props} state={queryParam(params, "state")} /> : null}
      {tab === "flags" ? <FlagsTab {...props} cursor={queryParam(params, "cursor")} state={queryParam(params, "state")} /> : null}
    </div>
  );
}
