import { ActivityTimeline, DetailRow, EmptyState, PageHeader, PhoneIcon, Select, Tabs, TextInput, cx, type ActivityEntry } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { formatDateTimeShort, formatRelativeTime, pluralForm } from "../../_lib/format";
import { requireFullSession } from "../../_lib/page-context";
import { LeadsSectionNav } from "../_components/LeadsSectionNav";
import { RouteDrawer } from "../_components/RouteDrawer";
import { AccessDenied } from "../admin/_components/AdminPage";
import { ActionDialog } from "../admin/_components/ActionDialog";
import { AdminField } from "../admin/_components/AdminField";
import { queryParam } from "../admin/_lib/page-guard";
import { holdsUnitScope } from "../navigation";
import { ChannelSelect, OutcomeSelect } from "../leads/_components/LeadFormFields";
import { assignCaseAction, changeCaseStatusAction, logRecoveryAttemptAction, recoverCaseAction } from "./actions";
import { CasePriority, CaseStatusPill, CaseValue, PresenceText } from "./_components/RecoveryParts";
import { byPriority, loadCaseDetail, loadLostReasonLabels, loadOpenCases, toCaseRow, withCustomerNames, type CaseDetail } from "./_lib/recovery-rows";
import { loadPeopleWithViewer } from "../_lib/people";
import { getCustomer } from "@/server/customers";

type SearchParams = Record<string, string | string[] | undefined>;
const VIEWS = ["open", "mine", "unassigned", "closed"] as const;
type View = (typeof VIEWS)[number];
/** Statuses a person moves a case to by hand (the service schema's list); RECOVERED has its own dialog. */
const MANUAL_STATUSES = ["CONTACTING", "CUSTOMER_REACHED", "FOLLOW_UP_REQUIRED", "NOT_RECOVERED", "CLOSED"];

const hrefOf = (view: View, caseId?: string) => {
  const query = new URLSearchParams();
  if (view !== "open") query.set("view", view);
  if (caseId) query.set("case", caseId);
  const text = query.toString();
  return text ? `/recovery?${text}` : "/recovery";
};

function CaseActions({ detail, t }: { detail: CaseDetail; t: TranslateFn }) {
  const { row } = detail;
  const common = { cancelLabel: t("COMMON.CANCEL"), closeLabel: t("COMMON.CLOSE") };
  const manual = row.nextStatuses.filter((status) => MANUAL_STATUSES.includes(status));
  const canRecover = row.nextStatuses.includes("RECOVERED");
  const unowned = !row.assignedToId;
  const label = (id: string, name: string) => (id === detail.viewerEmployeeId ? t("LEADS.ME", { name: name || t("LEADS.YOU") }) : name);
  return (
    <>
      {detail.mayEdit && manual.length > 0 ? (
        <ActionDialog {...common} triggerLabel={t("LEAD.CHANGE_STATUS")} title={t("LEAD.CHANGE_STATUS")} description={t("RECOVERY_UI.STATUS_HINT")} submitLabel={t("LEAD.CHANGE_STATUS")} action={changeCaseStatusAction}>
          <input type="hidden" name="caseId" value={row.id} />
          <AdminField label={t("JOBS.NEW_STATUS")} htmlFor={`case-status-${row.id}`} required>
            <Select id={`case-status-${row.id}`} name="status" required options={manual.map((status) => ({ value: status, label: t(`RECOVERY.STATUS.${status}`) }))} />
          </AdminField>
          <AdminField label={t("LEAD.STATUS_REASON")} htmlFor={`case-reason-${row.id}`} hint={t("RECOVERY_UI.REASON_HINT")}>
            <TextInput id={`case-reason-${row.id}`} name="reason" maxLength={500} />
          </AdminField>
        </ActionDialog>
      ) : null}
      {detail.mayEdit && canRecover ? (
        <ActionDialog {...common} triggerLabel={t("RECOVERY_UI.MARK_RECOVERED")} title={t("RECOVERY_UI.MARK_RECOVERED")} description={t("RECOVERY_UI.RECOVERED_HINT")} submitLabel={t("RECOVERY_UI.MARK_RECOVERED")} action={recoverCaseAction}>
          <input type="hidden" name="caseId" value={row.id} />
          <AdminField label={t("RECOVERY_UI.AGREED_AMOUNT", { currency: row.currency })} htmlFor={`case-amount-${row.id}`} required hint={t("RECOVERY_UI.AGREED_AMOUNT_HINT")}>
            <TextInput id={`case-amount-${row.id}`} name="amount" inputMode="decimal" required dir="ltr" />
          </AdminField>
          <AdminField label={t("RECOVERY_UI.COLLECTED_AMOUNT", { currency: row.currency })} htmlFor={`case-collected-${row.id}`}>
            <TextInput id={`case-collected-${row.id}`} name="collected" inputMode="decimal" dir="ltr" />
          </AdminField>
          <AdminField label={t("LEADS.NOTE")} htmlFor={`case-note-${row.id}`}>
            <TextInput id={`case-note-${row.id}`} name="note" maxLength={500} />
          </AdminField>
        </ActionDialog>
      ) : null}
      {detail.mayAssign ? (
        <ActionDialog {...common} triggerVariant={unowned ? "primary" : "secondary"} triggerLabel={t(unowned ? "LEAD.ASSIGN" : "LEAD.REASSIGN")} title={t(unowned ? "LEAD.ASSIGN" : "LEAD.REASSIGN")} description={t("RECOVERY_UI.ASSIGN_HINT")} submitLabel={t(unowned ? "LEAD.ASSIGN" : "LEAD.REASSIGN")} action={assignCaseAction}>
          <input type="hidden" name="caseId" value={row.id} />
          <AdminField label={t("LEADS.PERSON")} htmlFor={`case-assignee-${row.id}`} required>
            <Select
              id={`case-assignee-${row.id}`}
              name="assigneeId"
              required
              placeholder={t("LEADS.CHOOSE")}
              options={[
                ...detail.assignees
                  .filter((entry) => entry.id !== row.assignedToId)
                  .map((entry) => ({ value: entry.id, label: label(entry.id, entry.name) }))
                  .sort((a, b) => (a.value === detail.viewerEmployeeId ? -1 : b.value === detail.viewerEmployeeId ? 1 : a.label.localeCompare(b.label))),
                ...(unowned ? [] : [{ value: "none", label: t("RECOVERY_UI.NOBODY") }]),
              ]}
            />
          </AdminField>
        </ActionDialog>
      ) : null}
      {detail.mayEdit ? (
        <ActionDialog {...common} triggerVariant={unowned && detail.mayAssign ? "secondary" : "primary"} triggerLabel={t("LEADS.LOG_ATTEMPT")} title={t("LEADS.LOG_ATTEMPT")} description={t("RECOVERY_UI.LOG_HINT")} submitLabel={t("COMMON.SAVE")} action={logRecoveryAttemptAction}>
          <input type="hidden" name="caseId" value={row.id} />
          <ChannelSelect id={`case-channel-${row.id}`} t={t} />
          <OutcomeSelect id={`case-outcome-${row.id}`} t={t} />
          <AdminField label={t("LEADS.NOTE")} htmlFor={`case-notes-${row.id}`}>
            <textarea id={`case-notes-${row.id}`} name="notes" maxLength={4000} rows={3} dir="auto" className="block w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink" />
          </AdminField>
          <p className="text-xs text-ink-muted">{t("RECOVERY.RULE.NO_DISCOUNTS")}</p>
        </ActionDialog>
      ) : null}
    </>
  );
}

function CasePanel({ detail, reason, phone, t, locale, timeZone }: { detail: CaseDetail; reason: string | null; phone: string | null; t: TranslateFn; locale: string; timeZone: string }) {
  const { row } = detail;
  const entries: Array<ActivityEntry & { at: number }> = [
    ...detail.attempts.map((attempt) => ({
      id: `a-${attempt.id}`,
      at: attempt.occurredAt.getTime(),
      title: [t("LEAD.INTERACTION_CONTACT_ATTEMPT"), t(`LEADS.CHANNEL_${attempt.channel}`), attempt.outcome ? t(`LEAD.OUTCOME_${attempt.outcome}`) : null].filter(Boolean).join(" · "),
      actor: attempt.employeeName ?? t("JOBS.BY_TEAM_MEMBER"),
      timestampLabel: formatDateTimeShort(attempt.occurredAt, locale, timeZone),
      timestampIso: attempt.occurredAt.toISOString(),
      body: attempt.notes,
      tone: attempt.outcome === "REACHED" ? ("teal" as const) : ("coral" as const),
    })),
    ...detail.history.map((entry) => ({
      id: `s-${entry.id}`,
      at: entry.at.getTime(),
      title: t("LEADS.STATUS_ENTRY", { status: t(`RECOVERY.STATUS.${entry.to}`) }),
      actor: entry.bySystem ? t("JOBS.BY_SYSTEM") : (entry.actorName ?? t("JOBS.BY_TEAM_MEMBER")),
      timestampLabel: formatDateTimeShort(entry.at, locale, timeZone),
      timestampIso: entry.at.toISOString(),
      body: entry.to === "NOT_RECOVERED" || entry.to === "CLOSED" ? entry.reason : null,
      tone: "idle" as const,
    })),
  ].sort((a, b) => b.at - a.at);
  return (
    <div className="space-y-3">
      {row.recommendation ? (
        <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-700">
          <span className="font-semibold">{t("RECOVERY_UI.NEXT_STEP")}:</span> {t(`RECOVERY.RECOMMENDATION.${row.recommendation.toUpperCase()}`)}
        </p>
      ) : null}
      <DetailRow label={t("LEADS.CUSTOMER")}>
        {row.customerId ? (
          <a href={`/customers/${row.customerId}`} className="font-medium text-teal-700 hover:underline"><bdi>{row.customerName ?? t("ADMIN.HIDDEN_FIELD")}</bdi></a>
        ) : (
          <p className="text-ink-muted">{t("ADMIN.HIDDEN_FIELD")}</p>
        )}
        {phone ? (
          <p>
            <a href={`tel:${phone}`} className="mt-0.5 inline-flex items-center gap-1.5 font-medium text-teal-700 hover:underline" dir="ltr"><PhoneIcon width={14} height={14} />{phone}</a>
          </p>
        ) : null}
      </DetailRow>
      <DetailRow label={t("RECOVERY_UI.WHY")}>
        <p>{reason ?? t("RECOVERY_UI.NO_REASON")}</p>
        {row.outcomeAt ? <p className="text-ink-muted">{t("RECOVERY_UI.VISIT_ENDED", { when: formatDateTimeShort(row.outcomeAt, locale, timeZone) })}</p> : null}
        {row.jobId ? <a href={`/jobs?job=${row.jobId}`} className="text-sm font-medium text-teal-700 hover:underline">{t("RECOVERY_UI.OPEN_VISIT")}</a> : null}
      </DetailRow>
      <DetailRow label={t("RECOVERY_UI.VALUE")}>
        <CaseValue row={row} t={t} locale={locale} />
        {row.confirmedMinor === null && row.estimateMinor !== null ? <p className="mt-0.5 text-xs text-ink-muted">{t("RECOVERY.REVENUE.ESTIMATED")}</p> : null}
      </DetailRow>
      <DetailRow label={t("RECOVERY_UI.TECHNICIAN")}>
        <PresenceText row={row} t={t} />
        <p className="mt-0.5 text-xs text-ink-muted">{t("RECOVERY.PRESENCE.CONFIDENCE")}</p>
      </DetailRow>
      <DetailRow label={t("LEAD.OWNER")}>
        {row.assignedToId ? <p>{detail.assigneeName ?? t("ADMIN.HIDDEN_FIELD")}</p> : <p className="text-ink-muted">{t("LEAD.NO_OWNER")}</p>}
      </DetailRow>
      <section className="!mt-6 border-t border-line pt-5">
        <h3 className="mb-3 text-sm font-semibold text-ink">{t("RECOVERY.ATTEMPT.TITLE")}</h3>
        {entries.length === 0 ? <p className="text-sm text-ink-muted">{t("LEADS.HISTORY_EMPTY")}</p> : <ActivityTimeline label={t("RECOVERY.ATTEMPT.TITLE")} entries={entries} />}
      </section>
    </div>
  );
}

/**
 * Recovery (§9.3 - 9.7): open cases, most urgent first, with why the visit did not sell, what the case may be worth
 * (confirmed vs estimate, always labelled) and where the technician was (a status word). The case drawer (`?case=`) holds
 * the attempts, logging an attempt, assignment and the outcome. Nothing here suggests a discount (§9.6).
 */
export default async function RecoveryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { actor, t, locale, timeZone } = await requireFullSession();
  if (!(await holdsUnitScope(actor, "recovery.view"))) return <AccessDenied t={t} />;
  const params = await searchParams;
  const view = VIEWS.find((candidate) => candidate === queryParam(params, "view")) ?? "open";
  const caseId = queryParam(params, "case");

  const loaded = await loadOpenCases(actor, view);
  if (loaded.denied) return <AccessDenied t={t} />;
  const [rows, reasons, names, detail] = await Promise.all([
    withCustomerNames(actor, loaded.data.data.map(toCaseRow)),
    loadLostReasonLabels(actor, t),
    loadPeopleWithViewer(actor).then((people) => people.byEmployee),
    caseId ? loadCaseDetail(actor, caseId) : Promise.resolve(null),
  ]);
  rows.sort(byPriority);
  const phone = detail?.row.customerId ? await getCustomer(actor, detail.row.customerId).then((row) => (typeof row.phone === "string" ? row.phone : null)).catch(() => null) : null;
  const now = new Date();
  const views = VIEWS.filter((candidate) => candidate !== "mine" || actor.employeeId !== null);
  const header = "px-4 pb-2 pt-3 text-start text-xs font-medium text-ink-muted";

  return (
    <div className="mx-auto max-w-[86rem] space-y-5">
      <LeadsSectionNav actor={actor} t={t} current="recovery" />
      <PageHeader title={t("NAV.RECOVERY")} description={t("RECOVERY_UI.INTRO")} />
      <Tabs label={t("RECOVERY_UI.VIEWS")} items={views.map((candidate) => ({ id: candidate, label: t(`RECOVERY_UI.VIEW_${candidate.toUpperCase()}`), href: hrefOf(candidate), isCurrent: view === candidate }))} />

      <div className="overflow-x-auto rounded-panel border border-line bg-surface">
        {rows.length === 0 ? (
          <EmptyState title={t(`RECOVERY_UI.EMPTY_${view.toUpperCase()}_TITLE`)} description={t("RECOVERY_UI.EMPTY_DESCRIPTION")} />
        ) : (
          <table className="w-full min-w-[60rem] border-collapse text-sm">
            <caption className="sr-only">{t("NAV.RECOVERY")}</caption>
            <thead className="border-b border-line">
              <tr>
                <th scope="col" className={header}>{t("RECOVERY_UI.COL_CASE")}</th>
                <th scope="col" className={cx(header, "w-36")}>{t("RECOVERY_UI.VALUE")}</th>
                <th scope="col" className={cx(header, "w-48")}>{t("RECOVERY_UI.TECHNICIAN")}</th>
                <th scope="col" className={cx(header, "w-36")}>{t("RECOVERY.ATTEMPT.TITLE")}</th>
                <th scope="col" className={cx(header, "w-36")}>{t("LEAD.OWNER")}</th>
                <th scope="col" className={cx(header, "w-40")}>{t("LEAD.STATUS")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const selected = row.id === caseId;
                const reason = row.lostReasonId ? reasons.get(row.lostReasonId) : undefined;
                return (
                  <tr key={row.id} className={cx("border-t border-line/70 first:border-t-0", selected ? "bg-teal-50" : "hover:bg-surface-subtle")}>
                    <td className="px-4 py-2.5 align-middle">
                      <span className="flex items-center gap-2">
                        <a href={hrefOf(view, row.id)} aria-current={selected ? "true" : undefined} className="font-medium text-ink hover:text-teal-700 hover:underline">
                          <bdi>{row.customerName ?? t("RECOVERY_UI.CASE_NUMBER", { number: String(row.number ?? "—") })}</bdi>
                        </a>
                        <CasePriority priority={row.priority} t={t} />
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-muted">
                        <span dir="ltr">#{row.number ?? "—"}</span> · {reason ?? t("RECOVERY_UI.NO_REASON")}
                        {row.outcomeAt ? ` · ${formatRelativeTime(row.outcomeAt, locale, timeZone, now)}` : ""}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 align-middle"><CaseValue row={row} t={t} locale={locale} /></td>
                    <td className="px-4 py-2.5 align-middle"><PresenceText row={row} t={t} /></td>
                    <td className="px-4 py-2.5 align-middle">
                      <span className="block text-ink">{t(`RECOVERY_UI.ATTEMPTS_${pluralForm(row.attemptCount, locale)}`, { count: row.attemptCount })}</span>
                      {row.lastAttemptAt ? <span className="block text-xs text-ink-muted">{formatRelativeTime(row.lastAttemptAt, locale, timeZone, now)}</span> : null}
                    </td>
                    <td className="px-4 py-2.5 align-middle">{row.assignedToId ? <span className="text-ink">{names.get(row.assignedToId) ?? t("ADMIN.HIDDEN_FIELD")}</span> : <span className="text-ink-muted">{t("LEAD.NO_OWNER")}</span>}</td>
                    <td className="px-4 py-2.5 align-middle"><CaseStatusPill status={row.status} t={t} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {detail ? (
        <RouteDrawer
          title={`${t("RECOVERY.CASE.TITLE")} #${detail.row.number ?? "—"}`}
          subtitle={
            <span className="flex flex-wrap items-center gap-2">
              <CaseStatusPill status={detail.row.status} t={t} />
              <CasePriority priority={detail.row.priority} t={t} />
            </span>
          }
          closeLabel={t("COMMON.CLOSE")}
          closeHref={hrefOf(view)}
          footer={<CaseActions detail={detail} t={t} />}
        >
          <CasePanel detail={detail} reason={detail.row.lostReasonId ? (reasons.get(detail.row.lostReasonId) ?? null) : null} phone={phone} t={t} locale={locale} timeZone={timeZone} />
        </RouteDrawer>
      ) : null}
    </div>
  );
}
