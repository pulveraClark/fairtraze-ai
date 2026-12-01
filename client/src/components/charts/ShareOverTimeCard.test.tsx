import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ChartDataDto } from "@shared/chartData";
import { ShareOverTimeCard } from "./ShareOverTimeCard";
import { stackBands } from "../../lib/chartData";

const members = [{ userId: 1, name: "Ana" }, { userId: 2, name: "Ben" }];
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

describe("ShareOverTimeCard", () => {
  it("ends on the latest report's numbers, written as text, and switches to days", async () => {
    render(<ShareOverTimeCard data={data} {...props} />);
    expect(screen.getByText("Ana").closest("li")?.textContent).toContain("55.0%");
    expect(screen.getByText("Ben").closest("li")?.textContent).toContain("45.0%");
    expect(screen.getByRole("img", { name: /Ana 55.0 percent, Ben 45.0 percent/ })).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Day" }));
    expect(screen.getByRole("button", { name: "Day" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("explains an empty chart when there is only one analysis", () => {
    render(<ShareOverTimeCard data={{ ...data, weekHistory: data.weekHistory.slice(0, 1) }} {...props} />);
    expect(screen.getByTestId("chart-empty").textContent).toMatch(/Not enough history yet\. Check again after the next analysis/);
  });
});
