// Test cases: INT-043 (new), LDR-01 (new), LDR-07 (new), PRV-02 (new) (FairTraze test case sheet)
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import LeaderChartsPanel from "./LeaderCharts";
import { countTasksByStatus } from "../../lib/chartData";

const state = vi.hoisted(() => ({ data: undefined as unknown, isLoading: false, isError: false }));
vi.mock("../../hooks/useGroupQueries", () => ({ useGroupTasksQuery: () => state }));
vi.mock("../../hooks/useChartData", () => ({ useChartDataQuery: () => ({ data: undefined, isError: false }) }));

const tasks = [
  { status: "TODO" }, { status: "TODO" }, { status: "IN_PROGRESS" }, { status: "DONE" },
];

describe("countTasksByStatus", () => {
  it("counts every status in board order, keeping zeros", () => {
    expect(countTasksByStatus(tasks as never).map((c) => [c.label, c.count])).toEqual([
      ["To do", 2], ["In progress", 1], ["In review", 0], ["Done", 1],
    ]);
  });
});

describe("LeaderChartsPanel: task progress", () => {
  const props = { chartId: null, onEnlarge: () => {}, onBack: () => {}, open: true, onClose: () => {}, projectId: 7, analyzedAt: new Date(Date.now() - 3600_000).toISOString() };

  // INT-043: Task progress shows the count for each status
  it("shows each status with its count and percent, last analyzed and no outdated note when current", () => {
    state.data = tasks; state.isLoading = false; state.isError = false;
    render(<LeaderChartsPanel {...props} outdated={false} />);
    expect(screen.getByRole("dialog", { name: "Team charts" })).toBeTruthy();
    expect(screen.getByText("To do").closest("li")?.textContent).toContain("2 (50%)");
    expect(screen.getByText("Done").closest("li")?.textContent).toContain("1 (25%)");
    expect(screen.getAllByText(/Last analyzed 1 hour ago/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/outdated/i)).toBeNull();
  });

  it("shows exactly 3 cards in one grid, each with an Enlarge button once it has data", () => {
    state.data = tasks; state.isLoading = false; state.isError = false;
    render(<LeaderChartsPanel {...props} outdated={false} />);
    const grid = screen.getByTestId("chart-grid");
    expect(within(grid).getAllByRole("region").map((r) => r.getAttribute("aria-label"))).toEqual(["Team share over time", "Active days", "Task progress"]);
    expect(within(grid).getByRole("button", { name: "Enlarge Task progress" })).toBeTruthy();
    // The cards that wait for data show a quiet placeholder instead.
    expect(within(grid).getAllByTestId("chart-skeleton")).toHaveLength(2);
    // One header for the panel: the cards repeat no "last analyzed" line.
    expect(within(grid).queryByText(/Last analyzed/)).toBeNull();
  });

  it("shows the outdated note and an empty state with no tasks", () => {
    state.data = []; state.isLoading = false; state.isError = false;
    render(<LeaderChartsPanel {...props} outdated />);
    expect(screen.getAllByText(/outdated/i).length).toBeGreaterThan(0);
    expect(screen.getAllByTestId("chart-empty").map((e) => e.textContent)).toContain("Fills in after the first task is added.");
  });

  // PRV-02: Team charts show no Gini, health or AI wording
  it("never shows Gini, health or AI wording", () => {
    state.data = tasks;
    const { baseElement } = render(<LeaderChartsPanel {...props} outdated={false} />);
    expect(baseElement.textContent ?? "").not.toMatch(/gini|team health|moderate risk|high risk|worth a look/i);
  });
});
