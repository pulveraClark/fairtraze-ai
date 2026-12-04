// Test cases: INT-042 (new) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import { buildChartData, buildMemberChartData } from "../src/lib/chartData.js";
import { SCORING_RULES_VERSION } from "@shared/scoringRules.js";

// `olderRulesHidden` is a plain yes/no: true only when a stored run was left out for its scoring rules version.
// Pure functions, no database.
const people = new Map([[1, { name: "Ana", githubUsername: "ana", deleted: false, colorIndex: 0 }]]);
const run = (iso: string, version: number | undefined) => ({
  generatedAt: new Date(iso),
  content: JSON.stringify({
    report: { members: [{ userId: 1, studentName: "Ana", githubUsername: "ana", contributionShare: 1, flags: ["overload"] }], memberCount: 1, gini: 0.31377, teamHealth: "Moderate Risk" },
    ...(version === undefined ? {} : { scoringRulesVersion: version }),
  }),
});

// INT-042: older-rules analyses are left out of Share over time and flagged with a note
describe("olderRulesHidden", () => {
  it("is true when an older-rules run was left out, and the run is not in the series", () => {
    const d = buildChartData([run("2026-11-01T02:00:00Z", SCORING_RULES_VERSION - 1), run("2026-11-09T02:00:00Z", SCORING_RULES_VERSION)], "GITHUB", people);
    expect(d.olderRulesHidden).toBe(true);
    expect(d.history).toHaveLength(1);
  });
  it("is true when only older runs exist (history empty)", () => {
    const d = buildChartData([run("2026-11-01T02:00:00Z", undefined)], "GITHUB", people);
    expect(d.olderRulesHidden).toBe(true);
    expect(d.history).toEqual([]);
  });
  it("is absent (not false) when nothing was left out", () => {
    const d = buildChartData([run("2026-11-09T02:00:00Z", SCORING_RULES_VERSION)], "GITHUB", people);
    expect(d).not.toHaveProperty("olderRulesHidden");
    expect(buildChartData([], "GITHUB", people)).not.toHaveProperty("olderRulesHidden");
  });
  it("reaches the member DTO as a yes/no only, with no Gini, band, flag or index anywhere", () => {
    const m = buildMemberChartData([run("2026-11-01T02:00:00Z", SCORING_RULES_VERSION - 1), run("2026-11-09T02:00:00Z", SCORING_RULES_VERSION)], "GITHUB", people, 1);
    expect(m.olderRulesHidden).toBe(true);
    expect(JSON.stringify(m)).not.toMatch(/gini|0\.3137|moderate|overload|band|index|health/i);
    const none = buildMemberChartData([run("2026-11-09T02:00:00Z", SCORING_RULES_VERSION)], "GITHUB", people, 1);
    expect(none).not.toHaveProperty("olderRulesHidden");
  });
});
