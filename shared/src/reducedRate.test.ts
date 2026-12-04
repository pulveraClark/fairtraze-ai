// Test cases: DOC-11 (new), RPT-18 (new), RPT-20 (new) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import {
  githubReducedRate, docsReducedRate, hasReducedRate, REDUCED_RATE_LINE,
  REDUCED_MIN_GITHUB_LINES, REDUCED_MIN_DOCS_CHARS,
} from "./reducedRate.js";

describe("githubReducedRate", () => {
  it("day-cap: a big day beyond the cap is a reduction", () => {
    const r = githubReducedRate({ before: 1000, commentCapLoss: 0, dayCapLoss: 300 });
    expect(r).toEqual({ githubWeightedLines: 300, reasons: ["day-cap"] });
  });
  // RPT-18: comment padding gives a GitHub reduced rate
  it("comment-cap: comment/import excess is a reduction", () => {
    const r = githubReducedRate({ before: 400, commentCapLoss: 120, dayCapLoss: 0 });
    expect(r).toEqual({ githubWeightedLines: 120, reasons: ["comment-cap"] });
  });
  it("lists both reasons when both matter, and drops a reason below 10% of the total reduction", () => {
    expect(githubReducedRate({ before: 1000, commentCapLoss: 100, dayCapLoss: 200 })?.reasons).toEqual(["comment-cap", "day-cap"]);
    expect(githubReducedRate({ before: 1000, commentCapLoss: 5, dayCapLoss: 200 })?.reasons).toEqual(["day-cap"]);
  });
  // RPT-20: normal GitHub work is not reduced
  it("is absent below 10% of what was produced, below the absolute floor, or with no work", () => {
    expect(githubReducedRate({ before: 5000, commentCapLoss: 0, dayCapLoss: 400 })).toBeUndefined(); // 8%
    expect(githubReducedRate({ before: 100, commentCapLoss: 0, dayCapLoss: REDUCED_MIN_GITHUB_LINES - 1 })).toBeUndefined();
    expect(githubReducedRate({ before: 0, commentCapLoss: 0, dayCapLoss: 0 })).toBeUndefined();
  });
  it("at exactly the thresholds it shows", () => {
    expect(githubReducedRate({ before: 500, commentCapLoss: 0, dayCapLoss: 50 })).toBeDefined();
  });
});

describe("docsReducedRate", () => {
  it("repeated-text", () => {
    const r = docsReducedRate({ weighted: 2000, repeated: 600, insertRule: 0, dayCap: 0 });
    expect(r).toEqual({ docsChars: 600, reasons: ["repeated-text"] });
  });
  it("large-insert", () => {
    const r = docsReducedRate({ weighted: 2000, repeated: 0, insertRule: 900, dayCap: 0 });
    expect(r).toEqual({ docsChars: 900, reasons: ["large-insert"] });
  });
  it("day-cap", () => {
    const r = docsReducedRate({ weighted: 7500, repeated: 0, insertRule: 0, dayCap: 4500 });
    expect(r).toEqual({ docsChars: 4500, reasons: ["day-cap"] });
  });
  it("all three reasons together", () => {
    const r = docsReducedRate({ weighted: 3000, repeated: 400, insertRule: 500, dayCap: 600 });
    expect(r?.reasons).toEqual(["repeated-text", "large-insert", "day-cap"]);
    expect(r?.docsChars).toBe(1500);
  });
  // DOC-11: normal Docs writing is not reduced
  it("is absent below 10% of what was produced or below the absolute floor", () => {
    expect(docsReducedRate({ weighted: 10000, repeated: 500, insertRule: 0, dayCap: 0 })).toBeUndefined(); // ~4.8%
    expect(docsReducedRate({ weighted: 100, repeated: REDUCED_MIN_DOCS_CHARS - 1, insertRule: 0, dayCap: 0 })).toBeUndefined();
    expect(docsReducedRate({ weighted: 0, repeated: 0, insertRule: 0, dayCap: 0 })).toBeUndefined();
  });
});

describe("hasReducedRate / the line", () => {
  const rr = { githubWeightedLines: 100, reasons: ["day-cap" as const] };
  it("finds the record on a plain member and on either side of a Combined member", () => {
    expect(hasReducedRate({ reducedRate: rr })).toBe(true);
    expect(hasReducedRate({ github: { reducedRate: rr }, document: {} })).toBe(true);
    expect(hasReducedRate({ github: null, document: { reducedRate: rr } })).toBe(true);
    expect(hasReducedRate({ github: {}, document: null })).toBe(false);
    expect(hasReducedRate({})).toBe(false);
    expect(hasReducedRate(null)).toBe(false);
  });
  it("the sentence is exact and has no numbers", () => {
    expect(REDUCED_RATE_LINE).toBe("Part of this work was counted at a reduced rate.");
    expect(REDUCED_RATE_LINE).not.toMatch(/\d/);
  });
});
