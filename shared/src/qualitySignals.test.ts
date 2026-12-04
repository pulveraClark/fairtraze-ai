// Test cases: RPT-16 (new) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import { kindOfWork, testLineSharePct, KIND_LABELS } from "./qualitySignals";

describe("kindOfWork", () => {
  it("needs at least 5 sampled commits", () => {
    expect(kindOfWork(null)).toBe("not-enough");
    expect(kindOfWork({ structural: 2, functional: 2, cosmetic: 0, trivial: 0 })).toBe("not-enough");
    expect(kindOfWork({ structural: 0, functional: 5, cosmetic: 0, trivial: 0 })).toBe("substantial");
  });
  it("uses a 60% line", () => {
    expect(kindOfWork({ structural: 1, functional: 5, cosmetic: 2, trivial: 2 })).toBe("substantial"); // 6/10
    expect(kindOfWork({ structural: 1, functional: 4, cosmetic: 3, trivial: 2 })).toBe("mixed"); // 5/10, 5/10
    expect(kindOfWork({ structural: 0, functional: 4, cosmetic: 3, trivial: 3 })).toBe("small"); // 6/10
  });
  it("labels are neutral words", () => {
    expect(Object.values(KIND_LABELS).join(" ")).not.toMatch(/good|poor|bad|best|worst|feature/i);
  });
});

describe("testLineSharePct", () => {
  it("is the test share of all counted lines", () => {
    expect(testLineSharePct({ source: 80, test: 20 })).toBe(20);
    expect(testLineSharePct({ source: 10, test: 0, docs: 10 })).toBe(0);
  });
  it("is null with no lines or no data", () => {
    expect(testLineSharePct(null)).toBeNull();
    expect(testLineSharePct({})).toBeNull();
  });
});
