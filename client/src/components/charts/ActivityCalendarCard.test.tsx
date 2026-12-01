import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ActivityCalendarCard } from "./ActivityCalendarCard";
import { calendarWeeks, dayTotals } from "../../lib/chartData";

const activity = {
  "1": { github: [{ d: "2026-11-02", n: 3 }], docs: [{ d: "2026-11-03", n: 1 }] },
  "2": { github: [{ d: "2026-11-03", n: 2 }, { d: "2026-11-30", n: 1 }] },
};
const members = [{ userId: 1, name: "Ana", colorIndex: 0 }, { userId: 2, name: "Ben", colorIndex: 1 }];

describe("calendar helpers", () => {
  it("sums commits and sessions per day, for the group or one member", () => {
    expect([...dayTotals(activity, null).entries()]).toEqual([["2026-11-02", 3], ["2026-11-03", 3], ["2026-11-30", 1]]);
    expect([...dayTotals(activity, 2).entries()]).toEqual([["2026-11-03", 2], ["2026-11-30", 1]]);
  });
  it("builds Monday-first weeks from at least 4 weeks, ending on the last active day", () => {
    const weeks = calendarWeeks(dayTotals(activity, null));
    const cells = weeks.flatMap((w) => w.cells).filter(Boolean);
    expect(cells[0]!.day).toBe("2026-11-02"); // a Monday
    expect(cells[cells.length - 1]!.day).toBe("2026-11-30");
    expect(weeks.every((w) => w.cells.length === 7)).toBe(true);
    expect(cells.find((c) => c!.day === "2026-11-02")!.level).toBe(4);
    expect(cells.find((c) => c!.day === "2026-11-30")!.level).toBe(2);
    expect(calendarWeeks(new Map())).toEqual([]);
  });
});

describe("ActivityCalendarCard", () => {
  const props = { data: { activity, members }, title: "Active days", help: "Recorded activity, not quality." };

  it("writes the count in each active day and filters by member", async () => {
    render(<ActivityCalendarCard {...props} />);
    expect(screen.getByRole("img", { name: "Nov 2: 3 records" })).toBeTruthy();
    expect(screen.getByText("3 active days")).toBeTruthy();
    await userEvent.setup().selectOptions(screen.getByLabelText("Show"), "2");
    expect(screen.getByText("2 active days")).toBeTruthy();
    expect(screen.queryByRole("img", { name: "Nov 2: 3 records" })?.textContent).toBeUndefined();
  });

  it("says why it is empty when no daily data is stored yet", () => {
    render(<ActivityCalendarCard {...props} data={{ activity: {}, members }} />);
    expect(screen.getByTestId("chart-empty").textContent).toMatch(/^Fills in after the next analysis/);
  });

  it("the number and the squares always agree, and the 26-week wording appears only when older days were dropped", () => {
    const recent = { "1": { github: [{ d: "2026-11-02", n: 3 }, { d: "2026-11-03", n: 1 }] } };
    const { rerender, container } = render(<ActivityCalendarCard {...props} data={{ activity: recent, members }} />);
    const squares = () => within(container).getAllByRole("img").filter((el) => /: [1-9]\d* record/.test(el.getAttribute("aria-label") ?? ""));
    expect(squares()).toHaveLength(2);
    expect(screen.getByText("2 active days")).toBeTruthy();
    expect(screen.queryByText(/in the last 26 weeks/)).toBeNull();

    // A day a year earlier is outside the 26 weeks that are drawn: it is in neither the squares nor the count.
    const older = { "1": { github: [{ d: "2025-10-01", n: 5 }, { d: "2026-11-02", n: 3 }, { d: "2026-11-03", n: 1 }] } };
    rerender(<ActivityCalendarCard {...props} data={{ activity: older, members }} />);
    expect(squares()).toHaveLength(2);
    expect(screen.getByText("2 active days in the last 26 weeks")).toBeTruthy();
  });

  it("opens scrolled to the latest week", () => {
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: () => 640 });
    try {
      render(<ActivityCalendarCard {...props} />);
      expect((screen.getByRole("group", { name: /Active days: 3 active days/ }) as HTMLElement).scrollLeft).toBe(640);
    } finally {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollWidth;
    }
  });
});
