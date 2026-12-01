// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BarList } from "./BarList";
import { Figure, FigurePanel } from "./Figures";
import { Sparkline } from "./Sparkline";

describe("Sparkline", () => {
  it("is one image named by its summary, with the last point marked", () => {
    const { container } = render(<Sparkline values={[1, 3, 2, 5]} label="Trend of collected revenue" />);
    const image = screen.getByRole("img", { name: "Trend of collected revenue" });
    expect(image.tagName.toLowerCase()).toBe("svg");
    expect(container.querySelectorAll("polyline")).toHaveLength(1);
    expect(container.querySelectorAll("circle")).toHaveLength(1);
  });

  it("splits the line at a period without data instead of drawing a zero", () => {
    const { container } = render(<Sparkline values={[1, 2, null, 4, 5]} label="Trend" />);
    expect(container.querySelectorAll("polyline")).toHaveLength(2);
  });

  it("draws nothing with fewer than two values (a single number is not a trend)", () => {
    const { container } = render(<Sparkline values={[7]} label="Trend" />);
    expect(container.firstChild).toBeNull();
  });

  it("mirrors in right-to-left pages so time runs from the reading start", () => {
    render(<Sparkline values={[1, 2]} label="Trend" />);
    expect(screen.getByRole("img").getAttribute("class")).toContain("rtl:-scale-x-100");
  });
});

describe("BarList", () => {
  it("names each row and always shows its formatted value next to the bar", () => {
    render(
      <BarList
        label="Charged revenue by state"
        items={[
          { id: "tx", label: "Texas", value: 300, display: "$300.00" },
          { id: "fl", label: "Florida", value: 100, display: "$100.00", note: "3 records counted" },
        ]}
      />,
    );
    const list = screen.getByRole("list", { name: "Charged revenue by state" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0] as HTMLElement).getByText("$300.00")).toBeVisible();
    expect(within(rows[1] as HTMLElement).getByText("3 records counted")).toBeVisible();
  });

  it("scales bars to the largest value of the list", () => {
    const { container } = render(<BarList label="x" items={[{ id: "a", label: "A", value: 200, display: "200" }, { id: "b", label: "B", value: 50, display: "50" }]} />);
    const widths = [...container.querySelectorAll<HTMLElement>("[style]")].map((bar) => bar.style.width);
    expect(widths).toEqual(["100%", "25%"]);
  });
});

describe("FigurePanel / Figure", () => {
  it("groups figures in one labelled section; money in several currencies stays on separate lines", () => {
    render(
      <FigurePanel label="Finance totals">
        <Figure label="Collected" value={["$1,000.00", "€200.00"]} note="12 records counted" />
        <Figure label="Open exceptions" value="4" hot href="/finance?tab=reconciliation" />
      </FigurePanel>,
    );
    const panel = screen.getByRole("region", { name: "Finance totals" });
    expect(within(panel).getByText("$1,000.00")).toBeVisible();
    expect(within(panel).getByText("€200.00")).toBeVisible();
    expect(within(panel).getByRole("link", { name: /4\s*Open exceptions/ })).toHaveAttribute("href", "/finance?tab=reconciliation");
  });
});
