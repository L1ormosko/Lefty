import { Avatar, CheckCircleIcon, ClockIcon, EmptyState, PlayIcon, StopIcon, cx } from "@/components/ui";
import { JobStatusBadge } from "../../_components/JobBadges";
import { loadAccountSummary } from "../../_lib/account-queries";
import { formatClock, formatLongDate, greetingKey } from "../../_lib/format";
import { startOf } from "../../_lib/job-rows";
import { requireFullSession } from "../../_lib/page-context";
import { TechActionForm } from "../_components/TechActionForm";
import { TechJobCard } from "../_components/TechJobCard";
import { loadMyDay } from "../_lib/tech-data";
import { endShiftAction, startShiftAction } from "./actions";

/** Technician Home (§5.10): shift status with start/end, the current or next job with directions and a call button, today's list. */
export default async function TechHomePage() {
  const { actor, t, locale, timeZone } = await requireFullSession();
  const now = new Date();
  const [identity, day] = await Promise.all([loadAccountSummary(actor), loadMyDay(actor, timeZone, now)]);
  const firstName = identity.displayName.split(" ")[0] ?? identity.displayName;
  const focus = day.current ?? day.next;

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-3">
        <Avatar name={identity.displayName} size="lg" />
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">{formatLongDate(now, locale, timeZone)}</p>
          <h1 className="truncate text-xl font-semibold text-ink">{t(greetingKey(timeZone, now), { name: firstName })}</h1>
        </div>
      </header>

      <section className={cx("rounded-2xl border p-4", day.shift ? "border-success-line bg-success-soft" : "border-line bg-surface shadow-card")}>
        <div className="mb-3 flex items-center gap-3">
          <span className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", day.shift ? "bg-surface text-success" : "bg-surface-sunken text-ink-muted")}>
            <ClockIcon width={20} height={20} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-ink">{t(day.shift ? "SHIFT.STATUS.ACTIVE" : "TECH.OFF_SHIFT")}</h2>
            <p className="text-sm text-ink-muted">{day.shift ? t("TECH.SHIFT_SINCE", { time: formatClock(day.shift.startedAt, locale, timeZone) }) : t("TECH.SHIFT_HINT")}</p>
          </div>
        </div>
        {day.shift ? (
          <TechActionForm action={endShiftAction} withLocation variant="secondary" submitLabel={t("TECH.END_SHIFT")} pendingLabel={t("TECH.WORKING_ON_IT")} submitIcon={<StopIcon />} />
        ) : (
          <TechActionForm action={startShiftAction} withLocation submitLabel={t("TECH.START_SHIFT")} pendingLabel={t("TECH.WORKING_ON_IT")} submitIcon={<PlayIcon />} />
        )}
      </section>

      {focus ? (
        <TechJobCard job={focus} t={t} locale={locale} timeZone={timeZone} heading={t(day.current ? "TECH.CURRENT_JOB" : "TECH.NEXT_JOB")} emphasis />
      ) : (
        <section className="rounded-2xl border border-line bg-surface shadow-card">
          <EmptyState icon={<CheckCircleIcon width={22} height={22} />} title={t("TECH.NO_JOBS_TITLE")} description={t("TECH.NO_JOBS_DESCRIPTION")} />
        </section>
      )}

      {day.today.length > 0 ? (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-ink">{t("TECH.TODAY_LIST", { count: day.today.length })}</h2>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            {day.today.map((job) => {
              const start = startOf(job);
              return (
                <li key={job.id}>
                  <a href={`/tech/jobs/${job.id}`} className="flex min-h-14 items-center gap-3 px-4 py-3">
                    <span className="w-16 shrink-0 text-sm font-semibold tabular-nums text-ink">{start ? formatClock(start, locale, timeZone) : "—"}</span>
                    <span className="min-w-0 flex-1">
                      <span dir="auto" className="block truncate text-sm text-ink rtl:text-right">{job.title ?? t("JOBS.UNTITLED")}</span>
                      <span className="block truncate text-xs text-ink-muted">{job.address?.city ?? ""}</span>
                    </span>
                    <JobStatusBadge status={job.status} t={t} />
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
