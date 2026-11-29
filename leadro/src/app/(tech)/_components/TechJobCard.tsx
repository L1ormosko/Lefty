import { ChevronIcon, MapPinIcon, NavigationIcon, PhoneIcon, buttonClass, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { JobStatusBadge, PriorityBadge } from "../../_components/JobBadges";
import { formatClockRange, formatShortDate } from "../../_lib/format";
import { addressQuery, endOf, startOf, type JobRow } from "../../_lib/job-rows";

/** Turn-by-turn links: the phone's own apps do the navigating (no map provider of ours is involved). */
export function navigationLinks(row: JobRow): { google: string; waze: string } | null {
  if (!row.address) return null;
  const query = encodeURIComponent(addressQuery(row.address));
  return { google: `https://www.google.com/maps/dir/?api=1&destination=${query}`, waze: `https://waze.com/ul?q=${query}&navigate=yes` };
}

/** Navigate (Google Maps / Waze) and call buttons, each ≥ 48 px. */
export function ContactButtons({ job, t }: { job: JobRow; t: TranslateFn }) {
  const links = navigationLinks(job);
  return (
    <div className="grid grid-cols-3 gap-2">
      {links ? (
        <>
          <a href={links.google} target="_blank" rel="noreferrer" className={cx(buttonClass("secondary", "lg"), "h-16 flex-col !gap-1 !px-1 !text-xs")}>
            <NavigationIcon width={20} height={20} className="shrink-0" />
            {t("TECH.GOOGLE_MAPS")}
          </a>
          <a href={links.waze} target="_blank" rel="noreferrer" className={cx(buttonClass("secondary", "lg"), "h-16 flex-col !gap-1 !px-1 !text-xs")}>
            <NavigationIcon width={20} height={20} className="shrink-0" />
            {t("TECH.WAZE")}
          </a>
        </>
      ) : null}
      {job.customerPhone ? (
        <a href={`tel:${job.customerPhone}`} className={cx(buttonClass("secondary", "lg"), "h-16 flex-col !gap-1 !px-1 !text-xs")}>
          <PhoneIcon width={20} height={20} className="shrink-0" />
          {t("TECH.CALL")}
        </a>
      ) : null}
    </div>
  );
}

/** A job on the technician's phone: when, what, where, and the quickest ways to get there. */
export function TechJobCard({ job, t, locale, timeZone, heading, emphasis = false }: { job: JobRow; t: TranslateFn; locale: string; timeZone: string; heading: string; emphasis?: boolean }) {
  const start = startOf(job);
  const end = endOf(job);
  return (
    <section className={cx("rounded-2xl border bg-surface p-4 shadow-card", emphasis ? "border-brand-200 ring-1 ring-brand-200" : "border-line")}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">{heading}</h2>
        <JobStatusBadge status={job.status} t={t} />
      </div>
      <a href={`/tech/jobs/${job.id}`} className="mt-2 flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-lg font-semibold leading-snug text-ink">{job.title ?? t("JOBS.UNTITLED")}</span>
          <span className="mt-1 block text-sm text-ink-muted">
            {start && end ? `${formatShortDate(start, locale, timeZone)} · ${formatClockRange(start, end, locale, timeZone)}` : t("JOBS.NO_TIME_YET")}
          </span>
        </span>
        <ChevronIcon className="mt-1 shrink-0 text-ink-subtle" width={20} height={20} />
      </a>
      <PriorityBadge priority={job.priority} t={t} />
      {job.address ? (
        <p className="mt-3 flex items-start gap-2 text-sm text-ink">
          <MapPinIcon className="mt-0.5 shrink-0 text-ink-muted" />
          <span>
            <bdi>{`${job.address.line1}, ${job.address.city}`}</bdi>
            {job.customerName ? <span className="block text-ink-muted">{job.customerName}</span> : null}
          </span>
        </p>
      ) : null}
      <div className="mt-4">
        <ContactButtons job={job} t={t} />
      </div>
    </section>
  );
}
