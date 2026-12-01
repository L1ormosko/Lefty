import { Card, EmptyState, Pill, TextInput, cx } from "@/components/ui";
import type { MessageKey, TranslateFn } from "@/lib/i18n";
import { listApprovalQueue, listMyApprovalRequests } from "@/server/approvals";
import type { Actor } from "@/server/core";
import { formatDateTimeShort, formatMoney, formatRelativeTime } from "../../../_lib/format";
import { loadPeopleNames } from "../../../_lib/job-rows";
import { ActionDialog } from "../../admin/_components/ActionDialog";
import { AdminField } from "../../admin/_components/AdminField";
import { decideApprovalAction } from "../actions";
import { loadJobLabels } from "../_lib/finance-data";
import { JobLabel, StatusPill, personName } from "./FinanceBits";

/** Subject types this workspace decides (spec 5.7); other subjects (automation, payroll, metrics) have their own screens. */
export const FINANCE_SUBJECTS = ["MATERIAL_COST_CHANGE", "REFUND", "ADJUSTMENT", "CHARGEBACK_WRITE_OFF"] as const;

interface RequestRow {
  id: string;
  subjectType: string;
  status: string;
  amountMinor?: bigint | null;
  currency?: string | null;
  details?: Record<string, unknown> | null;
  reason: string | null;
  jobId: string | null;
  requestedById: string | null;
  requestedAt: Date;
  expiresAt: Date | null;
  requiredApprovals: number;
  approvalCount: number;
  moneyRedacted: boolean;
  viewer: { canDecide: boolean; isRequester: boolean };
}

const asRow = (value: Record<string, unknown>) => value as unknown as RequestRow;

/** "Credit of $25.00" / "Refund of $40.00" from the request's own money (shown only when the service included it). */
function amountLine(row: RequestRow, t: TranslateFn, locale: string): string | null {
  if (row.moneyRedacted || row.amountMinor === null || row.amountMinor === undefined || !row.currency) return null;
  const amount = BigInt(row.amountMinor);
  const absolute = formatMoney(amount < 0n ? -amount : amount, row.currency, locale);
  if (row.subjectType === "ADJUSTMENT") {
    // The request carries the absolute amount; the direction is in its own snapshot (CREDIT = the customer owes less).
    const credit = row.details?.direction === "CREDIT" || (row.details?.direction === undefined && amount < 0n);
    return t(credit ? "FINANCE_UI.CREDIT_OF" : "FINANCE_UI.DEBIT_OF", { amount: absolute });
  }
  return absolute;
}

/**
 * Approvals (spec 5.7, 25.4): the viewer's queue — material cost changes, refunds, adjustments and chargeback write-offs they
 * may decide now (`listApprovalQueue`: never their own request, never one they already decided; separation of duties is the
 * service's) — each with approve / reject (a rejection says why). Below, the viewer's own requests and where they stand.
 */
export async function ApprovalsTab({ actor, t, locale, timeZone }: { actor: Actor; t: TranslateFn; locale: string; timeZone: string }) {
  const [queuePages, mine] = await Promise.all([
    Promise.all(FINANCE_SUBJECTS.map((subjectType) => listApprovalQueue(actor, { subjectType, limit: 50 }))),
    listMyApprovalRequests(actor, { limit: 15 }),
  ]);
  const queue = queuePages.flatMap((page) => page.data.map(asRow)).sort((a, b) => new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime());
  const own = mine.data.map(asRow).filter((row) => (FINANCE_SUBJECTS as readonly string[]).includes(row.subjectType));
  const [labels, people] = await Promise.all([loadJobLabels(actor, [...queue, ...own].map((row) => row.jobId)), loadPeopleNames(actor)]);
  const dialog = { cancelLabel: t("COMMON.CANCEL"), closeLabel: t("COMMON.CLOSE") };

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_24rem]">
      <Card title={t("APPROVAL.QUEUE.TITLE")} description={t("FINANCE_UI.QUEUE_DESCRIPTION")} action={<span className="text-sm tabular-nums text-ink-muted">{queue.length}</span>} flush>
        {queue.length === 0 ? (
          <EmptyState title={t("FINANCE_UI.QUEUE_EMPTY_TITLE")} description={t("FINANCE_UI.QUEUE_EMPTY_DESCRIPTION")} />
        ) : (
          <ul className="px-5 pb-3">
            {queue.map((row) => {
              const amount = amountLine(row, t, locale);
              const reasonCode = row.subjectType === "ADJUSTMENT" && typeof row.details?.reasonCode === "string" ? row.details.reasonCode : null;
              return (
                <li key={row.id} className="border-t border-line py-4 first:border-t-0">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Pill tone="planned">{t(`APPROVAL.SUBJECT.${row.subjectType}` as MessageKey)}</Pill>
                        {reasonCode ? <span className="text-xs text-ink-muted">{t(`FINANCE.ADJUSTMENT.REASON.${reasonCode.toUpperCase()}` as MessageKey)}</span> : null}
                        {row.requiredApprovals > 1 ? <span className="text-xs text-ink-muted">{t("APPROVAL.REQUIRED_APPROVALS", { count: row.approvalCount, required: row.requiredApprovals })}</span> : null}
                      </div>
                      {amount ? <p className="mt-2 text-xl font-semibold tabular-nums text-ink">{amount}</p> : <p className="mt-2 text-sm text-ink-muted">{row.subjectType === "MATERIAL_COST_CHANGE" ? t("FINANCE_UI.COST_CHANGE_NO_AMOUNT") : t("APPROVAL.AMOUNT_HIDDEN")}</p>}
                      {row.reason ? (
                        <p dir="auto" className="mt-1 text-sm text-ink rtl:text-right">
                          {row.reason}
                        </p>
                      ) : null}
                      <p className="mt-1.5 text-xs text-ink-muted">
                        <bdi>{personName(row.requestedById, people.byUser, t)}</bdi>
                        {" · "}
                        {formatRelativeTime(row.requestedAt, locale, timeZone)}
                        {row.jobId && labels.get(row.jobId) ? (
                          <>
                            {" · "}
                            <JobLabel label={labels.get(row.jobId)} t={t} />
                          </>
                        ) : null}
                        {row.expiresAt ? (
                          <>
                            {" · "}
                            {t("APPROVAL.EXPIRES_AT", { date: formatDateTimeShort(row.expiresAt, locale, timeZone) })}
                          </>
                        ) : null}
                      </p>
                    </div>
                    {row.viewer.canDecide ? (
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <ActionDialog {...dialog} triggerLabel={t("APPROVAL.DECISION.REJECT")} title={t("FINANCE_UI.REJECT_TITLE")} description={t("APPROVAL.REJECT_COMMENT_REQUIRED")} submitLabel={t("APPROVAL.DECISION.REJECT")} destructive action={decideApprovalAction}>
                          <input type="hidden" name="requestId" value={row.id} />
                          <input type="hidden" name="decision" value="REJECT" />
                          <AdminField label={t("FINANCE_UI.COMMENT")} htmlFor={`reject-${row.id}`} required>
                            <TextInput id={`reject-${row.id}`} name="comment" required maxLength={2000} />
                          </AdminField>
                        </ActionDialog>
                        <ActionDialog {...dialog} triggerLabel={t("APPROVAL.DECISION.APPROVE")} title={t("FINANCE_UI.APPROVE_TITLE")} description={t("FINANCE_UI.APPROVE_HINT")} submitLabel={t("APPROVAL.DECISION.APPROVE")} action={decideApprovalAction}>
                          <input type="hidden" name="requestId" value={row.id} />
                          <input type="hidden" name="decision" value="APPROVE" />
                          <AdminField label={t("FINANCE_UI.COMMENT_OPTIONAL")} htmlFor={`approve-${row.id}`}>
                            <TextInput id={`approve-${row.id}`} name="comment" maxLength={2000} />
                          </AdminField>
                        </ActionDialog>
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title={t("APPROVAL.MINE.TITLE")} flush>
        {own.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-ink-muted">{t("FINANCE_UI.MINE_EMPTY")}</p>
        ) : (
          <ul className="px-5 pb-3">
            {own.map((row) => (
              <li key={row.id} className="flex items-start justify-between gap-3 border-t border-line py-3 first:border-t-0">
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{t(`APPROVAL.SUBJECT.${row.subjectType}` as MessageKey)}</span>
                  <span className={cx("block text-xs text-ink-muted")}>
                    {amountLine(row, t, locale) ?? ""}
                    {amountLine(row, t, locale) ? " · " : ""}
                    {formatRelativeTime(row.requestedAt, locale, timeZone)}
                  </span>
                </span>
                <StatusPill status={row.status} prefix="APPROVAL.STATUS" t={t} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
