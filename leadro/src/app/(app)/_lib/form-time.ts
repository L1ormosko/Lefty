import { firstInstantAtOrAfterWall, localIsoDate, wallMsOf } from "@/lib/zoned-time";
import { ValidationError } from "@/server/core";

/**
 * Date + time form fields (a native date input and a time input) as one instant in the viewer's zone, DST-safe through the
 * shared zoned-time rules. Presentation plumbing only: the services decide whether the time is acceptable.
 */

/** "2026-11-30" + "09:30" in `zone` -> the instant; `undefined` when both are empty (an optional field). */
export function optionalLocalInstant(date: string | undefined, time: string | undefined, zone: string, field: string): Date | undefined {
  if (!date && !time) return undefined;
  const match = /^(\d{2}):(\d{2})$/.exec(time ?? "09:00");
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !match) throw new ValidationError({ message: "Enter a date and a time.", field });
  return new Date(firstInstantAtOrAfterWall(wallMsOf(date, Number(match[1]) * 60 + Number(match[2])), zone));
}

/** "09:30" of an instant in a zone (pre-fills time inputs). */
export function clockValue(date: Date, zone: string): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone }).format(date);
}

/** "2026-11-30" of an instant in a zone (pre-fills date inputs). */
export function dateValue(date: Date, zone: string): string {
  return localIsoDate(date.getTime(), zone);
}
