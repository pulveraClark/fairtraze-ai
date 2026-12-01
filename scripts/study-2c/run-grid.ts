// Variant grid. `npx tsx scripts/study-2c/run-grid.ts` prints the tables and writes docs/STUDY_2C_STAGE1_GRID.md.
// Read-only study: GitHub-side scenarios 1, 2, 3, 4 and 7 (scenario 7 uses its GitHub members; Docs are not part of this grid).
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import type { Flag } from "../../shared/src/types.js";
import { buildScenarios, DEADLINE } from "./synthetic.js";
import { scoreGithub, type GithubMember } from "./engine.js";
import { VARIANTS, BALANCED_MAX_MOVE_POINTS } from "./gridVariants.js";
import { COMMENT_IMPORT_SHARE_CAP } from "./constants.js";

const IDS = [1, 2, 3, 4, 7];
const D = 3;
const pct = (x: number) => (x * 100).toFixed(1);
const pts = (x: number) => (x >= 0 ? "+" : "") + (x * 100).toFixed(1);

const all = buildScenarios();
const scen = new Map(all.filter((s) => IDS.includes(s.id)).map((s) => [s.id, s]));

function flagText(flags: Flag[][], names: string[]): string {
  const out: string[] = [];
  flags.forEach((f, i) => {
    const l: string[] = [];
    if (f.includes("free-rider") || f.includes("inactive")) l.push("Low");
    if (f.includes("overload")) l.push("Overload");
    if (l.length) out.push(`${names[i].replace("Member ", "")}: ${l.join("+")}`);
  });
  return out.length ? out.join(", ") : "none";
}

interface Cell {
  today: number; proposed: number;
  flagsToday: string; flagsProp: string;
  giniToday: number; giniProp: number;
  maxMove: number;       // largest member move in points (proposed - today)
  earns: number | null;  // points D earns from the odd behaviour (proposed, over the no-odd-behaviour case)
  earnsToday: number | null;
}

function cell(id: number, v: (typeof VARIANTS)[number]): Cell {
  const s = scen.get(id)!;
  const members = s.github as GithubMember[];
  const t = scoreGithub(members, "today", DEADLINE);
  const p = scoreGithub(members, "proposed", DEADLINE, false, v);
  const names = members.map((m) => m.name);
  let earns: number | null = null, earnsToday: number | null = null;
  if (s.stripFrom !== undefined) {
    const stripped = members.map((m, i) => (i === D ? { ...m, commits: m.commits.slice(0, s.stripFrom) } : m));
    earns = p.report.members[D].contributionShare - scoreGithub(stripped, "proposed", DEADLINE, false, v).report.members[D].contributionShare;
    earnsToday = t.report.members[D].contributionShare - scoreGithub(stripped, "today", DEADLINE).report.members[D].contributionShare;
  }
  return {
    today: t.report.members[D].contributionShare, proposed: p.report.members[D].contributionShare,
    flagsToday: flagText(t.report.members.map((m) => m.flags), names), flagsProp: flagText(p.report.members.map((m) => m.flags), names),
    giniToday: t.report.gini, giniProp: p.report.gini,
    maxMove: Math.max(...p.report.members.map((m, i) => Math.abs(m.contributionShare - t.report.members[i].contributionShare))) * 100,
    earns, earnsToday,
  };
}

const grid = VARIANTS.map((v) => ({ v, c: Object.fromEntries(IDS.map((id) => [id, cell(id, v)])) as Record<number, Cell> }));
const splitToday = grid[0].c[4].today - grid[0].c[3].today;

const md: string[] = [];
md.push("All constants are starting values, no source; this grid is the sensitivity result.", "");
md.push("# Panel 2C, Stage 1: variant grid (read-only)", "");
md.push("Same synthetic team of four (Members A to D) and the same \"today\" (rules v4, real `shared/` scoring) as `STUDY_2C_STAGE1.md`. Only the proposed rule changes. Nothing in the app changes. Re-run with `npx tsx scripts/study-2c/run-grid.ts`; edit the variant rows in `scripts/study-2c/gridVariants.ts` and `COMMENT_IMPORT_SHARE_CAP` in `constants.ts`.", "");
md.push("Scenarios: 1 honest worker, 2 padding (blank lines, closing braces, comments), 3 one 5,000-line paste, 4 the same dump in 8 commits on one day, 7 balanced team. GitHub side only. Every number is Member D's share unless said otherwise.", "");
md.push("## Variants", "", "| Id | Rule | Cap | Over-cap factor | Comment/import cap |", "|---|---|---|---|---|");
for (const { v } of grid) md.push(`| ${v.id} | ${v.rule === "dayOnly" ? "day cap on the day's raw total only" : "per-commit cap, then day cap on the capped sum"} | ${v.cap} | ${v.factor} | ${v.commentCap ? `on (${COMMENT_IMPORT_SHARE_CAP * 100}% of the commit's weighted lines, comments included)` : "off"} |`);
md.push("");
md.push("## Main table: D's share, today -> proposed", "");
md.push("| Variant | S1 honest | S2 padding | S3 giant paste | S4 split in 8 | Split gain (S4 - S3, points) | S7 balanced: largest member move (points) | S7 within 1 point? |", "|---|---|---|---|---|---|---|---|");
const cellText = (c: Cell) => `${pct(c.today)}% -> ${pct(c.proposed)}%`;
for (const { v, c } of grid) {
  const gain = c[4].proposed - c[3].proposed;
  const ok = c[7].maxMove <= BALANCED_MAX_MOVE_POINTS;
  md.push(`| **${v.id}** | ${cellText(c[1])} | ${cellText(c[2])} | ${cellText(c[3])} | ${cellText(c[4])} | ${pts(gain)} | ${c[7].maxMove.toFixed(1)} | ${ok ? "**Yes**" : "No"} |`);
}
md.push("", `Split gain today (no fix): ${pts(splitToday)} points (the commit-count signal only). S7 \"today\" is the same in every row, so its move is how far the proposed rule shifts a balanced team.`, "");

md.push("## How much the odd behaviour still earns (points over the no-odd-behaviour case)", "");
md.push("| Variant | S2 padding earns | S3 paste earns | S4 split earns |", "|---|---|---|---|");
const e = (c: Cell) => (c.earns === null ? "n/a" : `${(c.earns * 100).toFixed(1)}`);
md.push(`| Today (no fix) | ${((grid[0].c[2].earnsToday ?? 0) * 100).toFixed(1)} | ${((grid[0].c[3].earnsToday ?? 0) * 100).toFixed(1)} | ${((grid[0].c[4].earnsToday ?? 0) * 100).toFixed(1)} |`);
for (const { v, c } of grid) md.push(`| ${v.id} | ${e(c[2])} | ${e(c[3])} | ${e(c[4])} |`);
md.push("");

md.push("## Flags and Gini (Gini is instructor view only, never shown to students)", "");
md.push("Flags are any member's Low contribution or Overload, proposed rule (today's flags in the first row). Gini today -> proposed.", "");
md.push("| Variant | S1 | S2 | S3 | S4 | S7 |", "|---|---|---|---|---|---|");
const fg = (c: Cell) => `${c.flagsProp}; ${c.giniToday.toFixed(3)} -> ${c.giniProp.toFixed(3)}`;
md.push(`| Today flags | ${IDS.map((id) => grid[0].c[id].flagsToday).join(" | ")} |`);
for (const { v, c } of grid) md.push(`| ${v.id} | ${IDS.map((id) => fg(c[id])).join(" | ")} |`);
md.push("");

md.push("## Picking a variant", "");
const passing = grid.filter(({ c }) => c[7].maxMove <= BALANCED_MAX_MOVE_POINTS);
md.push(`Variants that keep the balanced team (S7) within ${BALANCED_MAX_MOVE_POINTS} point: **${passing.map(({ v }) => v.id).join(", ") || "none"}**.${passing.length < grid.length ? ` Not within: ${grid.filter(({ c }) => c[7].maxMove > BALANCED_MAX_MOVE_POINTS).map(({ v }) => `${v.id} (${grid.find((g) => g.v.id === v.id)!.c[7].maxMove.toFixed(1)} points)`).join(", ")}.` : ""}`, "");
md.push("| Variant | S7 within 1 point | Split gain (points) | Paste still earns | Padding still earns |", "|---|---|---|---|---|");
for (const { v, c } of grid) md.push(`| ${v.id} | ${c[7].maxMove <= BALANCED_MAX_MOVE_POINTS ? "Yes" : "No"} | ${pts(c[4].proposed - c[3].proposed)} | ${e(c[3])} | ${e(c[2])} |`);
md.push("");
// Split-neutral = the split gain is no more than today's (only the commit-count signal remains), and S7 passes.
const pool = passing.filter(({ c }) => c[4].proposed - c[3].proposed <= splitToday + 0.001);
const best = (f: (g: (typeof grid)[number]) => number) => pool.reduce((a, b) => (f(b) < f(a) ? b : a));
md.push("**Reading:**", "");
md.push(`- Splitting: ${grid.filter(({ c }) => c[4].proposed - c[3].proposed > splitToday + 0.001).map(({ v }) => v.id).join(", ") || "no variant"} still reward${grid.filter(({ c }) => c[4].proposed - c[3].proposed > splitToday + 0.001).length === 1 ? "s" : ""} splitting beyond today's ${pts(splitToday)} points (the cap order stacks two cuts on one big commit). The ${pool.length} split-neutral variants (${pool.map(({ v }) => v.id).join(", ")}) give exactly the commit-count gain that exists today and nothing more: no cap touches commit count or active days.`);
if (pool.length > 0) {
  const lowPaste = best((g) => g.c[3].earns ?? 1);
  const lowPad = best((g) => g.c[2].earns ?? 1);
  md.push(`- Among split-neutral variants that pass S7, the giant paste earns least under **${lowPaste.v.id}**: ${((lowPaste.c[3].earns ?? 0) * 100).toFixed(1)} points (today ${((grid[0].c[3].earnsToday ?? 0) * 100).toFixed(1)}). It never reaches zero, because the code is real and part of it must count. V0 shows a lower paste number (${((grid[0].c[3].earns ?? 0) * 100).toFixed(1)}) only because its two caps cut a single commit twice, and that same stacking is why it rewards splitting.`);
  md.push(`- Padding earns least under **${lowPad.v.id}**: ${((lowPad.c[2].earns ?? 0) * 100).toFixed(1)} points (today ${((grid[0].c[2].earnsToday ?? 0) * 100).toFixed(1)}). Compare each V#c row with its V# row: the comment/import cap removes ${(((grid.find((g) => g.v.id === "V1")!.c[2].earns ?? 0) - (grid.find((g) => g.v.id === "V1c")!.c[2].earns ?? 0)) * 100).toFixed(1)} points at factor 0.25. The rest of what padding earns comes from the extra commits and the comment lines still allowed.`);
}
md.push("- Check the S1 column too: an honest team should stay close to today. A smaller cap or smaller factor lowers how much a big commit can add, but also trims honest large commits.", "");
md.push("Nothing here changes any score in the app. Adopting a variant needs its own approval and a scoring-rules version bump.", "");

const text = md.join("\n");
const out = resolve(dirname(fileURLToPath(import.meta.url)), "../../docs/STUDY_2C_STAGE1_GRID.md");
writeFileSync(out, text, "utf8");
console.log(text);
console.log(`\nWritten to ${out}`);
