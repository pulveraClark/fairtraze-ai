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

describe("OwnShareCard", () => {
  it("ends on the latest share, written as text, with the equal-share reference, and switches to days", async () => {
    render(<OwnShareCard data={data} {...props} />);
    expect(screen.getByText("Your share at the latest analysis").closest("li")?.textContent).toContain("33.5%");
    expect(screen.getByText("An equal split").closest("li")?.textContent).toContain("50.0%");
    expect(screen.getByRole("img", { name: /33.5 percent at the latest analysis; an equal split is 50 percent/ })).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Day" }));
    expect(screen.getByRole("button", { name: "Day" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("says 'Not enough history yet' with fewer than two points", () => {
    render(<OwnShareCard data={{ ...data, weekHistory: data.weekHistory.slice(0, 1) }} {...props} />);
    expect(screen.getByTestId("chart-empty").textContent).toMatch(/^Not enough history yet/);
  });

  it("keeps the scale at 10-100 and above both the line and the equal split", () => {
    expect(ownShareScaleMax([33.5, 40], 50)).toBe(60);
    expect(ownShareScaleMax([], 0)).toBe(10);
    expect(ownShareScaleMax([95], 50)).toBe(100);
  });
});
