import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ActivityCalendarCard } from "./ActivityCalendarCard";
import { calendarWeeks, dayTotals } from "../../lib/chartData";

const activity = {
  "1": { github: [{ d: "2026-11-02", n: 3 }], docs: [{ d: "2026-11-03", n: 1 }] },
  "2": { github: [{ d: "2026-11-03", n: 2 }, { d: "2026-11-30", n: 1 }] },
};
// Fixed "today" (Wed 2026-12-02, Manila) so the drawn weeks never depend on the real date.
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-02T04:00:00Z")); });
afterEach(() => vi.useRealTimers());
const members = [{ userId: 1, name: "Ana", colorIndex: 0 }, { userId: 2, name: "Ben", colorIndex: 1 }];

describe("calendar helpers", () => {
  it("sums commits and sessions per day, for the group or one member", () => {
    expect([...dayTotals(activity, null).entries()]).toEqual([["2026-11-02", 3], ["2026-11-03", 3], ["2026-11-30", 1]]);
    expect([...dayTotals(activity, 2).entries()]).toEqual([["2026-11-03", 2], ["2026-11-30", 1]]);
  });
  const first = (w: ReturnType<typeof calendarWeeks>) => w[0].cells[0].day;

  it("always draws 7 cells per week, ends with the current week and shows at least 8 weeks (new group)", () => {
    const weeks = calendarWeeks(new Map([["2026-11-30", 2]]), "2026-12-02");
    expect(weeks).toHaveLength(8);
    expect(weeks.every((w) => w.cells.length === 7)).toBe(true);
    expect(first(weeks)).toBe("2026-10-12"); // Monday 7 weeks before the current week's Monday (2026-11-30)
    const last = weeks[7].cells;
    expect(last[0].day).toBe("2026-11-30");
    expect(last.map((c) => c.inRange)).toEqual([true, true, true, false, false, false, false]); // after today
    expect(calendarWeeks(new Map(), "2026-12-02")).toEqual([]);
  });

  it("starts on the earliest activity day's week when that is between 8 and 26 weeks back; days before it are out of range", () => {
    const weeks = calendarWeeks(new Map([["2026-09-02", 1], ["2026-11-30", 3]]), "2026-12-02"); // a Wednesday
    expect(first(weeks)).toBe("2026-08-31");
    expect(weeks).toHaveLength(14);
    expect(weeks[0].cells.map((c) => c.inRange)).toEqual([false, false, true, true, true, true, true]);
    expect(weeks[0].cells[2].level).toBe(2); // 1 of a busiest day of 3
  });

  it("caps at 26 weeks and leaves older days out", () => {
    const weeks = calendarWeeks(new Map([["2025-01-06", 9], ["2026-11-30", 1]]), "2026-12-02");
    expect(weeks).toHaveLength(26);
    expect(first(weeks)).toBe("2026-06-08");
    expect(weeks.flatMap((w) => w.cells).some((c) => c.inRange && c.count === 9)).toBe(false);
    expect(weeks[0].cells.every((c) => c.inRange)).toBe(true);
  });

  it("handles a start on a Sunday and month and year boundaries", () => {
    const sunday = calendarWeeks(new Map([["2026-09-06", 1]]), "2026-12-02"); // a Sunday
    expect(first(sunday)).toBe("2026-08-31");
    expect(sunday[0].cells.map((c) => c.inRange)).toEqual([false, false, false, false, false, false, true]);
    const year = calendarWeeks(new Map([["2025-12-31", 1], ["2026-01-02", 2]]), "2026-01-03");
    expect(year).toHaveLength(8);
    expect(year[7].cells.map((c) => c.day)).toEqual(["2025-12-29", "2025-12-30", "2025-12-31", "2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"]);
  });
});

describe("ActivityCalendarCard", () => {
  const props = { data: { activity, members }, title: "Active days", help: "Recorded activity, not quality." };

  it("writes the count in each active day and filters by member", async () => {
    render(<ActivityCalendarCard {...props} />);
    expect(screen.getByRole("img", { name: "Nov 2: 3 records" })).toBeTruthy();
    expect(screen.getByText(/^3 active days in the last \d+ weeks$/)).toBeTruthy();
    await userEvent.setup().selectOptions(screen.getByLabelText("Show"), "2");
    expect(screen.getByText(/^2 active days in the last \d+ weeks$/)).toBeTruthy();
    expect(screen.queryByRole("img", { name: "Nov 2: 3 records" })?.textContent).toBeUndefined();
  });

  it("says why it is empty when no daily data is stored yet", () => {
    render(<ActivityCalendarCard {...props} data={{ activity: {}, members }} />);
    expect(screen.getByTestId("chart-empty").textContent).toMatch(/^Fills in after the next analysis/);
  });

  it("the number and the squares agree, W is the weeks drawn, and older days are in neither", () => {
    const recent = { "1": { github: [{ d: "2026-11-02", n: 3 }, { d: "2026-11-03", n: 1 }] } };
    const { rerender, container } = render(<ActivityCalendarCard {...props} data={{ activity: recent, members }} />);
    const squares = () => within(container).getAllByRole("img").filter((el) => /: [1-9]\d* record/.test(el.getAttribute("aria-label") ?? ""));
    expect(squares()).toHaveLength(2);
    expect(screen.getByText("2 active days in the last 8 weeks")).toBeTruthy();
    expect(screen.queryByText(/since the project started/)).toBeNull();

    const older = { "1": { github: [{ d: "2025-10-01", n: 5 }, { d: "2026-11-02", n: 3 }, { d: "2026-11-03", n: 1 }] } };
    rerender(<ActivityCalendarCard {...props} data={{ activity: older, members }} />);
    expect(squares()).toHaveLength(2);
    expect(screen.getByText("2 active days in the last 26 weeks")).toBeTruthy();
  });

  it("draws 7 cells in every week: all 7 weekday rows have the same length, and Sunday is in its week's column", () => {
    const { container } = render(<ActivityCalendarCard {...props} />);
    const group = screen.getByRole("group", { name: /Active days/ });
    const columns = [...group.querySelectorAll(":scope > div > div")].filter((c) => c.children.length === 7 && !/Mon/.test(c.textContent ?? ""));
    expect(columns.length).toBeGreaterThanOrEqual(8);
    expect(columns.every((c) => c.children.length === 7)).toBe(true);
    const rowLengths = [0, 1, 2, 3, 4, 5, 6].map((i) => columns.filter((c) => c.children[i]).length);
    expect(new Set(rowLengths).size).toBe(1);
    // Sunday (row 7) of the last column is a real cell or an outside cell, never missing; Nov 29 is a Sunday.
    const sunday = within(container).getByRole("img", { name: "Nov 29: 0 records" });
    expect(sunday.parentElement!.children[6]).toBe(sunday);
    expect(sunday.parentElement!.children[0].getAttribute("aria-label")).toBe("Nov 23: 0 records");
  });

  it("out-of-range cells (after today, before the start) are aria-hidden, have no tooltip and are not counted", () => {
    const { container } = render(<ActivityCalendarCard {...props} />);
    const outside = [...container.querySelectorAll('[data-outside="true"]')];
    expect(outside.length).toBeGreaterThan(0);
    for (const el of outside) {
      expect(el.getAttribute("aria-hidden")).toBe("true");
      expect(el.getAttribute("title")).toBeNull();
      expect(el.getAttribute("role")).toBeNull();
      expect(el.textContent).toBe("");
    }
    expect(screen.getByText(/^3 active days in the last 8 weeks$/)).toBeTruthy(); // the 3 recorded days only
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
