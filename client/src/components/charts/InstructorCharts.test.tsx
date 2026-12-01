import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import InstructorChartsPanel from "./InstructorCharts";

const state = vi.hoisted(() => ({ data: undefined as unknown, isError: false }));
vi.mock("../../hooks/useChartData", () => ({ useChartDataQuery: () => state }));

const data = {
  sourceType: "COMBINED", analyzedAt: "2026-11-09T02:00:00Z", rulesOutdated: false, equalSharePct: 50, history: [], weekHistory: [],
  members: [{ userId: 1, name: "Ana" }, { userId: 2, name: "Ben" }],
  activity: { "1": { github: [{ d: "2026-11-02", n: 3 }] }, "2": { docs: [{ d: "2026-11-03", n: 2 }] } },
};
const props = { open: true, onClose: () => {}, projectId: 4, analyzedAt: new Date(Date.now() - 2 * 3600_000).toISOString() };

describe("InstructorChartsPanel", () => {
  it("shows the activity calendar for the whole group, with last analyzed and the outdated note", () => {
    state.data = data; state.isError = false;
    render(<InstructorChartsPanel {...props} outdated />);
    expect(screen.getByRole("dialog", { name: "Group charts" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Work over time" })).toBeTruthy();
    expect(screen.getByText("2 active days")).toBeTruthy();
    expect(screen.getAllByText(/Last analyzed 2 hours ago/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/outdated/i).length).toBeGreaterThan(0);
  });
  it("says it could not load when the request fails", () => {
    state.data = undefined; state.isError = true;
    render(<InstructorChartsPanel {...props} outdated={false} />);
    expect(screen.getByTestId("chart-empty").textContent).toMatch(/Could not load the charts/);
  });
});
