import { describe, expect, it } from "vitest";
import { isValidCron, latestCronInstantUpTo, nextCronInstant, parseCron } from "@/lib/cron";
import { DEFAULT_BACKOFF, retryDelayMs } from "@/lib/job-backoff";

const at = (iso: string) => Date.parse(iso);
const next = (expression: string, afterIso: string, zone = "UTC") => {
  const result = nextCronInstant(parseCron(expression), at(afterIso), zone);
  return result === null ? null : new Date(result).toISOString();
};

describe("parseCron", () => {
  it("accepts numbers, ranges, steps and lists", () => {
    const schedule = parseCron("*/15 9-17 1,15 * 1-5");
    expect([...schedule.minutes]).toEqual([0, 15, 30, 45]);
    expect([...schedule.hours]).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17]);
    expect([...schedule.daysOfMonth]).toEqual([1, 15]);
    expect(schedule.months.size).toBe(12);
    expect([...schedule.daysOfWeek]).toEqual([1, 2, 3, 4, 5]);
    expect([...parseCron("5/20 * * * 7").minutes]).toEqual([5, 25, 45]);
    expect([...parseCron("0 0 * * 7").daysOfWeek]).toEqual([0]);
  });

  it("refuses names, extra fields, out-of-range values and inverted ranges", () => {
    for (const bad of ["* * * *", "* * * * * *", "60 * * * *", "0 24 * * *", "0 0 0 * *", "0 0 * 13 *", "0 0 * JAN *", "0 0 ? * MON", "10-5 * * * *", "*/0 * * * *", ""]) {
      expect(isValidCron(bad), bad).toBe(false);
    }
  });
});

describe("nextCronInstant", () => {
  it("finds the next minute, hour, day and month", () => {
    expect(next("* * * * *", "2026-11-28T10:00:30Z")).toBe("2026-11-28T10:01:00.000Z");
    expect(next("*/15 * * * *", "2026-11-28T10:00:00Z")).toBe("2026-11-28T10:15:00.000Z");
    expect(next("30 6 * * *", "2026-11-28T07:00:00Z")).toBe("2026-11-29T06:30:00.000Z");
    expect(next("0 0 1 1 *", "2026-11-28T07:00:00Z")).toBe("2027-01-01T00:00:00.000Z");
    expect(next("0 0 29 2 *", "2026-03-01T00:00:00Z")).toBe("2028-02-29T00:00:00.000Z");
  });

  it("treats a restricted day of month OR day of week as a match (classic cron)", () => {
    // 2026-11-28 is a Saturday; the next Monday is 30 Nov, the next 1st is 1 Dec: Monday comes first.
    expect(next("0 8 1 * 1", "2026-11-28T09:00:00Z")).toBe("2026-11-30T08:00:00.000Z");
  });

  it("evaluates the wall clock of the zone, including daylight-saving changes", () => {
    expect(next("0 6 * * *", "2026-11-28T00:00:00Z", "America/New_York")).toBe("2026-11-28T11:00:00.000Z");
    // 2026-03-08 02:30 does not exist in New York: it fires when the clocks jump (03:00 EDT = 07:00Z).
    expect(next("30 2 * * *", "2026-03-08T05:00:00Z", "America/New_York")).toBe("2026-03-08T07:00:00.000Z");
    // 2026-11-01 01:30 happens twice in New York: it fires once, at the first occurrence (EDT, 05:30Z).
    expect(next("30 1 * * *", "2026-11-01T04:00:00Z", "America/New_York")).toBe("2026-11-01T05:30:00.000Z");
    expect(next("30 1 * * *", "2026-11-01T05:30:00Z", "America/New_York")).toBe("2026-11-02T06:30:00.000Z");
  });

  it("returns null for a date that never exists", () => {
    expect(next("0 0 31 2 *", "2026-01-01T00:00:00Z")).toBeNull();
  });
});

describe("latestCronInstantUpTo", () => {
  const latest = (expression: string, afterIso: string, nowIso: string) => {
    const result = latestCronInstantUpTo(parseCron(expression), at(afterIso), at(nowIso), "UTC");
    return result === null ? null : new Date(result).toISOString();
  };

  it("collapses missed windows into the latest one", () => {
    expect(latest("*/5 * * * *", "2026-11-28T10:00:00Z", "2026-11-28T10:17:00Z")).toBe("2026-11-28T10:15:00.000Z");
    expect(latest("0 6 * * *", "2026-11-20T06:00:00Z", "2026-11-28T05:00:00Z")).toBe("2026-11-27T06:00:00.000Z");
    expect(latest("* * * * *", "2025-11-28T10:00:00Z", "2026-11-28T10:17:30Z")).toBe("2026-11-28T10:17:00.000Z");
  });

  it("is null when nothing fired after the last window", () => {
    expect(latest("0 6 * * *", "2026-11-28T06:00:00Z", "2026-11-28T20:00:00Z")).toBeNull();
    expect(latest("0 0 1 1 *", "2026-01-01T00:00:00Z", "2026-11-28T20:00:00Z")).toBeNull();
  });
});

describe("retryDelayMs", () => {
  it("grows exponentially, is capped, and keeps at least half of the ceiling", () => {
    expect(retryDelayMs(1, DEFAULT_BACKOFF, () => 0)).toBe(15_000);
    expect(retryDelayMs(1, DEFAULT_BACKOFF, () => 0.999999)).toBe(30_000);
    expect(retryDelayMs(3, DEFAULT_BACKOFF, () => 0)).toBe(60_000);
    expect(retryDelayMs(20, DEFAULT_BACKOFF, () => 0.999999)).toBeLessThanOrEqual(DEFAULT_BACKOFF.maxDelayMs);
    expect(retryDelayMs(20, DEFAULT_BACKOFF, () => 0)).toBe(DEFAULT_BACKOFF.maxDelayMs / 2);
    for (let attempt = 1; attempt < 10; attempt += 1) {
      expect(retryDelayMs(attempt + 1, DEFAULT_BACKOFF, () => 0)).toBeGreaterThanOrEqual(retryDelayMs(attempt, DEFAULT_BACKOFF, () => 0));
    }
  });
});
