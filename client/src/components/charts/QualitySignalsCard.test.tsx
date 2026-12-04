// Test cases: RPT-16 (new) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QualitySignalsCard, qualityTable, docsLine, briefLine, NO_TESTS_LINE, QUALITY_BADGE, HIGH_TASKS_COLUMN } from "./QualitySignalsCard";
import { ChartCellProvider } from "./ChartMeta";
import type { QualityDataDto } from "@shared/chartData";

const base: QualityDataDto = {
  sourceType: "GITHUB", analyzedAt: "2026-11-09T02:00:00Z", noTestFiles: false, highTasksSetUp: true, docs: { total: 9, withText: 7, missing: ["Testing", "References"] },
  members: [
    { userId: 1, name: "Ana", testLineSharePct: 20, impactMix: { structural: 2, functional: 5, cosmetic: 1, trivial: 0 }, kind: "substantial", highTasks: { done: 3, total: 4 } },
    { userId: 2, name: "Ben", testLineSharePct: null, impactMix: null, kind: "not-enough", highTasks: { done: 0, total: 0 } },
  ],
};

const small = (d: QualityDataDto, extra: Partial<React.ComponentProps<typeof QualitySignalsCard>> = {}) =>
  render(<QualitySignalsCard data={d} isLoading={false} isError={false} {...extra} />);
const enlarged = (d: QualityDataDto) =>
  render(
    <ChartCellProvider value={{ id: "quality", index: 0, enlarged: true, onEnlarge: null }}>
      <QualitySignalsCard data={d} isLoading={false} isError={false} />
    </ChartCellProvider>,
  );

describe("QualitySignalsCard (small card)", () => {
  it("shows the badge and one stacked bar per member with enough data, percentages written on it", () => {
    small(base);
    expect(screen.getByText(QUALITY_BADGE)).toBeTruthy();
    const bar = screen.getByRole("img", { name: /Ana: 88 percent substantial changes, 12 percent small edits/ });
    expect(bar.textContent).toContain("88%");
    expect(bar.textContent).toContain("12%");
    expect(screen.getByText("Substantial changes")).toBeTruthy();
    expect(screen.getByText("Small edits")).toBeTruthy();
  });

  it("lists members without enough data in one line, not as a bar", () => {
    small(base);
    expect(screen.getByTestId("quality-kind-missing").textContent).toBe("Not enough data yet: Ben.");
    expect(screen.queryByRole("img", { name: /^Ben:/ })).toBeNull();
  });

  it("shows ONE message when every member has not enough data", () => {
    small({ ...base, members: base.members.map((m) => ({ ...m, impactMix: null, kind: "not-enough" as const })) });
    expect(screen.getByTestId("quality-kind-empty")).toBeTruthy();
    expect(screen.queryByTestId("quality-kind-missing")).toBeNull();
  });

  it("docs: progress bar plus counts; none for GitHub-only; the card is not empty when only docs show", () => {
    small({ ...base, sourceType: "COMBINED" });
    expect(screen.getByRole("img", { name: "7 of 9 sections have text" })).toBeTruthy();
    expect(screen.getByTestId("quality-docs").textContent).toBe("7 of 9 sections have text. Missing: Testing, References.");
    expect(docsLine({ ...base, sourceType: "GITHUB" })).toBeNull();
    expect(docsLine({ ...base, sourceType: "COMBINED", docs: null })).toBe("No document sections yet.");
    expect(docsLine({ ...base, sourceType: "COMBINED", docs: { total: 3, withText: 3, missing: [] } })).toBe("All 3 sections have text.");
    expect(docsLine({ ...base, sourceType: "COMBINED", docs: { total: 9, withText: 1, missing: ["a", "b", "c", "d", "e", "f", "g", "h"] } })).toMatch(/a, b, c, d, e and 3 more\.$/);
  });

  it("brief check: progress bar and counts from the existing check; nothing without one", () => {
    expect(briefLine(undefined)).toBeNull();
    expect(briefLine({ requirements: [] } as never)).toBeNull();
    const check = { requirements: [
      { text: "a", status: "FOUND", evidence: [] },
      { text: "b", status: "NOT_FOUND", evidence: [] },
    ] } as never;
    expect(briefLine(check)).toBe('1 of 2 requirements covered. See "Brief check coverage".');
    small(base, { briefCheck: check });
    expect(screen.getByRole("img", { name: "1 of 2 requirements covered" })).toBeTruthy();
    expect(screen.getByTestId("quality-brief").textContent).toMatch(/Brief check coverage/);
  });

  it("does not show the enlarged extras or the table on the small card", () => {
    small(base);
    expect(screen.queryByText("Test lines")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("empty states: loading, error, nothing at all; docs-only still shows", () => {
    const { rerender } = render(<QualitySignalsCard isLoading isError={false} />);
    expect(screen.getByTestId("chart-skeleton")).toBeTruthy();
    rerender(<QualitySignalsCard isLoading={false} isError />);
    expect(screen.getByTestId("chart-empty").textContent).toMatch(/Could not load/);
    rerender(<QualitySignalsCard data={{ ...base, sourceType: "GITHUB", members: [] }} isLoading={false} isError={false} />);
    expect(screen.getByTestId("chart-empty").textContent).toBe("Fills in after the first analysis.");
    rerender(<QualitySignalsCard data={{ ...base, sourceType: "EDITOR", members: [] }} isLoading={false} isError={false} />);
    expect(screen.getByRole("img", { name: "7 of 9 sections have text" })).toBeTruthy();
  });
});

describe("QualitySignalsCard (enlarged)", () => {
  it("adds test-line bars, high-priority task bars and the kind-of-work label", () => {
    enlarged(base);
    expect(screen.getByText("Mostly substantial changes", { selector: "span" })).toBeTruthy();
    expect(screen.getByRole("img", { name: /Ana: 20 percent of counted lines/ })).toBeTruthy();
    expect(screen.getByText(/Many projects do not need tests/)).toBeTruthy();
    expect(screen.getByRole("img", { name: "Ana: 3 of 4 high-priority tasks done" })).toBeTruthy();
    expect(screen.getAllByText("None assigned").length).toBeGreaterThan(0);
    expect(screen.getByText("High-priority tasks done (marked by the team)", { selector: "h4" })).toBeTruthy();
  });

  it("no test files: the single line, no test bars; no task priorities: one line", () => {
    enlarged({ ...base, noTestFiles: true, highTasksSetUp: false });
    expect(screen.getAllByText(NO_TESTS_LINE).length).toBe(1);
    expect(screen.queryByRole("img", { name: /percent of counted lines/ })).toBeNull();
    expect(screen.getByText("High-priority tasks: not set up")).toBeTruthy();
  });

  it("keeps a table with every number as the accessible fallback", () => {
    enlarged(base);
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Tests" })).toBeTruthy();
    const t = within(screen.getByRole("table"));
    expect(t.getByText("20% of lines")).toBeTruthy();
    expect(t.getByText("3 of 4")).toBeTruthy();
    expect(t.getByText("Not enough data yet")).toBeTruthy();
  });

  it("the detailed table adds the four commit-type counts", () => {
    expect(qualityTable(base, true).columns).toEqual(["Member", "Tests", "Kind of work", HIGH_TASKS_COLUMN, "Structural", "Functional", "Cosmetic", "Trivial"]);
    expect(qualityTable(base, false).columns).toEqual(["Member", "Tests", "Kind of work", HIGH_TASKS_COLUMN]);
  });
});
