import { CheckCircleIcon, Card, EmptyState, MapPinIcon, PageHeader, buttonClass, cx } from "@/components/ui";
import { PriorityBadge } from "../../_components/JobBadges";
import { formatClockRange, formatLongDate, formatShortDate } from "../../_lib/format";
import { addressLine, endOf, startOf } from "../../_lib/job-rows";
import { requireFullSession } from "../../_lib/page-context";
import { AccessDenied } from "../admin/_components/AdminPage";
import { queryParam } from "../admin/_lib/page-guard";
import { holdsUnitScope } from "../navigation";
import { RecommendationPanel } from "./_components/RecommendationPanel";
import { TechnicianTimeline } from "./_components/TechnicianTimeline";
import { loadBoard } from "./_lib/board-data";

/**
 * Dispatch board (§5.5): unassigned work on the start side, today's technicians on a timeline in the middle, and for the
 * selected job (`?job=`) the recommendation with its reasons and one-click assignment. The map is honest: no map provider
 * is configured, so the board lists the addresses instead of drawing a fake map.
 */
export default async function DispatchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { actor, t, locale, timeZone } = await requireFullSession();
  if (!(await holdsUnitScope(actor, "dispatch.view"))) return <AccessDenied t={t} />;
  const selectedId = queryParam(await searchParams, "job");
  const now = new Date();
  const board = await loadBoard(actor, timeZone, selectedId, now);
  const hrefOf = (jobId: string) => `/dispatch?job=${encodeURIComponent(jobId)}`;
  const selectedJobId = board.selected?.job.id;

  return (
    <div className="mx-auto max-w-[96rem] space-y-6">
      <PageHeader
        eyebrow={formatLongDate(now, locale, timeZone)}
        title={t("NAV.DISPATCH_BOARD")}
        description={t("DISPATCH_BOARD.INTRO")}
        actions={<a href="/jobs?view=today" className={buttonClass("secondary")}>{t("HOME.QUICK_TODAY")}</a>}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={t("DISPATCH_BOARD.UNASSIGNED_TITLE")} description={t("DISPATCH_BOARD.UNASSIGNED_COUNT", { count: board.unassigned.length })} flush>
          {board.unassigned.length === 0 ? (
            <EmptyState icon={<CheckCircleIcon width={22} height={22} />} title={t("DISPATCH_BOARD.UNASSIGNED_EMPTY_TITLE")} description={t("DISPATCH_BOARD.UNASSIGNED_EMPTY_DESCRIPTION")} />
          ) : (
            <ul className="max-h-[34rem] space-y-2 overflow-y-auto p-3">
              {board.unassigned.map((job) => {
                const start = startOf(job);
                const end = endOf(job);
                const selected = job.id === selectedJobId;
                return (
                  <li key={job.id}>
                    <a
                      href={hrefOf(job.id)}
                      aria-current={selected ? "true" : undefined}
                      className={cx("block rounded-xl border p-3 transition-colors", selected ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-line bg-surface hover:border-line-strong")}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-ink">{job.title ?? t("JOBS.UNTITLED")}</span>
                        <PriorityBadge priority={job.priority} t={t} />
                      </span>
                      <span className="mt-1 block text-xs text-ink-muted">
                        <span dir="ltr">#{job.number}</span> · {start && end ? `${formatShortDate(start, locale, timeZone)}, ${formatClockRange(start, end, locale, timeZone)}` : t("JOBS.NO_TIME_YET")}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-ink-muted">{[job.customerName, job.address?.city].filter(Boolean).join(" · ")}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="min-w-0">
          {board.selected ? (
            <RecommendationPanel selected={board.selected} names={board.names} t={t} />
          ) : (
            <Card>
              <EmptyState title={t("DISPATCH_BOARD.NOTHING_SELECTED_TITLE")} description={t("DISPATCH_BOARD.NOTHING_SELECTED_DESCRIPTION")} />
            </Card>
          )}
        </div>
      </div>

      <TechnicianTimeline lanes={board.lanes} t={t} locale={locale} timeZone={timeZone} hrefOf={(jobId) => `/jobs?view=today&job=${encodeURIComponent(jobId)}`} now={now} />
      <Card title={t("DISPATCH_BOARD.MAP_TITLE")} flush>
        <div className="flex items-start gap-3 border-b border-line bg-surface-subtle px-5 py-4 text-sm text-ink-muted">
          <MapPinIcon className="mt-0.5 shrink-0" />
          <p>{t("DISPATCH_BOARD.MAP_NOT_CONFIGURED")}</p>
        </div>
        <ul className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-4">
          {board.unassigned.slice(0, 8).map((job) => (
            <li key={job.id} className="flex items-start gap-2 border-b border-line px-5 py-2.5 text-sm">
              <span className="mt-0.5 rounded-md bg-warning-soft px-1.5 text-xs font-semibold text-warning" dir="ltr">#{job.number}</span>
              <span dir="auto" className="min-w-0 truncate text-ink rtl:text-right">{addressLine(job.address) ?? t("ADMIN.HIDDEN_FIELD")}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
