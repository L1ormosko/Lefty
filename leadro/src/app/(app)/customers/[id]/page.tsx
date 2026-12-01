import Link from "next/link";
import { Badge, Card, ChevronIcon, EmptyState, MailIcon, MapPinIcon, Pill, PhoneIcon, cx } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { JobStatusBadge } from "../../../_components/JobBadges";
import { formatDateTimeShort, formatMoney, formatRelativeTime, formatShortDate } from "../../../_lib/format";
import { requireFullSession } from "../../../_lib/page-context";
import { AccessDenied } from "../../admin/_components/AdminPage";
import { ActionDialog } from "../../admin/_components/ActionDialog";
import { AdminField } from "../../admin/_components/AdminField";
import { holdsUnitScope } from "../../navigation";
import { LeadStatusPill } from "../../leads/_components/LeadBadges";
import { addCustomerNoteAction, resolveCustomerDuplicateAction } from "../actions";
import { loadCustomerHub, type CustomerHub } from "../_lib/customer-hub";

const localeKey = (locale: string) => `LOCALE.${locale.replace("-", "_").toUpperCase()}`;

/** Money summary (per currency): billed, collected, still owed. Facts from the ledger, nothing estimated. */
function Payments({ hub, t, locale }: { hub: CustomerHub; t: TranslateFn; locale: string }) {
  if (!hub.balances) return null;
  return (
    <Card title={t("CUSTOMERS.PAYMENTS")} description={t("CUSTOMERS.PAYMENTS_HINT")}>
      {hub.balances.length === 0 ? (
        <p className="text-sm text-ink-muted">{t("CUSTOMERS.NO_PAYMENTS")}</p>
      ) : (
        <div className="space-y-4">
          {hub.balances.map((balance) => (
            <dl key={balance.currency} className="grid grid-cols-3 gap-3">
              <div>
                <dt className="text-xs text-ink-muted">{t("CUSTOMERS.BILLED")}</dt>
                <dd className="text-base font-semibold text-ink">{formatMoney(balance.billedMinor, balance.currency, locale)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">{t("CUSTOMERS.COLLECTED")}</dt>
                <dd className="text-base font-semibold text-ink">{formatMoney(balance.netCollectedMinor, balance.currency, locale)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">{t("CUSTOMERS.OUTSTANDING")}</dt>
                <dd className={cx("text-base font-semibold", balance.outstandingMinor > 0n ? "text-coral-ink" : "text-ink")}>{formatMoney(balance.outstandingMinor, balance.currency, locale)}</dd>
              </div>
            </dl>
          ))}
        </div>
      )}
    </Card>
  );
}

/**
 * The customer page (§5.9): the hub of everything about one customer. Header with how to reach them and in which language;
 * then their work (jobs, leads, notes) and, at the side, addresses, payments (only with finance access), follow-ups and
 * possible duplicates with the decision buttons. Every section reads with the viewer's own permissions.
 */
export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { actor, t, locale, timeZone } = await requireFullSession();
  if (!(await holdsUnitScope(actor, "customers.view"))) return <AccessDenied t={t} />;
  const { id } = await params;
  const loaded = await loadCustomerHub(actor, id);
  if (loaded.denied) return <AccessDenied t={t} />;
  const hub = loaded.hub;
  const common = { cancelLabel: t("COMMON.CANCEL"), closeLabel: t("COMMON.CLOSE") };
  const now = new Date();

  return (
    <div className="mx-auto max-w-[86rem] space-y-5">
      <Link href="/customers" className="inline-flex items-center gap-1 text-sm font-medium text-teal-700 hover:underline">
        <ChevronIcon back width={16} height={16} />
        {t("NAV.CUSTOMERS")}
      </Link>

      <header className="rounded-panel border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm text-ink-muted">
              <span dir="ltr">#{hub.number ?? "—"}</span>
              {hub.kind ? ` · ${t(`CUSTOMER.KIND_${hub.kind}`)}` : null}
            </p>
            <h1 className="mt-0.5 text-2xl font-semibold text-ink"><bdi>{hub.name ?? t("ADMIN.HIDDEN_FIELD")}</bdi></h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              {hub.phone ? (
                <a href={`tel:${hub.phone}`} className="inline-flex items-center gap-1.5 font-medium text-teal-700 hover:underline" dir="ltr">
                  <PhoneIcon width={15} height={15} />
                  {hub.phone}
                </a>
              ) : null}
              {hub.email ? (
                <a href={`mailto:${hub.email}`} className="inline-flex items-center gap-1.5 text-ink hover:underline" dir="ltr">
                  <MailIcon width={15} height={15} className="text-ink-subtle" />
                  {hub.email}
                </a>
              ) : null}
              {hub.preferredContactChannel ? <span className="text-ink-muted">{t("CUSTOMERS.PREFERS", { channel: t(`LEADS.CHANNEL_${hub.preferredContactChannel}`) })}</span> : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hub.preferredLocale ? <Pill tone="planned">{t("CUSTOMERS.SPEAKS", { language: t(localeKey(hub.preferredLocale)) })}</Pill> : null}
            {hub.doNotContact ? <Pill tone="problem">{t("CUSTOMER.DO_NOT_CONTACT")}</Pill> : null}
            {hub.archived ? <Pill tone="idle">{t("CUSTOMER.ARCHIVED_BADGE")}</Pill> : null}
          </div>
        </div>
        {hub.doNotContact ? <p className="mt-3 rounded-lg bg-coral-soft px-3 py-2 text-sm text-coral-ink">{t("CUSTOMER.DO_NOT_CONTACT_HELP")}</p> : null}
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-5">
          <Card title={t("CUSTOMERS.JOBS")} flush>
            {hub.jobs === null ? (
              <p className="px-5 pb-5 text-sm text-ink-muted">{t("CUSTOMER.HISTORY_HIDDEN")}</p>
            ) : hub.jobs.length === 0 ? (
              <EmptyState title={t("CUSTOMERS.NO_JOBS")} description={t("CUSTOMERS.NO_JOBS_HINT")} />
            ) : (
              <ul className="divide-y divide-line/70 border-t border-line">
                {hub.jobs.map((job) => (
                  <li key={job.id} className="flex items-center gap-4 px-5 py-2.5">
                    <span className="w-28 shrink-0 text-sm text-ink-muted">{formatShortDate(job.when ?? job.createdAt, locale, timeZone)}</span>
                    <span className="min-w-0 flex-1">
                      {job.openable ? (
                        <a href={`/jobs?job=${job.id}`} dir="auto" className="font-medium text-ink hover:text-teal-700 hover:underline rtl:text-right">{job.title ?? t("JOBS.UNTITLED")}</a>
                      ) : (
                        <span dir="auto" className="font-medium text-ink">{job.title ?? t("JOBS.UNTITLED")}</span>
                      )}
                      <span className="ms-2 text-xs text-ink-muted" dir="ltr">#{job.number}</span>
                    </span>
                    <JobStatusBadge status={job.status} t={t} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={t("CUSTOMER.HISTORY_LEADS")} flush>
            {hub.leads === null ? (
              <p className="px-5 pb-5 text-sm text-ink-muted">{t("CUSTOMER.HISTORY_HIDDEN")}</p>
            ) : hub.leads.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-ink-muted">{t("CUSTOMERS.NO_LEADS")}</p>
            ) : (
              <ul className="divide-y divide-line/70 border-t border-line">
                {hub.leads.map((lead) => (
                  <li key={lead.id} className="flex items-center gap-4 px-5 py-2.5">
                    <span className="w-28 shrink-0 text-sm text-ink-muted">{formatShortDate(lead.createdAt, locale, timeZone)}</span>
                    <a href={`/leads?queue=all&lead=${lead.id}`} className="min-w-0 flex-1 truncate text-ink hover:text-teal-700 hover:underline">
                      <span dir="ltr" className="font-medium">#{lead.number}</span>
                      {lead.requestedWork ? <span dir="auto"> · {lead.requestedWork}</span> : null}
                    </a>
                    <LeadStatusPill status={lead.status} t={t} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card
            title={t("CUSTOMER.NOTES")}
            description={t("CUSTOMER.NOTES_APPEND_ONLY")}
            action={
              hub.mayEdit ? (
                <ActionDialog {...common} triggerLabel={t("CUSTOMER.NOTE_ADD")} title={t("CUSTOMER.NOTE_ADD")} submitLabel={t("COMMON.SAVE")} action={addCustomerNoteAction}>
                  <input type="hidden" name="customerId" value={hub.id} />
                  <AdminField label={t("CUSTOMER.NOTES")} htmlFor="customer-note" required>
                    <textarea id="customer-note" name="body" required maxLength={4000} rows={4} dir="auto" placeholder={t("CUSTOMER.NOTE_PLACEHOLDER")} className="block w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink" />
                  </AdminField>
                </ActionDialog>
              ) : undefined
            }
          >
            {hub.notes.length === 0 ? (
              <p className="text-sm text-ink-muted">{t("CUSTOMERS.NO_NOTES")}</p>
            ) : (
              <ul className="space-y-3">
                {hub.notes.map((note) => (
                  <li key={note.id} className="rounded-lg bg-surface-subtle px-4 py-3">
                    <p dir="auto" className="whitespace-pre-line text-sm text-ink rtl:text-right">{note.body}</p>
                    <p className="mt-1 text-xs text-ink-muted">
                      <bdi>{note.authorName ?? t("JOBS.BY_TEAM_MEMBER")}</bdi> · {formatDateTimeShort(note.createdAt, locale, timeZone)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <aside className="space-y-5">
          <Card title={t("CUSTOMER.ADDRESSES")}>
            {hub.addresses.length === 0 ? (
              <p className="text-sm text-ink-muted">{t("CUSTOMERS.NO_ADDRESSES")}</p>
            ) : (
              <ul className="space-y-3">
                {hub.addresses.map((address) => (
                  <li key={address.id} className="flex gap-2.5">
                    <MapPinIcon width={16} height={16} className="mt-0.5 shrink-0 text-ink-subtle" />
                    <div className="min-w-0 text-sm">
                      <p className="text-ink">
                        <bdi>{[address.line1, address.line2].filter(Boolean).join(", ")}</bdi>
                        {address.isPrimary ? <Badge variant="brand" className="ms-2">{t("CUSTOMERS.PRIMARY")}</Badge> : null}
                      </p>
                      <p className="text-ink-muted"><bdi>{[address.city, address.region, address.postalCode].filter(Boolean).join(", ")}</bdi></p>
                      {address.accessInstructions ? <p dir="auto" className="mt-1 rounded-lg bg-sun-soft px-2.5 py-1.5 text-xs text-sun-ink rtl:text-right">{address.accessInstructions}</p> : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Payments hub={hub} t={t} locale={locale} />

          {hub.followUps !== null ? (
            <Card title={t("NAV.FOLLOW_UPS")} action={<a href="/follow-ups" className="text-sm font-medium text-teal-700 hover:underline">{t("CUSTOMERS.ALL_FOLLOW_UPS")}</a>}>
              {hub.followUps.length === 0 ? (
                <p className="text-sm text-ink-muted">{t("CUSTOMERS.NO_FOLLOW_UPS")}</p>
              ) : (
                <ul className="space-y-2.5">
                  {hub.followUps.map((task) => (
                    <li key={task.id} className="flex items-stretch gap-2.5">
                      <span aria-hidden="true" className={cx("w-1 shrink-0 rounded-full", task.overdue ? "bg-coral" : "bg-teal")} />
                      <div className="min-w-0 text-sm">
                        <p dir="auto" className="font-medium text-ink rtl:text-right">{task.title}</p>
                        <p className={cx("text-xs", task.overdue ? "font-medium text-coral-ink" : "text-ink-muted")}>
                          {task.overdue ? `${t("FOLLOW_UP.OVERDUE")} · ` : ""}
                          {formatRelativeTime(task.dueAt, locale, timeZone, now)}
                          {task.assigneeName ? <> · <bdi>{task.assigneeName}</bdi></> : null}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ) : null}

          {hub.duplicates.length > 0 ? (
            <section aria-labelledby="customer-duplicates" className="rounded-panel border border-sun-600/40 bg-sun-soft/60 p-5">
              <h2 id="customer-duplicates" className="text-base font-semibold text-ink">{t("CUSTOMER.DUPLICATES_TITLE")}</h2>
              <p className="mt-0.5 text-xs text-ink-muted">{t("CUSTOMER.DUPLICATES_INTRO")}</p>
              <ul className="mt-3 space-y-3">
                {hub.duplicates.map((entry) => (
                  <li key={entry.flagId} className="rounded-lg bg-surface px-3 py-2.5 text-sm">
                    <p>
                      <a href={`/customers/${entry.otherId}`} className="font-medium text-teal-700 hover:underline"><bdi>{entry.otherName ?? t("ADMIN.HIDDEN_FIELD")}</bdi></a>
                    </p>
                    <p className="text-xs text-ink-muted">{entry.matchedOn.map((field) => t(`CUSTOMER.DUPLICATE_MATCH_${field}`)).join(", ")}</p>
                    {hub.mayEdit ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {(["NOT_DUPLICATE", "CONFIRMED_DUPLICATE"] as const).map((resolution) => (
                          <ActionDialog
                            key={resolution}
                            {...common}
                            triggerLabel={t(resolution === "NOT_DUPLICATE" ? "CUSTOMER.DUPLICATE_MARK_NOT_DUPLICATE" : "CUSTOMER.DUPLICATE_MARK_CONFIRMED")}
                            title={t(resolution === "NOT_DUPLICATE" ? "CUSTOMER.DUPLICATE_MARK_NOT_DUPLICATE" : "CUSTOMER.DUPLICATE_MARK_CONFIRMED")}
                            description={t("CUSTOMER.DUPLICATE_NO_MERGE")}
                            submitLabel={t("COMMON.CONFIRM")}
                            action={resolveCustomerDuplicateAction}
                          >
                            <input type="hidden" name="flagId" value={entry.flagId} />
                            <input type="hidden" name="resolution" value={resolution} />
                            <AdminField label={t("CUSTOMER.DUPLICATE_RESOLUTION_NOTE")} htmlFor={`cdup-${entry.flagId}-${resolution}`}>
                              <textarea id={`cdup-${entry.flagId}-${resolution}`} name="note" maxLength={500} rows={2} className="block w-full rounded-lg border border-line-strong px-3 py-2 text-sm" />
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
        </aside>
      </div>
    </div>
  );
}
