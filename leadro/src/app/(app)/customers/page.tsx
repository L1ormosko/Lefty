import Link from "next/link";
import { Badge, EmptyState, PageHeader, PhoneIcon, SearchIcon, TextInput, buttonClass } from "@/components/ui";
import { listCustomers, listCustomersQuerySchema } from "@/server/customers";
import { requireFullSession } from "../../_lib/page-context";
import { AccessDenied } from "../admin/_components/AdminPage";
import { CursorPager } from "../admin/_components/CursorPager";
import { loadForPage, queryParam } from "../admin/_lib/page-guard";
import { holdsUnitScope } from "../navigation";

type SearchParams = Record<string, string | string[] | undefined>;
const asString = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);

/**
 * Customers (§5.9): a search-first directory. One big search field (name, phone in any format, email or `#number`), then
 * the matching customers; each opens the customer page, the hub of everything about them. Reads `listCustomers` only.
 */
export default async function CustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { actor, t } = await requireFullSession();
  if (!(await holdsUnitScope(actor, "customers.view"))) return <AccessDenied t={t} />;
  const params = await searchParams;
  const q = queryParam(params, "q");
  const cursor = queryParam(params, "cursor");

  const loaded = await loadForPage(() => listCustomers(actor, listCustomersQuerySchema.parse({ limit: "30", ...(q ? { q } : {}), ...(cursor ? { cursor } : {}) })));
  if (loaded.denied) return <AccessDenied t={t} />;
  const rows = loaded.data.data;

  return (
    <div className="mx-auto max-w-[86rem] space-y-6">
      <PageHeader title={t("NAV.CUSTOMERS")} description={t("CUSTOMERS.INTRO")} />

      <form action="/customers" method="get" role="search" className="flex flex-wrap items-center gap-3 rounded-panel border border-line bg-surface p-4 sm:p-5">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="customers-q" className="sr-only">{t("CUSTOMER.SEARCH_PLACEHOLDER")}</label>
          <SearchIcon width={20} height={20} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ink-subtle" />
          <TextInput id="customers-q" name="q" type="search" defaultValue={q} placeholder={t("CUSTOMER.SEARCH_PLACEHOLDER")} className="h-12 ps-12 text-base" autoFocus />
        </div>
        <button type="submit" className={buttonClass("primary", "md")}>{t("COMMON.SEARCH")}</button>
        {q ? <Link href="/customers" className={buttonClass("ghost")}>{t("JOBS.CLEAR_FILTERS")}</Link> : null}
      </form>

      <section aria-labelledby="customers-results" className="rounded-panel border border-line bg-surface">
        <header className="flex items-baseline justify-between gap-3 px-5 pb-2 pt-4">
          <h2 id="customers-results" className="text-base font-semibold text-ink">{q ? t("CUSTOMERS.RESULTS_FOR", { q }) : t("CUSTOMERS.ALL")}</h2>
        </header>
        {rows.length === 0 ? (
          <EmptyState title={t(q ? "CUSTOMERS.NO_MATCH_TITLE" : "CUSTOMER.EMPTY_TITLE")} description={t(q ? "CUSTOMER.EMPTY_FILTERED" : "CUSTOMERS.EMPTY_DESCRIPTION")} />
        ) : (
          <ul className="divide-y divide-line/70">
            {rows.map((row) => {
              const name = asString(row.name);
              const phone = asString(row.phone);
              const email = asString(row.email);
              const locale = asString(row.preferredLocale);
              return (
                <li key={String(row.id)} className="flex flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3 hover:bg-surface-subtle">
                  <div className="min-w-0 flex-1 basis-64">
                    <a href={`/customers/${String(row.id)}`} className="font-medium text-ink hover:text-teal-700 hover:underline">
                      <bdi>{name ?? t("ADMIN.HIDDEN_FIELD")}</bdi>
                    </a>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                      <span dir="ltr">#{String(row.number ?? "—")}</span>
                      {row.kind ? <span>· {t(`CUSTOMER.KIND_${String(row.kind)}`)}</span> : null}
                      {row.archivedAt ? <Badge>{t("CUSTOMER.ARCHIVED_BADGE")}</Badge> : null}
                      {row.doNotContact === true ? <Badge variant="danger">{t("CUSTOMER.DO_NOT_CONTACT")}</Badge> : null}
                    </p>
                  </div>
                  <div className="w-44 text-sm">
                    {phone ? (
                      <span className="inline-flex items-center gap-1.5 text-ink" dir="ltr"><PhoneIcon width={14} height={14} className="text-ink-subtle" />{phone}</span>
                    ) : (
                      <span className="text-ink-muted">—</span>
                    )}
                  </div>
                  <div className="w-56 truncate text-sm text-ink-muted">{email ? <bdi>{email}</bdi> : ""}</div>
                  <div className="w-24 text-sm text-ink-muted">{locale ? t(`LOCALE.${locale.replace("-", "_").toUpperCase()}`) : ""}</div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <CursorPager t={t} path="/customers" params={{ q }} cursor={cursor} nextCursor={loaded.data.page.nextCursor} />
    </div>
  );
}
