import type { ReactNode } from "react";
import { Card, EmptyState, PlusIcon, SegmentBar, TruckIcon, buttonClass, cx, focusRing } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { JobStatePill, TypeBar } from "../_components/JobBadges";
import { loadAccountSummary } from "../_lib/account-queries";
import { formatClock, formatCount, formatLongDate, formatMoney, localDay, pluralForm } from "../_lib/format";
import { startOf, type JobRow } from "../_lib/job-rows";
import { requireFullSession } from "../_lib/page-context";
import { DayTimeline, lanesFromJobs } from "./_components/DayTimeline";
import { WaitingList } from "./_components/home/WaitingList";
import { aroundNow, dayPicture, type DayPicture } from "./_lib/day-picture";
import { loadHomeData } from "./_lib/home-data";
import { holdsUnitScope, isFieldWorker } from "./navigation";

/** The one plain sentence about today, built from the real counts ("34 visits today, 10 still without a technician."). */
function daySentence(picture: DayPicture, lateCount: number, t: TranslateFn, locale: string): string {
  if (picture.total === 0) return t("HOME.SUMMARY_NONE");
  if (picture.done === picture.total) return t(`HOME.SUMMARY_ALL_DONE_${pluralForm(picture.total, locale)}`, { count: picture.total });
  const visits = t(`HOME.SUMMARY_VISITS_${pluralForm(picture.total, locale)}`, { count: picture.total });
  const detail =
    picture.unassigned > 0
      ? t(`HOME.SUMMARY_UNASSIGNED_${pluralForm(picture.unassigned, locale)}`, { count: picture.unassigned })
      : lateCount > 0
        ? t(`HOME.SUMMARY_LATE_${pluralForm(lateCount, locale)}`, { count: lateCount })
        : t("HOME.SUMMARY_ON_TRACK");
  return t("HOME.SUMMARY_SENTENCE", { visits, detail });
}

/** The deep-teal band under the top bar: the date, the sentence, one line of context and THE primary action. */
function HeaderBand({ eyebrow, title, context, action, tall = true }: { eyebrow: string; title: string; context?: string; action?: ReactNode; tall?: boolean }) {
  return (
    <div className={cx("-mx-4 -mt-6 bg-deep text-white sm:-mx-6 lg:-mx-8 lg:-mt-8", tall ? "pb-20" : "pb-8")}>
      <div className="mx-auto flex max-w-[90rem] flex-wrap items-end justify-between gap-x-6 gap-y-4 px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        <div className="min-w-0">
          <p className="text-sm font-medium text-deep-muted">{eyebrow}</p>
          <h1 className="mt-1 text-[1.75rem] font-semibold leading-tight sm:text-3xl">{title}</h1>
          {context ? <p className="mt-1.5 text-sm text-deep-muted">{context}</p> : null}
        </div>
        {action}
      </div>
    </div>
  );
}

/** One figure of the KPI panel: a big number and its name; the whole cell links to the list behind it. */
function Figure({ label, value, href, hot = false }: { label: string; value: string; href?: string; hot?: boolean }) {
  const body = (
    <>
      <span className={cx("block text-[2rem] font-semibold leading-none", hot ? "text-coral-700" : "text-ink")}>{value}</span>
      <span className="mt-2 block text-sm text-ink-muted">{label}</span>
    </>
  );
  const cell = "block h-full px-5 py-5 lg:px-6";
  return href ? (
    <a href={href} className={cx(cell, "transition-colors hover:bg-surface-subtle", focusRing, "focus-visible:ring-inset focus-visible:ring-offset-0")}>
      {body}
    </a>
  ) : (
    <div className={cell}>{body}</div>
  );
}

/**
 * Today (§5.4 manager workspace), in the identity's language: a deep header band that says the day in one sentence, ONE
 * KPI panel (the day as a progress bar + the three numbers worth acting on), what is happening in the field now, what is
 * waiting for the manager, and every technician's day on a timeline. People without an office scope (a technician) get
 * a pointer to their field app instead of empty office widgets.
 */
export default async function HomePage() {
  const { actor, t, locale, timeZone } = await requireFullSession();
  const now = new Date();
  const date = formatLongDate(now, locale, timeZone);

  if (!(await holdsUnitScope(actor, "jobs.view"))) {
    const fieldWorker = await isFieldWorker(actor);
    return (
      <div className="space-y-6">
        <HeaderBand
          tall={false}
          eyebrow={date}
          title={t(fieldWorker ? "HOME.FIELD_TITLE" : "SHELL.HOME_EMPTY_TITLE")}
          context={t(fieldWorker ? "HOME.FIELD_DESCRIPTION" : "SHELL.HOME_EMPTY_DESCRIPTION")}
          action={fieldWorker ? <a href="/tech" className={buttonClass("primary")}>{t("HOME.OPEN_MY_DAY")}</a> : undefined}
        />
      </div>
    );
  }

  const [data, identity, canDispatch] = await Promise.all([loadHomeData(actor, timeZone, now), loadAccountSummary(actor), holdsUnitScope(actor, "dispatch.view")]);
  // Today's schedule plus today's work nobody has taken yet (it has a customer window but no slot, so the scheduled-day
  // read does not return it): the day the manager has to run.
  const day = localDay(timeZone, now);
  const scheduledIds = new Set(data.today.map((job) => job.id));
  const isToday = (job: JobRow) => {
    const start = startOf(job);
    return start !== null && start >= day.start && start < day.end;
  };
  const wholeDay = [...data.today, ...data.unassigned.filter((job) => !scheduledIds.has(job.id) && isToday(job))].sort(
    (a, b) => (startOf(a)?.getTime() ?? 0) - (startOf(b)?.getTime() ?? 0),
  );
  const picture = dayPicture(wholeDay);
  const lanes = lanesFromJobs(data.today, data.names, data.onShift ?? undefined, locale);
  const working = new Set(data.today.flatMap((job) => job.assigneeIds)).size;
  const context = [
    working > 0 ? t(`HOME.CONTEXT_TECHNICIANS_${pluralForm(working, locale)}`, { count: working }) : null,
    data.onShift ? t("HOME.CONTEXT_ON_SHIFT", { count: data.onShift.size }) : null,
    identity.tenantName,
  ]
    .filter(Boolean)
    .join(" · ");
  const nearNow = aroundNow(wholeDay, now);

  return (
    <div>
      <HeaderBand
        eyebrow={date}
        title={daySentence(picture, data.late.length, t, locale)}
        context={context}
        action={
          <a href={canDispatch ? "/dispatch" : "/jobs?view=unassigned"} className={buttonClass("primary")}>
            {canDispatch ? <PlusIcon /> : null}
            {t(canDispatch ? "HOME.QUICK_DISPATCH" : "HOME.QUICK_UNASSIGNED")}
          </a>
        }
      />

      <div className="mx-auto -mt-14 max-w-[86rem] space-y-5">
        <section aria-label={t("HOME.TODAY_NUMBERS")} className="grid overflow-hidden rounded-panel border border-line bg-surface sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <div className="px-5 py-5 sm:col-span-2 lg:col-span-1 lg:px-6">
            <p className="text-sm text-ink-muted">{t("HOME.PROGRESS_TITLE")}</p>
            <p className="mt-1 text-[2rem] font-semibold leading-none text-ink">
              {t("HOME.PROGRESS_FRACTION", { done: formatCount(picture.done, locale), total: formatCount(picture.total, locale) })}
            </p>
            <SegmentBar
              className="mt-4"
              label={t("HOME.PROGRESS_LABEL", { done: picture.done, total: picture.total, inField: picture.inField, planned: picture.planned, unassigned: picture.unassigned })}
              segments={[
                { id: "done", label: t("HOME.PART_DONE"), value: picture.done, display: formatCount(picture.done, locale), colorClass: "bg-teal" },
                { id: "field", label: t("HOME.PART_IN_FIELD"), value: picture.inField, display: formatCount(picture.inField, locale), colorClass: "bg-sun" },
                { id: "planned", label: t("HOME.PART_PLANNED"), value: picture.planned, display: formatCount(picture.planned, locale), colorClass: "bg-teal-200" },
                { id: "unassigned", label: t("HOME.PART_UNASSIGNED"), value: picture.unassigned, display: formatCount(picture.unassigned, locale), colorClass: "bg-coral" },
              ]}
            />
          </div>
          <div className="border-t border-line lg:border-s lg:border-t-0">
            <Figure label={t("HOME.KPI_WAITING")} value={formatCount(data.unassigned.length, locale)} hot={data.unassigned.length > 0} href={canDispatch ? "/dispatch" : "/jobs?view=unassigned"} />
          </div>
          <div className="border-s border-t border-line lg:border-t-0">
            <Figure label={t("HOME.KPI_LATE")} value={formatCount(data.late.length, locale)} hot={data.late.length > 0} href="/jobs?view=late" />
          </div>
          {data.soldToday ? (
            <div className="border-t border-line sm:col-span-2 lg:col-span-1 lg:border-s lg:border-t-0">
              <Figure label={t("HOME.STAT_SOLD")} value={formatMoney(data.soldToday.minor, data.soldToday.currency, locale)} />
            </div>
          ) : null}
        </section>

        <div className="grid gap-5 lg:grid-cols-12">
          <Card title={t("HOME.IN_FIELD_TITLE")} action={<span className="text-sm text-ink-muted">{formatClock(now, locale, timeZone)}</span>} className="lg:col-span-7" flush>
            {nearNow.length === 0 ? (
              <EmptyState icon={<TruckIcon width={22} height={22} />} title={t("HOME.IN_FIELD_EMPTY_TITLE")} description={t("HOME.IN_FIELD_EMPTY_DESCRIPTION")} />
            ) : (
              <ul className="px-5 pb-2">
                {nearNow.map((job) => {
                  const start = startOf(job);
                  return (
                    <li key={job.id} className="border-t border-line first:border-t-0">
                      <a href={`/jobs?view=today&job=${job.id}`} className={cx("-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-surface-subtle", focusRing)}>
                        <span className="w-[4.75rem] shrink-0 whitespace-nowrap text-[15px] font-semibold text-ink">{start ? formatClock(start, locale, timeZone) : "—"}</span>
                        <TypeBar jobTypeId={job.jobTypeId} className="h-9 self-center" />
                        <span className="min-w-0 flex-1">
                          <span dir="auto" className="block truncate text-sm font-medium text-ink rtl:text-right">{job.title ?? t("JOBS.UNTITLED")}</span>
                          <span className="mt-0.5 block truncate text-xs text-ink-muted">
                            <bdi>{job.assigneeNames.join(", ") || t("HOME.NO_TECHNICIAN_YET")}</bdi>
                            {job.address?.city ? (
                              <>
                                {" · "}
                                <bdi>{job.address.city}</bdi>
                              </>
                            ) : null}
                          </span>
                        </span>
                        <JobStatePill job={{ status: job.status, start }} t={t} now={now} />
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <div className="lg:col-span-5">
            <WaitingList data={data} t={t} locale={locale} timeZone={timeZone} canDispatch={canDispatch} />
          </div>
        </div>

        <DayTimeline
          lanes={lanes}
          t={t}
          locale={locale}
          timeZone={timeZone}
          now={now}
          hrefOf={(jobId) => `/jobs?view=today&job=${encodeURIComponent(jobId)}`}
          action={
            canDispatch ? (
              <a href="/dispatch" className="font-semibold text-teal-700 hover:underline">
                {t("HOME.OPEN_BOARD")}
              </a>
            ) : null
          }
        />
      </div>
    </div>
  );
}
