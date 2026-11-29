import type { ReactNode } from "react";
import { AuditTimeline, Avatar, CalendarIcon, MapPinIcon, NoteIcon, PhoneIcon, UserIcon } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { isRunningLate, minutesLate } from "@/lib/job-attention";
import { LateBadge } from "../../../_components/JobBadges";
import { formatClockRange, formatDateTimeShort, formatShortDate } from "../../../_lib/format";
import { addressQuery, endOf, startOf } from "../../../_lib/job-rows";
import type { JobDetail } from "../../_lib/job-detail";

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="flex gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-sunken text-ink-muted">{icon}</span>
      <div className="min-w-0 flex-1">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">{title}</h3>
        <div className="mt-1 text-sm text-ink">{children}</div>
      </div>
    </section>
  );
}

/** The body of the job drawer: when, where, who, what, and the status trail. Read-only; actions live in the footer. */
export function JobDetailPanel({ detail, t, locale, timeZone }: { detail: JobDetail; t: TranslateFn; locale: string; timeZone: string }) {
  const { job } = detail;
  const start = startOf(job);
  const end = endOf(job);
  const late = minutesLate({ status: job.status, start }, new Date());
  const hidden = t("ADMIN.HIDDEN_FIELD");
  return (
    <div className="space-y-6">
      <Section icon={<CalendarIcon />} title={t("JOBS.WHEN")}>
        {start && end ? (
          <p className="flex flex-wrap items-center gap-2">
            <span>
              {formatShortDate(start, locale, timeZone)} · {formatClockRange(start, end, locale, timeZone)}
            </span>
            {isRunningLate({ status: job.status, start }) ? <LateBadge minutes={late} t={t} /> : null}
          </p>
        ) : (
          <p className="text-ink-muted">{t("JOBS.NO_TIME_YET")}</p>
        )}
        {job.scheduledStart ? null : job.windowStart ? <p className="mt-0.5 text-xs text-ink-muted">{t("JOBS.WINDOW_ONLY")}</p> : null}
      </Section>

      <Section icon={<UserIcon />} title={t("JOBS.CUSTOMER")}>
        <p className="font-medium">{job.customerName ?? hidden}</p>
        {job.customerPhone ? (
          <a href={`tel:${job.customerPhone}`} className="mt-0.5 inline-flex items-center gap-1.5 text-brand-700 hover:underline" dir="ltr">
            <PhoneIcon width={14} height={14} />
            {job.customerPhone}
          </a>
        ) : null}
      </Section>

      <Section icon={<MapPinIcon />} title={t("JOBS.ADDRESS")}>
        {job.address ? (
          <>
            <p><bdi>{job.address.line1}</bdi></p>
            <p className="text-ink-muted">
              {[job.address.city, job.address.region, job.address.postalCode].filter(Boolean).join(", ")}
            </p>
            {job.address.accessInstructions ? <p dir="auto" className="rtl:text-right mt-1 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">{job.address.accessInstructions}</p> : null}
            <a className="mt-1 inline-block text-sm text-brand-700 hover:underline" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressQuery(job.address))}`} target="_blank" rel="noreferrer">
              {t("JOBS.OPEN_IN_MAPS")}
            </a>
          </>
        ) : (
          <p className="text-ink-muted">{hidden}</p>
        )}
      </Section>

      <Section icon={<UserIcon />} title={t("JOBS.TECHNICIAN")}>
        {job.assigneeIds.length === 0 ? (
          <p className="text-ink-muted">{t("HOME.NO_TECHNICIAN_YET")}</p>
        ) : (
          <ul className="space-y-1.5">
            {job.assigneeIds.map((id) => {
              const name = detail.employeeNames.get(id);
              return (
                <li key={id} className="flex items-center gap-2">
                  {name ? <Avatar name={name} size="sm" /> : null}
                  <span>{name ?? hidden}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {job.description || job.instructions ? (
        <Section icon={<NoteIcon />} title={t("JOBS.WORK")}>
          {job.description ? <p className="whitespace-pre-line">{job.description}</p> : null}
          {job.instructions ? <p className="mt-1 whitespace-pre-line text-ink-muted">{job.instructions}</p> : null}
        </Section>
      ) : null}

      <section>
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-subtle">{t("JOBS.TIMELINE")}</h3>
        {detail.trail.length === 0 ? (
          <p className="text-sm text-ink-muted">{t("JOBS.TIMELINE_EMPTY")}</p>
        ) : (
          <AuditTimeline
            label={t("JOBS.TIMELINE")}
            entries={detail.trail.map((entry) => ({
              id: entry.id,
              title: t(`JOB.STATUS.${entry.to}`),
              actor: entry.bySystem ? t("JOBS.BY_SYSTEM") : (entry.actorName ?? t("JOBS.BY_TEAM_MEMBER")),
              timestampLabel: formatDateTimeShort(entry.at, locale, timeZone),
              timestampIso: entry.at.toISOString(),
              // System entries carry the service's own (English) note; only reasons people typed are shown.
              description: entry.bySystem ? undefined : (entry.reason ?? undefined),
            }))}
          />
        )}
      </section>
    </div>
  );
}
