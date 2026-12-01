import { PageHeader, SearchIcon, Tabs, TextInput, Toolbar, buttonClass } from "@/components/ui";
import { listLeads } from "@/server/leads";
import { loadPeopleWithViewer } from "../_lib/people";
import { requireFullSession } from "../../_lib/page-context";
import { LeadsSectionNav } from "../_components/LeadsSectionNav";
import { RouteDrawer } from "../_components/RouteDrawer";
import { AccessDenied } from "../admin/_components/AdminPage";
import { CursorPager } from "../admin/_components/CursorPager";
import { loadForPage } from "../admin/_lib/page-guard";
import { holdsUnitScope } from "../navigation";
import { LeadActions } from "./_components/LeadActions";
import { LeadStatusPill } from "./_components/LeadBadges";
import { LeadDetailPanel } from "./_components/LeadDetailPanel";
import { LeadsTable } from "./_components/LeadsTable";
import { loadLeadDetail } from "./_lib/lead-detail";
import { leadName, loadLeadSources, toLeadRow, withCustomerFacts } from "./_lib/lead-rows";
import { LEAD_QUEUES, WAITING_FOR_OWNER, leadsHref, readLeadFilters, toLeadsQuery, type SearchParams } from "./_lib/leads-query";

/**
 * Leads (§5.6 Lead Operations workspace): the lead queues as tabs (new, unassigned, mine, contact due, all), search in the
 * URL, and a drawer (`?lead=`) with the contact, the contact history and the next steps. Reads `listLeads` / `getLead`;
 * every action is one leads service call with the viewer's authority.
 */
export default async function LeadsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { actor, t, locale, timeZone } = await requireFullSession();
  if (!(await holdsUnitScope(actor, "leads.view"))) return <AccessDenied t={t} />;
  const filters = readLeadFilters(await searchParams);

  const loaded = await loadForPage(() => listLeads(actor, toLeadsQuery(filters)));
  if (loaded.denied) return <AccessDenied t={t} />;
  const [names, sources, detail] = await Promise.all([
    loadPeopleWithViewer(actor).then((people) => people.byEmployee),
    loadLeadSources(actor),
    filters.lead ? loadLeadDetail(actor, filters.lead) : Promise.resolve(null),
  ]);
  let rows = await withCustomerFacts(actor, loaded.data.data.map(toLeadRow));
  if (filters.queue === "unassigned") rows = rows.filter((row) => row.status !== null && WAITING_FOR_OWNER.includes(row.status));

  const queues = LEAD_QUEUES.filter((queue) => queue !== "mine" || actor.employeeId !== null);
  const keep = { queue: filters.queue, q: filters.q };
  const listHref = leadsHref({ ...keep, cursor: filters.cursor });

  return (
    <div className="mx-auto max-w-[86rem] space-y-5">
      <LeadsSectionNav actor={actor} t={t} current="leads" />
      <PageHeader title={t("NAV.LEADS")} description={t("LEADS.INTRO")} />

      <Tabs
        label={t("LEADS.QUEUES")}
        items={queues.map((queue) => ({ id: queue, label: t(`LEADS.QUEUE_${queue.toUpperCase()}`), href: leadsHref({ queue, q: filters.q }), isCurrent: filters.queue === queue }))}
      />

      <form action="/leads" method="get">
        {filters.queue !== "new" ? <input type="hidden" name="queue" value={filters.queue} /> : null}
        <Toolbar
          label={t("COMMON.FILTER")}
          end={
            <>
              {filters.q ? (
                <a href={leadsHref({ queue: filters.queue })} className={buttonClass("ghost")}>
                  {t("JOBS.CLEAR_FILTERS")}
                </a>
              ) : null}
              <button type="submit" className={buttonClass("secondary")}>
                {t("COMMON.SEARCH")}
              </button>
            </>
          }
        >
          <div className="relative w-full sm:w-96">
            <label htmlFor="leads-q" className="sr-only">{t("LEAD.SEARCH_PLACEHOLDER")}</label>
            <SearchIcon className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
            <TextInput id="leads-q" name="q" type="search" defaultValue={filters.q} placeholder={t("LEAD.SEARCH_PLACEHOLDER")} className="ps-9" />
          </div>
        </Toolbar>
      </form>

      <LeadsTable
        rows={rows}
        sources={sources}
        ownerNames={names}
        t={t}
        locale={locale}
        timeZone={timeZone}
        selectedId={filters.lead}
        hrefOf={(row) => leadsHref({ ...keep, cursor: filters.cursor, lead: row.id })}
        emptyTitle={t(filters.q ? "LEAD.EMPTY_FILTERED" : `LEADS.EMPTY_${filters.queue.toUpperCase()}_TITLE`)}
        emptyDescription={t(filters.q ? "LEADS.EMPTY_FILTERED_DESCRIPTION" : `LEADS.EMPTY_${filters.queue.toUpperCase()}_DESCRIPTION`)}
      />
      <CursorPager t={t} path="/leads" params={{ queue: filters.queue === "new" ? undefined : filters.queue, q: filters.q }} cursor={filters.cursor} nextCursor={loaded.data.page.nextCursor} />

      {detail ? (
        <RouteDrawer
          // The name is isolated (FSI … PDI) so "Isabel T." keeps its period on the right side in a Hebrew title.
          title={`#${detail.lead.number ?? "—"} · \u2068${leadName(detail.lead)}\u2069`}
          subtitle={<LeadStatusPill status={detail.lead.status} t={t} />}
          closeLabel={t("COMMON.CLOSE")}
          closeHref={listHref}
          footer={<LeadActions detail={detail} t={t} timeZone={timeZone} />}
        >
          <LeadDetailPanel detail={detail} t={t} locale={locale} timeZone={timeZone} />
        </RouteDrawer>
      ) : null}
    </div>
  );
}
