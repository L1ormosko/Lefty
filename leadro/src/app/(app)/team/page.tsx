import Link from "next/link";
import { Avatar, PageHeader, SearchIcon, Select, TextInput, Toolbar, buttonClass, cx, focusRing } from "@/components/ui";
import { can } from "@/server/authz";
import { listEmployees } from "@/server/employees";
import { requireFullSession } from "../../_lib/page-context";
import { PeopleStatusPill } from "../../_components/people/PeopleBits";
import { ListTable } from "../_components/ListTable";
import { AccessDenied } from "../admin/_components/AdminPage";
import { CursorPager } from "../admin/_components/CursorPager";
import { fullNameOf, type SearchParams } from "../admin/_lib/format";
import { loadActiveUnits, unitOptions } from "../admin/_lib/options";
import { loadForPage, queryParam } from "../admin/_lib/page-guard";
import { canSeeAdminModule } from "../navigation";

const STATUSES = ["ACTIVE", "ON_LEAVE", "TERMINATED"] as const;

/**
 * Team (spec 5.8): the employee directory of the viewer's scope (`listEmployees`, rows already scoped and field-projected),
 * each person opening the employee hub (profile, qualifications, training, development, challenges). Company set-up of the
 * record itself stays under the gear menu's employee screens.
 */
export default async function TeamPage({ searchParams }: { searchParams: SearchParams }) {
  const { actor, t } = await requireFullSession();
  if (!(await canSeeAdminModule(actor, "employees", "employees.edit"))) return <AccessDenied t={t} />;
  const query = await searchParams;
  const search = queryParam(query, "search");
  const unit = queryParam(query, "unit");
  const status = STATUSES.find((value) => value === queryParam(query, "status"));
  const cursor = queryParam(query, "cursor");
  const loaded = await loadForPage(() => listEmployees(actor, { limit: 25, cursor, search, status, orgUnitId: unit }));
  if (loaded.denied) return <AccessDenied t={t} />;
  const [units, mayCatalog] = await Promise.all([loadActiveUnits(actor), can(actor, "training.view")]);
  const unitName = new Map(units.map((candidate) => [candidate.id, candidate.name]));
  const hidden = t("ADMIN.HIDDEN_FIELD");
  const rows = loaded.data.data;

  return (
    <div className="mx-auto max-w-[86rem] space-y-5">
      <PageHeader title={t("NAV.TEAM")} description={t("PEOPLE.TEAM_INTRO")} actions={mayCatalog.allowed ? <Link href="/team/training" className={buttonClass("secondary")}>{t("PEOPLE.TRAINING_CATALOG")}</Link> : undefined} />
      <form action="/team" method="get">
        <Toolbar
          label={t("COMMON.FILTER")}
          end={
            <button type="submit" className={buttonClass("secondary")}>
              {t("JOBS.APPLY_FILTERS")}
            </button>
          }
        >
          <div className="relative w-full sm:w-64">
            <label htmlFor="team-q" className="sr-only">{t("COMMON.SEARCH")}</label>
            <SearchIcon className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
            <TextInput id="team-q" name="search" type="search" defaultValue={search} placeholder={t("PEOPLE.SEARCH_PLACEHOLDER")} className="ps-9" />
          </div>
          <div className="w-44">
            <label htmlFor="team-status" className="sr-only">{t("ADMIN.STATUS")}</label>
            <Select id="team-status" name="status" defaultValue={status ?? ""} placeholder={t("ADMIN.ALL_STATUSES")} options={STATUSES.map((value) => ({ value, label: t(`ADMIN.EMPLOYEE_STATUS_${value}`) }))} />
          </div>
          <div className="w-52">
            <label htmlFor="team-unit" className="sr-only">{t("ADMIN.EMPLOYEES_FILTER_UNIT")}</label>
            <Select id="team-unit" name="unit" defaultValue={unit ?? ""} placeholder={t("ADMIN.EMPLOYEES_ALL_UNITS")} options={unitOptions(units, t)} />
          </div>
        </Toolbar>
      </form>
      <ListTable
        caption={t("NAV.TEAM")}
        rows={rows}
        rowKey={(row) => String(row.id)}
        emptyTitle={t("ADMIN.EMPLOYEES_EMPTY_TITLE")}
        emptyDescription={t(search || status || unit ? "ADMIN.EMPLOYEES_EMPTY_FILTERED" : "ADMIN.EMPLOYEES_EMPTY_DESCRIPTION")}
        columns={[
          {
            key: "name",
            header: t("ADMIN.EMPLOYEE_NAME"),
            cell: (row) => {
              const name = row.firstName === undefined ? hidden : fullNameOf(row);
              return (
                <a href={`/team/${String(row.id)}`} className={cx("-my-1 inline-flex items-center gap-3 rounded-lg py-1 font-medium text-ink hover:text-teal-700", focusRing)}>
                  <Avatar name={name} size="sm" />
                  <bdi>{name}</bdi>
                </a>
              );
            },
          },
          { key: "number", header: t("ADMIN.EMPLOYEE_NUMBER"), cell: (row) => <span dir="ltr" className="tabular-nums text-ink-muted">{row.employeeNumber === undefined ? hidden : String(row.employeeNumber ?? "—")}</span> },
          { key: "title", header: t("ADMIN.EMPLOYEE_JOB_TITLE"), cell: (row) => <span className="text-ink-muted">{row.jobTitle === undefined ? hidden : String(row.jobTitle ?? "—")}</span> },
          {
            key: "unit",
            header: t("ADMIN.EMPLOYEE_TEAM"),
            cell: (row) => {
              const ids = row.currentOrgUnitIds as string[] | undefined;
              if (ids === undefined) return <span className="text-ink-muted">{hidden}</span>;
              return <span className="text-ink-muted">{ids.length === 0 ? t("ADMIN.EMPLOYEE_UNPLACED") : ids.map((id) => unitName.get(id) ?? t("ADMIN.HISTORY_UNKNOWN_UNIT")).join(", ")}</span>;
            },
          },
          { key: "status", header: t("ADMIN.STATUS"), cell: (row) => (row.status === undefined ? <span className="text-ink-muted">{hidden}</span> : <PeopleStatusPill status={String(row.status)} prefix="PEOPLE.EMPLOYEE_STATUS" t={t} />) },
        ]}
      />
      <CursorPager t={t} path="/team" params={{ search, status, unit }} cursor={cursor} nextCursor={loaded.data.page.nextCursor} />
    </div>
  );
}
