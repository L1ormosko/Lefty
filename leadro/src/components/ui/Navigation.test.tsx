// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Menu, MenuItem } from "./Menu";
import { Sidebar } from "./Sidebar";
import { Tabs } from "./Tabs";

describe("Sidebar", () => {
  it("draws labelled groups and marks the current page", () => {
    render(
      <Sidebar
        label="Main navigation"
        groups={[
          { id: "ops", label: "Operations", items: [{ id: "jobs", label: "Jobs", href: "/jobs", isCurrent: true }] },
          { id: "empty", label: "Empty", items: [] },
        ]}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(nav).getByRole("link", { name: "Jobs" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("list", { name: "Operations" })).toBeVisible();
    // A group without visible items is not drawn (no orphan heading).
    expect(screen.queryByText("Empty")).toBeNull();
  });

  it("still accepts a flat list of items", () => {
    render(<Sidebar label="Nav" items={[{ id: "home", label: "Home", href: "/" }]} />);
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
  });
});

describe("Tabs", () => {
  it("renders link tabs with aria-current and counts", () => {
    render(
      <Tabs
        label="Views"
        items={[
          { id: "all", label: "All", href: "/jobs", isCurrent: false },
          { id: "unassigned", label: "Unassigned", href: "/jobs?view=unassigned", isCurrent: true, count: 4 },
        ]}
      />,
    );
    const current = screen.getByRole("link", { name: /Unassigned/ });
    expect(current).toHaveAttribute("aria-current", "page");
    expect(current).toHaveTextContent("4");
    expect(screen.getByRole("link", { name: "All" })).not.toHaveAttribute("aria-current");
  });
});

describe("Menu", () => {
  it("opens on the trigger and exposes its items", async () => {
    render(
      <Menu trigger={<span>Account</span>}>
        <MenuItem href="/account/security">Security</MenuItem>
        <MenuItem type="submit">Sign out</MenuItem>
      </Menu>,
    );
    const details = screen.getByText("Account").closest("details");
    expect(details).not.toHaveAttribute("open");
    await userEvent.click(screen.getByText("Account"));
    expect(details).toHaveAttribute("open");
    expect(screen.getByRole("link", { name: "Security" })).toHaveAttribute("href", "/account/security");
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveAttribute("type", "submit");
  });
});
