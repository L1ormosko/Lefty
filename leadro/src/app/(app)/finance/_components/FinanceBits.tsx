import { randomUUID } from "node:crypto";
import { Pill, Select, TextInput, type PillTone } from "@/components/ui";
import type { MessageKey, TranslateFn } from "@/lib/i18n";
import { AdminField } from "../../admin/_components/AdminField";
import type { JobChoice } from "../_lib/finance-data";

/** Status words of finance records in the identity's colours (the word always carries the meaning). */
const TONES: Record<string, PillTone> = {
  RECEIVED: "done",
  POSTED: "done",
  RESOLVED: "done",
  APPROVED: "planned",
  COMPLETED: "done",
  PENDING: "field",
  REQUESTED: "field",
  PENDING_APPROVAL: "field",
  ASSIGNED: "field",
  RUNNING: "field",
  OPEN: "problem",
  FAILED: "problem",
  REJECTED: "problem",
  VOIDED: "idle",
  CANCELLED: "idle",
  EXPIRED: "idle",
};

export function StatusPill({ status, prefix, t }: { status: string; prefix: string; t: TranslateFn }) {
  return <Pill tone={TONES[status] ?? "idle"}>{t(`${prefix}.${status}` as MessageKey)}</Pill>;
}

/**
 * One idempotency key per rendered form: a double submit or a retry of the same form records ONE payment / request (the
 * services turn it into the record's key, scoped to the person).
 */
export function RequestKey() {
  return <input type="hidden" name="requestKey" value={randomUUID()} />;
}

/** "#41 · Water heater leaking", or a quiet "Job details not visible to you" when the viewer's grant leaves them out. */
export function JobLabel({ label, t }: { label: string | null | undefined; t: TranslateFn }) {
  return label ? (
    <bdi dir="auto" className="font-medium text-ink">
      {label}
    </bdi>
  ) : (
    <span className="text-ink-muted">{t("FINANCE_UI.JOB_NOT_VISIBLE")}</span>
  );
}

/** A person's name, or "Someone" / "Automatic" when unknown to the viewer or recorded by the system. */
export function personName(userId: string | null | undefined, names: ReadonlyMap<string, string>, t: TranslateFn): string {
  if (!userId) return t("FINANCE.LEDGER.SYSTEM_ACTOR");
  return names.get(userId) ?? t("FINANCE_UI.SOMEONE");
}

/** The job of a money form: a typed job number, or (for Finance, who never sees job numbers) a pick from visits with money. */
export function JobField({ choice, id, t }: { choice: JobChoice; id: string; t: TranslateFn }) {
  if (choice.mode === "choose") {
    return (
      <AdminField label={t("FINANCE_UI.VISIT")} htmlFor={id} hint={t("FINANCE_UI.VISIT_HINT")} required>
        <Select id={id} name="jobId" required placeholder={t("ADMIN.CHOOSE")} options={choice.options} />
      </AdminField>
    );
  }
  return (
    <AdminField label={t("FINANCE_UI.JOB_NUMBER")} htmlFor={id} hint={t("FINANCE_UI.JOB_NUMBER_HINT")} required>
      <TextInput id={id} name="jobNumber" inputMode="numeric" dir="ltr" required maxLength={12} />
    </AdminField>
  );
}
