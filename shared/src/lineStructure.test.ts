// Test cases: INT-013 (new), INT-015 (new), RPT-18 (new), RPT-19 (new) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import {
  classifyStructure, capWithDiminishingReturns, capDayOnly, applyCommentImportCap, structureFileValue,
  LINE_STRUCTURE_WEIGHTS, COMMENT_IMPORT_SHARE_CAP, GITHUB_DAY_CAP_LINES, GITHUB_OVER_CAP_FACTOR,
} from "./lineStructure";
import { SCORING_RULES_VERSION } from "./scoringRules";

describe("rules v5 constants", () => {
  it("are the locked values", () => {
    expect(SCORING_RULES_VERSION).toBe(6); // v6 changed which files are read, not these values
    expect(LINE_STRUCTURE_WEIGHTS).toEqual({ definition: 2.0, control: 1.5, literalAssign: 0.8, importOrComment: 0.3, other: 1.0, empty: 0 });
    expect(COMMENT_IMPORT_SHARE_CAP).toBe(0.3);
    expect(GITHUB_DAY_CAP_LINES).toBe(600);
    expect(GITHUB_OVER_CAP_FACTOR).toBe(0.1);
  });
});

describe("classifyStructure", () => {
  const kinds = (file: string, lines: string[]) => classifyStructure(file, lines).kinds;
  it("recognises each category", () => {
    expect(kinds("a.ts", [
      "export function go(x: number): number {", "  if (x > 1) {", "    return x;", "  }", "  const name = \"abc\";",
      "  doWork(x);", "import { a } from \"./a\";", "// note", "", "-----",
    ])).toEqual(["definition", "control", "control", "empty", "literal", "other", "import", "comment", "empty", "empty"]);
  });
  it("weights follow the locked values", () => {
    expect(classifyStructure("a.ts", ["function f() {"]).weighted).toBe(2.0);
    expect(classifyStructure("a.ts", ["if (a) {"]).weighted).toBe(1.5);
    expect(classifyStructure("a.ts", ["const a = 5;"]).weighted).toBe(0.8);
    expect(classifyStructure("a.ts", ["// c", "import x from \"y\";"]).weighted).toBeCloseTo(0.6);
    expect(classifyStructure("a.ts", ["}", "", ");"]).weighted).toBe(0);
    expect(classifyStructure("a.ts", ["doWork(1);"]).weighted).toBe(1.0);
  });
  it("lines inside /* */ and Python docstrings count as comments", () => {
    expect(kinds("a.ts", ["/*", " * filler", "", " */", "doWork();"])).toEqual(["comment", "comment", "empty", "comment", "other"]);
    expect(kinds("a.py", ['"""', "Explains the thing", '"""', "x = 1"])).toEqual(["comment", "comment", "comment", "literal"]);
  });
  it("an unknown language falls to 'other' (1.0)", () => {
    expect(classifyStructure("notes.txt", ["some words"]).weighted).toBe(1.0);
  });
});

// RPT-19: the day cap counts a big day in part
describe("day cap (no per-commit cap)", () => {
  it("counts a day in full up to 600, the rest at 0.10", () => {
    expect(capWithDiminishingReturns(600, 600, 0.1)).toBe(600);
    expect(capDayOnly([{ day: "d", value: 1000 }])).toBeCloseTo(600 + 400 * 0.1);
  });
  it("sums a day's commits first, then caps once", () => {
    expect(capDayOnly([{ day: "d", value: 500 }, { day: "d", value: 500 }])).toBeCloseTo(600 + 400 * 0.1);
  });
  it("splitting one dump into commits on a day changes nothing", () => {
    const one = capDayOnly([{ day: "d", value: 4000 }]);
    const eight = capDayOnly(Array.from({ length: 8 }, () => ({ day: "d", value: 500 })));
    expect(eight).toBeCloseTo(one);
  });
  it("different days are capped separately", () => {
    expect(capDayOnly([{ day: "a", value: 500 }, { day: "b", value: 500 }])).toBe(1000);
  });
});

// RPT-18: comment padding over 30% of a commit counts less
describe("comment/import cap (per commit)", () => {
  it("comments at or under 30% count in full", () => {
    expect(applyCommentImportCap(100, 30)).toBe(100);
    expect(applyCommentImportCap(100, 0)).toBe(100);
  });
  it("the excess over 30% counts at 0.10", () => {
    // total 100, comments 50: allowed 30, excess 20 x 0.1 = 2 -> 50 code + 30 + 2
    expect(applyCommentImportCap(100, 50)).toBeCloseTo(82);
  });
});

describe("structureFileValue", () => {
  it("applies the file weight to both the value and the comment part", () => {
    const r = structureFileValue("README.md", ["Some words.", "More words."], 0.6);
    expect(r.raw).toBeCloseTo(2 * 1.0 * 0.6);
    expect(r.commentPart).toBe(0);
    const c = structureFileValue("a.ts", ["// a", "// b", "doWork();"], 1);
    expect(c.raw).toBeCloseTo(0.3 * 2 + 1);
    expect(c.commentPart).toBeCloseTo(0.6);
  });
  it("is zero for no added lines", () => {
    expect(structureFileValue("a.ts", [], 1)).toEqual({ raw: 0, commentPart: 0 });
  });
});
