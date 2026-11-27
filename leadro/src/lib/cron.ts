import { firstInstantAtOrAfterWall, wallMsAt } from "./zoned-time";

/**
 * Five-field cron expressions for the scheduler (Phase 7 Task 2): `minute hour day-of-month month day-of-week`, evaluated
 * on the wall clock of an IANA time zone. Pure: no Prisma, no Next.
 *
 * Supported per field: `*`, a number, a range `a-b`, a step `*\/n` or `a-b/n`, and comma lists of those. Day of week is
 * 0-7 (0 and 7 = Sunday). Names (`MON`, `JAN`), `?`, `L`, `W` and `#` are NOT supported and are refused, so a definition
 * never silently means something else. As in classic cron, when both day-of-month and day-of-week are restricted, a day
 * matches if EITHER matches.
 *
 * Daylight-saving time: a wall time that happens twice fires once (the first occurrence); a wall time that does not exist
 * (spring forward) fires at the moment the clocks jump (`firstInstantAtOrAfterWall`).
 */

export interface CronSchedule {
  minutes: ReadonlySet<number>;
  hours: ReadonlySet<number>;
  daysOfMonth: ReadonlySet<number>;
  months: ReadonlySet<number>;
  /** 0 = Sunday .. 6 = Saturday (7 is folded into 0). */
  daysOfWeek: ReadonlySet<number>;
  dayOfMonthRestricted: boolean;
  dayOfWeekRestricted: boolean;
}

export class CronParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CronParseError";
  }
}

const FIELDS = [
  { name: "minute", min: 0, max: 59 },
  { name: "hour", min: 0, max: 23 },
  { name: "day of month", min: 1, max: 31 },
  { name: "month", min: 1, max: 12 },
  { name: "day of week", min: 0, max: 7 },
] as const;

interface FieldRange {
  name: string;
  min: number;
  max: number;
}

function parseNumber(text: string, field: FieldRange): number {
  if (!/^\d{1,2}$/.test(text)) throw new CronParseError(`Invalid ${field.name} value "${text}".`);
  const value = Number(text);
  if (value < field.min || value > field.max) throw new CronParseError(`${field.name} must be between ${field.min} and ${field.max}.`);
  return value;
}

function parseField(text: string, field: FieldRange): Set<number> {
  const values = new Set<number>();
  for (const part of text.split(",")) {
    const [rangeText, stepText, extra] = part.split("/");
    if (extra !== undefined || rangeText === "") throw new CronParseError(`Invalid ${field.name} "${part}".`);
    const step = stepText === undefined ? 1 : parseNumber(stepText, { ...field, min: 1, max: 59 });
    let from: number;
    let to: number;
    if (rangeText === "*") {
      from = field.min;
      to = field.max;
    } else if (rangeText.includes("-")) {
      const [fromText, toText, more] = rangeText.split("-");
      if (more !== undefined) throw new CronParseError(`Invalid ${field.name} range "${rangeText}".`);
      from = parseNumber(fromText, field);
      to = parseNumber(toText, field);
      if (from > to) throw new CronParseError(`Invalid ${field.name} range "${rangeText}".`);
    } else {
      from = parseNumber(rangeText, field);
      // "5/15" means "from 5, every 15" (to the end of the field), as in Vixie cron.
      to = stepText === undefined ? from : field.max;
    }
    for (let value = from; value <= to; value += step) values.add(value);
  }
  return values;
}

/** Parses a five-field expression. @throws CronParseError naming the offending field */
export function parseCron(expression: string): CronSchedule {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) throw new CronParseError("A cron expression has exactly five fields.");
  const [minutes, hours, daysOfMonth, months, rawDaysOfWeek] = parts.map((part, index) => parseField(part, FIELDS[index]));
  const daysOfWeek = new Set([...rawDaysOfWeek].map((day) => (day === 7 ? 0 : day)));
  return {
    minutes,
    hours,
    daysOfMonth,
    months,
    daysOfWeek,
    dayOfMonthRestricted: parts[2] !== "*",
    dayOfWeekRestricted: parts[4] !== "*",
  };
}

/** True when the expression parses. */
export function isValidCron(expression: string): boolean {
  try {
    parseCron(expression);
    return true;
  } catch {
    return false;
  }
}

function dayMatches(schedule: CronSchedule, wall: Date): boolean {
  if (!schedule.months.has(wall.getUTCMonth() + 1)) return false;
  const dom = schedule.daysOfMonth.has(wall.getUTCDate());
  const dow = schedule.daysOfWeek.has(wall.getUTCDay());
  if (schedule.dayOfMonthRestricted && schedule.dayOfWeekRestricted) return dom || dow;
  if (schedule.dayOfMonthRestricted) return dom;
  if (schedule.dayOfWeekRestricted) return dow;
  return true;
}

const MINUTE_MS = 60_000;
/** Far enough for any valid expression ("29 February" needs up to 8 years); bounds the loop for impossible dates (31 Feb). */
const SEARCH_LIMIT_MS = 9 * 366 * 86_400_000;

/**
 * The first instant strictly after `afterMs` at which the schedule fires in `zone`, or null when it never fires (e.g.
 * `0 0 31 2 *`). Walks the wall clock by day, hour, then minute, so a yearly expression costs a few hundred steps.
 */
export function nextCronInstant(schedule: CronSchedule, afterMs: number, zone: string): number | null {
  // Start at the next whole wall minute after `afterMs`.
  let wallMs = Math.floor(wallMsAt(afterMs, zone) / MINUTE_MS) * MINUTE_MS + MINUTE_MS;
  const limit = wallMs + SEARCH_LIMIT_MS;
  while (wallMs < limit) {
    const wall = new Date(wallMs);
    if (!dayMatches(schedule, wall)) {
      wallMs += (1440 - (wall.getUTCHours() * 60 + wall.getUTCMinutes())) * MINUTE_MS;
      continue;
    }
    if (!schedule.hours.has(wall.getUTCHours())) {
      wallMs += (60 - wall.getUTCMinutes()) * MINUTE_MS;
      continue;
    }
    if (!schedule.minutes.has(wall.getUTCMinutes())) {
      wallMs += MINUTE_MS;
      continue;
    }
    const instant = firstInstantAtOrAfterWall(wallMs, zone);
    // A repeated wall time (clocks go back) maps to its first occurrence, which may lie before `afterMs`: skip it.
    if (instant > afterMs) return instant;
    wallMs += MINUTE_MS;
  }
  return null;
}

/** Look-back windows tried in order: the first one containing a fire instant holds the latest one. */
const LOOK_BACKS_MS = [3_600_000, 86_400_000, 32 * 86_400_000, 400 * 86_400_000, SEARCH_LIMIT_MS];

/**
 * The latest fire instant in `(afterMs, nowMs]`, or null when the schedule did not fire in that interval. The scheduler uses
 * it to collapse windows missed while no worker ran into ONE run (the latest window). It searches growing look-back
 * windows ending at `nowMs`, so an every-minute expression after a year-long outage still costs about 60 steps.
 */
export function latestCronInstantUpTo(schedule: CronSchedule, afterMs: number, nowMs: number, zone: string): number | null {
  for (const lookBack of LOOK_BACKS_MS) {
    const from = Math.max(afterMs, nowMs - lookBack);
    let latest: number | null = null;
    let cursor = from;
    for (;;) {
      const next = nextCronInstant(schedule, cursor, zone);
      if (next === null || next > nowMs) break;
      latest = next;
      cursor = next;
    }
    if (latest !== null) return latest;
    if (from === afterMs) return null;
  }
  return null;
}
