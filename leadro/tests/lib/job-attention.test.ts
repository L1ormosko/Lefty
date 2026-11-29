import { describe, expect, it } from "vitest";
import { JOB_STATUSES } from "@/lib/job-lifecycle";
import { LATE_GRACE_MINUTES, isRunningLate, jobStatusTone, minutesLate } from "@/lib/job-attention";

const now = new Date("2026-11-30T15:00:00Z");
const minutesBefore = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

describe("job attention rules", () => {
  it("flags a scheduled visit as late only after the grace period", () => {
    expect(isRunningLate({ status: "SCHEDULED", start: minutesBefore(LATE_GRACE_MINUTES) }, now)).toBe(false);
    expect(isRunningLate({ status: "SCHEDULED", start: minutesBefore(LATE_GRACE_MINUTES + 1) }, now)).toBe(true);
    expect(minutesLate({ status: "EN_ROUTE", start: minutesBefore(40) }, now)).toBe(40);
  });

  it("never flags work that has started, finished, or has no time", () => {
    for (const status of ["ARRIVED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "PENDING_ASSIGNMENT"] as const) {
      expect(isRunningLate({ status, start: minutesBefore(120) }, now)).toBe(false);
    }
    expect(isRunningLate({ status: "SCHEDULED", start: null }, now)).toBe(false);
    expect(minutesLate({ status: "ARRIVED", start: minutesBefore(120) }, now)).toBe(0);
  });

  it("has a display tone for every job status", () => {
    for (const status of JOB_STATUSES) expect(["success", "warning", "danger", "info", "neutral"]).toContain(jobStatusTone(status));
    expect(jobStatusTone("PENDING_ASSIGNMENT")).toBe("warning");
    expect(jobStatusTone("FAILED")).toBe("danger");
    expect(jobStatusTone(null)).toBe("neutral");
  });
});
