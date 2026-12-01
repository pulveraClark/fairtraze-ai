import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { QualitySignalsCard, qualityTable, NO_TESTS_LINE, QUALITY_BADGE, HIGH_TASKS_COLUMN } from "./QualitySignalsCard";
import type { QualityDataDto } from "@shared/chartData";

const base: QualityDataDto = {
  sourceType: "GITHUB", analyzedAt: "2026-11-09T02:00:00Z", noTestFiles: false, highTasksSetUp: true,
  members: [
    { userId: 1, name: "Ana", testLineSharePct: 20, impactMix: { structural: 2, functional: 5, cosmetic: 1, trivial: 0 }, kind: "substantial", highTasks: { done: 3, total: 4 } },
    { userId: 2, name: "Ben", testLineSharePct: null, impactMix: null, kind: "not-enough", highTasks: { done: 0, total: 0 } },
  ],
};

describe("QualitySignalsCard", () => {
  it("shows the badge, neutral labels and a Tests column", () => {
    render(<QualitySignalsCard data={base} isLoading={false} isError={false} />);
    expect(screen.getByText(QUALITY_BADGE)).toBeTruthy();
    expect(screen.getByText("Mostly substantial changes")).toBeTruthy();
    expect(screen.getByText("Not enough data yet")).toBeTruthy();
    expect(screen.getByText("20% of lines")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Tests" })).toBeTruthy();
  });

  it("high-priority tasks: 'n of m', 'None assigned', and 'Not set up' when the team marked none", () => {
    const { rerender } = render(<QualitySignalsCard data={base} isLoading={false} isError={false} />);
    expect(screen.getByText("3 of 4")).toBeTruthy();
    expect(screen.getByText("None assigned")).toBeTruthy();
    rerender(<QualitySignalsCard data={{ ...base, highTasksSetUp: false }} isLoading={false} isError={false} />);
    expect(screen.getAllByText("Not set up").length).toBe(2);
  });

  it("with no test lines anywhere: one line, no Tests column, no 'No tests' per member", () => {
    render(<QualitySignalsCard data={{ ...base, noTestFiles: true }} isLoading={false} isError={false} />);
    expect(screen.getByText(NO_TESTS_LINE)).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "Tests" })).toBeNull();
    expect(screen.queryByText(/No tests/)).toBeNull();
  });

  it("empty states: loading, error, documents-only, no members", () => {
    const { rerender } = render(<QualitySignalsCard isLoading isError={false} />);
    expect(screen.getByTestId("chart-skeleton")).toBeTruthy();
    rerender(<QualitySignalsCard isLoading={false} isError />);
    expect(screen.getByTestId("chart-empty").textContent).toMatch(/Could not load/);
    rerender(<QualitySignalsCard data={{ ...base, sourceType: "EDITOR", members: [] }} isLoading={false} isError={false} />);
    expect(screen.getByTestId("chart-empty").textContent).toMatch(/documents only/);
    rerender(<QualitySignalsCard data={{ ...base, members: [] }} isLoading={false} isError={false} />);
    expect(screen.getByTestId("chart-empty").textContent).toBe("Not enough data yet.");
  });

  it("the detailed table adds the four commit-type counts", () => {
    expect(qualityTable(base, true).columns).toEqual(["Member", "Tests", "Kind of work", HIGH_TASKS_COLUMN, "Structural", "Functional", "Cosmetic", "Trivial"]);
    expect(qualityTable(base, false).columns).toEqual(["Member", "Tests", "Kind of work", HIGH_TASKS_COLUMN]);
  });
});
