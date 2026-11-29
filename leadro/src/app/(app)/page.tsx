import { AlertTriangleIcon, Avatar, BriefcaseIcon, Card, CheckCircleIcon, ClockIcon, CurrencyIcon, EmptyState, PageHeader, RouteIcon, StatCard, TruckIcon, buttonClass } from "@/components/ui";
import { JobStatusBadge } from "../_components/JobBadges";
import { loadAccountSummary } from "../_lib/account-queries";
import { formatClock, formatCount, formatLongDate, formatMoney, greetingKey } from "../_lib/format";
import { addressLine, startOf } from "../_lib/job-rows";
import { requireFullSession } from "../_lib/page-context";
import { AttentionCard } from "./_components/home/AttentionCard";
import { loadHomeData } from "./_lib/home-data";
import { holdsUnitScope, isFieldWorker } from "./navigation";

/**
 * Home (§5.4 manager workspace): today's numbers, what needs attention, quick ways into the work. People without an
 * office scope (a technician) get a pointer to their field app instead of empty office widgets.
 */
export default async function HomePage() {
  const { actor, t, locale, timeZone } = await requireFullSession();
  const identity = await loadAccountSummary(actor);
  const now = new Date();
  const firstName = identity.displayName.split(" ")[0] ?? identity.displayName;
  const header = <PageHeader eyebrow={formatLongDate(now, locale, timeZone)} title={t(greetingKey(timeZone, now), { name: firstName })} description={t("HOME.SUBTITLE", { company: identity.tenantName })} />;

  if (!(await holdsUnitScope(actor, "jobs.view"))) {
    const fieldWorker = await isFieldWorker(actor);
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        {header}
        <Card>
          <EmptyState
            icon={<TruckIcon width={22} height={22} />}
            title={t(fieldWorker ? "HOME.FIELD_TITLE" : "SHELL.HOME_EMPTY_TITLE")}
            description={t(fieldWorker ? "HOME.FIELD_DESCRIPTION" : "SHELL.HOME_EMPTY_DESCRIPTION")}
            action={fieldWorker ? <a href="/tech" className={buttonClass("primary")}>{t("HOME.OPEN_MY_DAY")}</a> : undefined}
          />
        </Card>
      </div>
    );
  }

  const data = await loadHomeData(actor, timeZone, now);
  const upcoming = data.today.filter((job) => (startOf(job)?.getTime() ?? 0) >= now.getTime() - 30 * 60_000 && job.status !== "COMPLETED").slice(0, 6);

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <PageHeader
        eyebrow={formatLongDate(now, locale, timeZone)}
        title={t(greetingKey(timeZone, now), { name: firstName })}
        description={t("HOME.SUBTITLE", { company: identity.tenantName })}
        actions={
          <a href="/dispatch" className={buttonClass("primary")}>
            <RouteIcon />
            {t("HOME.OPEN_DISPATCH")}
          </a>
        }
      />

      <section aria-label={t("HOME.TODAY_NUMBERS")} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label={t("HOME.STAT_JOBS_TODAY")} value={formatCount(data.today.length, locale)} hint={t("HOME.STAT_JOBS_TODAY_HINT", { active: data.inProgressCount, done: data.doneTodayCount })} icon={<BriefcaseIcon />} tone="brand" href="/jobs?view=today" />
        <StatCard label={t("HOME.STAT_UNASSIGNED")} value={formatCount(data.unassigned.length, locale)} hint={t("HOME.STAT_UNASSIGNED_HINT")} icon={<AlertTriangleIcon />} tone={data.unassigned.length > 0 ? "warning" : "neutral"} href="/jobs?view=unassigned" />
        <StatCard label={t("HOME.STAT_LATE")} value={formatCount(data.late.length, locale)} hint={t("HOME.STAT_LATE_HINT")} icon={<ClockIcon />} tone={data.late.length > 0 ? "danger" : "neutral"} href="/jobs?view=late" />
        <StatCard
          label={t("HOME.STAT_COMPLETED")}
          value={data.completedToday === null ? t("HOME.NOT_AVAILABLE") : formatCount(data.completedToday, locale)}
          hint={data.completedThisWeek === null ? undefined : t("HOME.STAT_COMPLETED_HINT", { count: data.completedThisWeek })}
          icon={<CheckCircleIcon />}
          tone="success"
        />
        {data.soldToday ? (
          <StatCard label={t("HOME.STAT_SOLD")} value={formatMoney(data.soldToday.minor, data.soldToday.currency, locale)} hint={t("HOME.STAT_SOLD_HINT")} icon={<CurrencyIcon />} tone="success" />
        ) : null}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <AttentionCard data={data} t={t} locale={locale} timeZone={timeZone} />
        </div>
        <div className="space-y-6">
          <Card title={t("HOME.QUICK_ACTIONS")}>
            <div className="grid gap-2">
              <a href="/dispatch" className={buttonClass("secondary")}>{t("HOME.QUICK_DISPATCH")}</a>
              <a href="/jobs?view=unassigned" className={buttonClass("secondary")}>{t("HOME.QUICK_UNASSIGNED")}</a>
              <a href="/jobs?view=today" className={buttonClass("secondary")}>{t("HOME.QUICK_TODAY")}</a>
              <a href="/jobs?view=late" className={buttonClass("secondary")}>{t("HOME.QUICK_LATE")}</a>
            </div>
          </Card>
          <Card title={t("HOME.UP_NEXT")} flush>
            {upcoming.length === 0 ? (
              <EmptyState title={t("HOME.UP_NEXT_EMPTY_TITLE")} description={t("HOME.UP_NEXT_EMPTY_DESCRIPTION")} />
            ) : (
              <ul className="divide-y divide-line">
                {upcoming.map((job) => {
                  const start = startOf(job);
                  return (
                    <li key={job.id}>
                      <a href={`/jobs?job=${job.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-subtle">
                        <span className="w-16 shrink-0 text-sm font-semibold tabular-nums text-ink">{start ? formatClock(start, locale, timeZone) : "—"}</span>
                        <span className="min-w-0 flex-1">
                          <span dir="auto" className="block truncate text-sm text-ink rtl:text-right">{job.title ?? t("JOBS.UNTITLED")}</span>
                          <span className="block truncate text-xs text-ink-muted"><bdi>{addressLine(job.address) ?? job.customerName ?? ""}</bdi></span>
                        </span>
                        {job.assigneeNames[0] ? <Avatar name={job.assigneeNames[0]} size="sm" labelled /> : <JobStatusBadge status={job.status} t={t} />}
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
