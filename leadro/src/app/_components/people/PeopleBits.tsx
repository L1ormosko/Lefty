import { Pill, type PillTone } from "@/components/ui";
import { isSupportedLocale, type MessageKey, type TranslateFn } from "@/lib/i18n";

/** How close a credential or a training completion is to its expiry (display only; the services decide validity). */
const WARNING_DAYS = 30;

const asLocale = (locale: string) => (isSupportedLocale(locale) ? locale : "en-US");

/** "Mar 4, 2027" for a calendar date (`YYYY-MM-DD`), never shifted by a time zone. */
export function formatCalendarDate(isoDate: string, locale: string): string {
  return new Intl.DateTimeFormat(asLocale(locale), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${isoDate.slice(0, 10)}T00:00:00Z`));
}

function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso.slice(0, 10)}T00:00:00Z`) - Date.parse(`${fromIso.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
}

/** Expiry badge: "Expired", "Expires in 12 days" (sun), "Valid until …" (quiet), "Does not expire". Always a word. */
export function ExpiryPill({ expiresAt, today, t, locale }: { expiresAt: string | null; today: string; t: TranslateFn; locale: string }) {
  if (!expiresAt) return <Pill tone="idle">{t("TRAINING.RECORD.NO_EXPIRY")}</Pill>;
  const days = daysBetween(today, expiresAt);
  if (days < 0) return <Pill tone="problem">{t("PEOPLE.EXPIRED_ON", { date: formatCalendarDate(expiresAt, locale) })}</Pill>;
  if (days <= WARNING_DAYS) return <Pill tone="field">{t("PEOPLE.EXPIRES_IN", { days })}</Pill>;
  return <Pill tone="done">{t("PEOPLE.VALID_UNTIL", { date: formatCalendarDate(expiresAt, locale) })}</Pill>;
}

const STATUS_TONE: Record<string, PillTone> = {
  ASSIGNED: "planned",
  IN_PROGRESS: "field",
  COMPLETED: "done",
  CANCELLED: "idle",
  PENDING_VERIFICATION: "field",
  VERIFIED: "done",
  REJECTED: "problem",
  REVOKED: "idle",
  OPEN: "field",
  UNDER_REVIEW: "planned",
  UPHELD: "done",
  WITHDRAWN: "idle",
  ACTIVE: "planned",
  DRAFT: "idle",
};

/** A status word of a people record (`prefix` is its catalog group, e.g. `TRAINING.ASSIGNMENT_STATUS`). */
export function PeopleStatusPill({ status, prefix, t }: { status: string; prefix: string; t: TranslateFn }) {
  return <Pill tone={STATUS_TONE[status] ?? "idle"}>{t(`${prefix}.${status}` as MessageKey)}</Pill>;
}

/** "Compensation: awaiting an approved compensation policy" — never a number (spec 28.4: the model is not specified). */
export function CompensationNote({ t }: { t: TranslateFn }) {
  return (
    <p className="rounded-lg bg-surface-sunken px-4 py-3 text-sm text-ink-muted">
      <span className="font-medium text-ink">{t("PEOPLE.COMPENSATION")}</span>
      {" · "}
      {t("KPI.AWAITING_COMPENSATION_POLICY")}
    </p>
  );
}
