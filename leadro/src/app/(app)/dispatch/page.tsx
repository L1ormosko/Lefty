import { CheckCircleIcon, EmptyState, MapPinIcon, PageHeader, buttonClass, cx, focusRing } from "@/components/ui";
import { PriorityBadge, TypeBar } from "../../_components/JobBadges";
import { formatClockRange, formatCount, formatLongDate, formatShortDate } from "../../_lib/format";
import { addressLine, endOf, startOf } from "../../_lib/job-rows";
import { requireFullSession } from "../../_lib/page-context";
import { AccessDenied } from "../admin/_components/AdminPage";
import { queryParam } from "../admin/_lib/page-guard";
import { DayTimeline } from "../_components/DayTimeline";
import { holdsUnitScope } from "../navigation";
import { RecommendationPanel } from "./_components/RecommendationPanel";
import { loadBoard } from "./_lib/board-data";

/**
 * Dispatch board (§5.5): unassigned work on the start side, for the selected job (`?job=`) the recommendation with its
 * reasons and one-click assignment, and every technician's day on the shared timeline (the "now" line, coral for late).
 * The map is honest: no map provider is configured, so the board lists the addresses instead of drawing a fake map.
 */
export default async function DispatchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { actor, t, locale, timeZone } = await requireFullSession();
  if (!(await holdsUnitScope(actor, "dispatch.view"))) return <AccessDenied t={t} />;
  const selectedId = queryParam(await searchParams, "job");
  const now = new Date();
  const board = await loadBoard(actor, timeZone, selectedId, now, locale);
  const hrefOf = (jobId: string) => `/dispatch?job=${encodeURIComponent(jobId)}`;
  const selectedJobId = board.selected?.job.id;

  return (
    <div className="mx-auto max-w-[86rem] space-y-5">
      <PageHeader
        eyebrow={formatLongDate(now, locale, timeZone)}
        title={t("NAV.DISPATCH_BOARD")}
        description={t("DISPATCH_BOARD.INTRO")}
        actions={<a href="/jobs?view=today" className={buttonClass("secondary")}>{t("DISPATCH_BOARD.TODAYS_JOBS")}</a>}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section aria-labelledby="waiting-work" className="rounded-panel border border-line bg-surface">
          <header className="flex items-baseline justify-between gap-3 px-5 pb-3 pt-4">
            <h2 id="waiting-work" className="text-base font-semibold text-ink">
              {t("DISPATCH_BOARD.UNASSIGNED_TITLE")}
            </h2>
            {board.unassigned.length > 0 ? <span className="text-sm font-semibold text-coral-700">{formatCount(board.unassigned.length, locale)}</span> : null}
          </header>
          {board.unassigned.length === 0 ? (
            <EmptyState icon={<CheckCircleIcon width={22} height={22} />} title={t("DISPATCH_BOARD.UNASSIGNED_EMPTY_TITLE")} description={t("DISPATCH_BOARD.UNASSIGNED_EMPTY_DESCRIPTION")} />
          ) : (
            <>
              <p className="px-5 pb-2 text-xs text-ink-muted">{t("DISPATCH_BOARD.UNASSIGNED_COUNT", { count: board.unassigned.length })}</p>
              <ul className="max-h-[36rem] overflow-y-auto border-t border-line">
                {board.unassigned.map((job) => {
                  const start = startOf(job);
                  const end = endOf(job);
                  const selected = job.id === selectedJobId;
                  return (
                    <li key={job.id} className="border-b border-line/70 last:border-b-0">
                      <a
                        href={hrefOf(job.id)}
                        aria-current={selected ? "true" : undefined}
                        className={cx("flex gap-3 border-s-[3px] px-4 py-3 transition-colors", focusRing, "focus-visible:ring-inset focus-visible:ring-offset-0", selected ? "border-teal bg-teal-50" : "border-transparent hover:bg-surface-subtle")}
                      >
                        <TypeBar jobTypeId={job.jobTypeId} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2">
                            <span dir="auto" className="truncate text-sm font-semibold text-ink rtl:text-right">{job.title ?? t("JOBS.UNTITLED")}</span>
                            <PriorityBadge priority={job.priority} t={t} />
                          </span>
                          <span className="mt-0.5 block text-xs text-ink-muted">
                            <span dir="ltr">#{job.number}</span> · {start && end ? `${formatShortDate(start, locale, timeZone)}, ${formatClockRange(start, end, locale, timeZone)}` : t("JOBS.NO_TIME_YET")}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-ink-muted">
                            <bdi>{[job.customerName, job.address?.city].filter(Boolean).join(" · ")}</bdi>
                          </span>
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>

        <div className="min-w-0">
          {board.selected ? (
            <RecommendationPanel selected={board.selected} names={board.names} t={t} />
          ) : (
            <section className="rounded-panel border border-line bg-surface">
              <EmptyState title={t("DISPATCH_BOARD.NOTHING_SELECTED_TITLE")} description={t("DISPATCH_BOARD.NOTHING_SELECTED_DESCRIPTION")} />
            </section>
          )}
        </div>
      </div>

      <DayTimeline lanes={board.lanes} t={t} locale={locale} timeZone={timeZone} now={now} hrefOf={(jobId) => `/jobs?view=today&job=${encodeURIComponent(jobId)}`} />

      <section aria-labelledby="map-title" className="rounded-panel border border-line bg-surface">
        <header className="px-5 pb-2 pt-4">
          <h2 id="map-title" className="text-base font-semibold text-ink">
            {t("DISPATCH_BOARD.MAP_TITLE")}
          </h2>
          <p className="mt-1 flex items-start gap-2 text-sm text-ink-muted">
            <MapPinIcon className="mt-0.5 shrink-0" />
            <span>{t("DISPATCH_BOARD.MAP_NOT_CONFIGURED")}</span>
          </p>
        </header>
        <ul className="grid gap-x-6 px-5 pb-3 sm:grid-cols-2 xl:grid-cols-4">
          {board.unassigned.slice(0, 8).map((job) => (
            <li key={job.id} className="flex items-baseline gap-2 border-t border-line/70 py-2 text-sm">
              <span className="shrink-0 text-xs font-semibold text-coral-ink" dir="ltr">#{job.number}</span>
              <span dir="auto" className="min-w-0 truncate text-ink rtl:text-right">{addressLine(job.address) ?? t("ADMIN.HIDDEN_FIELD")}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
