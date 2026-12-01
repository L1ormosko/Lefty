import { Select, TextInput } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { can } from "@/server/authz";
import type { Actor } from "@/server/core";
import { listPayments, PAYMENT_METHODS, PAYMENT_PROVIDER_NOT_CONFIGURED, configuredPaymentProviders } from "@/server/payments";
import { formatDateTimeShort, formatMoney } from "../../../_lib/format";
import { ListTable } from "../../_components/ListTable";
import { ActionDialog } from "../../admin/_components/ActionDialog";
import { AdminField } from "../../admin/_components/AdminField";
import { CursorPager } from "../../admin/_components/CursorPager";
import { recordPaymentAction, requestRefundAction } from "../actions";
import { anyJobVisible, loadJobLabels } from "../_lib/finance-data";
import { JobLabel, RequestKey, StatusPill } from "./FinanceBits";

const STATUSES = ["RECEIVED", "PENDING", "FAILED", "VOIDED"] as const;

/** The "record payment" dialog (the tab's primary action). */
export function RecordPaymentDialog({ t, primary = true }: { t: TranslateFn; primary?: boolean }) {
  return (
    <ActionDialog
      triggerLabel={t("FINANCE.PAYMENT.RECORD")}
      triggerVariant={primary ? "primary" : "secondary"}
      title={t("FINANCE.PAYMENT.RECORD")}
      description={t("FINANCE_UI.RECORD_HINT")}
      submitLabel={t("FINANCE.PAYMENT.RECORD")}
      cancelLabel={t("COMMON.CANCEL")}
      closeLabel={t("COMMON.CLOSE")}
      action={recordPaymentAction}
    >
      <RequestKey />
      <AdminField label={t("FINANCE_UI.JOB_NUMBER")} htmlFor="pay-job" hint={t("FINANCE_UI.JOB_NUMBER_HINT")} required>
        <TextInput id="pay-job" name="jobNumber" inputMode="numeric" dir="ltr" required maxLength={12} />
      </AdminField>
      <div className="grid grid-cols-2 gap-3">
        <AdminField label={t("FINANCE_UI.AMOUNT")} htmlFor="pay-amount" required>
          <TextInput id="pay-amount" name="amount" inputMode="decimal" dir="ltr" required maxLength={20} placeholder="0.00" />
        </AdminField>
        <AdminField label={t("FINANCE_UI.METHOD")} htmlFor="pay-method" required>
          <Select id="pay-method" name="method" required defaultValue="CARD" options={PAYMENT_METHODS.map((method) => ({ value: method, label: t(`OUTCOME.PAYMENT_METHOD.${method}`) }))} />
        </AdminField>
      </div>
      <AdminField label={t("FINANCE.PAYMENT.REFERENCE")} htmlFor="pay-reference" hint={t("FINANCE_UI.REFERENCE_HINT")}>
        <TextInput id="pay-reference" name="reference" dir="ltr" maxLength={120} />
      </AdminField>
      <AdminField label={t("FINANCE_UI.PAYMENT_STATE")} htmlFor="pay-status">
        <Select id="pay-status" name="status" defaultValue="RECEIVED" options={(["RECEIVED", "PENDING"] as const).map((status) => ({ value: status, label: t(`FINANCE_UI.PAYMENT_STATE_${status}`) }))} />
      </AdminField>
      <input type="hidden" name="currency" value="USD" />
    </ActionDialog>
  );
}

/**
 * Payments (spec 11.1): every payment record in the viewer's scope, newest first, filtered by status in the URL, with a
 * refund request on received ones. Reads `listPayments`; the provider status is said honestly (none configured).
 */
export async function PaymentsTab({ actor, t, locale, timeZone, status, cursor }: { actor: Actor; t: TranslateFn; locale: string; timeZone: string; status?: string; cursor?: string }) {
  const chosen = STATUSES.find((value) => value === status);
  const [page, mayRefund] = await Promise.all([listPayments(actor, { limit: 25, cursor, status: chosen }), can(actor, "finance_refunds.create")]);
  const labels = await loadJobLabels(actor, page.data.map((payment) => payment.jobId));
  const providers = configuredPaymentProviders();
  const href = (next?: string) => `/finance?tab=payments${next ? `&status=${next}` : ""}`;

  return (
    <div className="space-y-4">
      {providers.length === 0 ? <p className="rounded-lg bg-surface-sunken px-4 py-2.5 text-sm text-ink-muted" data-code={PAYMENT_PROVIDER_NOT_CONFIGURED}>{t("FINANCE.PROVIDER.NOT_CONFIGURED")}</p> : null}
      <nav aria-label={t("FINANCE_UI.FILTER_STATUS")} className="flex flex-wrap gap-2 text-sm">
        <a href={href()} aria-current={!chosen ? "page" : undefined} className={chosen ? "rounded-full border border-line bg-surface px-3 py-1 text-ink" : "rounded-full bg-deep px-3 py-1 font-semibold text-white"}>
          {t("FINANCE_UI.ALL")}
        </a>
        {STATUSES.map((value) => (
          <a key={value} href={href(value)} aria-current={chosen === value ? "page" : undefined} className={chosen === value ? "rounded-full bg-deep px-3 py-1 font-semibold text-white" : "rounded-full border border-line bg-surface px-3 py-1 text-ink"}>
            {t(`FINANCE.PAYMENT.STATUS.${value}`)}
          </a>
        ))}
      </nav>
      <ListTable
        caption={t("FINANCE_UI.TAB_PAYMENTS")}
        rows={page.data}
        rowKey={(payment) => payment.id}
        emptyTitle={t("FINANCE_UI.PAYMENTS_EMPTY_TITLE")}
        emptyDescription={t("FINANCE_UI.PAYMENTS_EMPTY_DESCRIPTION")}
        isHot={(payment) => payment.status === "FAILED"}
        columns={[
          { key: "when", header: t("FINANCE_UI.COL_WHEN"), cell: (payment) => <span className="whitespace-nowrap text-ink">{formatDateTimeShort(payment.receivedAt ?? payment.createdAt, locale, timeZone)}</span> },
          { key: "job", hidden: !anyJobVisible(labels), header: t("FINANCE_UI.COL_JOB"), cell: (payment) => <JobLabel label={labels.get(payment.jobId)} t={t} /> },
          {
            key: "method",
            header: t("FINANCE_UI.METHOD"),
            cell: (payment) => (
              <span className="text-ink">
                {t(`OUTCOME.PAYMENT_METHOD.${payment.method}`)}
                {payment.reference ? (
                  <span className="block text-xs text-ink-muted">
                    <bdi>{payment.reference}</bdi>
                  </span>
                ) : null}
              </span>
            ),
          },
          { key: "origin", header: t("FINANCE_UI.COL_ORIGIN"), cell: (payment) => <span className="text-ink-muted">{t(`FINANCE.PAYMENT.ORIGIN.${payment.origin}`)}</span> },
          { key: "amount", header: t("FINANCE_UI.AMOUNT"), numeric: true, cell: (payment) => formatMoney(payment.amountMinor, payment.currency, locale) },
          { key: "status", header: t("FINANCE_UI.COL_STATUS"), cell: (payment) => <StatusPill status={payment.status} prefix="FINANCE.PAYMENT.STATUS" t={t} /> },
          {
            key: "actions",
            header: t("FINANCE_UI.COL_ACTIONS"),
            srOnly: true,
            cell: (payment) =>
              mayRefund.allowed && payment.status === "RECEIVED" ? (
                <ActionDialog
                  triggerLabel={t("FINANCE_UI.REQUEST_REFUND")}
                  title={t("FINANCE_UI.REQUEST_REFUND")}
                  description={t("FINANCE_UI.REFUND_HINT", { amount: formatMoney(payment.amountMinor, payment.currency, locale) })}
                  submitLabel={t("FINANCE_UI.REQUEST_REFUND")}
                  cancelLabel={t("COMMON.CANCEL")}
                  closeLabel={t("COMMON.CLOSE")}
                  action={requestRefundAction}
                >
                  <RequestKey />
                  <input type="hidden" name="paymentId" value={payment.id} />
                  <input type="hidden" name="currency" value={payment.currency} />
                  <AdminField label={t("FINANCE_UI.AMOUNT")} htmlFor={`refund-amount-${payment.id}`} required>
                    <TextInput id={`refund-amount-${payment.id}`} name="amount" inputMode="decimal" dir="ltr" required maxLength={20} />
                  </AdminField>
                  <AdminField label={t("FINANCE_UI.REASON")} htmlFor={`refund-reason-${payment.id}`} required>
                    <TextInput id={`refund-reason-${payment.id}`} name="reason" required maxLength={1000} />
                  </AdminField>
                </ActionDialog>
              ) : null,
          },
        ]}
      />
      <CursorPager t={t} path="/finance" params={{ tab: "payments", status: chosen }} cursor={cursor} nextCursor={page.page.nextCursor} />
    </div>
  );
}
