import { Card, DatePicker, Select, TextInput, cx } from "@/components/ui";
import type { MessageKey, TranslateFn } from "@/lib/i18n";
import { addDays, localIsoDate } from "@/lib/zoned-time";
import { can } from "@/server/authz";
import type { Actor } from "@/server/core";
import { listReconciliationExceptions, listReconciliationRuns, type ExceptionView } from "@/server/reconciliation";
import { formatDateTimeShort, formatMoney, formatRelativeTime } from "../../../_lib/format";
import { loadPeopleNames } from "../../../_lib/job-rows";
import { ListTable } from "../../_components/ListTable";
import { ActionDialog } from "../../admin/_components/ActionDialog";
import { AdminField } from "../../admin/_components/AdminField";
import { assignExceptionAction, resolveExceptionAction, startRunAction } from "../actions";
import { anyJobVisible, loadJobLabels } from "../_lib/finance-data";
import { JobLabel, StatusPill, personName } from "./FinanceBits";

const dialog = (t: TranslateFn) => ({ cancelLabel: t("COMMON.CANCEL"), closeLabel: t("COMMON.CLOSE") });

/** Expected vs recorded of an exception, in its currency; "hidden" when it is outcome money the viewer may not see. */
function ExceptionAmounts({ row, t, locale }: { row: ExceptionView; t: TranslateFn; locale: string }) {
  if (row.moneyRedacted) return <span className="text-xs text-ink-muted">{t("FINANCE.RECONCILIATION.MONEY_REDACTED")}</span>;
  if (row.expectedAmountMinor === null && row.recordedAmountMinor === null) return <span className="text-ink-muted">—</span>;
  return (
    <span className="block whitespace-nowrap text-end text-sm tabular-nums">
      <span className="block text-ink">{t("FINANCE_UI.EXPECTED", { amount: row.expectedAmountMinor === null ? "—" : formatMoney(row.expectedAmountMinor, row.currency, locale) })}</span>
      <span className="block text-ink-muted">{t("FINANCE_UI.RECORDED", { amount: row.recordedAmountMinor === null ? "—" : formatMoney(row.recordedAmountMinor, row.currency, locale) })}</span>
    </span>
  );
}

/**
 * Reconciliation (spec 5.7, 25.4): the open exceptions first (assign to someone, resolve with a reason), then the runs with
 * what they examined and the difference they found, per currency. Starting a run is one dialog. All through the
 * reconciliation services; money is never added across currencies.
 */
export async function ReconciliationTab({ actor, t, locale, timeZone, state }: { actor: Actor; t: TranslateFn; locale: string; timeZone: string; state?: string }) {
  const showAll = state === "all";
  const [exceptions, runs, people, mayRun, mayEdit] = await Promise.all([
    listReconciliationExceptions(actor, { limit: 30, state: showAll ? "all" : "unresolved" }),
    listReconciliationRuns(actor, { limit: 8 }),
    loadPeopleNames(actor),
    can(actor, "finance_reconciliation.create", {}),
    can(actor, "finance_reconciliation.edit"),
  ]);
  const labels = await loadJobLabels(actor, exceptions.data.map((row) => row.jobId));
  const today = localIsoDate(Date.now(), timeZone);
  const assignees = [...people.byUser.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, locale));

  return (
    <div className="space-y-6">
      <section className="space-y-3" aria-labelledby="exceptions-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="exceptions-heading" className="text-base font-semibold text-ink">{t("FINANCE_UI.EXCEPTIONS")}</h2>
            <p className="mt-0.5 text-sm text-ink-muted">{t("FINANCE_UI.EXCEPTIONS_HINT")}</p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <a href="/finance?tab=reconciliation" aria-current={!showAll ? "page" : undefined} className={cx(!showAll ? "font-semibold text-deep underline underline-offset-4" : "text-teal-700 hover:underline")}>{t("FINANCE_UI.TO_RESOLVE")}</a>
            <a href="/finance?tab=reconciliation&state=all" aria-current={showAll ? "page" : undefined} className={cx(showAll ? "font-semibold text-deep underline underline-offset-4" : "text-teal-700 hover:underline")}>{t("FINANCE_UI.ALL")}</a>
          </div>
        </div>
        <ListTable
          caption={t("FINANCE_UI.EXCEPTIONS")}
          rows={exceptions.data}
          rowKey={(row) => row.id}
          isHot={(row) => row.status === "OPEN"}
          emptyTitle={t("FINANCE_UI.EXCEPTIONS_EMPTY_TITLE")}
          emptyDescription={t("FINANCE_UI.EXCEPTIONS_EMPTY_DESCRIPTION")}
          columns={[
            {
              key: "kind",
              header: t("FINANCE_UI.COL_PROBLEM"),
              cell: (row) => (
                <span className="block max-w-sm">
                  <span className="block font-medium text-ink">{t(`FINANCE.RECONCILIATION.EXCEPTION.KIND.${row.kind}` as MessageKey)}</span>
                  {row.code ? <span className="block text-xs text-ink-muted">{t(`FINANCE.RECONCILIATION.EXCEPTION.CODE.${row.code.toUpperCase()}` as MessageKey)}</span> : null}
                </span>
              ),
            },
            { key: "job", hidden: !anyJobVisible(labels), header: t("FINANCE_UI.COL_JOB"), cell: (row) => (row.jobId ? <JobLabel label={labels.get(row.jobId)} t={t} /> : <span className="text-ink-muted">—</span>) },
            { key: "amounts", header: t("FINANCE_UI.AMOUNT"), numeric: true, cell: (row) => <ExceptionAmounts row={row} t={t} locale={locale} /> },
            {
              key: "who",
              header: t("FINANCE_UI.COL_OWNER"),
              cell: (row) => (
                <span className="text-sm">
                  {row.assignedToId ? <bdi className="text-ink">{personName(row.assignedToId, people.byUser, t)}</bdi> : <span className="text-ink-muted">{t("FINANCE_UI.NOBODY_YET")}</span>}
                  <span className="block text-xs text-ink-muted">{formatRelativeTime(row.createdAt, locale, timeZone)}</span>
                </span>
              ),
            },
            { key: "status", header: t("FINANCE_UI.COL_STATUS"), cell: (row) => <StatusPill status={row.status} prefix="FINANCE.RECONCILIATION.EXCEPTION.STATUS" t={t} /> },
            {
              key: "actions",
              header: t("FINANCE_UI.COL_ACTIONS"),
              srOnly: true,
              cell: (row) =>
                mayEdit.allowed && row.status !== "RESOLVED" ? (
                  <span className="flex flex-wrap justify-end gap-2">
                    <ActionDialog {...dialog(t)} triggerLabel={t("FINANCE_UI.ASSIGN")} title={t("FINANCE_UI.ASSIGN_EXCEPTION")} submitLabel={t("COMMON.ASSIGN")} action={assignExceptionAction}>
                      <input type="hidden" name="exceptionId" value={row.id} />
                      <AdminField label={t("FINANCE_UI.ASSIGNEE")} htmlFor={`assignee-${row.id}`} required>
                        <Select id={`assignee-${row.id}`} name="assignedToId" defaultValue={actor.userId} options={assignees.some((entry) => entry.value === actor.userId) ? assignees : [{ value: actor.userId, label: t("FINANCE_UI.ME") }, ...assignees]} />
                      </AdminField>
                      <AdminField label={t("FINANCE_UI.NOTE")} htmlFor={`assign-note-${row.id}`}>
                        <TextInput id={`assign-note-${row.id}`} name="note" maxLength={1000} />
                      </AdminField>
                    </ActionDialog>
                    <ActionDialog {...dialog(t)} triggerLabel={t("FINANCE_UI.RESOLVE")} title={t("FINANCE_UI.RESOLVE_EXCEPTION")} description={t("FINANCE_UI.RESOLVE_HINT")} submitLabel={t("FINANCE_UI.RESOLVE")} action={resolveExceptionAction}>
                      <input type="hidden" name="exceptionId" value={row.id} />
                      <AdminField label={t("FINANCE_UI.REASON")} htmlFor={`resolve-${row.id}`} required>
                        <TextInput id={`resolve-${row.id}`} name="reason" required maxLength={1000} />
                      </AdminField>
                    </ActionDialog>
                  </span>
                ) : row.resolutionReason ? (
                  <span dir="auto" className="block max-w-xs text-xs text-ink-muted">{row.resolutionReason}</span>
                ) : null,
            },
          ]}
        />
      </section>

      <Card
        title={t("FINANCE_UI.RUNS")}
        description={t("FINANCE_UI.RUNS_HINT")}
        flush
        action={
          mayRun.allowed ? (
            <ActionDialog {...dialog(t)} triggerLabel={t("FINANCE_UI.START_RUN")} title={t("FINANCE_UI.START_RUN")} description={t("FINANCE_UI.START_RUN_HINT")} submitLabel={t("FINANCE_UI.START_RUN")} action={startRunAction}>
              <div className="grid grid-cols-2 gap-3">
                <AdminField label={t("REPORTS.FROM")} htmlFor="run-from" required>
                  <DatePicker id="run-from" name="from" required defaultValue={addDays(today, -29)} />
                </AdminField>
                <AdminField label={t("REPORTS.TO")} htmlFor="run-to" required>
                  <DatePicker id="run-to" name="to" required defaultValue={today} />
                </AdminField>
              </div>
              <AdminField label={t("FINANCE_UI.CURRENCY")} htmlFor="run-currency" required>
                <TextInput id="run-currency" name="currency" required defaultValue="USD" maxLength={3} dir="ltr" pattern="[A-Z]{3}" />
              </AdminField>
            </ActionDialog>
          ) : undefined
        }
      >
        {runs.data.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-ink-muted">{t("FINANCE_UI.RUNS_EMPTY")}</p>
        ) : (
          <ul className="px-5 pb-2">
            {runs.data.map((run) => (
              <li key={run.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-t border-line py-3 first:border-t-0 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
                <span>
                  <span className="block font-medium text-ink">
                    <bdi>{formatDateTimeShort(run.periodStart, locale, timeZone)}</bdi>
                    {" – "}
                    <bdi>{formatDateTimeShort(run.periodEnd, locale, timeZone)}</bdi>
                  </span>
                  <span className="block text-xs text-ink-muted">
                    {t(`FINANCE.RECONCILIATION.RUN.COVERAGE.${run.coverage}`)} · {run.currency} · {t("FINANCE_UI.JOBS_EXAMINED", { count: run.jobsExamined })}
                  </span>
                </span>
                <span className="hidden text-sm tabular-nums text-ink sm:block">{t("FINANCE_UI.EXPECTED", { amount: formatMoney(run.expectedMinor, run.currency, locale) })}</span>
                <span className={cx("hidden text-sm font-semibold tabular-nums sm:block", run.differenceMinor === 0n ? "text-ink" : "text-coral-ink")}>{t("FINANCE_UI.DIFFERENCE", { amount: formatMoney(run.differenceMinor, run.currency, locale) })}</span>
                <StatusPill status={run.status} prefix="FINANCE.RECONCILIATION.RUN.STATUS" t={t} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
