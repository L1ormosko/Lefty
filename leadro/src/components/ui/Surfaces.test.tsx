// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Avatar, initialsOf } from "./Avatar";
import { Badge } from "./Badge";
import { Card } from "./Card";
import { PageHeader } from "./PageHeader";
import { Skeleton, SkeletonList } from "./Skeleton";
import { StatCard } from "./StatCard";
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

describe("StatCard", () => {
  it("shows the label and the value as text", () => {
    render(<StatCard label="Jobs today" value="12" hint="3 in progress" />);
    expect(screen.getByText("Jobs today")).toBeVisible();
    expect(screen.getByText("12")).toBeVisible();
    expect(screen.getByText("3 in progress")).toBeVisible();
  });

  it("becomes one link to the list behind the number when given an href", () => {
    render(<StatCard label="Unassigned" value="4" href="/jobs?view=unassigned" />);
    expect(screen.getByRole("link", { name: /Unassigned\s*4/ })).toHaveAttribute("href", "/jobs?view=unassigned");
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
