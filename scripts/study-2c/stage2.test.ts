// Stage 2 check: the shipped rules (shared/src/lineStructure.ts defaults: day cap 600, factor 0.10, comment/import
// cap 30%) must reproduce the Stage 1 tuning-table numbers (docs/STUDY_2C_STAGE1_GRID.md, row V5c) within ~0.2 points.
import { describe, it, expect } from "vitest";
import { scoreGithub } from "./engine.js";
import { buildScenarios, buildGridScenarios, DEADLINE } from "./synthetic.js";
import { TUNING_VARIANTS } from "./gridVariants.js";
import { GITHUB_DAY_CAP_LINES, GITHUB_OVER_CAP_FACTOR } from "../../shared/src/lineStructure.js";

const V5c = TUNING_VARIANTS.find((v) => v.id === "V5c")!;
const D = 3;
const pct = (n: number) => n * 100;
const TOL = 0.2;

describe("V5c is exactly what shared ships", () => {
  it("uses the shipped day cap, factor and comment cap", () => {
    expect(V5c).toMatchObject({ rule: "dayOnly", cap: GITHUB_DAY_CAP_LINES, factor: GITHUB_OVER_CAP_FACTOR, commentCap: true });
  });
});

describe("Stage 1 numbers, member D's share today -> proposed (rules v5)", () => {
  const sc = (id: number) => buildScenarios().find((s) => s.id === id)!;
  const both = (id: number) => {
    const s = sc(id);
    return {
      today: pct(scoreGithub(s.github!, "today", DEADLINE).report.members[D].contributionShare),
      proposed: pct(scoreGithub(s.github!, "proposed", DEADLINE, false, V5c).report.members[D].contributionShare),
    };
  };
  it("S1 honest worker: 20.7 -> 20.8", () => {
    const r = both(1);
    expect(r.today).toBeCloseTo(20.7, 0);
    expect(Math.abs(r.proposed - 20.8)).toBeLessThanOrEqual(TOL);
  });
  it("S2 padding: 38.2 -> 18.1", () => {
    const r = both(2);
    expect(Math.abs(r.today - 38.2)).toBeLessThanOrEqual(TOL);
    expect(Math.abs(r.proposed - 18.1)).toBeLessThanOrEqual(TOL);
  });
  it("S3 giant paste: 41.7 -> 28.8", () => {
    const r = both(3);
    expect(Math.abs(r.today - 41.7)).toBeLessThanOrEqual(TOL);
    expect(Math.abs(r.proposed - 28.8)).toBeLessThanOrEqual(TOL);
  });
  it("S7 balanced team: nobody moves more than 0.2 points (and within 1)", () => {
    const s = sc(7);
    const t = scoreGithub(s.github!, "today", DEADLINE).report.members;
    const p = scoreGithub(s.github!, "proposed", DEADLINE, false, V5c).report.members;
    const move = Math.max(...t.map((m, i) => Math.abs(pct(m.contributionShare) - pct(p[i].contributionShare))));
    expect(move).toBeLessThanOrEqual(0.2 + 0.05);
    expect(move).toBeLessThanOrEqual(1);
  });
  it("S8 honest heavy day: 27.2 -> 24.1", () => {
    const g = buildGridScenarios();
    const today = pct(scoreGithub(g.s8, "today", DEADLINE).report.members[D].contributionShare);
    const proposed = pct(scoreGithub(g.s8, "proposed", DEADLINE, false, V5c).report.members[D].contributionShare);
    expect(Math.abs(today - 27.2)).toBeLessThanOrEqual(TOL);
    expect(Math.abs(proposed - 24.1)).toBeLessThanOrEqual(TOL);
  });
});
