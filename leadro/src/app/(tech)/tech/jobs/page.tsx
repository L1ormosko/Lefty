import { CheckCircleIcon, EmptyState } from "@/components/ui";
import { JobStatusBadge } from "../../../_components/JobBadges";
import { formatClock, formatShortDate } from "../../../_lib/format";
import { startOf } from "../../../_lib/job-rows";
import { requireFullSession } from "../../../_lib/page-context";
import { loadMyDay } from "../../_lib/tech-data";

/** "My jobs": everything assigned to the technician that is not closed, soonest first, grouped by day. */
export default async function TechJobsPage() {
  const { actor, t, locale, timeZone } = await requireFullSession();
  const day = await loadMyDay(actor, timeZone);
  const upcoming = day.jobs.filter((job) => job.status !== "COMPLETED" && job.status !== "AWAITING_REVIEW");
  const groups = new Map<string, typeof upcoming>();
  for (const job of upcoming) {
    const start = startOf(job);
    const key = start ? formatShortDate(start, locale, timeZone) : t("JOBS.NO_TIME_YET");
    groups.set(key, [...(groups.get(key) ?? []), job]);
  }
  return (
    <div className="space-y-5">
      <h1 className="-mx-4 bg-deep px-4 pb-5 pt-2 text-2xl font-semibold text-white">{t("TECH.TAB_JOBS")}</h1>
      {upcoming.length === 0 ? (
        <section className="rounded-panel border border-line bg-surface">
          <EmptyState icon={<CheckCircleIcon width={22} height={22} />} title={t("TECH.NO_JOBS_TITLE")} description={t("TECH.NO_JOBS_DESCRIPTION")} />
        </section>
      ) : (
        [...groups].map(([label, jobs]) => (
          <section key={label}>
            <h2 className="mb-2 text-sm font-semibold text-ink-muted">{label}</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-panel border border-line bg-surface">
              {jobs.map((job) => {
                const start = startOf(job);
                return (
                  <li key={job.id}>
                    <a href={`/tech/jobs/${job.id}`} className="flex min-h-14 items-center gap-3 px-4 py-3">
                      <span className="w-16 shrink-0 text-sm font-semibold tabular-nums text-ink">{start ? formatClock(start, locale, timeZone) : "—"}</span>
                      <span className="min-w-0 flex-1">
                        <span dir="auto" className="block truncate text-sm text-ink rtl:text-right">{job.title ?? t("JOBS.UNTITLED")}</span>
                        <span className="block truncate text-xs text-ink-muted">{job.address ? <bdi>{`${job.address.line1}, ${job.address.city}`}</bdi> : ""}</span>
                      </span>
                      <JobStatusBadge status={job.status} t={t} />
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
