import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ChartDataDto } from "@shared/chartData";
import { ShareOverTimeCard, pickUnit, SHARE_TREND_HINT, NO_CURRENT_SHARE, OLDER_RULES_HIDDEN_NOTE } from "./ShareOverTimeCard";
import { stackBands } from "../../lib/chartData";
import { MEMBER_TONES } from "../../lib/chartColors";

const members = [{ userId: 1, name: "Ana", colorIndex: 0 }, { userId: 2, name: "Ben", colorIndex: 1 }];
const data: ChartDataDto = {
  sourceType: "GITHUB", analyzedAt: "2026-11-09T02:00:00Z", rulesOutdated: false, equalSharePct: 50, members, activity: {},
  history: [
    { at: "2026-11-01T10:00:00Z", day: "2026-11-01", shares: { "1": 60, "2": 40 } },
    { at: "2026-11-04T10:00:00Z", day: "2026-11-04", shares: { "1": 58, "2": 42 } },
    { at: "2026-11-09T02:00:00Z", day: "2026-11-09", shares: { "1": 55, "2": 45 } },
  ],
  weekHistory: [
    { at: "2026-11-04T10:00:00Z", day: "2026-10-26", shares: { "1": 58, "2": 42 } },
    { at: "2026-11-09T02:00:00Z", day: "2026-11-09", shares: { "1": 55, "2": 45 } },
  ],
};
const props = { title: "Share over time", help: "Recorded activity, not quality." };

describe("stackBands", () => {
  it("stacks members in order and counts a missing share as 0", () => {
    const bands = stackBands({ members }, [{ shares: { "1": 60, "2": 40 } }, { shares: { "1": 70 } }]);
    expect(bands[0].points).toEqual([{ lower: 0, upper: 60 }, { lower: 0, upper: 70 }]);
    expect(bands[1].points).toEqual([{ lower: 60, upper: 100 }, { lower: 70, upper: 70 }]);
    expect(bands[1].latest).toBeNull();
  });
});

describe("Day/Week toggle stays usable (user control and freedom)", () => {
  const sameWeek = { ...data, weekHistory: data.weekHistory.slice(0, 1) };
  const buttons = () => [screen.getByRole("button", { name: "Week" }), screen.getByRole("button", { name: "Day" })];

  it("Day -> Week -> Day: the buttons stay in place and Week explains how to get back", async () => {
    const user = userEvent.setup();
    render(<ShareOverTimeCard data={sameWeek} {...props} />);
    const [week, day] = buttons();
    expect(day.getAttribute("aria-pressed")).toBe("true");
    await user.click(week);
    // Week has fewer than 2 points: the message shows, the same two buttons are still mounted.
    expect(screen.getByTestId("chart-empty").textContent).toBe("Not enough weekly history yet. Switch to Day to see the trend.");
    expect(buttons()[0]).toBe(week);
    expect(buttons()[1]).toBe(day);
    expect(week.getAttribute("aria-pressed")).toBe("true");
    await user.click(day);
    expect(day.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByTestId("chart-empty")).toBeNull();
    expect(screen.getByRole("img", { name: /Ana 55.0 percent/ })).toBeTruthy();
  });

  it("works from the keyboard: Tab to the buttons, Enter and Space switch, focus is kept", async () => {
    const user = userEvent.setup();
    render(<ShareOverTimeCard data={sameWeek} {...props} />);
    const [week, day] = buttons();
    week.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("chart-empty")).toBeTruthy();
    expect(document.activeElement).toBe(week);
    await user.tab({ shift: true }); // back out and in again: the buttons are still reachable
    await user.tab();
    day.focus();
    await user.keyboard(" ");
    expect(day.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByTestId("chart-empty")).toBeNull();
    expect(document.activeElement).toBe(day);
  });
});

describe("ShareOverTimeCard", () => {
  it("a member's colour follows the colour slot from the server, not the order shown", () => {
    const swapped: ChartDataDto = { ...data, members: [{ userId: 2, name: "Ben", colorIndex: 1 }, { userId: 1, name: "Ana", colorIndex: 0 }] };
    const fillOf = (name: string) => (screen.getByText(name).closest("li")?.querySelector("span[aria-hidden]") as HTMLElement).style.background;
    const { unmount } = render(<ShareOverTimeCard data={swapped} {...props} />);
    const tone = (i: number) => { const el = document.createElement("i"); el.style.background = MEMBER_TONES[i].fill; return el.style.background; };
    expect(fillOf("Ana")).toBe(tone(0));
    expect(fillOf("Ben")).toBe(tone(1));
    unmount();
  });

  it("ends on the latest report's numbers, written as text, and switches to days", async () => {
    render(<ShareOverTimeCard data={data} {...props} />);
    expect(screen.getByText("Ana").closest("li")?.textContent).toContain("55.0%");
    expect(screen.getByText("Ben").closest("li")?.textContent).toContain("45.0%");
    expect(screen.getByRole("img", { name: /Ana 55.0 percent, Ben 45.0 percent/ })).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Day" }));
    expect(screen.getByRole("button", { name: "Day" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("picks by-day when there are 2+ days but fewer than 2 weeks, and shows the toggle on Day", () => {
    const sameWeek = { ...data, weekHistory: data.weekHistory.slice(0, 1) };
    expect(pickUnit(sameWeek)).toBe("day");
    expect(pickUnit(data)).toBe("week");
    render(<ShareOverTimeCard data={sameWeek} {...props} />);
    expect(screen.getByRole("button", { name: "Day" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByTestId("chart-empty")).toBeNull();
    expect(screen.getByRole("img", { name: /Ana 55.0 percent, Ben 45.0 percent/ })).toBeTruthy();
  });

  it("with one analysis: a current-share donut with names, percents, equal share and the hint (no empty box)", () => {
    const one = { ...data, history: data.history.slice(2), weekHistory: data.weekHistory.slice(1) };
    render(<ShareOverTimeCard data={one} {...props} />);
    expect(screen.queryByTestId("chart-empty")).toBeNull();
    expect(screen.getByRole("img", { name: /Current share: Ana 55.0 percent, Ben 45.0 percent/ })).toBeTruthy();
    expect(screen.getByText("Ana").closest("li")?.textContent).toContain("55.0%");
    expect(screen.getByText(/Equal share: 50% each/)).toBeTruthy();
    expect(screen.getByTestId("share-trend-hint").textContent).toBe(SHARE_TREND_HINT);
    expect(screen.queryByText(/gini|health|flag/i)).toBeNull();
  });

  it("with no current-rules analysis: only the hint line", () => {
    render(<ShareOverTimeCard data={{ ...data, history: [], weekHistory: [] }} {...props} />);
    expect(screen.getByTestId("chart-empty").textContent).toBe(NO_CURRENT_SHARE);
  });
});

describe("older-rules note", () => {
  const note = () => screen.queryByText("Earlier points used older scoring rules and are not shown.");
  it("uses the agreed wording", () => {
    expect(OLDER_RULES_HIDDEN_NOTE).toBe("Earlier points used older scoring rules and are not shown.");
  });
  it("is shown under the chart only when older points were hidden", () => {
    const { unmount } = render(<ShareOverTimeCard data={data} {...props} />);
    expect(note()).toBeNull();
    unmount();
    render(<ShareOverTimeCard data={{ ...data, olderRulesHidden: true }} {...props} />);
    expect(note()).toBeTruthy();
    expect(screen.getByRole("img", { name: /Ana 55.0 percent/ })).toBeTruthy();
  });
  it("is shown in the single-analysis state and in the empty state", () => {
    const one = { ...data, olderRulesHidden: true, history: data.history.slice(2), weekHistory: data.weekHistory.slice(1) };
    const { unmount } = render(<ShareOverTimeCard data={one} {...props} />);
    expect(note()).toBeTruthy();
    unmount();
    render(<ShareOverTimeCard data={{ ...data, olderRulesHidden: true, history: [], weekHistory: [] }} {...props} />);
    expect(screen.getByTestId("chart-empty").textContent).toBe(NO_CURRENT_SHARE);
    expect(note()).toBeTruthy();
  });
  it("carries no Gini, band or health wording", () => {
    render(<ShareOverTimeCard data={{ ...data, olderRulesHidden: true }} {...props} />);
    expect(screen.getByTestId("chart-note").textContent).not.toMatch(/gini|band|health|flag|index/i);
  });
});
