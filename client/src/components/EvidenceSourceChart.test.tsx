// Test cases: LDR-05 (new), RPT-12 (new), RPT-21 (new) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import type { EvidenceReportDto } from "@shared/evidenceReport";
import { EvidenceSourceChart } from "./EvidenceSourceChart";
import { EvidenceSheet } from "./EvidenceSheet";
import { planEvidenceChart } from "../lib/evidenceChart";
import { fitsOnePage, pageLabel } from "../lib/evidenceLayout";

const members: EvidenceReportDto["members"] = [
  { name: "Ana Cruz", githubPct: 50, docsPct: 20, combinedPct: 35, flags: [] },
  { name: "Ben Reyes", githubPct: 30, docsPct: 60, combinedPct: 45, flags: [] },
];
const base = { sourceType: "COMBINED" as const, weights: { githubPct: 50, docsPct: 50 }, members };

describe("planEvidenceChart", () => {
  it("splits each combined share into its GitHub and Documents parts that add up to the table number", () => {
    const plan = planEvidenceChart(base);
    if (plan.kind !== "chart") throw new Error("expected a chart");
    expect(plan.rows[0]).toMatchObject({ githubPoints: 25, docsPoints: 10, total: 35 });
    expect(plan.rows[1]).toMatchObject({ githubPoints: 15, docsPoints: 30, total: 45 });
  });

  it("draws nothing for a single source and says why", () => {
    expect(planEvidenceChart({ ...base, sourceType: "GITHUB", weights: null })).toEqual({ kind: "note", text: "GitHub only: no comparison." });
    expect(planEvidenceChart({ ...base, sourceType: "EDITOR", weights: null })).toEqual({ kind: "note", text: "Documents only: no comparison." });
    expect(planEvidenceChart({ ...base, weights: { githubPct: 100, docsPct: 0 } }).kind).toBe("note");
  });
});

describe("EvidenceSourceChart", () => {
  it("writes the numbers beside each bar (not colour only) and labels every bar", () => {
    render(<EvidenceSourceChart dto={base} compact={false} />);
    expect(screen.getByText("25.0% from GitHub + 10.0% from Documents = 35.0%")).toBeTruthy();
    expect(screen.getByRole("img", { name: "15.0% from GitHub + 30.0% from Documents = 45.0%" })).toBeTruthy();
  });

  it("shows the one-line note instead of a chart for a GitHub-only report", () => {
    render(<EvidenceSourceChart dto={{ ...base, sourceType: "GITHUB", weights: null }} compact={false} />);
    expect(screen.getByTestId("evidence-chart-note").textContent).toBe("GitHub only: no comparison.");
    expect(screen.queryAllByRole("img")).toHaveLength(0);
  });

  it("never adds Gini, health or AI wording to the printed sheet", () => {
    const dto: EvidenceReportDto = {
      collegeName: "", groupName: "G", className: "C", projectTitle: "P", repoUrl: null,
      analyzedAt: "2026-11-10T02:00:00.000Z", generatedAt: "2026-11-12T07:05:00.000Z",
      memberCount: 2, equalSharePct: 50, leaderName: "Ana Cruz", reportId: "FT-7K2P-9X", ...base,
    };
    const { container } = render(<EvidenceSheet dto={dto} />);
    expect(container.textContent ?? "").not.toMatch(/gini|team health|moderate risk|high risk/i);
    expect(screen.getByTestId("evidence-source-chart")).toBeTruthy();
  });
});

describe("one-page rule with the chart", () => {
  it("fits fewer members on a Combined sheet", () => {
    expect(fitsOnePage(12)).toBe(true);
    expect(fitsOnePage(12, true)).toBe(false);
    expect(pageLabel(12, undefined, true)).toBe("Page 1");
  });
});
