import { describe, expect, it } from "vitest";
import { NAVIGATION_ITEMS, foldSections, sectionPages } from "@/app/(app)/navigation";
import { readLeadFilters, leadsHref, toLeadsQuery } from "@/app/(app)/leads/_lib/leads-query";

const item = (id: string) => {
  const found = NAVIGATION_ITEMS.find((candidate) => candidate.id === id);
  if (!found) throw new Error(id);
  return found;
};

describe("Leads section in the top bar (UI wave 2a)", () => {
  it("folds Recovery and Follow-ups into Leads, which is current on all three pages", () => {
    const bar = foldSections([item("overview"), item("leads"), item("recovery"), item("follow-ups"), item("customers")]);
    expect(bar.map((entry) => entry.id)).toEqual(["overview", "leads", "customers"]);
    expect(bar.find((entry) => entry.id === "leads")?.sectionHrefs).toEqual(["/leads", "/recovery", "/follow-ups"]);
  });

  it("gives a child its own place when the person cannot see the parent", () => {
    const bar = foldSections([item("overview"), item("follow-ups")]);
    expect(bar.map((entry) => entry.id)).toEqual(["overview", "follow-ups"]);
  });

  it("offers on the page switcher only the section pages the person may open", () => {
    expect(sectionPages([item("leads"), item("follow-ups"), item("jobs")], "leads").map((entry) => entry.id)).toEqual(["leads", "follow-ups"]);
  });
});

describe("lead queues in the URL", () => {
  it("maps each queue to one listLeads query", () => {
    expect(toLeadsQuery(readLeadFilters({})).status).toBe("NEW");
    expect(toLeadsQuery(readLeadFilters({ queue: "unassigned" })).assigned).toBe("false");
    expect(toLeadsQuery(readLeadFilters({ queue: "mine" })).assigneeEmployeeId).toBe("me");
    expect(toLeadsQuery(readLeadFilters({ queue: "due" })).followUpDue).toBe("true");
    const all = toLeadsQuery(readLeadFilters({ queue: "all", q: "#12" }));
    expect(all.status).toBeUndefined();
    expect(all.q).toBe("#12");
  });

  it("keeps links short: the default queue and empty values are dropped", () => {
    expect(leadsHref({ queue: "new" })).toBe("/leads");
    expect(leadsHref({ queue: "all", lead: "abc" })).toBe("/leads?queue=all&lead=abc");
    expect(readLeadFilters({ queue: "bogus" }).queue).toBe("new");
  });
});
