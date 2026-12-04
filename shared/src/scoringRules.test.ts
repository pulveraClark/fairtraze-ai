// Test cases: RPT-10 (existing) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import { SCORING_RULES_VERSION, isRulesOutdated } from "./scoringRules";

describe("isRulesOutdated", () => {
  it("is outdated when the stored report has no version (scored before version 2)", () => {
    expect(isRulesOutdated({})).toBe(true);
  });
  it("is outdated for any older version and current for the current one", () => {
    expect(isRulesOutdated({ scoringRulesVersion: 1 })).toBe(true);
    expect(isRulesOutdated({ scoringRulesVersion: SCORING_RULES_VERSION })).toBe(false);
  });
  // RPT-10: version 5 (Dec 1) and version 4 (before Dec 1) read as outdated now that version 6 is current.
  it("the previous two versions are outdated and the current version is not", () => {
    expect(isRulesOutdated({ scoringRulesVersion: SCORING_RULES_VERSION - 1 })).toBe(true);
    expect(isRulesOutdated({ scoringRulesVersion: SCORING_RULES_VERSION - 2 })).toBe(true);
    expect(isRulesOutdated({ scoringRulesVersion: SCORING_RULES_VERSION })).toBe(false);
  });
  it("is not outdated when there is no stored report at all", () => {
    expect(isRulesOutdated(null)).toBe(false);
  });
});
