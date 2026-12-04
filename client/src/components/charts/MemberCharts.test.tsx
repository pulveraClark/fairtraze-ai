// Test cases: PRV-01 (new), PRV-16 (new), STU-08 (new), STU-19 (new) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import type { MemberChartDataDto } from "@shared/chartData";
import { OwnWorkCard, ownWorkParts, COMMIT_MIX_NOTE } from "./MemberCharts";

const base: MemberChartDataDto = {
  sourceType: "COMBINED", analyzedAt: "2026-11-09T02:00:00Z", rulesOutdated: false, equalSharePct: 50, history: [], weekHistory: [],
  split: { githubPct: 14, docsPct: 23.1, combinedPct: 18.1, weightGithubPct: 55, weightDocsPct: 45 },
  commitMix: { structural: 2, functional: 7, cosmetic: 1, trivial: 3 },
};
const props = { title: "My kind of work", help: "Recorded activity, not quality." };

describe("OwnWorkCard", () => {
  it("writes the split with the evidence-report wording and the parts add up to the combined share", () => {
    const { split, splitText } = ownWorkParts(base);
    expect(splitText).toBe("7.7% from GitHub + 10.4% from Documents = 18.1%");
    expect(Math.round(((split?.github ?? 0) + (split?.docs ?? 0)) * 10)).toBe(181);
    render(<OwnWorkCard data={base} {...props} />);
    expect(screen.getAllByText("7.7% from GitHub + 10.4% from Documents = 18.1%").length).toBeGreaterThan(0);
    expect(screen.getByText(COMMIT_MIX_NOTE)).toBeTruthy();
    expect(screen.getByRole("group", { name: /Your commits by type: structural 2, functional 7, cosmetic 1, trivial 3/ })).toBeTruthy();
  });

  it("shows the other piece and a note when one piece is missing", () => {
    render(<OwnWorkCard data={{ ...base, commitMix: null }} {...props} />);
    expect(screen.getByText("No commit types recorded yet.")).toBeTruthy();
    expect(screen.getAllByText(/from GitHub \+/).length).toBeGreaterThan(0);
  });

  it("hides the commit section for a Docs-only group and the split for a GitHub-only group", () => {
    const { rerender } = render(<OwnWorkCard data={{ ...base, sourceType: "EDITOR", commitMix: null, split: null }} {...props} />);
    expect(screen.getByTestId("chart-empty").textContent).toBe("Fills in after your first recorded work.");
    rerender(<OwnWorkCard data={{ ...base, sourceType: "GITHUB", split: null }} {...props} />);
    expect(screen.queryByText("Where your share came from")).toBeNull();
    expect(screen.getByText("Your commits by type")).toBeTruthy();
  });

  // PRV-16: My charts show no Gini, health or other member
  it("never mentions Gini, health or teammates", () => {
    const { container } = render(<OwnWorkCard data={base} {...props} />);
    expect(container.textContent ?? "").not.toMatch(/gini|team health|moderate risk|high risk|healthy|teammate/i);
  });
});
