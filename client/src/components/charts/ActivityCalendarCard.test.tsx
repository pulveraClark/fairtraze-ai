import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ActivityCalendarCard } from "./ActivityCalendarCard";
import { calendarWeeks, dayTotals } from "../../lib/chartData";

const activity = {
  "1": { github: [{ d: "2026-11-02", n: 3 }], docs: [{ d: "2026-11-03", n: 1 }] },
  "2": { github: [{ d: "2026-11-03", n: 2 }, { d: "2026-11-30", n: 1 }] },
};
const members = [{ userId: 1, name: "Ana" }, { userId: 2, name: "Ben" }];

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
    expect(screen.getByTestId("chart-empty").textContent).toMatch(/after the next analysis/);
  });
});
