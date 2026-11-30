import { addDays, endOfLocalDay, localIsoDate, startOfLocalDay } from "@/lib/zoned-time";
import { formatMoneyFromMinorUnits, isolateLtr, isSupportedLocale, type Locale } from "@/lib/i18n";

/**
 * Display helpers shared by the workspace screens. Presentation only: they format values the
 * services returned, in the viewer's locale and time zone (§16.5). No business rule lives here.
 */

const asLocale = (locale: string): Locale => (isSupportedLocale(locale) ? locale : "en-US");

/** "5 min ago", "in 2 hours", "3 days ago"; older than a week falls back to the date. */
export function formatRelativeTime(value: Date | string, locale: string, timeZone: string, now: Date = new Date()): string {
  const date = new Date(value);
  const diffSeconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(diffSeconds);
  const format = new Intl.RelativeTimeFormat(asLocale(locale), { numeric: "auto" });
  if (abs < 60) return format.format(0, "minute");
  if (abs < 3600) return format.format(Math.round(diffSeconds / 60), "minute");
  if (abs < 86_400) return format.format(Math.round(diffSeconds / 3600), "hour");
  if (abs < 7 * 86_400) return format.format(Math.round(diffSeconds / 86_400), "day");
  return new Intl.DateTimeFormat(asLocale(locale), { dateStyle: "medium", timeZone }).format(date);
}

/** "9:00 AM" in the viewer's zone. */
export function formatClock(value: Date | string, locale: string, timeZone: string): string {
  return new Intl.DateTimeFormat(asLocale(locale), { timeStyle: "short", timeZone }).format(new Date(value));
}

/**
 * "9:00 – 11:00 AM" (the locale decides the separator and the shared AM/PM). Isolated left-to-right, so in a Hebrew
 * sentence "12:00–14:00" never turns into "14:00–12:00" (§16.4 mixed-direction content).
 */
export function formatClockRange(start: Date | string, end: Date | string, locale: string, timeZone: string): string {
  return isolateLtr(new Intl.DateTimeFormat(asLocale(locale), { hour: "numeric", minute: "2-digit", timeZone }).formatRange(new Date(start), new Date(end)));
}

/** "Mon, Nov 30" in the viewer's zone. */
export function formatShortDate(value: Date | string, locale: string, timeZone: string): string {
  return new Intl.DateTimeFormat(asLocale(locale), { weekday: "short", month: "short", day: "numeric", timeZone }).format(new Date(value));
}

/** "Nov 30, 9:05 AM" (timelines). */
export function formatDateTimeShort(value: Date | string, locale: string, timeZone: string): string {
  return new Intl.DateTimeFormat(asLocale(locale), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone }).format(new Date(value));
}

/** "Monday, November 30" (page eyebrows). */
export function formatLongDate(value: Date | string, locale: string, timeZone: string): string {
  return new Intl.DateTimeFormat(asLocale(locale), { weekday: "long", month: "long", day: "numeric", timeZone }).format(new Date(value));
}

/** Integer minor units (bigint, number or numeric string) as currency text. */
export function formatMoney(minor: bigint | number | string, currency: string, locale: string): string {
  return formatMoneyFromMinorUnits(BigInt(minor), { locale: asLocale(locale), currency });
}

/** Whole numbers in the viewer's locale ("1,204"). */
export function formatCount(value: number, locale: string): string {
  return new Intl.NumberFormat(asLocale(locale)).format(value);
}

export interface LocalDay {
  /** `YYYY-MM-DD` in the zone. */
  isoDate: string;
  start: Date;
  /** Exclusive: the first instant of the next day. */
  end: Date;
}

/** Today in the viewer's zone, as an instant range for service filters (`scheduledFrom` / `scheduledTo`). */
export function localDay(timeZone: string, now: Date = new Date(), offsetDays = 0): LocalDay {
  const base = localIsoDate(now.getTime(), timeZone);
  const isoDate = offsetDays === 0 ? base : addDays(base, offsetDays);
  return { isoDate, start: new Date(startOfLocalDay(isoDate, timeZone)), end: new Date(endOfLocalDay(isoDate, timeZone)) };
}

/**
 * Catalog suffix of a counted phrase. Our three languages need two forms: ONE ("1 visit", "ביקור אחד") and OTHER
 * ("{count} visits"). Hebrew's dual ("שני ביקורים") reads fine as "2 ביקורים" on screen, so it uses OTHER.
 */
export type PluralForm = "ONE" | "OTHER";

/** Which plural form of a counted phrase to use (CLDR rules via Intl.PluralRules). Keys end in `_ONE` / `_OTHER`. */
export function pluralForm(count: number, locale: string): PluralForm {
  return new Intl.PluralRules(asLocale(locale)).select(count) === "one" ? "ONE" : "OTHER";
}

/** Hours since local midnight (fractional) of an instant in `zone` (timelines). */
export function localHours(date: Date, zone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "numeric", hourCycle: "h23", timeZone: zone }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return value("hour") + value("minute") / 60;
}
