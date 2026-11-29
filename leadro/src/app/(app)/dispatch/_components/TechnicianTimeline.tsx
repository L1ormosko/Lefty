import { Avatar, Badge, Card, EmptyState, UsersIcon, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { isRunningLate, jobStatusTone } from "@/lib/job-attention";
import { formatClock } from "../../../_lib/format";
import { endOf, startOf } from "../../../_lib/job-rows";
import type { TechnicianLane } from "../_lib/board-data";

/** The visible day: 07:00 to 19:00 in the viewer's zone. */
const FIRST_HOUR = 7;
const LAST_HOUR = 19;
const SPAN = LAST_HOUR - FIRST_HOUR;

const pillTone = {
  success: "border-success-line bg-success-soft text-success",
  warning: "border-warning-line bg-warning-soft text-warning",
  danger: "border-danger-line bg-danger-soft text-danger",
  info: "border-info-line bg-info-soft text-info",
  neutral: "border-neutral-line bg-surface text-ink",
};

/** Hours since local midnight (fractional) of an instant in `zone`. */
function localHours(date: Date, zone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "numeric", hourCycle: "h23", timeZone: zone }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return value("hour") + value("minute") / 60;
}

const clamp = (value: number) => Math.min(Math.max(value, 0), 100);

/**
 * Today per technician on a 07:00-19:00 track. Each visit is a block with its time and title (status = colour + the
 * words in its accessible name), a red ring when the technician is late. Selecting a block opens it on the board.
 */
export function TechnicianTimeline({ lanes, t, locale, timeZone, hrefOf, now }: { lanes: TechnicianLane[]; t: TranslateFn; locale: string; timeZone: string; hrefOf: (jobId: string) => string; now: Date }) {
  // Labels every two hours; the closing hour is the track's edge and gets no label (it would overflow).
  const hours = Array.from({ length: SPAN / 2 }, (_, index) => FIRST_HOUR + index * 2);
  const nowOffset = ((localHours(now, timeZone) - FIRST_HOUR) / SPAN) * 100;
  return (
    <Card title={t("DISPATCH_BOARD.TECHNICIANS_TODAY")} description={t("DISPATCH_BOARD.TECHNICIANS_TODAY_HINT")} flush>
      {lanes.length === 0 ? (
        <EmptyState icon={<UsersIcon width={22} height={22} />} title={t("DISPATCH_BOARD.NO_LANES_TITLE")} description={t("DISPATCH_BOARD.NO_LANES_DESCRIPTION")} />
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-[44rem]">
            <div className="flex border-b border-line bg-surface-subtle text-xs text-ink-muted">
              <div className="w-48 shrink-0 px-4 py-2 font-semibold uppercase tracking-wide">{t("JOBS.TECHNICIAN")}</div>
              <div className="relative flex-1" aria-hidden="true">
                {hours.map((hour) => (
                  <span key={hour} className="absolute top-2 -translate-x-1/2 tabular-nums rtl:translate-x-1/2" style={{ insetInlineStart: `${((hour - FIRST_HOUR) / SPAN) * 100}%` }}>
                    {formatClock(new Date(Date.UTC(2026, 0, 1, hour)), locale, "UTC").replace(":00", "")}
                  </span>
                ))}
              </div>
            </div>
            <ul className="divide-y divide-line">
              {lanes.map((lane) => (
                <li key={lane.employeeId} className="flex items-stretch">
                  <div className="flex w-48 shrink-0 items-center gap-2.5 px-4 py-3">
                    <Avatar name={lane.name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{lane.name}</p>
                      <Badge variant={lane.onShift ? "success" : "neutral"} className="mt-0.5">
                        {t(lane.onShift ? "DISPATCH_BOARD.ON_SHIFT" : "DISPATCH_BOARD.OFF_SHIFT")}
                      </Badge>
                    </div>
                  </div>
                  <div className="relative min-h-16 flex-1 border-s border-line bg-[linear-gradient(to_right,theme(colors.line.DEFAULT)_1px,transparent_1px)] bg-[length:16.666%_100%]">
                    {nowOffset > 0 && nowOffset < 100 ? <span aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-danger/60" style={{ insetInlineStart: `${nowOffset}%` }} /> : null}
                    {lane.jobs.map((job) => {
                      const start = startOf(job);
                      const end = endOf(job);
                      if (!start || !end) return null;
                      const from = clamp(((localHours(start, timeZone) - FIRST_HOUR) / SPAN) * 100);
                      const to = clamp(((localHours(end, timeZone) - FIRST_HOUR) / SPAN) * 100);
                      const late = isRunningLate({ status: job.status, start }, now);
                      return (
                        <a
                          key={job.id}
                          href={hrefOf(job.id)}
                          title={`${job.title ?? ""} · ${job.status ? t(`JOB.STATUS.${job.status}`) : ""}`}
                          aria-label={`${formatClock(start, locale, timeZone)} ${job.title ?? t("JOBS.UNTITLED")}, ${job.status ? t(`JOB.STATUS.${job.status}`) : ""}${late ? `, ${t("HOME.STAT_LATE")}` : ""}`}
                          className={cx("absolute top-2 bottom-2 overflow-hidden rounded-lg border px-2 py-1 text-start text-xs shadow-sm hover:shadow-raised", pillTone[jobStatusTone(job.status)], late && "ring-2 ring-danger")}
                          style={{ insetInlineStart: `${from}%`, width: `${Math.max(to - from, 6)}%` }}
                        >
                          <span className="block truncate font-semibold tabular-nums">{formatClock(start, locale, timeZone)}</span>
                          <span dir="auto" className="block truncate rtl:text-right">{job.title}</span>
                        </a>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Card>
  );
}
