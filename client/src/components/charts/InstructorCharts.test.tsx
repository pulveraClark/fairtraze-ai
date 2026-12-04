// Test cases: INT-043 (new), RPT-15 (new) (FairTraze test case sheet)
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import InstructorChartsPanel from "./InstructorCharts";

const state = vi.hoisted(() => ({ data: undefined as unknown, isError: false }));
const quality = vi.hoisted(() => ({ data: undefined as unknown, isLoading: false, isError: false }));
vi.mock("../../hooks/useChartData", () => ({ useChartDataQuery: () => state, useQualityDataQuery: () => quality }));
vi.mock("../../hooks/useRequirementMarks", () => ({ useRequirementMarks: () => ({ marks: [] }) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ token: "t" }) }));
const board = vi.hoisted(() => ({ data: undefined as unknown, isLoading: false, isError: false }));
vi.mock("../../hooks/useGroupQueries", () => ({ useTaskBoardQuery: () => board }));

const data = {
  sourceType: "COMBINED", analyzedAt: "2026-11-09T02:00:00Z", rulesOutdated: false, equalSharePct: 50, history: [], weekHistory: [],
  members: [{ userId: 1, name: "Ana" }, { userId: 2, name: "Ben" }],
  activity: { "1": { github: [{ d: "2026-11-02", n: 3 }] }, "2": { docs: [{ d: "2026-11-03", n: 2 }] } },
};
const members = [
  { studentName: "Ana", commitImpactBreakdown: { structural: 2, functional: 5, cosmetic: 1, trivial: 0 } },
  { studentName: "Ben", github: { commitImpactBreakdown: { structural: 0, functional: 3, cosmetic: 0, trivial: 4 } } },
  { studentName: "Cai" },
] as never;
const props = { chartId: null, onEnlarge: () => {}, onBack: () => {}, members, sourceType: "COMBINED" as const, open: true, onClose: () => {}, projectId: 4, analyzedAt: new Date(Date.now() - 2 * 3600_000).toISOString() };

describe("InstructorChartsPanel", () => {
  it("commit type mix: one bar per member with commit classes (Combined members read their GitHub part)", async () => {
    state.data = data; state.isError = false; board.data = { members: [], tasks: [] };
    render(<InstructorChartsPanel {...props} outdated={false} />);
    expect(screen.getByRole("img", { name: "Ana: Structural 2 · Functional 5 · Cosmetic 1 · Trivial 0" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Ben: Structural 0 · Functional 3 · Cosmetic 0 · Trivial 4" })).toBeTruthy();
    expect(screen.queryByRole("img", { name: /^Cai:/ })).toBeNull();
  });

  // INT-043: Tasks per member shows task counts by status for each member
  it("tasks per member: counts by status with an unassigned row, in its own group", async () => {
    state.data = data; state.isError = false;
    board.data = {
      members: [{ userId: 1, name: "Ana" }, { userId: 2, name: "Ben" }],
      tasks: [
        { status: "DONE", assignedToUserId: 1 }, { status: "TODO", assignedToUserId: 1 }, { status: "IN_PROGRESS", assignedToUserId: 2 }, { status: "TODO", assignedToUserId: null },
      ],
    };
    render(<InstructorChartsPanel {...props} outdated={false} />);
    expect(screen.getByRole("img", { name: "Ana: To do 1 · In progress 0 · In review 0 · Done 1" })).toBeTruthy();
    expect(screen.getByRole("img", { name: /Unassigned: To do 1/ })).toBeTruthy();
  });

  it("shows 6 cards in one grid, Quality signals filling the sixth slot, and no jump menu", () => {
    state.data = data; state.isError = false; board.data = { members: [], tasks: [] };
    render(<InstructorChartsPanel {...props} outdated={false} />);
    const grid = screen.getByTestId("chart-grid");
    expect(within(grid).getAllByRole("region").map((r) => r.getAttribute("aria-label"))).toEqual([
      "Share over time", "Commit type mix", "Brief check coverage", "Activity calendar", "Tasks per member", "Quality signals",
    ]);
    expect(screen.queryByRole("navigation", { name: "Chart groups" })).toBeNull();
    expect(within(grid).queryByText(/Last analyzed/)).toBeNull();
  });

  it("an editor-only group has no commit type mix card", () => {
    state.data = data; state.isError = false; board.data = { members: [], tasks: [] };
    render(<InstructorChartsPanel {...props} sourceType="EDITOR" outdated={false} />);
    expect(within(screen.getByTestId("chart-grid")).queryByRole("region", { name: "Commit type mix" })).toBeNull();
  });

  it("share over time: ends on the current report's numbers", () => {
    // The server builds both lists from the same runs, so a run is in `history` and in `weekHistory`.
    const first = { at: "2026-11-02T00:00:00Z", day: "2026-11-02", shares: { "1": 60, "2": 40 } };
    const last = { at: "2026-11-09T02:00:00Z", day: "2026-11-09", shares: { "1": 55, "2": 45 } };
    state.data = { ...data, history: [first, last], weekHistory: [first, last] };
    state.isError = false;
    render(<InstructorChartsPanel {...props} outdated={false} />);
    expect(within(screen.getByRole("region", { name: "Share over time" })).getByText("Ana").closest("li")?.textContent).toContain("55.0%");
  });

  it("share over time with one day of history: the current-share view shows the same last numbers", () => {
    const only = { at: "2026-11-09T02:00:00Z", day: "2026-11-09", shares: { "1": 55, "2": 45 } };
    state.data = { ...data, history: [only], weekHistory: [only] };
    state.isError = false;
    render(<InstructorChartsPanel {...props} outdated={false} />);
    const region = within(screen.getByRole("region", { name: "Share over time" }));
    expect(region.getByText("Ana").closest("li")?.textContent).toContain("55.0%");
    expect(region.getByText("Ben").closest("li")?.textContent).toContain("45.0%");
  });

  it("shows the activity calendar for the whole group, with last analyzed and the outdated note", () => {
    state.data = data; state.isError = false;
    render(<InstructorChartsPanel {...props} outdated />);
    expect(screen.getByRole("dialog", { name: "Group charts" })).toBeTruthy();
        expect(screen.getByText(/^2 active days in the last \d+ weeks$/)).toBeTruthy();
    expect(screen.getAllByText(/Last analyzed 2 hours ago/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/outdated/i).length).toBeGreaterThan(0);
  });
  it("says it could not load when the request fails", () => {
    state.data = undefined; state.isError = true;
    render(<InstructorChartsPanel {...props} outdated={false} />);
    expect(screen.getAllByTestId("chart-empty").map((e) => e.textContent).join(" ")).toMatch(/Could not load the charts/);
  });
});
