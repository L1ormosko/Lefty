import { ActivityTimeline, DetailRow, Pill, PhoneIcon, type ActivityEntry } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { formatClockRange, formatDateTimeShort, formatRelativeTime, formatShortDate } from "../../../_lib/format";
import { ActionDialog } from "../../admin/_components/ActionDialog";
import { AdminField } from "../../admin/_components/AdminField";
import { finishContactAttemptAction, resolveLeadDuplicateAction } from "../actions";
import type { LeadDetail } from "../_lib/lead-detail";
import { isFollowUpDue } from "../_lib/lead-rows";
import { FollowUpFields, OutcomeSelect } from "./LeadFormFields";

/** Lead fields shown as people say them; a missing value is a quiet dash, never an invented one. */
function Muted({ children }: { children: string }) {
  return <p className="text-ink-muted">{children}</p>;
}

/**
 * The body of the lead drawer: who to call and about what, where it came from, who owns it, the next follow-up, possible
 * duplicates (shown honestly: nothing is merged, a person decides), and one timeline of contact attempts, notes and status
 * changes. The actions live in the footer.
 */
export function LeadDetailPanel({ detail, t, locale, timeZone }: { detail: LeadDetail; t: TranslateFn; locale: string; timeZone: string }) {
  const { lead } = detail;
  const now = new Date();
  const common = { cancelLabel: t("COMMON.CANCEL"), closeLabel: t("COMMON.CLOSE") };
  // A lead from a known customer often has no contact or address of its own: show the customer's (read with the viewer's rights).
  const name = lead.contactName ?? lead.customer?.name ?? null;
  const phone = lead.contactPhone ?? lead.customer?.phone ?? null;
  const email = lead.contactEmail ?? lead.customer?.email ?? null;
  const fallback = !lead.address.line1 && !lead.address.city ? lead.customer?.address : null;
  const address = fallback ? fallback.line1 : [lead.address.line1, lead.address.line2].filter(Boolean).join(", ");
  const place = (fallback ? [fallback.city, fallback.region, fallback.postalCode] : [lead.address.city, lead.address.region, lead.address.postalCode]).filter(Boolean).join(", ");

  const entries: Array<ActivityEntry & { at: number }> = [
    ...detail.interactions.map((entry) => {
      const parts = [t(`LEAD.INTERACTION_${entry.kind}`), entry.channel ? t(`LEADS.CHANNEL_${entry.channel}`) : null, entry.outcome ? t(`LEAD.OUTCOME_${entry.outcome}`) : null].filter(Boolean);
      return {
        id: `i-${entry.id}`,
        at: entry.occurredAt.getTime(),
        title: parts.join(" · "),
        actor: entry.authorName ?? t("JOBS.BY_TEAM_MEMBER"),
        timestampLabel: formatDateTimeShort(entry.occurredAt, locale, timeZone),
        timestampIso: entry.occurredAt.toISOString(),
        body: entry.body,
        tone: entry.open ? ("sun" as const) : entry.outcome === "REACHED" ? ("teal" as const) : entry.outcome ? ("coral" as const) : ("teal" as const),
        badge: entry.open ? <Pill tone="field">{t("LEAD.ATTEMPT_OPEN")}</Pill> : undefined,
        action:
          entry.open && detail.mayEdit ? (
            <ActionDialog {...common} triggerLabel={t("LEAD.ATTEMPT_CLOSE")} title={t("LEAD.ATTEMPT_CLOSE")} submitLabel={t("COMMON.SAVE")} action={finishContactAttemptAction}>
              <input type="hidden" name="leadId" value={lead.id} />
              <input type="hidden" name="interactionId" value={entry.id} />
              <input type="hidden" name="zone" value={timeZone} />
              <OutcomeSelect id={`finish-outcome-${entry.id}`} t={t} required />
              <FollowUpFields idPrefix={`finish-${entry.id}`} t={t} />
            </ActionDialog>
          ) : undefined,
      };
    }),
    ...detail.history.map((entry) => ({
      id: `s-${entry.id}`,
      at: entry.at.getTime(),
      title: t("LEADS.STATUS_ENTRY", { status: t(`LEAD.STATUS_${entry.to}`) }),
      actor: entry.bySystem ? t("JOBS.BY_SYSTEM") : (entry.actorName ?? t("JOBS.BY_TEAM_MEMBER")),
      timestampLabel: formatDateTimeShort(entry.at, locale, timeZone),
      timestampIso: entry.at.toISOString(),
      // Only reasons a person had to give (lost, cancelled) are shown; other entries carry the service's own note.
      body: entry.to === "LOST" || entry.to === "CANCELLED" ? entry.reason : null,
      tone: "idle" as const,
    })),
  ].sort((a, b) => b.at - a.at);

  return (
    <div className="space-y-3">
      <DetailRow label={t("LEADS.CONTACT")}>
        <p className="font-medium"><bdi>{name ?? t("LEADS.NO_NAME")}</bdi></p>
        {phone ? (
          <a href={`tel:${phone}`} className="mt-0.5 inline-flex items-center gap-1.5 font-medium text-teal-700 hover:underline" dir="ltr">
            <PhoneIcon width={14} height={14} />
            {phone}
          </a>
        ) : null}
        {email ? <p className="text-ink-muted"><bdi>{email}</bdi></p> : null}
      </DetailRow>

      <DetailRow label={t("LEAD.REQUESTED_WORK")}>
        {lead.requestedWork ? <p dir="auto" className="whitespace-pre-line rtl:text-right">{lead.requestedWork}</p> : <Muted>{t("LEADS.NOT_SET")}</Muted>}
        {lead.preferredWindowStart && lead.preferredWindowEnd ? (
          <p className="mt-0.5 text-ink-muted">
            {t("LEAD.PREFERRED_TIME")}: {formatShortDate(lead.preferredWindowStart, locale, timeZone)} · {formatClockRange(lead.preferredWindowStart, lead.preferredWindowEnd, locale, timeZone)}
          </p>
        ) : lead.preferredTimeNote ? (
          <p dir="auto" className="mt-0.5 text-ink-muted rtl:text-right">{lead.preferredTimeNote}</p>
        ) : null}
      </DetailRow>

      <DetailRow label={t("JOBS.ADDRESS")}>
        {address || place ? (
          <>
            {address ? <p><bdi>{address}</bdi></p> : null}
            {place ? <p className="text-ink-muted"><bdi>{place}</bdi></p> : null}
          </>
        ) : (
          <Muted>{t("LEADS.NO_ADDRESS")}</Muted>
        )}
      </DetailRow>

      <DetailRow label={t("LEADS.CUSTOMER")}>
        {lead.customerId ? (
          <a href={`/customers/${lead.customerId}`} className="font-medium text-teal-700 hover:underline">
            <bdi>{detail.customerName ?? t("ADMIN.HIDDEN_FIELD")}</bdi>
          </a>
        ) : (
          <Muted>{t("LEADS.NOT_LINKED")}</Muted>
        )}
        {detail.convertedJob ? (
          <p className="mt-0.5">
            <a href={`/jobs?job=${detail.convertedJob.id}`} className="font-medium text-teal-700 hover:underline">
              {t("LEADS.OPEN_JOB", { number: String(detail.convertedJob.number ?? "—") })}
            </a>
          </p>
        ) : null}
      </DetailRow>

      <DetailRow label={t("LEAD.SOURCE")}>
        {detail.source ? (
          <p>
            {t(`LEAD.SOURCE_TYPE_${detail.source.type}`)}
            <span className="text-ink-muted"> · <bdi>{[detail.source.name, lead.campaign].filter(Boolean).join(" · ")}</bdi></span>
          </p>
        ) : (
          <Muted>{t("LEADS.NO_SOURCE")}</Muted>
        )}
        {lead.createdAt ? <p className="text-ink-muted">{t("LEADS.RECEIVED_AT", { when: formatDateTimeShort(lead.createdAt, locale, timeZone) })}</p> : null}
      </DetailRow>

      <DetailRow label={t("LEAD.OWNER")}>
        {lead.ownerId ? <p>{detail.ownerName ?? t("ADMIN.HIDDEN_FIELD")}</p> : <Muted>{t("LEAD.NO_OWNER")}</Muted>}
      </DetailRow>

      <DetailRow label={t("LEAD.FOLLOW_UP")}>
        {lead.nextFollowUpAt ? (
          <p className={isFollowUpDue(lead, now) ? "font-medium text-coral-ink" : undefined}>
            {formatDateTimeShort(lead.nextFollowUpAt, locale, timeZone)} · {formatRelativeTime(lead.nextFollowUpAt, locale, timeZone, now)}
          </p>
        ) : (
          <Muted>{t("LEADS.NOT_SET")}</Muted>
        )}
      </DetailRow>

      {detail.duplicates.length > 0 ? (
        <section aria-labelledby={`dup-${lead.id}`} className="!mt-5 rounded-panel border border-sun-600/40 bg-sun-soft/60 p-4">
          <h3 id={`dup-${lead.id}`} className="text-sm font-semibold text-ink">{t("LEAD.DUPLICATES_TITLE")}</h3>
          <p className="mt-0.5 text-xs text-ink-muted">{t("LEADS.DUPLICATES_HINT")}</p>
          <ul className="mt-3 space-y-3">
            {detail.duplicates.map((entry) => (
              <li key={entry.flagId} className="rounded-lg bg-surface px-3 py-2.5">
                <p className="text-sm text-ink">
                  {entry.matchedOn.map((field) => t(`LEAD.DUPLICATE_MATCH_${field.toUpperCase()}`)).join(", ")}{" "}
                  <span className="text-ink-muted">{t(entry.kind === "LEAD_LEAD" ? "LEADS.AS_LEAD" : "LEADS.AS_CUSTOMER")}</span>{" "}
                  {entry.otherHref && entry.otherLabel ? (
                    <a href={entry.otherHref} className="font-medium text-teal-700 hover:underline"><bdi>{entry.otherLabel}</bdi></a>
                  ) : (
                    <span className="text-ink-muted">{t("ADMIN.HIDDEN_FIELD")}</span>
                  )}
                </p>
                {detail.mayEdit ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {(["NOT_DUPLICATE", "CONFIRMED_DUPLICATE"] as const).map((resolution) => (
                      <ActionDialog
                        key={resolution}
                        {...common}
                        triggerLabel={t(resolution === "NOT_DUPLICATE" ? "LEAD.DUPLICATE_NOT" : "LEAD.DUPLICATE_CONFIRM")}
                        title={t(resolution === "NOT_DUPLICATE" ? "LEAD.DUPLICATE_NOT" : "LEAD.DUPLICATE_CONFIRM")}
                        description={t("CUSTOMER.DUPLICATE_NO_MERGE")}
                        submitLabel={t("COMMON.CONFIRM")}
                        action={resolveLeadDuplicateAction}
                      >
                        <input type="hidden" name="flagId" value={entry.flagId} />
                        <input type="hidden" name="resolution" value={resolution} />
                        <AdminField label={t("CUSTOMER.DUPLICATE_RESOLUTION_NOTE")} htmlFor={`dup-note-${entry.flagId}-${resolution}`}>
                          <textarea id={`dup-note-${entry.flagId}-${resolution}`} name="note" maxLength={500} rows={2} className="block w-full rounded-lg border border-line-strong px-3 py-2 text-sm" />
                        </AdminField>
                      </ActionDialog>
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="!mt-6 border-t border-line pt-5">
        <h3 className="mb-3 text-sm font-semibold text-ink">{t("LEAD.INTERACTIONS")}</h3>
        {entries.length === 0 ? <p className="text-sm text-ink-muted">{t("LEADS.HISTORY_EMPTY")}</p> : <ActivityTimeline label={t("LEAD.INTERACTIONS")} entries={entries} />}
      </section>
    </div>
  );
}
