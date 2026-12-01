import { Select, TextInput } from "@/components/ui";
import { ADJUSTMENT_REASON_CODES } from "@/lib/finance-correction-rules";
import type { MessageKey, TranslateFn } from "@/lib/i18n";
import type { Actor } from "@/server/core";
import { listAdjustments, listRefunds } from "@/server/finance-adjustments";
import { formatDateTimeShort, formatMoney } from "../../../_lib/format";
import { loadPeopleNames } from "../../../_lib/job-rows";
import { ListTable } from "../../_components/ListTable";
import { ActionDialog } from "../../admin/_components/ActionDialog";
import { AdminField } from "../../admin/_components/AdminField";
import { forbiddenAsNull } from "../../admin/_lib/options";
import { requestAdjustmentAction } from "../actions";
import { anyJobVisible, loadJobLabels } from "../_lib/finance-data";
import { JobLabel, RequestKey, StatusPill, personName } from "./FinanceBits";

/** The "request adjustment" dialog: a credit or a debit on a job, with a reason code and the reason in words. */
export function RequestAdjustmentDialog({ t, primary = true }: { t: TranslateFn; primary?: boolean }) {
  return (
    <ActionDialog
      triggerLabel={t("FINANCE_UI.REQUEST_ADJUSTMENT")}
      triggerVariant={primary ? "primary" : "secondary"}
      title={t("FINANCE_UI.REQUEST_ADJUSTMENT")}
      description={t("FINANCE_UI.ADJUSTMENT_HINT")}
      submitLabel={t("FINANCE_UI.SEND_REQUEST")}
      cancelLabel={t("COMMON.CANCEL")}
      closeLabel={t("COMMON.CLOSE")}
      action={requestAdjustmentAction}
    >
      <RequestKey />
      <input type="hidden" name="currency" value="USD" />
      <AdminField label={t("FINANCE_UI.JOB_NUMBER")} htmlFor="adj-job" hint={t("FINANCE_UI.JOB_NUMBER_HINT")} required>
        <TextInput id="adj-job" name="jobNumber" inputMode="numeric" dir="ltr" required maxLength={12} />
      </AdminField>
      <div className="grid grid-cols-2 gap-3">
        <AdminField label={t("FINANCE_UI.DIRECTION")} htmlFor="adj-direction" required>
          <Select id="adj-direction" name="direction" required defaultValue="CREDIT" options={(["CREDIT", "DEBIT"] as const).map((value) => ({ value, label: t(`FINANCE.ADJUSTMENT.DIRECTION.${value}`) }))} />
        </AdminField>
        <AdminField label={t("FINANCE_UI.AMOUNT")} htmlFor="adj-amount" required>
          <TextInput id="adj-amount" name="amount" inputMode="decimal" dir="ltr" required maxLength={20} placeholder="0.00" />
        </AdminField>
      </div>
      <AdminField label={t("FINANCE_UI.REASON_CODE")} htmlFor="adj-code" required>
        <Select id="adj-code" name="reasonCode" required placeholder={t("ADMIN.CHOOSE")} options={ADJUSTMENT_REASON_CODES.map((code) => ({ value: code, label: t(`FINANCE.ADJUSTMENT.REASON.${code.toUpperCase()}` as MessageKey) }))} />
      </AdminField>
      <AdminField label={t("FINANCE_UI.REASON")} htmlFor="adj-reason" required>
        <TextInput id="adj-reason" name="reason" required maxLength={1000} />
      </AdminField>
    </ActionDialog>
  );
}

/**
 * Refunds and adjustments (spec 11.7): what was requested, by whom and where it stands. New adjustments are requested here;
 * a refund is requested from the payment it returns (Payments tab). Reads `listRefunds` / `listAdjustments`.
 */
export async function CorrectionsTab({ actor, t, locale, timeZone }: { actor: Actor; t: TranslateFn; locale: string; timeZone: string }) {
  const [refunds, adjustments, people] = await Promise.all([forbiddenAsNull(listRefunds(actor, { limit: 25 })), forbiddenAsNull(listAdjustments(actor, { limit: 25 })), loadPeopleNames(actor)]);
  const labels = await loadJobLabels(actor, [...(refunds?.data ?? []).map((row) => row.jobId), ...(adjustments?.data ?? []).map((row) => row.jobId)]);

  return (
    <div className="space-y-6">
      {adjustments ? (
        <section className="space-y-3" aria-labelledby="adjustments-heading">
          <h2 id="adjustments-heading" className="text-base font-semibold text-ink">{t("FINANCE_UI.ADJUSTMENTS")}</h2>
          <ListTable
            caption={t("FINANCE_UI.ADJUSTMENTS")}
            rows={adjustments.data}
            rowKey={(row) => row.id}
            emptyTitle={t("FINANCE_UI.ADJUSTMENTS_EMPTY_TITLE")}
            emptyDescription={t("FINANCE_UI.ADJUSTMENTS_EMPTY_DESCRIPTION")}
            columns={[
              { key: "when", header: t("FINANCE_UI.COL_WHEN"), cell: (row) => <span className="whitespace-nowrap">{formatDateTimeShort(row.requestedAt, locale, timeZone)}</span> },
              { key: "job", hidden: !anyJobVisible(labels), header: t("FINANCE_UI.COL_JOB"), cell: (row) => <JobLabel label={row.jobId ? labels.get(row.jobId) : null} t={t} /> },
              {
                key: "reason",
                header: t("FINANCE_UI.REASON"),
                cell: (row) => (
                  <span className="block max-w-md">
                    {row.reasonCode ? <span className="block text-xs font-medium text-ink-muted">{t(`FINANCE.ADJUSTMENT.REASON.${row.reasonCode.toUpperCase()}` as MessageKey)}</span> : null}
                    <span dir="auto" className="block text-ink">{row.reason}</span>
                  </span>
                ),
              },
              { key: "by", header: t("FINANCE_UI.COL_REQUESTED_BY"), cell: (row) => <bdi className="text-ink-muted">{personName(row.requestedById, people.byUser, t)}</bdi> },
              { key: "amount", header: t("FINANCE_UI.AMOUNT"), numeric: true, cell: (row) => formatMoney(row.amountMinor, row.currency, locale) },
              { key: "status", header: t("FINANCE_UI.COL_STATUS"), cell: (row) => <StatusPill status={row.status} prefix="FINANCE.ADJUSTMENT.STATUS" t={t} /> },
            ]}
          />
        </section>
      ) : null}

      {refunds ? (
        <section className="space-y-3" aria-labelledby="refunds-heading">
          <div>
            <h2 id="refunds-heading" className="text-base font-semibold text-ink">{t("FINANCE_UI.REFUNDS")}</h2>
            <p className="mt-0.5 text-sm text-ink-muted">{t("FINANCE_UI.REFUNDS_HINT")}</p>
          </div>
          <ListTable
            caption={t("FINANCE_UI.REFUNDS")}
            rows={refunds.data}
            rowKey={(row) => row.id}
            emptyTitle={t("FINANCE_UI.REFUNDS_EMPTY_TITLE")}
            emptyDescription={t("FINANCE_UI.REFUNDS_EMPTY_DESCRIPTION")}
            columns={[
              { key: "when", header: t("FINANCE_UI.COL_WHEN"), cell: (row) => <span className="whitespace-nowrap">{formatDateTimeShort(row.requestedAt, locale, timeZone)}</span> },
              { key: "job", hidden: !anyJobVisible(labels), header: t("FINANCE_UI.COL_JOB"), cell: (row) => <JobLabel label={labels.get(row.jobId)} t={t} /> },
              { key: "reason", header: t("FINANCE_UI.REASON"), cell: (row) => <span dir="auto" className="block max-w-md text-ink">{row.reason}</span> },
              { key: "by", header: t("FINANCE_UI.COL_REQUESTED_BY"), cell: (row) => <bdi className="text-ink-muted">{personName(row.requestedById, people.byUser, t)}</bdi> },
              { key: "amount", header: t("FINANCE_UI.AMOUNT"), numeric: true, cell: (row) => formatMoney(row.amountMinor, row.currency, locale) },
              { key: "status", header: t("FINANCE_UI.COL_STATUS"), cell: (row) => <StatusPill status={row.status} prefix="FINANCE.REFUND.STATUS" t={t} /> },
            ]}
          />
        </section>
      ) : null}
    </div>
  );
}
