import { describe, it, expect } from "vitest";
import { classifyStructure, capWithDiminishingReturns, capCommitsAndDays, capDayOnly, applyCommentImportCap } from "./lineWeights.js";
import { adjustDocsInserts, normalizeText, applyInsertRule, type DocInsert } from "./docsRules.js";
import { analysisDayOf } from "../../shared/src/analysisDay.js";
import { commitValue, scoreGithub } from "./engine.js";
import { buildScenarios, buildGridScenarios, DEADLINE } from "./synthetic.js";
import { VARIANTS, TUNING_VARIANTS, TUNING_DOCS_VARIANTS } from "./gridVariants.js";
import { COMMENT_IMPORT_SHARE_CAP, HEAVY_DAY_COMMITS, HONEST_BURST_MAX_CHARS, HONEST_LONG_WRITE_CHARS, TUNING_GITHUB_DAY_CAPS, TUNING_GITHUB_FACTOR, TUNING_DOCS_DAY_CAPS, TUNING_DOCS_INSERT_T, TUNING_DOCS_INSERT_F } from "./constants.js";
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

describe("Docs insert rule (grid part 2)", () => {
  const ins2 = (text: string, iso = "2026-11-10T02:00:00Z", day = "2026-11-10"): DocInsert => ({ day, iso, block: "sentence", text });
  const uniq = (n: number, tag: string) => Array.from({ length: Math.ceil(n / 10) }, (_, i) => `${tag}${i}`.padEnd(10, "x")).join("").slice(0, n);
  const off = { dayCap: false } as const;

  it("an insert under or at T counts in full", () => {
    expect(applyInsertRule(900, 1000, 0.25)).toBe(900);
    expect(applyInsertRule(1000, 1000, 0.25)).toBe(1000);
  });
  it("beyond T counts at factor F (20,000 with T=1500)", () => {
    expect(applyInsertRule(20000, 1500, 0.25)).toBe(1500 + 18500 * 0.25);
    expect(applyInsertRule(20000, 1500, 0.1)).toBeCloseTo(1500 + 18500 * 0.1);
  });
  it("uses only the size, not the text", () => {
    const a = adjustDocsInserts([ins2(uniq(5000, "a"))], { ...off, insertFullChars: 1500, insertFactor: 0.25 });
    const b = adjustDocsInserts([ins2(uniq(5000, "b"))], { ...off, insertFullChars: 1500, insertFactor: 0.25 });
    expect(a.weightedChars).toBe(b.weightedChars);
    expect(a.weightedChars).toBe(1500 + 3500 * 0.25);
  });
  it("24 honest bursts of 250 are not discounted by the insert rule", () => {
    const bursts = Array.from({ length: 24 }, (_, i) => ins2(uniq(250, `h${i}_`)));
    const a = adjustDocsInserts(bursts, { ...off, insertFullChars: 1000, insertFactor: 0.1 });
    expect(a.weightedChars).toBe(6000);
  });
  it("the same text pasted in 50 pieces of 400 evades a size-only rule (documented limit)", () => {
    const pieces = Array.from({ length: 50 }, (_, i) => ins2(uniq(400, `p${i}_`)));
    const a = adjustDocsInserts(pieces, { ...off, insertFullChars: 1000, insertFactor: 0.25 });
    expect(a.weightedChars).toBe(20000);
  });
  it("with no options it equals the Stage 1 proposal (regression)", () => {
    const x = [ins2(uniq(5000, "z"))];
    expect(adjustDocsInserts(x).weightedChars).toBe(adjustDocsInserts(x, { dayCap: true }).weightedChars);
    expect(adjustDocsInserts(x).weightedChars).toBe(3000 + 2000 * 0.25);
  });
  it("dayCap:false removes the per-day limit", () => {
    expect(adjustDocsInserts([ins2(uniq(5000, "z"))], { dayCap: false }).weightedChars).toBe(5000);
  });
});

describe("grid part 2 scenario data", () => {
  const g = buildGridScenarios();
  it("S8: five commits on one Manila day with about 900 weighted lines", () => {
    const day = g.s8[g.subject].commits.slice(-HEAVY_DAY_COMMITS);
    expect(day).toHaveLength(5);
    expect(new Set(day.map((c) => analysisDayOf(c.iso))).size).toBe(1);
    const weighted = day.reduce((s, c) => s + commitValue(c, "proposed").raw, 0);
    expect(weighted).toBeGreaterThan(850);
    expect(weighted).toBeLessThan(950);
  });
  it("S9: 6,000 characters in inserts of at most 300 characters", () => {
    const bursts = g.s9[g.subject].inserts.slice(-24);
    expect(bursts.every((i) => i.text.length <= HONEST_BURST_MAX_CHARS)).toBe(true);
    expect(bursts.reduce((s, i) => s + i.text.length, 0)).toBe(HONEST_LONG_WRITE_CHARS);
  });
  it("S6 is one 20,000-character insert, S6b the same text in 50 inserts", () => {
    const one = g.s6[g.subject].inserts.at(-1)!;
    expect(one.text.length).toBe(20000);
    const pieces = g.s6b[g.subject].inserts.slice(-50);
    expect(pieces.map((p) => p.text).join("")).toBe(one.text);
  });
});

describe("final tuning of the day caps", () => {
  it("GitHub day caps 400 / 600 / 800 at factor 0.10", () => {
    expect(capDayOnly([{ day: "d", value: 1000 }], 400, 0.1)).toBeCloseTo(400 + 600 * 0.1);
    expect(capDayOnly([{ day: "d", value: 1000 }], 600, 0.1)).toBeCloseTo(600 + 400 * 0.1);
    expect(capDayOnly([{ day: "d", value: 1000 }], 800, 0.1)).toBeCloseTo(800 + 200 * 0.1);
  });
  it("a bigger day cap never counts less than a smaller one", () => {
    for (const raw of [100, 500, 900, 5000]) {
      const v = TUNING_GITHUB_DAY_CAPS.map((cap) => capDayOnly([{ day: "d", value: raw }], cap, TUNING_GITHUB_FACTOR));
      expect(v[1]).toBeGreaterThanOrEqual(v[0]);
      expect(v[2]).toBeGreaterThanOrEqual(v[1]);
    }
  });
  it("tuning rows are exactly V3c, V5c, V6c with the comment cap on and the day cap only rule", () => {
    expect(TUNING_VARIANTS.map((v) => v.id)).toEqual(["V3c", "V5c", "V6c"]);
    expect(TUNING_VARIANTS.map((v) => v.cap)).toEqual([400, 600, 800]);
    expect(TUNING_VARIANTS.every((v) => v.rule === "dayOnly" && v.commentCap && v.factor === 0.1)).toBe(true);
  });
  it("V3c equals the earlier grid's V3c row", () => {
    const earlier = VARIANTS.find((v) => v.id === "V3c")!;
    expect(TUNING_VARIANTS[0]).toMatchObject({ rule: earlier.rule, cap: earlier.cap, factor: earlier.factor, commentCap: earlier.commentCap });
    const s3 = buildScenarios().find((s) => s.id === 3)!;
    const a = scoreGithub(s3.github!, "proposed", DEADLINE, false, earlier).report.members[3].contributionShare;
    const b = scoreGithub(s3.github!, "proposed", DEADLINE, false, TUNING_VARIANTS[0]).report.members[3].contributionShare;
    expect(b).toBe(a);
  });
  it("Docs variants are D3, D6, D10 with the stated day caps", () => {
    expect(TUNING_DOCS_VARIANTS.map((v) => [v.id, v.dayCapChars])).toEqual([["D3", 3000], ["D6", 6000], ["D10", 10000]]);
    expect(TUNING_DOCS_INSERT_T).toBe(1500);
    expect(TUNING_DOCS_INSERT_F).toBe(0.25);
  });
  const mk = (n: number): DocInsert[] => Array.from({ length: n / 250 }, (_, i) => ({ day: "d", iso: "2026-11-10T02:00:00Z", block: "sentence" as const, text: `b${i}_`.padEnd(250, "x") }));
  it("Docs dayCapChars: 6,000 honest characters count in full at 6000 and 10000, at 3,750 at 3000", () => {
    const base = { insertFullChars: 1500, insertFactor: 0.25 };
    expect(adjustDocsInserts(mk(6000), { ...base, dayCapChars: 3000 }).weightedChars).toBe(3000 + 3000 * 0.25);
    expect(adjustDocsInserts(mk(6000), { ...base, dayCapChars: 6000 }).weightedChars).toBe(6000);
    expect(adjustDocsInserts(mk(6000), { ...base, dayCapChars: 10000 }).weightedChars).toBe(6000);
  });
  it("Docs default and dayCap:false are unchanged", () => {
    expect(adjustDocsInserts(mk(6000)).weightedChars).toBe(3000 + 3000 * 0.25);
    expect(adjustDocsInserts(mk(6000), { dayCap: false }).weightedChars).toBe(6000);
  });
  it("Docs: a larger day cap never counts less (20,000 in pieces under T)", () => {
    const pieces: DocInsert[] = Array.from({ length: 50 }, (_, i) => ({ day: "d", iso: "2026-11-10T02:00:00Z", block: "sentence", text: `p${i}_`.padEnd(400, "y") }));
    const v = TUNING_DOCS_DAY_CAPS.map((c) => adjustDocsInserts(pieces, { insertFullChars: 1500, insertFactor: 0.25, dayCapChars: c }).weightedChars);
    expect(v[0]).toBeLessThan(v[1]);
    expect(v[1]).toBeLessThan(v[2]);
  });
});
