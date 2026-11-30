import type { ReactNode } from "react";
import { EmptyState, UsersIcon, cx, type PillTone } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { isRunningLate, minutesLate } from "@/lib/job-attention";
import { jobKindBorder, jobPillTone } from "../../_components/JobBadges";
import { formatClock, localHours } from "../../_lib/format";
import { endOf, startOf, type JobRow } from "../../_lib/job-rows";

/** One technician's row: their visits today, and (where known) whether a shift is open. */
export interface DayLane {
  employeeId: string;
  name: string;
  /** `null` when the screen does not know (Home does not read shifts). */
  onShift: boolean | null;
  jobs: JobRow[];
}

/** The visible day: 07:00 to 19:00 in the viewer's zone. */
const FIRST_HOUR = 7;
const LAST_HOUR = 19;
const SPAN = LAST_HOUR - FIRST_HOUR;

const blockTone: Record<PillTone, string> = {
  done: "bg-success-soft text-success",
  field: "bg-sun text-deep",
  problem: "bg-coral-soft text-coral-ink ring-1 ring-inset ring-coral",
  planned: "bg-surface text-ink ring-1 ring-inset ring-line-strong/50",
  idle: "bg-surface-sunken text-ink-muted",
};

const clamp = (value: number) => Math.min(Math.max(value, 0), 100);
const offsetOf = (hours: number) => ((hours - FIRST_HOUR) / SPAN) * 100;

/** Groups today's visits by technician (names the viewer may see), alphabetically; visits in time order. */
export function lanesFromJobs(today: JobRow[], names: Map<string, string>, onShift?: Set<string>, locale?: string): DayLane[] {
  const ids = new Set([...today.flatMap((job) => job.assigneeIds), ...(onShift ?? [])]);
  return [...ids]
    .filter((id) => names.has(id))
    .map((id) => ({
      employeeId: id,
      name: names.get(id) as string,
      onShift: onShift ? onShift.has(id) : null,
      jobs: today.filter((job) => job.assigneeIds.includes(id)).sort((a, b) => (startOf(a)?.getTime() ?? 0) - (startOf(b)?.getTime() ?? 0)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}

export interface DayTimelineProps {
  lanes: DayLane[];
  t: TranslateFn;
  locale: string;
  timeZone: string;
  now: Date;
  /** Link that opens a visit. */
  hrefOf: (jobId: string) => string;
  /** Heading level inside the page outline. */
  headingId?: string;
  /** Trailing header content (a link to the board). */
  action?: ReactNode;
}

/**
 * The technicians' day on one 07:00–19:00 track each: every visit is a block where it sits in the day (the job type's
 * colour on its leading edge, the state as its fill: green done, sun in the field, coral late, white booked), a coral line
 * marks now. Each block is a link whose accessible name says time, title, state and lateness — colour is never the only
 * signal. Used by Home and the dispatch board.
 */
export function DayTimeline({ lanes, t, locale, timeZone, now, hrefOf, headingId = "day-timeline", action }: DayTimelineProps) {
  const hours = Array.from({ length: SPAN }, (_, index) => FIRST_HOUR + index);
  const nowOffset = offsetOf(localHours(now, timeZone));
  const nowVisible = nowOffset > 0 && nowOffset < 100;
  // Just the hour number in the locale's own clock (7 … 6 in en-US and es-US, 7 … 18 in he-IL), no "AM" or ":00".
  const hourFormat = new Intl.DateTimeFormat(locale, { hour: "numeric", timeZone: "UTC" });
  const hourLabel = (hour: number) => hourFormat.formatToParts(new Date(Date.UTC(2026, 0, 1, hour))).find((part) => part.type === "hour")?.value ?? String(hour);

  return (
    <section aria-labelledby={headingId} className="rounded-panel border border-line bg-surface">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pb-2 pt-4">
        <h2 id={headingId} className="text-base font-semibold text-ink">
          {t("DISPATCH_BOARD.TECHNICIANS_TODAY")}
        </h2>
        <div className="flex items-center gap-4 text-xs text-ink-muted">
          <span>{t("DAY.TIMELINE_LEGEND")}</span>
          {action}
        </div>
      </header>
      {lanes.length === 0 ? (
        <EmptyState icon={<UsersIcon width={22} height={22} />} title={t("DISPATCH_BOARD.NO_LANES_TITLE")} description={t("DISPATCH_BOARD.NO_LANES_DESCRIPTION")} />
      ) : (
        <div className="overflow-x-auto pb-3">
          <div className="min-w-[46rem] px-5">
            <div className="flex h-7 items-end text-[11px] text-ink-muted" aria-hidden="true">
              <div className="w-44 shrink-0" />
              <div className="relative h-full flex-1">
                {hours.map((hour) =>
                  // The hour under the "now" chip would collide with it.
                  nowVisible && Math.abs(offsetOf(hour) - nowOffset) < 3.5 ? null : (
                    <span key={hour} className="absolute bottom-1 -translate-x-1/2 rtl:translate-x-1/2" style={{ insetInlineStart: `${offsetOf(hour)}%` }}>
                      {hourLabel(hour)}
                    </span>
                  ),
                )}
                {nowVisible ? (
                  <span className="absolute bottom-0.5 z-10 -translate-x-1/2 rounded-full bg-coral-ink px-1.5 py-px text-[11px] font-semibold text-white rtl:translate-x-1/2" style={{ insetInlineStart: `${nowOffset}%` }}>
                    {formatClock(now, locale, timeZone)}
                  </span>
                ) : null}
              </div>
            </div>
            <ul>
              {lanes.map((lane) => (
                <li key={lane.employeeId} className="flex items-stretch border-t border-line/70">
                  <div className="flex w-44 shrink-0 items-center gap-2 pe-3">
                    <span className="min-w-0 truncate text-sm font-medium text-ink">{lane.name}</span>
                    {lane.onShift === false ? <span className="shrink-0 text-[11px] text-ink-muted">{t("DISPATCH_BOARD.OFF_SHIFT")}</span> : null}
                  </div>
                  <div className="relative h-11 flex-1">
                    {hours.map((hour) => (
                      <span key={hour} aria-hidden="true" className="absolute inset-y-0 w-px bg-line/60" style={{ insetInlineStart: `${offsetOf(hour)}%` }} />
                    ))}
                    {lane.jobs.map((job) => {
                      const start = startOf(job);
                      const end = endOf(job);
                      if (!start || !end) return null;
                      const from = clamp(offsetOf(localHours(start, timeZone)));
                      const to = clamp(offsetOf(localHours(end, timeZone)));
                      const late = isRunningLate({ status: job.status, start }, now);
                      const tone: PillTone = late ? "problem" : jobPillTone(job.status);
                      const state = late ? t("JOBS.LATE_BY", { minutes: minutesLate({ status: job.status, start }, now) }) : job.status ? t(`JOB.STATUS.${job.status}`) : "";
                      return (
                        <a
                          key={job.id}
                          href={hrefOf(job.id)}
                          title={`${formatClock(start, locale, timeZone)} ${job.title ?? ""} · ${state}`}
                          aria-label={`${formatClock(start, locale, timeZone)} ${job.title ?? t("JOBS.UNTITLED")}, ${state}`}
                          className={cx(
                            "absolute inset-y-1.5 flex items-center overflow-hidden rounded-md border-s-[3px] px-2 text-xs font-medium hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal",
                            blockTone[tone],
                            jobKindBorder(job.jobTypeId),
                          )}
                          style={{ insetInlineStart: `${from}%`, width: `calc(${Math.max(to - from, 4)}% - 3px)` }}
                        >
                          <span dir="auto" className="truncate">
                            {job.title ?? t("JOBS.UNTITLED")}
                            {job.address?.city ? <span className="font-normal opacity-80"> · {job.address.city}</span> : null}
                          </span>
                        </a>
                      );
                    })}
                    {nowVisible ? <span aria-hidden="true" className="absolute inset-y-0 z-10 w-0.5 bg-coral" style={{ insetInlineStart: `${nowOffset}%` }} /> : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
