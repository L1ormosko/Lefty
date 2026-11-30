import { DatePicker, PageHeader, SearchIcon, Select, Tabs, TextInput, Toolbar, buttonClass } from "@/components/ui";
import { JOB_STATUSES } from "@/lib/job-lifecycle";
import { isRunningLate } from "@/lib/job-attention";
import { listJobs } from "@/server/jobs";
import { JobStatusBadge, PriorityBadge } from "../../_components/JobBadges";
import { loadEmployeeNames, startOf, toJobRows } from "../../_lib/job-rows";
import { requireFullSession } from "../../_lib/page-context";
import { RouteDrawer } from "../_components/RouteDrawer";
import { JobActions } from "../_components/job-detail/JobActions";
import { JobDetailPanel } from "../_components/job-detail/JobDetailPanel";
import { loadJobDetail } from "../_lib/job-detail";
import { AccessDenied } from "../admin/_components/AdminPage";
import { CursorPager } from "../admin/_components/CursorPager";
import { loadActiveUnits } from "../admin/_lib/options";
import { loadForPage } from "../admin/_lib/page-guard";
import { holdsUnitScope } from "../navigation";
import { JobsTable } from "./_components/JobsTable";
import { jobsHref, readFilters, toListQuery, type SearchParams } from "./_lib/jobs-query";

/**
 * Jobs (§5.4 / §5.5): every job in the viewer's scope with views (today, unassigned, late), search and filters in the
 * URL, and a drawer (`?job=`) with the details, the status trail and the allowed actions. Reads `listJobs` / `getJob`.
 */
export default async function JobsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { actor, t, locale, timeZone } = await requireFullSession();
  if (!(await holdsUnitScope(actor, "jobs.view"))) return <AccessDenied t={t} />;
  const filters = readFilters(await searchParams);
  const now = new Date();

  const loaded = await loadForPage(() => listJobs(actor, toListQuery(filters, timeZone, now)));
  if (loaded.denied) return <AccessDenied t={t} />;
  const [names, branches, detail] = await Promise.all([
    loadEmployeeNames(actor),
    loadActiveUnits(actor, { type: "BRANCH" }),
    filters.job ? loadJobDetail(actor, filters.job) : Promise.resolve(null),
  ]);
  let rows = await toJobRows(actor, loaded.data.data, names);
  if (filters.view === "today" || filters.view === "late") rows = rows.sort((a, b) => (startOf(a)?.getTime() ?? 0) - (startOf(b)?.getTime() ?? 0));
  if (filters.view === "late") rows = rows.filter((row) => isRunningLate({ status: row.status, start: startOf(row) }, now));

  const keep = { q: filters.q, status: filters.status, date: filters.date, unit: filters.unit, tech: filters.tech };
  const listHref = jobsHref({ view: filters.view, ...keep, cursor: filters.cursor });
  const filtered = Object.values(keep).some(Boolean);

  return (
    <div className="mx-auto max-w-[86rem] space-y-5">
      <PageHeader title={t("NAV.JOBS")} description={t("JOBS.INTRO")} actions={<a href="/dispatch" className={buttonClass("primary")}>{t("HOME.OPEN_DISPATCH")}</a>} />

      <Tabs
        label={t("JOBS.VIEWS")}
        items={(["all", "today", "unassigned", "late"] as const).map((view) => ({ id: view, label: t(`JOBS.VIEW_${view.toUpperCase()}`), href: jobsHref({ view, ...keep }), isCurrent: filters.view === view }))}
      />

      <form action="/jobs" method="get">
        {filters.view !== "all" ? <input type="hidden" name="view" value={filters.view} /> : null}
        <Toolbar
          label={t("COMMON.FILTER")}
          end={
            <>
              {filtered ? (
                <a href={jobsHref({ view: filters.view })} className={buttonClass("ghost")}>
                  {t("JOBS.CLEAR_FILTERS")}
                </a>
              ) : null}
              <button type="submit" className={buttonClass("secondary")}>
                {t("JOBS.APPLY_FILTERS")}
              </button>
            </>
          }
        >
          <div className="relative w-full sm:w-64">
            <label htmlFor="jobs-q" className="sr-only">{t("SHELL.SEARCH_LABEL")}</label>
            <SearchIcon className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
            <TextInput id="jobs-q" name="q" type="search" defaultValue={filters.q} placeholder={t("SHELL.SEARCH_PLACEHOLDER")} className="ps-9" />
          </div>
          <div className="w-40">
            <label htmlFor="jobs-status" className="sr-only">{t("JOBS.COL_STATUS")}</label>
            <Select id="jobs-status" name="status" defaultValue={filters.status ?? ""} placeholder={t("JOBS.ANY_STATUS")} options={JOB_STATUSES.map((status) => ({ value: status, label: t(`JOB.STATUS.${status}`) }))} />
          </div>
          <div className="w-40">
            <label htmlFor="jobs-date" className="sr-only">{t("JOBS.DATE")}</label>
            <DatePicker id="jobs-date" name="date" defaultValue={filters.date} />
          </div>
          {branches.length > 0 ? (
            <div className="w-44">
              <label htmlFor="jobs-unit" className="sr-only">{t("JOBS.BRANCH")}</label>
              <Select id="jobs-unit" name="unit" defaultValue={filters.unit ?? ""} placeholder={t("JOBS.ANY_BRANCH")} options={branches.map((unit) => ({ value: unit.id, label: unit.name }))} />
            </div>
          ) : null}
          <div className="w-44">
            <label htmlFor="jobs-tech" className="sr-only">{t("JOBS.TECHNICIAN")}</label>
            <Select id="jobs-tech" name="tech" defaultValue={filters.tech ?? ""} placeholder={t("JOBS.ANY_TECHNICIAN")} options={[...names].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, locale))} />
          </div>
        </Toolbar>
      </form>

      <JobsTable
        rows={rows}
        t={t}
        locale={locale}
        timeZone={timeZone}
        selectedId={filters.job}
        hrefOf={(row) => jobsHref({ view: filters.view, ...keep, cursor: filters.cursor, job: row.id })}
        emptyTitle={t(filters.view === "late" ? "JOBS.EMPTY_LATE_TITLE" : filtered ? "JOBS.EMPTY_FILTERED_TITLE" : "JOBS.EMPTY_TITLE")}
        emptyDescription={t(filters.view === "late" ? "JOBS.EMPTY_LATE_DESCRIPTION" : filtered ? "JOBS.EMPTY_FILTERED_DESCRIPTION" : "JOBS.EMPTY_DESCRIPTION")}
      />
      {filters.view === "all" || filters.view === "unassigned" ? (
        <CursorPager t={t} path="/jobs" params={{ view: filters.view === "all" ? undefined : filters.view, ...keep }} cursor={filters.cursor} nextCursor={loaded.data.page.nextCursor} />
      ) : null}

      {detail ? (
        <RouteDrawer
          title={`#${detail.job.number ?? "—"} · ${detail.job.title ?? t("JOBS.UNTITLED")}`}
          subtitle={
            <span className="flex flex-wrap items-center gap-2">
              <JobStatusBadge status={detail.job.status} t={t} />
              <PriorityBadge priority={detail.job.priority} t={t} />
            </span>
          }
          closeLabel={t("COMMON.CLOSE")}
          closeHref={listHref}
          footer={<JobActions detail={detail} t={t} timeZone={timeZone} />}
        >
          <JobDetailPanel detail={detail} t={t} locale={locale} timeZone={timeZone} />
        </RouteDrawer>
      ) : null}
    </div>
  );
}
