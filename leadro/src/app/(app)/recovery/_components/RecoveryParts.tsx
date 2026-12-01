import { Badge, Pill, type PillTone } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import type { RecoveryStatusValue } from "@/lib/recovery-lifecycle";
import { formatMoney } from "../../../_lib/format";
import type { CaseRow } from "../_lib/recovery-rows";

/** Sun = waiting for someone, teal tint = being worked, green = recovered, grey = finished without it. */
const CASE_PILL: Record<RecoveryStatusValue, PillTone> = {
  NEW: "field",
  ASSIGNED: "planned",
  CONTACTING: "planned",
  CUSTOMER_REACHED: "planned",
  FOLLOW_UP_REQUIRED: "planned",
  RECOVERED: "done",
  NOT_RECOVERED: "idle",
  CLOSED: "idle",
};

export function CaseStatusPill({ status, t }: { status: RecoveryStatusValue; t: TranslateFn }) {
  return <Pill tone={CASE_PILL[status] ?? "idle"}>{t(`RECOVERY.STATUS.${status}`)}</Pill>;
}

/** Only HIGH and URGENT get a mark, as for jobs. */
export function CasePriority({ priority, t }: { priority: CaseRow["priority"]; t: TranslateFn }) {
  if (priority !== "HIGH" && priority !== "URGENT") return null;
  return <Badge variant={priority === "URGENT" ? "danger" : "warning"}>{t(`RECOVERY.PRIORITY.${priority}`)}</Badge>;
}

/**
 * The money of a case, always labelled (§9.7): a confirmed amount once recovered, otherwise the estimate, which is never
 * revenue. Nothing is shown when neither exists.
 */
export function CaseValue({ row, t, locale }: { row: CaseRow; t: TranslateFn; locale: string }) {
  if (row.confirmedMinor !== null) {
    return (
      <span className="block">
        <span className="block font-semibold text-ink">{formatMoney(row.confirmedMinor, row.currency, locale)}</span>
        <span className="block text-xs text-success">{t("RECOVERY_UI.CONFIRMED")}</span>
      </span>
    );
  }
  if (row.estimateMinor !== null) {
    return (
      <span className="block">
        <span className="block text-ink">≈ {formatMoney(row.estimateMinor, row.currency, locale)}</span>
        <span className="block text-xs text-ink-muted">{t("RECOVERY_UI.ESTIMATE")}</span>
      </span>
    );
  }
  return <span className="text-ink-muted">—</span>;
}

/** Where the technician was when the visit ended: a status word, never a position (§26.5). */
export function PresenceText({ row, t }: { row: CaseRow; t: TranslateFn }) {
  if (!row.presenceStatus) return <span className="text-ink-muted">—</span>;
  return (
    <span className="block">
      <span className="block text-ink">{t(`RECOVERY_UI.PRESENCE_${row.presenceStatus}`)}</span>
      {row.presenceStatus === "UNKNOWN" && row.presenceReason ? <span className="block text-xs text-ink-muted">{t(`RECOVERY.PRESENCE.REASON.${row.presenceReason.toUpperCase()}`)}</span> : null}
    </span>
  );
}
