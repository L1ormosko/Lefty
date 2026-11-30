import { CheckCircleIcon, EmptyState, PlayIcon, StopIcon, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { JobStatePill, TypeBar } from "../../_components/JobBadges";
import { formatClock, formatLongDate, pluralForm } from "../../_lib/format";
import { startOf, type JobRow } from "../../_lib/job-rows";
import { requireFullSession } from "../../_lib/page-context";
import { TechActionForm } from "../_components/TechActionForm";
import { TechJobCard } from "../_components/TechJobCard";
import { loadMyDay, type MyDay } from "../_lib/tech-data";
import { endShiftAction, startShiftAction } from "./actions";

/** One plain sentence about the technician's day ("3 visits today · next at 11:00"). */
function daySentence(day: MyDay, t: TranslateFn, locale: string, timeZone: string): string {
  const count = day.today.length;
  if (count === 0) return t("TECH.SUMMARY_NONE");
  const visits = t(`TECH.SUMMARY_VISITS_${pluralForm(count, locale)}`, { count });
  const nextStart = day.next ? startOf(day.next) : null;
  if (day.current) return t("TECH.SUMMARY_WITH", { visits, detail: t("TECH.SUMMARY_ON_ONE_NOW") });
  if (nextStart) return t("TECH.SUMMARY_WITH", { visits, detail: t("TECH.SUMMARY_NEXT_AT", { time: formatClock(nextStart, locale, timeZone) }) });
  return t("TECH.SUMMARY_WITH", { visits, detail: t("TECH.SUMMARY_ALL_DONE") });
}

function TodayRow({ job, t, locale, timeZone, now }: { job: JobRow; t: TranslateFn; locale: string; timeZone: string; now: Date }) {
  const start = startOf(job);
  return (
    <li className="border-t border-line first:border-t-0">
      <a href={`/tech/jobs/${job.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal">
        <span className="w-[4.5rem] shrink-0 whitespace-nowrap text-sm font-semibold text-ink">{start ? formatClock(start, locale, timeZone) : "—"}</span>
        <TypeBar jobTypeId={job.jobTypeId} className="h-9 self-center" />
        <span className="min-w-0 flex-1">
          <span dir="auto" className="block truncate text-sm font-medium text-ink rtl:text-right">{job.title ?? t("JOBS.UNTITLED")}</span>
          <span className="block truncate text-xs text-ink-muted">
            <bdi>{job.address?.city ?? ""}</bdi>
          </span>
        </span>
        <JobStatePill job={{ status: job.status, start }} t={t} now={now} />
      </a>
    </li>
  );
}

/**
 * Technician Today (§5.10): a deep-teal band with the day in one sentence and the shift (start = THE yellow button when
 * off shift), the visit that matters now with its next step as the yellow button, then the rest of today.
 */
export default async function TechHomePage() {
  const { actor, t, locale, timeZone } = await requireFullSession();
  const now = new Date();
  const day = await loadMyDay(actor, timeZone, now);
  const focus = day.current ?? day.next;

  return (
    <div className="space-y-5">
      <section className={cx("-mx-4 bg-deep px-4 pt-3 text-white", focus ? "pb-14" : "pb-6")}>
        <p className="text-sm text-deep-muted">{formatLongDate(now, locale, timeZone)}</p>
        <h1 className="mt-1 text-2xl font-semibold leading-tight">{daySentence(day, t, locale, timeZone)}</h1>
        <div className="mt-4 flex items-center gap-3">
          <span aria-hidden="true" className={cx("h-2.5 w-2.5 shrink-0 rounded-full", day.shift ? "bg-sun" : "bg-white/30")} />
          <p className="min-w-0 flex-1 text-sm">
            <span className="font-semibold">{t(day.shift ? "SHIFT.STATUS.ACTIVE" : "TECH.OFF_SHIFT")}</span>
            <span className="text-deep-muted"> · {day.shift ? t("TECH.SHIFT_SINCE", { time: formatClock(day.shift.startedAt, locale, timeZone) }) : t("TECH.SHIFT_HINT_SHORT")}</span>
          </p>
          {day.shift ? (
            <TechActionForm action={endShiftAction} withLocation variant="onDark" size="md" fullWidth={false} submitLabel={t("TECH.END_SHIFT")} pendingLabel={t("TECH.WORKING_ON_IT")} submitIcon={<StopIcon />} buttonClassName="border border-white/25" />
          ) : null}
        </div>
        {day.shift ? null : (
          <div className="mt-4">
            <TechActionForm action={startShiftAction} withLocation submitLabel={t("TECH.START_SHIFT")} pendingLabel={t("TECH.WORKING_ON_IT")} submitIcon={<PlayIcon width={20} height={20} />} />
          </div>
        )}
      </section>

      {focus ? (
        <div className="!-mt-12">
          <TechJobCard job={focus} t={t} locale={locale} timeZone={timeZone} heading={t(day.current ? "TECH.CURRENT_JOB" : "TECH.NEXT_JOB")} />
        </div>
      ) : (
        <section className="rounded-panel border border-line bg-surface">
          <EmptyState icon={<CheckCircleIcon width={22} height={22} />} title={t("TECH.NO_JOBS_TITLE")} description={t("TECH.NO_JOBS_DESCRIPTION")} />
        </section>
      )}

      {day.today.length > 0 ? (
        <section aria-labelledby="today-list">
          <h2 id="today-list" className="mb-2 text-sm font-semibold text-ink">
            {t("TECH.TODAY_LIST", { count: day.today.length })}
          </h2>
          <ul className="overflow-hidden rounded-panel border border-line bg-surface">
            {day.today.map((job) => (
              <TodayRow key={job.id} job={job} t={t} locale={locale} timeZone={timeZone} now={now} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
