import { PageHeader, Tabs } from "@/components/ui";
import { can } from "@/server/authz";
import { listDashboards } from "@/server/analytics";
import { requireFullSession } from "../../_lib/page-context";
import { AccessDenied } from "../admin/_components/AdminPage";
import { queryParam } from "../admin/_lib/page-guard";
import { BuilderTab } from "./_components/BuilderTab";
import { DashboardsTab } from "./_components/DashboardsTab";
import type { SearchParams } from "./_lib/report-builder";

/**
 * Reports (spec Part 13, §5.7 "Export authorized reports"): the dashboards the viewer may open and the report builder with
 * saved views and CSV export. Two link tabs; each tab's state is in the URL. Every number and row comes from the analytics
 * and reports services with the viewer's own grants.
 */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { actor, t, locale, timeZone } = await requireFullSession();
  const params = await searchParams;
  const [dashboards, builder] = await Promise.all([listDashboards(actor), can(actor, "reports.view")]);
  const mayDashboards = dashboards.length > 0;
  if (!mayDashboards && !builder.allowed) return <AccessDenied t={t} />;
  const requested = queryParam(params, "tab");
  const tab = requested === "builder" && builder.allowed ? "builder" : mayDashboards ? "dashboards" : "builder";

  return (
    <div className="mx-auto max-w-[86rem] space-y-5">
      <PageHeader title={t("NAV.REPORTS")} description={t("REPORTS.INTRO")} />
      <Tabs
        label={t("NAV.REPORTS")}
        items={[
          ...(mayDashboards ? [{ id: "dashboards", label: t("REPORTS.DASHBOARDS"), href: "/reports", isCurrent: tab === "dashboards" }] : []),
          ...(builder.allowed ? [{ id: "builder", label: t("REPORTS.BUILDER"), href: "/reports?tab=builder", isCurrent: tab === "builder" }] : []),
        ]}
      />
      {tab === "dashboards" ? (
        <DashboardsTab actor={actor} t={t} locale={locale} dashboard={queryParam(params, "dashboard")} from={queryParam(params, "from")} to={queryParam(params, "to")} />
      ) : (
        <BuilderTab actor={actor} t={t} locale={locale} timeZone={timeZone} params={params} />
      )}
    </div>
  );
}
