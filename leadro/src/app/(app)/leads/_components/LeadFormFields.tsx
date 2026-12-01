import { DatePicker, Select, TextInput } from "@/components/ui";
import type { TranslateFn } from "@/lib/i18n";
import { AdminField } from "../../admin/_components/AdminField";

/** Contact channels and outcomes as the leads and recovery services name them (labels from the catalogs). */
export const CONTACT_CHANNELS = ["PHONE", "SMS", "EMAIL", "IN_PERSON", "CHAT", "OTHER"] as const;
export const CONTACT_OUTCOMES = ["REACHED", "NO_ANSWER", "VOICEMAIL", "BUSY", "WRONG_NUMBER", "CALLBACK_REQUESTED", "DECLINED"] as const;

export function ChannelSelect({ id, t }: { id: string; t: TranslateFn }) {
  return (
    <AdminField label={t("LEADS.CHANNEL")} htmlFor={id} required>
      <Select id={id} name="channel" required defaultValue="PHONE" options={CONTACT_CHANNELS.map((channel) => ({ value: channel, label: t(`LEADS.CHANNEL_${channel}`) }))} />
    </AdminField>
  );
}

/** The outcome of a call. Optional when logging (no outcome = "still on the call", an open attempt §25.1). */
export function OutcomeSelect({ id, t, required, hint }: { id: string; t: TranslateFn; required?: boolean; hint?: string }) {
  return (
    <AdminField label={t("LEAD.OUTCOME")} htmlFor={id} required={required} hint={hint}>
      <Select
        id={id}
        name="outcome"
        required={required}
        placeholder={required ? t("LEADS.CHOOSE") : t("LEADS.STILL_ON_CALL")}
        options={CONTACT_OUTCOMES.map((outcome) => ({ value: outcome, label: t(`LEAD.OUTCOME_${outcome}`) }))}
      />
    </AdminField>
  );
}

/** Optional next follow-up (date + time in the viewer's zone) and a note. */
export function FollowUpFields({ idPrefix, t }: { idPrefix: string; t: TranslateFn }) {
  return (
    <>
      <AdminField label={t("LEADS.NOTE")} htmlFor={`${idPrefix}-body`}>
        <textarea id={`${idPrefix}-body`} name="body" maxLength={4000} rows={3} dir="auto" className="block w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink" />
      </AdminField>
      <div className="grid grid-cols-[1fr_8rem] gap-3">
        <AdminField label={t("LEAD.FOLLOW_UP")} htmlFor={`${idPrefix}-date`} hint={t("LEADS.FOLLOW_UP_HINT")}>
          <DatePicker id={`${idPrefix}-date`} name="followUpDate" />
        </AdminField>
        <AdminField label={t("LEADS.TIME")} htmlFor={`${idPrefix}-time`}>
          <TextInput id={`${idPrefix}-time`} name="followUpTime" type="time" />
        </AdminField>
      </div>
    </>
  );
}
