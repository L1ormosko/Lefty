// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Avatar, initialsOf } from "./Avatar";
import { Badge } from "./Badge";
import { Card } from "./Card";
import { PageHeader } from "./PageHeader";
import { Skeleton, SkeletonList } from "./Skeleton";
import { Pill } from "./Pill";
import { SegmentBar } from "./SegmentBar";
import { TopNav, TopNavLink } from "./TopNav";
import { Wordmark } from "./Wordmark";
import { Toolbar } from "./Toolbar";

describe("Card", () => {
  it("names its section with the title as a heading", () => {
    render(<Card title="Needs attention" description="Sorted by urgency">body</Card>);
    expect(screen.getByRole("heading", { level: 2, name: "Needs attention" })).toBeVisible();
    expect(screen.getByText("Sorted by urgency")).toBeVisible();
    expect(screen.getByText("body")).toBeVisible();
  });

  it("renders a plain surface without a header when there is no title or action", () => {
    render(<Card>only body</Card>);
    expect(screen.queryByRole("heading")).toBeNull();
  });
});

describe("Pill", () => {
  it("always carries its word (colour only repeats it)", () => {
    render(<Pill tone="problem">25 min late</Pill>);
    expect(screen.getByText("25 min late")).toBeVisible();
  });
});

describe("SegmentBar", () => {
  const segments = [
    { id: "done", label: "Done", value: 11, display: "11", colorClass: "bg-teal" },
    { id: "field", label: "In the field", value: 4, display: "4", colorClass: "bg-sun" },
    { id: "none", label: "No technician", value: 0, display: "0", colorClass: "bg-coral" },
  ];

  it("names the whole bar for assistive tech and lists every part in the legend, empty parts included", () => {
    const { container } = render(<SegmentBar label="11 of 15 done" segments={segments} />);
    expect(screen.getByRole("img", { name: "11 of 15 done" })).toBeVisible();
    expect(screen.getByText("No technician")).toBeInTheDocument();
    // Only parts with a value are drawn, sized by their share of the whole.
    const parts = container.querySelectorAll('[role="img"] > span');
    expect(parts).toHaveLength(2);
    expect((parts[0] as HTMLElement).style.width).toMatch(/^73\.3/);
  });

  it("draws an empty track when there is nothing to show", () => {
    const { container } = render(<SegmentBar label="Nothing today" segments={[{ ...segments[0], value: 0, display: "0" }]} />);
    expect(container.querySelectorAll('[role="img"] > span')).toHaveLength(0);
  });
});

describe("Wordmark and TopNav", () => {
  it("is one image named after the product", () => {
    render(<Wordmark />);
    expect(screen.getByRole("img", { name: "leadro" })).toBeVisible();
  });

  it("is a banner whose current section is marked", () => {
    render(<TopNav start={<Wordmark />} center={<nav aria-label="Main navigation"><TopNavLink href="/" isCurrent>Today</TopNavLink><TopNavLink href="/jobs">Jobs</TopNavLink></nav>} />);
    expect(screen.getByRole("banner")).toBeVisible();
    expect(screen.getByRole("link", { name: "Today" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Jobs" })).not.toHaveAttribute("aria-current");
  });
});

describe("PageHeader", () => {
  it("renders the page's single h1 with its actions", () => {
    render(<PageHeader title="Jobs" description="All jobs" actions={<button type="button">New job</button>} />);
    expect(screen.getByRole("heading", { level: 1, name: "Jobs" })).toBeVisible();
    expect(screen.getByRole("button", { name: "New job" })).toBeVisible();
  });
});

describe("Avatar", () => {
  it("takes the first letters of up to two words, including non-Latin names", () => {
    expect(initialsOf("Dana Levi Cohen")).toBe("DL");
    expect(initialsOf("דנה לוי")).toBe("דל");
    expect(initialsOf("  ")).toBe("");
  });

  it("is hidden from assistive tech unless it is the only place the name appears", () => {
    const { container, rerender } = render(<Avatar name="Dana Levi" />);
    expect(container.firstChild).toHaveAttribute("aria-hidden", "true");
    rerender(<Avatar name="Dana Levi" labelled />);
    expect(screen.getByRole("img", { name: "Dana Levi" })).toBeVisible();
  });
});

describe("Badge, Toolbar and Skeleton", () => {
  it("renders badge text", () => {
    render(<Badge variant="danger">Urgent</Badge>);
    expect(screen.getByText("Urgent")).toBeVisible();
  });

  it("labels the toolbar group", () => {
    render(<Toolbar label="Filters"><input aria-label="Search" /></Toolbar>);
    expect(screen.getByRole("group", { name: "Filters" })).toContainElement(screen.getByLabelText("Search"));
  });

  it("hides placeholder blocks and announces loading once", () => {
    const { container } = render(<Skeleton className="h-4 w-10" />);
    expect(container.firstChild).toHaveAttribute("aria-hidden", "true");
    render(<SkeletonList label="Loading…" rows={2} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
  });
});
