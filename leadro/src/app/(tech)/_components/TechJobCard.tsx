import { MapPinIcon, NavigationIcon, PhoneIcon, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { JobStatusBadge, PriorityBadge, TypeBar } from "../../_components/JobBadges";
import { formatClockRange } from "../../_lib/format";
import { addressQuery, endOf, startOf, type JobRow } from "../../_lib/job-rows";
import { NextStep } from "./NextStep";

/** Turn-by-turn links: the phone's own apps do the navigating (no map provider of ours is involved). */
export function navigationLinks(row: JobRow): { google: string; waze: string } | null {
  if (!row.address) return null;
  const query = encodeURIComponent(addressQuery(row.address));
  return { google: `https://www.google.com/maps/dir/?api=1&destination=${query}`, waze: `https://waze.com/ul?q=${query}&navigate=yes` };
}

const contactClass =
  "flex h-14 flex-1 flex-col items-center justify-center gap-1 rounded-panel border border-line bg-surface text-xs font-medium text-ink hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal";

/** Navigate (Google Maps / Waze) and call, each a ≥ 56-px target. */
export function ContactButtons({ job, t }: { job: JobRow; t: TranslateFn }) {
  const links = navigationLinks(job);
  if (!links && !job.customerPhone) return null;
  return (
    <div className="flex gap-2">
      {links ? (
        <>
          <a href={links.google} target="_blank" rel="noreferrer" className={contactClass}>
            <NavigationIcon width={20} height={20} className="text-teal" />
            {t("TECH.GOOGLE_MAPS")}
          </a>
          <a href={links.waze} target="_blank" rel="noreferrer" className={contactClass}>
            <NavigationIcon width={20} height={20} className="text-teal" />
            {t("TECH.WAZE")}
          </a>
        </>
      ) : null}
      {job.customerPhone ? (
        <a href={`tel:${job.customerPhone}`} className={contactClass}>
          <PhoneIcon width={20} height={20} className="text-teal" />
          {t("TECH.CALL")}
        </a>
      ) : null}
    </div>
  );
}

/**
 * The visit that matters now on the technician's phone: when (large), what, where — and its next step as THE yellow
 * button, with the ways to get there and to call underneath.
 */
export function TechJobCard({ job, t, locale, timeZone, heading }: { job: JobRow; t: TranslateFn; locale: string; timeZone: string; heading: string }) {
  const start = startOf(job);
  const end = endOf(job);
  return (
    <section aria-labelledby={`card-${job.id}`} className="rounded-panel border border-line bg-surface">
      <div className="p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id={`card-${job.id}`} className="text-sm font-semibold text-ink-muted">
            {heading}
          </h2>
          <JobStatusBadge status={job.status} t={t} />
        </div>
        <a href={`/tech/jobs/${job.id}`} className="mt-3 flex gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
          <TypeBar jobTypeId={job.jobTypeId} className="w-1.5" />
          <span className="min-w-0">
            <span className="block text-2xl font-semibold leading-tight text-ink">{start && end ? formatClockRange(start, end, locale, timeZone) : t("JOBS.NO_TIME_YET")}</span>
            <span dir="auto" className="mt-1 block text-lg font-medium leading-snug text-ink rtl:text-right">
              {job.title ?? t("JOBS.UNTITLED")}
            </span>
            {job.address ? (
              <span className="mt-2 flex items-start gap-1.5 text-sm text-ink-muted">
                <MapPinIcon className="mt-0.5 shrink-0" />
                <span>
                  <bdi>{`${job.address.line1}, ${job.address.city}`}</bdi>
                  {job.customerName ? (
                    <>
                      {" · "}
                      <bdi>{job.customerName}</bdi>
                    </>
                  ) : null}
                </span>
              </span>
            ) : null}
          </span>
        </a>
        <div className={cx("mt-2", job.priority !== "HIGH" && job.priority !== "URGENT" && "hidden")}>
          <PriorityBadge priority={job.priority} t={t} />
        </div>
      </div>
      <div className="space-y-2 border-t border-line p-4">
        <NextStep job={job} t={t} />
        <ContactButtons job={job} t={t} />
      </div>
    </section>
  );
}
