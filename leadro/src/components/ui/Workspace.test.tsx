// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ActivityTimeline } from "./ActivityTimeline";
import { DetailRow } from "./DetailRow";
import { Pill } from "./Pill";
import { SegmentedNav } from "./SegmentedNav";

/** UI wave 2a components (leads, customers, recovery, follow-ups). */

describe("SegmentedNav", () => {
  const items = [
    { id: "leads", label: "Leads", href: "/leads", isCurrent: false },
    { id: "recovery", label: "Recovery", href: "/recovery", isCurrent: true },
    { id: "follow-ups", label: "Follow-ups", href: "/follow-ups", isCurrent: false },
  ];

  it("is a labelled navigation of plain links that marks the current page", () => {
    render(<SegmentedNav label="Leads section" items={items} />);
    const nav = screen.getByRole("navigation", { name: "Leads section" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/leads", "/recovery", "/follow-ups"]);
    expect(within(nav).getByRole("link", { name: "Recovery" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Leads" })).not.toHaveAttribute("aria-current");
  });

  it("renders nothing when there is only one page to switch to", () => {
    const { container } = render(<SegmentedNav label="Leads section" items={[items[0]]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("ActivityTimeline", () => {
  it("lists every event with its title, who, when, the badge and the free text", () => {
    render(
      <ActivityTimeline
        label="Contact history"
        entries={[
          { id: "1", title: "Contact attempt · Phone call", actor: "Priya Shah", timestampLabel: "Nov 30, 10:12 AM", timestampIso: "2026-11-30T16:12:00Z", tone: "sun", badge: <Pill tone="field">In progress</Pill> },
          { id: "2", title: "Status: Assigned", actor: "Rachel Morgan", timestampLabel: "Nov 30, 8:01 AM", timestampIso: "2026-11-30T14:01:00Z", body: "Hablé con el cliente" },
        ]}
      />,
    );
    const list = screen.getByRole("list", { name: "Contact history" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText("In progress")).toBeVisible();
    expect(within(items[0]).getByText("Priya Shah")).toBeVisible();
    expect(items[0].querySelector("time")).toHaveAttribute("datetime", "2026-11-30T16:12:00Z");
    // Free text keeps its own direction (a Hebrew or Spanish note inside an English screen and vice versa).
    expect(within(items[1]).getByText("Hablé con el cliente")).toHaveAttribute("dir", "auto");
  });
});

describe("DetailRow", () => {
  it("names the fact with a heading next to its value", () => {
    render(<DetailRow label="Next follow-up">Today, 9:30 AM</DetailRow>);
    expect(screen.getByRole("heading", { level: 3, name: "Next follow-up" })).toBeVisible();
    expect(screen.getByText("Today, 9:30 AM")).toBeVisible();
  });
});
