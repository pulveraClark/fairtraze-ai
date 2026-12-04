// Test cases: DOC-09 (new), DOC-10 (new), INT-014 (new), INT-015 (new) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import {
  adjustDocsInserts, applyInsertRule, applyDocsDayCap, insertCountFraction, isRepeatedInsert, normalizeText,
  DOCS_INSERT_FULL_CHARS, DOCS_INSERT_OVER_FACTOR, DOCS_DAY_CAP_CHARS, DOCS_OVER_CAP_FACTOR, DOCS_REPEAT_MIN_CHARS, type DocInsert,
} from "./docsRules";

const ins = (text: string, day = "2026-11-10", iso = "2026-11-10T02:00:00Z", block: DocInsert["block"] = "sentence"): DocInsert => ({ day, iso, block, text });
const uniq = (n: number, tag: string) => Array.from({ length: Math.ceil(n / 10) }, (_, i) => `${tag}${i}`.padEnd(10, "x")).join("").slice(0, n);
const shipped = { insertFullChars: DOCS_INSERT_FULL_CHARS, insertFactor: DOCS_INSERT_OVER_FACTOR };

describe("rules v5 Docs constants", () => {
  it("are the locked values", () => {
    expect(DOCS_INSERT_FULL_CHARS).toBe(1500);
    expect(DOCS_INSERT_OVER_FACTOR).toBe(0.25);
    expect(DOCS_DAY_CAP_CHARS).toBe(6000);
    expect(DOCS_OVER_CAP_FACTOR).toBe(0.25);
    expect(DOCS_REPEAT_MIN_CHARS).toBe(20);
  });
});

// DOC-09: repeated text counts once
describe("repeated text (per insert)", () => {
  const para = "The team agreed on the plan for the milestone.";
  it("counts once per member, ignoring case and spacing", () => {
    const seen = new Set<string>();
    expect(isRepeatedInsert(para, seen)).toBe(false);
    expect(isRepeatedInsert("  " + para.toUpperCase() + "  ", seen)).toBe(true);
    expect(isRepeatedInsert(para.replace(/ /g, "   "), seen)).toBe(true);
  });
  it("text under 20 characters is never repeated", () => {
    const seen = new Set<string>();
    expect(isRepeatedInsert("Yes, agreed.", seen)).toBe(false);
    expect(isRepeatedInsert("Yes, agreed.", seen)).toBe(false);
  });
  it("S5: the same paragraph pasted 40 times counts once", () => {
    const a = adjustDocsInserts(Array.from({ length: 40 }, () => ins(para)), shipped);
    expect(a.weightedChars).toBe(para.length);
    expect(a.repeatedChars).toBe(para.length * 39);
  });
  it("normalises like the study", () => {
    expect(normalizeText("  Hello   WORLD \n")).toBe("hello world");
  });
});

// DOC-10: one very large paste counts in part beyond 1,500 characters
describe("insert rule (1,500 in full, the rest at 0.25)", () => {
  it("an insert at or under 1,500 counts in full", () => {
    expect(applyInsertRule(1500)).toBe(1500);
    expect(insertCountFraction(900)).toBe(1);
  });
  it("beyond 1,500 the rest counts at 0.25", () => {
    expect(applyInsertRule(20000)).toBe(1500 + 18500 * 0.25);
    expect(insertCountFraction(3000)).toBeCloseTo((1500 + 1500 * 0.25) / 3000);
  });
  it("uses only the size, not the text", () => {
    const a = adjustDocsInserts([ins(uniq(5000, "a"))], { ...shipped, dayCap: false });
    const b = adjustDocsInserts([ins(uniq(5000, "b"))], { ...shipped, dayCap: false });
    expect(a.weightedChars).toBe(b.weightedChars);
    expect(a.weightedChars).toBe(1500 + 3500 * 0.25);
  });
});

describe("day cap (6,000 in full, the rest at 0.25)", () => {
  it("applyDocsDayCap", () => {
    expect(applyDocsDayCap(6000)).toBe(6000);
    expect(applyDocsDayCap(10000)).toBe(6000 + 4000 * 0.25);
  });
  it("S9: 6,000 honest characters in bursts of 250 are not reduced at all", () => {
    const bursts = Array.from({ length: 24 }, (_, i) => ins(uniq(250, `h${i}_`)));
    expect(adjustDocsInserts(bursts, shipped).weightedChars).toBe(6000);
  });
  it("S6: one 20,000-character insert = insert rule, then day cap", () => {
    const one = adjustDocsInserts([ins(uniq(20000, "z"))], shipped);
    const afterInsert = 1500 + 18500 * 0.25;
    expect(one.weightedChars).toBe(6000 + (afterInsert - 6000) * 0.25);
  });
  it("S6b: the same text in 50 pieces of 400 is held by the day cap alone", () => {
    const pieces = Array.from({ length: 50 }, (_, i) => ins(uniq(400, `p${i}_`)));
    expect(adjustDocsInserts(pieces, shipped).weightedChars).toBe(6000 + 14000 * 0.25);
  });
  it("different days are capped separately", () => {
    const two = [ins(uniq(5000, "a"), "2026-11-10"), ins(uniq(5000, "b"), "2026-11-11", "2026-11-11T02:00:00Z")];
    expect(adjustDocsInserts(two, { dayCap: true }).weightedChars).toBe(10000);
  });
});
