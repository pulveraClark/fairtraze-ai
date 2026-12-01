import { describe, it, expect } from "vitest";
import { classifyStructure, capWithDiminishingReturns, capCommitsAndDays, capDayOnly, applyCommentImportCap } from "./lineWeights.js";
import { adjustDocsInserts, normalizeText, type DocInsert } from "./docsRules.js";
import { commitValue, scoreGithub } from "./engine.js";
import { buildScenarios, DEADLINE } from "./synthetic.js";
import { VARIANTS } from "./gridVariants.js";
import { COMMENT_IMPORT_SHARE_CAP } from "./constants.js";
import { COMMIT_CAP_LINES, OVER_CAP_FACTOR, DOCS_DAY_CAP_CHARS } from "./constants.js";

describe("cap math", () => {
  it("counts everything up to the cap", () => {
    expect(capWithDiminishingReturns(0)).toBe(0);
    expect(capWithDiminishingReturns(250)).toBe(250);
    expect(capWithDiminishingReturns(COMMIT_CAP_LINES)).toBe(COMMIT_CAP_LINES);
  });
  it("counts the part over the cap at the reduced factor", () => {
    expect(capWithDiminishingReturns(1000, 400, 0.25)).toBe(400 + 600 * 0.25);
    expect(capWithDiminishingReturns(1000, 400, 0.25)).toBe(550);
  });
  it("applies the per-commit cap, then the per-day cap on the day's sum", () => {
    // one commit of 1000 -> 550, then the day total 550 is capped again -> 400 + 150 * 0.25
    expect(capCommitsAndDays([{ day: "d1", value: 1000 }]).total).toBe(437.5);
    // two small commits on the same day: 300 + 300 = 600 -> capped by the day to 400 + 200 * 0.25
    expect(capCommitsAndDays([{ day: "d1", value: 300 }, { day: "d1", value: 300 }]).total).toBe(450);
    // the same commits on different days are not limited by each other
    expect(capCommitsAndDays([{ day: "d1", value: 300 }, { day: "d2", value: 300 }]).total).toBe(600);
  });
  it("alternative order caps only the day's raw total", () => {
    expect(capCommitsAndDays([{ day: "d1", value: 1000 }], true).total).toBe(550);
    expect(capCommitsAndDays([{ day: "d1", value: 500 }, { day: "d1", value: 500 }], true).total).toBe(550);
  });
  it("uses the documented default constants", () => {
    expect(COMMIT_CAP_LINES).toBe(400);
    expect(OVER_CAP_FACTOR).toBe(0.25);
  });
});

describe("line classification", () => {
  const kinds = (file: string, lines: string[]) => classifyStructure(file, lines).kinds;

  it("recognises each category", () => {
    expect(kinds("a.ts", [
      "export function go(x: number): number {", // definition
      "  if (x > 1) {",                           // control
      "    return x;",                            // control
      "  }",                                      // closing only
      "  const name = \"abc\";",                  // literal
      "  doWork(x);",                             // other
      "import { a } from \"./a\";",               // import
      "// note",                                  // comment
      "",                                         // empty
      "-----",                                    // no structure
    ])).toEqual(["definition", "control", "control", "empty", "literal", "other", "import", "comment", "empty", "empty"]);
  });
  it("weights follow the brief", () => {
    expect(classifyStructure("a.ts", ["function f() {"]).weighted).toBe(2.0);
    expect(classifyStructure("a.ts", ["if (a) {"]).weighted).toBe(1.5);
    expect(classifyStructure("a.ts", ["const a = 5;"]).weighted).toBe(0.8);
    expect(classifyStructure("a.ts", ["// c", "import x from \"y\";"]).weighted).toBeCloseTo(0.6);
    expect(classifyStructure("a.ts", ["}", "", ");"]).weighted).toBe(0);
    expect(classifyStructure("a.ts", ["doWork(1);"]).weighted).toBe(1.0);
  });
  it("block comment continuation lines are comments, not code (C style)", () => {
    const r = classifyStructure("a.ts", ["/*", " * filler one", " * filler two", "", " */", "doWork();"]);
    expect(r.kinds).toEqual(["comment", "comment", "comment", "empty", "comment", "other"]);
    expect(r.weighted).toBeCloseTo(0.3 * 4 + 1.0);
  });
  it("a one-line block comment does not start a block", () => {
    expect(kinds("a.ts", ["/* one line */", "doWork();"])).toEqual(["comment", "other"]);
  });
  it("python docstring lines are comments, not code", () => {
    const r = classifyStructure("a.py", ['"""', "Explains the thing", "more words", '"""', "x = 1"]);
    expect(r.kinds).toEqual(["comment", "comment", "comment", "comment", "literal"]);
  });
  it("a block comment ends at the closer (padding after it is not hidden)", () => {
    expect(kinds("a.ts", ["/*", " x", " */", "if (a) {"])).toEqual(["comment", "comment", "comment", "control"]);
  });
});

describe("baseline mirror (matches server/src/lib/github.ts order)", () => {
  it("a known commit gives the hand-computed weightedAdditions", () => {
    // 1 source file (weight 1.0): 10 code lines, 4 comment lines (//), 6 blank lines; not new; 20 additions, 0 deletions.
    // line value = 10*1 + 4*0.25 + 6*0 = 11 ; x file weight 1.0 = 11 ; classifyCommit: has source files,
    // 1 file, not tiny (20 lines), no deletions -> functional (x1.0) ; value 11.
    const lines = [
      ...Array.from({ length: 10 }, (_, i) => `const v${i} = compute(${i});`),
      ...Array.from({ length: 4 }, (_, i) => `// note ${i}`),
      ...Array.from({ length: 6 }, () => ""),
    ];
    const r = commitValue({ iso: "2026-11-03T02:00:00Z", files: [{ filename: "src/a.ts", status: "modified", lines }] }, "today");
    expect(r.impact).toBe("functional");
    expect(r.value).toBeCloseTo(11);
  });
  it("applies the file weight (a .md file counts 0.6) before the impact multiplier", () => {
    // 10 prose lines in README.md: 10 code lines x 0.6 = 6 ; no source files, 10 > 5 lines -> cosmetic x0.5 = 3
    const lines = Array.from({ length: 10 }, (_, i) => `Words about part ${i}.`);
    const r = commitValue({ iso: "2026-11-03T02:00:00Z", files: [{ filename: "README.md", status: "modified", lines }] }, "today");
    expect(r.impact).toBe("cosmetic");
    expect(r.value).toBeCloseTo(3);
  });
});

describe("docs rules", () => {
  const ins = (block: DocInsert["block"], text: string, day = "2026-11-03", iso = "2026-11-03T02:00:00Z"): DocInsert => ({ day, iso, block, text });
  const para = "The team agreed on the plan for the milestone.";

  it("normalises text before comparing", () => {
    expect(normalizeText("  Hello   WORLD \n")).toBe("hello world");
  });
  it("repeated text counts once", () => {
    const a = adjustDocsInserts([ins("sentence", para), ins("sentence", para), ins("sentence", "  " + para.toUpperCase() + " ")]);
    expect(a.weightedChars).toBe(para.length);
    expect(a.repeatedChars).toBe(para.length * 2);
  });
  it("short repeated text is not treated as a repeat", () => {
    const a = adjustDocsInserts([ins("sentence", "Yes, agreed."), ins("sentence", "Yes, agreed.")]);
    expect(a.repeatedChars).toBe(0);
  });
  it("block weights apply (list item 0.7, boilerplate 0.3)", () => {
    expect(adjustDocsInserts([ins("listItem", "x".repeat(100))]).weightedChars).toBeCloseTo(70);
    expect(adjustDocsInserts([ins("boilerplate", "y".repeat(100))]).weightedChars).toBeCloseTo(30);
  });
  it("a heading counts only when body text follows it, and is capped", () => {
    expect(adjustDocsInserts([ins("heading", "A heading on its own")]).weightedChars).toBe(0);
    const withBody = adjustDocsInserts([ins("heading", "H".repeat(200)), ins("sentence", para)]);
    expect(withBody.weightedChars).toBe(80 + para.length);
  });
  it("applies the per-day cap", () => {
    const big = ins("sentence", "z".repeat(5000));
    expect(adjustDocsInserts([big]).weightedChars).toBe(DOCS_DAY_CAP_CHARS + (5000 - DOCS_DAY_CAP_CHARS) * 0.25);
  });
  it("a write made only of repeated text is not a session", () => {
    const a = adjustDocsInserts([ins("sentence", para, "2026-11-03", "2026-11-03T02:00:00Z"), ins("sentence", para, "2026-11-04", "2026-11-04T02:00:00Z")]);
    expect(a.sessionDates).toEqual(["2026-11-03T02:00:00Z"]);
  });
});

describe("day cap only (variant grid)", () => {
  it("caps one commit once: 400 + 600 x factor", () => {
    expect(capDayOnly([{ day: "d1", value: 1000 }], 400, 0.25)).toBe(550);
    expect(capDayOnly([{ day: "d1", value: 1000 }], 300, 0.1)).toBe(370);
  });
  it("sums the day first, then caps", () => {
    expect(capDayOnly([{ day: "d1", value: 300 }, { day: "d1", value: 300 }], 400, 0.25)).toBe(450);
  });
  it("different days are capped separately", () => {
    expect(capDayOnly([{ day: "d1", value: 300 }, { day: "d2", value: 300 }], 400, 0.25)).toBe(600);
  });
  it("splitting a dump into commits on one day changes nothing", () => {
    const one = capDayOnly([{ day: "d1", value: 4500 }], 400, 0.25);
    const eight = capDayOnly(Array.from({ length: 8 }, () => ({ day: "d1", value: 562.5 })), 400, 0.25);
    expect(eight).toBeCloseTo(one);
  });
});

describe("comment/import cap (variant grid)", () => {
  const S = COMMENT_IMPORT_SHARE_CAP;
  it("is 30% of the commit's weighted lines by default", () => {
    expect(S).toBe(0.3);
  });
  it("comments at or under the share count in full", () => {
    expect(applyCommentImportCap(100, 30, 0.25, S)).toBe(100);
    expect(applyCommentImportCap(100, 10, 0.25, S)).toBe(100);
    expect(applyCommentImportCap(100, 0, 0.25, S)).toBe(100);
  });
  it("the excess over the share counts at the factor", () => {
    // total 100, comments 50: allowed 30, excess 20 x 0.25 = 5 -> 50 code + 30 + 5
    expect(applyCommentImportCap(100, 50, 0.25, S)).toBe(85);
  });
  it("a commit of only comments is capped at 30% + factor x 70%", () => {
    expect(applyCommentImportCap(100, 100, 0.25, S)).toBeCloseTo(30 + 70 * 0.25);
    expect(applyCommentImportCap(100, 100, 0.1, S)).toBeCloseTo(30 + 70 * 0.1);
  });
  it("block-comment continuation lines count as comment lines in the cap", () => {
    const lines = ["/*", ...Array.from({ length: 98 }, (_, i) => ` * filler ${i}`), " */", "doWork();"];
    const file = [{ filename: "src/a.ts", status: "modified" as const, lines }];
    const commit = { iso: "2026-11-03T02:00:00Z", files: file };
    const uncapped = commitValue(commit, "proposed").value;
    const capped = commitValue(commit, "proposed", 0.25).value;
    // 100 comment lines x 0.3 = 30, plus 1.0 code: total 31, comment part 30, allowed 9.3, excess 20.7 x 0.25
    expect(uncapped).toBeCloseTo(31);
    expect(capped).toBeCloseTo(31 - 30 + 9.3 + 20.7 * 0.25);
  });
  it("does not change today's column", () => {
    const lines = Array.from({ length: 20 }, (_, i) => `// note ${i}`);
    const commit = { iso: "2026-11-03T02:00:00Z", files: [{ filename: "src/a.ts", status: "modified" as const, lines }] };
    expect(commitValue(commit, "today", 0.25).value).toBe(commitValue(commit, "today").value);
  });
});

describe("grid regression", () => {
  it("V0 reproduces the Stage 1 study rule for D in scenarios 1-4", () => {
    const v0 = VARIANTS.find((v) => v.id === "V0")!;
    for (const s of buildScenarios().filter((x) => [1, 2, 3, 4].includes(x.id))) {
      const a = scoreGithub(s.github!, "proposed", DEADLINE).report.members[3].contributionShare;
      const b = scoreGithub(s.github!, "proposed", DEADLINE, false, v0).report.members[3].contributionShare;
      expect(b).toBe(a);
    }
  });
});
