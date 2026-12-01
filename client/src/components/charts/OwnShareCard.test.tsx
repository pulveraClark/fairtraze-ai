import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { MemberChartDataDto } from "@shared/chartData";
import { OwnShareCard, ownShareScaleMax } from "./OwnShareCard";

const data: MemberChartDataDto = {
  sourceType: "GITHUB", analyzedAt: "2026-11-09T02:00:00Z", rulesOutdated: false, equalSharePct: 50, split: null, commitMix: null,
  history: [
    { at: "2026-11-01T10:00:00Z", day: "2026-11-01", sharePct: 40 },
    { at: "2026-11-04T10:00:00Z", day: "2026-11-04", sharePct: 38 },
    { at: "2026-11-09T02:00:00Z", day: "2026-11-09", sharePct: 33.5 },
  ],
  weekHistory: [
    { at: "2026-11-04T10:00:00Z", day: "2026-10-26", sharePct: 38 },
    { at: "2026-11-09T02:00:00Z", day: "2026-11-09", sharePct: 33.5 },
  ],
};
const props = { title: "My share over time", help: "Recorded activity, not quality." };

describe("OwnShareCard Day/Week toggle stays usable", () => {
  const sameWeek = { ...data, weekHistory: data.weekHistory.slice(0, 1) };
  it("Day -> Week -> Day by mouse and keyboard; the buttons never leave", async () => {
    const user = userEvent.setup();
    render(<OwnShareCard data={sameWeek} {...props} />);
    const week = screen.getByRole("button", { name: "Week" });
    const day = screen.getByRole("button", { name: "Day" });
    expect(day.getAttribute("aria-pressed")).toBe("true");
    await user.click(week);
    expect(screen.getByTestId("chart-empty").textContent).toBe("Not enough weekly history yet. Switch to Day to see the trend.");
    expect(screen.getByRole("button", { name: "Week" })).toBe(week);
    expect(screen.getByRole("button", { name: "Day" })).toBe(day);
    day.focus();
    await user.keyboard("{Enter}");
    expect(day.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByTestId("chart-empty")).toBeNull();
    week.focus();
    await user.keyboard(" ");
    expect(week.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(week);
  });
});

describe("OwnShareCard", () => {
  it("ends on the latest share, written as text, with the equal-share reference, and switches to days", async () => {
    render(<OwnShareCard data={data} {...props} />);
    expect(screen.getByText("Your share at the latest analysis").closest("li")?.textContent).toContain("33.5%");
    expect(screen.getByText("An equal split").closest("li")?.textContent).toContain("50.0%");
    expect(screen.getByRole("img", { name: /33.5 percent at the latest analysis; an equal split is 50 percent/ })).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Day" }));
    expect(screen.getByRole("button", { name: "Day" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("with one analysis: only the member's own current share and the hint", () => {
    render(<OwnShareCard data={{ ...data, history: data.history.slice(2), weekHistory: data.weekHistory.slice(1) }} {...props} />);
    expect(screen.getByTestId("own-current-share").textContent).toBe("Your current share: 33.5%. Equal share: 50%.");
    expect(screen.getByTestId("share-trend-hint").textContent).toMatch(/2 different days/);
    expect(screen.queryByTestId("chart-empty")).toBeNull();
  });

  it("with no analysis at all: only the 'no current-rules analysis' line", () => {
    render(<OwnShareCard data={{ ...data, history: [], weekHistory: [] }} {...props} />);
    expect(screen.getByTestId("chart-empty").textContent).toMatch(/^Fills in after the next analysis/);
  });

  it("2 days in one week: shown by day", () => {
    render(<OwnShareCard data={{ ...data, weekHistory: data.weekHistory.slice(0, 1) }} {...props} />);
    expect(screen.getByRole("button", { name: "Day" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps the scale at 10-100 and above both the line and the equal split", () => {
    expect(ownShareScaleMax([33.5, 40], 50)).toBe(60);
    expect(ownShareScaleMax([], 0)).toBe(10);
    expect(ownShareScaleMax([95], 50)).toBe(100);
  });
});

describe("OwnShareCard older-rules note", () => {
  const note = () => screen.queryByText("Earlier points used older scoring rules and are not shown.");
  it("is shown only when older points were hidden, including the empty state", () => {
    const { unmount } = render(<OwnShareCard data={data} {...props} />);
    expect(note()).toBeNull();
    unmount();
    const { unmount: u2 } = render(<OwnShareCard data={{ ...data, olderRulesHidden: true }} {...props} />);
    expect(note()).toBeTruthy();
    u2();
    render(<OwnShareCard data={{ ...data, olderRulesHidden: true, history: [], weekHistory: [] }} {...props} />);
    expect(screen.getByTestId("chart-empty")).toBeTruthy();
    expect(note()).toBeTruthy();
  });
});
