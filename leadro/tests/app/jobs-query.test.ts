import { describe, expect, it } from "vitest";
import { jobsHref, readFilters, toListQuery } from "@/app/(app)/jobs/_lib/jobs-query";

describe("jobs list URL state", () => {
  it("reads known views and statuses and ignores anything else", () => {
    expect(readFilters({ view: "late", status: "SCHEDULED", date: "2026-11-30", q: " leak " })).toMatchObject({ view: "late", status: "SCHEDULED", date: "2026-11-30", q: "leak" });
    expect(readFilters({ view: "everything", status: "NOPE", date: "30/11/2026" })).toMatchObject({ view: "all", status: undefined, date: undefined });
  });

  it("builds links without empty values or the default view", () => {
    expect(jobsHref({ view: "all", q: undefined })).toBe("/jobs");
    expect(jobsHref({ view: "today", job: "abc" })).toBe("/jobs?view=today&job=abc");
  });

  it("asks the service for unassigned work and for whole days in the viewer's zone", () => {
    const unassigned = toListQuery(readFilters({ view: "unassigned" }), "America/Chicago");
    expect(unassigned.unassigned).toBe(true);
    expect(unassigned.status).toEqual(["CREATED", "PENDING_ASSIGNMENT", "RESCHEDULED"]);

    const today = toListQuery(readFilters({ view: "today" }), "America/Chicago", new Date("2026-11-30T15:00:00Z"));
    expect(today.scheduledFrom?.toISOString()).toBe("2026-11-30T06:00:00.000Z");
    expect(today.scheduledTo?.toISOString()).toBe("2026-12-01T06:00:00.000Z");
    expect(today.limit).toBe(200);
  });
});
