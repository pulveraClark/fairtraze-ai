// Variant grid. `npx tsx scripts/study-2c/run-grid.ts` prints the tables and writes docs/STUDY_2C_STAGE1_GRID.md.
// Read-only study: GitHub-side scenarios 1, 2, 3, 4 and 7 (scenario 7 uses its GitHub members; Docs are not part of this grid).
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import type { Flag } from "../../shared/src/types.js";
import { buildScenarios, buildGridScenarios, DEADLINE } from "./synthetic.js";
import { scoreGithub, scoreDocs, commitValue, type GithubMember, type DocsMember } from "./engine.js";
import { VARIANTS, BALANCED_MAX_MOVE_POINTS, TUNING_VARIANTS, TUNING_DOCS_VARIANTS } from "./gridVariants.js";
import { steadyDocs } from "./synthetic.js";
import {
  COMMENT_IMPORT_SHARE_CAP, HEAVY_DAY_TARGET_WEIGHTED_LINES, HEAVY_DAY_COMMITS, HONEST_COST_MARK_POINTS, HONEST_BURST_MAX_CHARS,
  DOCS_INSERT_T_OPTIONS, DOCS_INSERT_F_DEFAULT, DOCS_INSERT_F_LOW, GRID_BALANCED_MAX_MOVE_POINTS,
  TUNING_GITHUB_DAY_CAPS, TUNING_GITHUB_FACTOR, TUNING_DOCS_DAY_CAPS, TUNING_DOCS_INSERT_T, TUNING_DOCS_INSERT_F,
} from "./constants.js";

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

// ======================= Part 2: honest heavy day (S8) and Docs insert rule (S5, S6, S6b, S9, S7) =======================
const G = buildGridScenarios();
const costMark = (cost: number) => (cost > HONEST_COST_MARK_POINTS ? " **(loses more than 3)**" : "");

md.push("## Part 2. Cost to honest work", "");
md.push("### S8: honest heavy day (GitHub)", "");
md.push(`Member D writes about ${HEAVY_DAY_TARGET_WEIGHTED_LINES} weighted lines of real code on one Manila day over ${HEAVY_DAY_COMMITS} normal commits (functions, control flow, two with tests), after 4 light commits on earlier days. A, B and C work steadily. Nothing odd happens, so any drop is a cost to honest work. Cost = D's share today minus proposed, in points; marked when it is more than ${HONEST_COST_MARK_POINTS}.`, "");
const heavyDayWeighted = G.s8[G.subject].commits.slice(-HEAVY_DAY_COMMITS).reduce((s, c) => s + commitValue(c, "proposed").raw, 0);
md.push(`D's heavy day: ${Math.round(heavyDayWeighted)} weighted lines (structure weights x file weights, before commit impact).`, "");
md.push("| Variant | D today -> proposed | Cost to honest work (points) | Flags (any member, proposed) | Gini today -> proposed (instructor only) |", "|---|---|---|---|---|");
const s8t = scoreGithub(G.s8, "today", DEADLINE);
const s8names = G.s8.map((m) => m.name);
const s8costs: { id: string; cost: number }[] = [];
for (const v of VARIANTS) {
  const p = scoreGithub(G.s8, "proposed", DEADLINE, false, v);
  const cost = (s8t.report.members[D].contributionShare - p.report.members[D].contributionShare) * 100;
  s8costs.push({ id: v.id, cost });
  md.push(`| ${v.id} | ${pct(s8t.report.members[D].contributionShare)}% -> ${pct(p.report.members[D].contributionShare)}% | ${cost.toFixed(1)}${costMark(cost)} | ${flagText(p.report.members.map((m) => m.flags), s8names)} | ${s8t.report.gini.toFixed(3)} -> ${p.report.gini.toFixed(3)} |`);
}
md.push("", `Flags today: ${flagText(s8t.report.members.map((m) => m.flags), s8names)}. **Cost to honest work per variant:** ${s8costs.map((c) => `${c.id} ${c.cost.toFixed(1)}${c.cost > HONEST_COST_MARK_POINTS ? " (over 3)" : ""}`).join(", ")}.`, "");
const over8 = s8costs.filter((c) => c.cost > HONEST_COST_MARK_POINTS).map((c) => c.id);
md.push(over8.length ? `Variants where honest heavy work loses more than ${HONEST_COST_MARK_POINTS} points: **${over8.join(", ")}**.` : `No variant makes honest heavy work lose more than ${HONEST_COST_MARK_POINTS} points.`, "");

md.push("### Docs: the insert rule (one insert counts in full up to T characters, the rest at factor F; size only, no paste flag)", "");
md.push("Scenarios (member D, team of four): **S5** the same ~300-character paragraph pasted 40 times; **S6** one single insert of 20,000 characters; **S6b** the same 20,000 characters as 50 inserts of 400; **S9** D honestly types 6,000 characters in one day as 24 bursts of 250; **S7** balanced Docs team (control). Cells are D's share, today -> proposed. For S9 the cost is D's share today minus proposed, in points.", "");
md.push(`The honest-long-write limit is ${HONEST_BURST_MAX_CHARS} characters per insert event (S9 uses 250).`, "");

interface DocVar { id: string; label: string; T: number | null; F: number }
const DOC_VARS: DocVar[] = [
  { id: "I0", label: "no insert rule", T: null, F: 1 },
  ...DOCS_INSERT_T_OPTIONS.map((T, i): DocVar => ({ id: `I${i + 1}`, label: `T=${T}, F=${DOCS_INSERT_F_DEFAULT}`, T, F: DOCS_INSERT_F_DEFAULT })),
  { id: "I4", label: `T=1500, F=${DOCS_INSERT_F_LOW}`, T: 1500, F: DOCS_INSERT_F_LOW },
];

function docsCell(members: DocsMember[], dv: DocVar, dayCap: boolean) {
  const opts = { insertFullChars: dv.T ?? undefined, insertFactor: dv.T === null ? undefined : dv.F, dayCap };
  const t = scoreDocs(members, "today", DEADLINE);
  const p = scoreDocs(members, "proposed", DEADLINE, opts);
  const flagsMoved = p.report.members.some((m, i) => (m.flags.includes("free-rider") || m.flags.includes("inactive") || m.flags.includes("overload")) !== (t.report.members[i].flags.includes("free-rider") || t.report.members[i].flags.includes("inactive") || t.report.members[i].flags.includes("overload")));
  const maxMove = Math.max(...p.report.members.map((m, i) => Math.abs(m.contributionShare - t.report.members[i].contributionShare))) * 100;
  return { today: t.report.members[D].contributionShare, prop: p.report.members[D].contributionShare, flagsMoved, maxMove, giniT: t.report.gini, giniP: p.report.gini };
}

for (const dayCap of [false, true]) {
  md.push(`#### ${dayCap ? "With the per-day cap (3,000 characters in full, then 25%: the Stage 1 Docs proposal)" : "Without the per-day cap (repeat rule, block weights and the insert rule only)"}`, "");
  md.push("| Variant | S5 repeated | S6 one 20,000 insert | S6b same text, 50 inserts | S9 honest 6,000 | S9 cost (points) | S7 balanced: largest move (points) | S7 within 1 point? |", "|---|---|---|---|---|---|---|---|");
  const costs: { id: string; cost: number }[] = [];
  for (const dv of DOC_VARS) {
    const c5 = docsCell(G.s5, dv, dayCap), c6 = docsCell(G.s6, dv, dayCap), c6b = docsCell(G.s6b, dv, dayCap), c9 = docsCell(G.s9, dv, dayCap), c7 = docsCell(G.s7docs, dv, dayCap);
    const cost = (c9.today - c9.prop) * 100;
    costs.push({ id: dv.id, cost });
    const f = (c: ReturnType<typeof docsCell>) => `${pct(c.today)}% -> ${pct(c.prop)}%`;
    md.push(`| **${dv.id}** ${dv.label} | ${f(c5)} | ${f(c6)} | ${f(c6b)} | ${f(c9)} | ${cost.toFixed(1)}${costMark(cost)} | ${c7.maxMove.toFixed(1)} | ${c7.maxMove <= GRID_BALANCED_MAX_MOVE_POINTS ? "**Yes**" : "No"} |`);
  }
  const over = costs.filter((c) => c.cost > HONEST_COST_MARK_POINTS).map((c) => c.id);
  md.push("", `**Cost to honest work (S9) per variant:** ${costs.map((c) => `${c.id} ${c.cost.toFixed(1)}`).join(", ")}. ${over.length ? `Honest work loses more than ${HONEST_COST_MARK_POINTS} points under: **${over.join(", ")}**.` : `No variant makes honest long writing lose more than ${HONEST_COST_MARK_POINTS} points.`}`, "");
}

// Plain sentence on what a size-only rule cannot stop (numbers read from the run).
const n0 = docsCell(G.s6, DOC_VARS[0], false), n0b = docsCell(G.s6b, DOC_VARS[0], false);
const i2 = DOC_VARS[2];
const a = docsCell(G.s6, i2, false), ab = docsCell(G.s6b, i2, false), dcOnly = docsCell(G.s6b, DOC_VARS[0], true), dc9 = docsCell(G.s9, DOC_VARS[0], true);
md.push("**What a size-only rule cannot stop.** The insert rule looks at one insert event at a time, so text pasted in pieces under T slips through (S6b under I2 without the day cap: D at " + pct(ab.prop) + "% against " + pct(a.prop) + "% for the same text pasted at once, and " + pct(n0b.prop) + "% with no rule); the only rule here that limits the pieces is the per-day cap (S6b with the day cap alone: " + pct(dcOnly.prop) + "%), but the day cap also trims an honest long day (S9 with the day cap alone: D " + pct(dc9.today) + "% -> " + pct(dc9.prop) + "%, a cost of " + ((dc9.today - dc9.prop) * 100).toFixed(1) + " points). So the day cap does the stopping and the insert rule only helps against one big paste (S6: " + pct(n0.prop) + "% with no rule, " + pct(a.prop) + "% under I2).", "");
md.push("Note on Stage 1 scenario 6: its text says about 20,000 characters, but its data is about 27,000 characters (50 inserts of about 540). The Stage 1 numbers are right for that data; the Stage 1 setup line is corrected, and scenario 6 here uses exactly 20,000.", "");
md.push("Nothing here changes any score in the app. Adopting any rule needs its own approval and a scoring-rules version bump.", "");

// ======================= Final tuning of the day caps =======================
md.push("## Final tuning of the day caps", "");
md.push("All values are starting guesses, no source. \"Earns\" = points over the same member without the odd behaviour. Honest-work cost is marked when more than " + HONEST_COST_MARK_POINTS + " points.", "");

// ---- GitHub: V3c, V5c, V6c (day cap only, factor 0.10, comment cap on) ----
md.push(`### GitHub: day cap ${TUNING_GITHUB_DAY_CAPS.join(" / ")} (V3c / V5c / V6c), factor ${TUNING_GITHUB_FACTOR}, comment/import cap on`, "");
md.push("| Variant | S2 padding | S3 giant paste | S4 split in 8 | Split gain (S4 - S3, points) | S7 largest move (points) | S8 honest heavy day | S8 cost (points) | Padding earns | Paste earns |", "|---|---|---|---|---|---|---|---|---|---|");
interface TuneRowG { id: string; cost: number; s7: number; pad: number; paste: number; flags: string }
const tg: TuneRowG[] = [];
for (const v of TUNING_VARIANTS) {
  const c = Object.fromEntries([2, 3, 4, 7].map((id) => [id, cell(id, v)])) as Record<number, Cell>;
  const p8 = scoreGithub(G.s8, "proposed", DEADLINE, false, v);
  const cost = (s8t.report.members[D].contributionShare - p8.report.members[D].contributionShare) * 100;
  const pad = (c[2].earns ?? 0) * 100, paste = (c[3].earns ?? 0) * 100;
  const flagsChanged = [2, 3, 4, 7].filter((id) => c[id].flagsProp !== c[id].flagsToday).map((id) => `S${id}`);
  tg.push({ id: v.id, cost, s7: c[7].maxMove, pad, paste, flags: flagsChanged.length ? flagsChanged.join(", ") : "none" });
  md.push(`| **${v.id}** (${v.cap}) | ${cellText(c[2])} | ${cellText(c[3])} | ${cellText(c[4])} | ${pts(c[4].proposed - c[3].proposed)} | ${c[7].maxMove.toFixed(1)}${c[7].maxMove <= BALANCED_MAX_MOVE_POINTS ? "" : " (over 1)"} | ${pct(s8t.report.members[D].contributionShare)}% -> ${pct(p8.report.members[D].contributionShare)}% | ${cost.toFixed(1)}${costMark(cost)} | ${pad.toFixed(1)} | ${paste.toFixed(1)} |`);
}
md.push("", `Flag changes (Low contribution / Overload, any member) in S2, S3, S4, S7: ${tg.map((r) => `${r.id} ${r.flags}`).join("; ")}. Today, padding earns ${(((grid[0].c[2].earnsToday ?? 0)) * 100).toFixed(1)} and the paste ${(((grid[0].c[3].earnsToday ?? 0)) * 100).toFixed(1)} points.`, "");

function pickReading(rows: { id: string; cost: number; s7: number; odd: number }[], what: string): string {
  const ok = rows.filter((r) => r.cost <= HONEST_COST_MARK_POINTS && r.s7 <= BALANCED_MAX_MOVE_POINTS);
  if (ok.length > 0) {
    const best = ok.reduce((a, b) => (b.odd < a.odd ? b : a));
    return `**Reading:** among rows that keep honest-work cost at or under ${HONEST_COST_MARK_POINTS} points (and the balanced team within ${BALANCED_MAX_MOVE_POINTS} point), the lowest ${what} is **${best.id}**: honest cost ${best.cost.toFixed(1)} points, ${what} ${best.odd.toFixed(1)} points in total. ${ok.length === rows.length ? "All rows qualify on cost, so the choice is a straight trade between cost and earnings." : `Rows over the limit: ${rows.filter((r) => !ok.includes(r)).map((r) => `${r.id} (${r.cost.toFixed(1)})`).join(", ")}.`}`;
  }
  const closest = rows.reduce((a, b) => (b.cost < a.cost ? b : a));
  return `**Reading:** no row keeps honest-work cost at or under ${HONEST_COST_MARK_POINTS} points. The closest is **${closest.id}** at ${closest.cost.toFixed(1)} points (${what} ${closest.odd.toFixed(1)} points in total).`;
}
md.push(pickReading(tg.map((r) => ({ id: r.id, cost: r.cost, s7: r.s7, odd: r.pad + r.paste })), "padding plus paste earnings"), "");

// ---- Docs: insert rule I2, per-day cap 3000 / 6000 / 10000 ----
md.push(`### Docs: insert rule I2 (T=${TUNING_DOCS_INSERT_T}, F=${TUNING_DOCS_INSERT_F}), per-day cap ${TUNING_DOCS_DAY_CAPS.join(" / ")} characters (D3 / D6 / D10)`, "");
md.push("| Variant | S5 repeated | S6 one 20,000 insert | S6b same text, 50 inserts | S9 honest 6,000 | S9 cost (points) | S7 largest move (points) | Earns S5 / S6 / S6b (points) |", "|---|---|---|---|---|---|---|---|");
const weakLen = steadyDocs(3, 2, 2).inserts.length;
function tuneDocs(members: DocsMember[], dayCapChars: number | null) {
  const opts = { insertFullChars: TUNING_DOCS_INSERT_T, insertFactor: TUNING_DOCS_INSERT_F, dayCap: dayCapChars !== null, dayCapChars: dayCapChars ?? undefined };
  const t = scoreDocs(members, "today", DEADLINE);
  const p = scoreDocs(members, "proposed", DEADLINE, opts);
  const stripped = members.map((m, i) => (i === D ? { ...m, inserts: m.inserts.slice(0, weakLen) } : m));
  const without = scoreDocs(stripped, "proposed", DEADLINE, opts).report.members[D].contributionShare;
  const moved = p.report.members.some((m, i) => (m.flags.length > 0) !== (t.report.members[i].flags.length > 0) || m.flags.join() !== t.report.members[i].flags.join());
  return {
    today: t.report.members[D].contributionShare, prop: p.report.members[D].contributionShare,
    earns: (p.report.members[D].contributionShare - without) * 100, moved,
    maxMove: Math.max(...p.report.members.map((m, i) => Math.abs(m.contributionShare - t.report.members[i].contributionShare))) * 100,
  };
}
const td: { id: string; cost: number; s7: number; odd: number; moved: boolean }[] = [];
const docRows: { id: string; cap: number | null }[] = [...TUNING_DOCS_VARIANTS.map((r) => ({ id: r.id, cap: r.dayCapChars as number | null })), { id: "off", cap: null }];
for (const r of docRows) {
  const c5 = tuneDocs(G.s5, r.cap), c6 = tuneDocs(G.s6, r.cap), c6b = tuneDocs(G.s6b, r.cap), c9 = tuneDocs(G.s9, r.cap), c7 = tuneDocs(G.s7docs, r.cap);
  const cost = (c9.today - c9.prop) * 100;
  if (r.cap !== null) td.push({ id: r.id, cost, s7: c7.maxMove, odd: c5.earns + c6.earns + c6b.earns, moved: c5.moved || c6.moved || c6b.moved || c9.moved || c7.moved });
  const f = (c: { today: number; prop: number }) => `${pct(c.today)}% -> ${pct(c.prop)}%`;
  md.push(`| **${r.id}**${r.cap === null ? " (no day cap, reference)" : ` (${r.cap.toLocaleString("en-US")})`} | ${f(c5)} | ${f(c6)} | ${f(c6b)} | ${f(c9)} | ${cost.toFixed(1)}${costMark(cost)} | ${c7.maxMove.toFixed(1)}${c7.maxMove <= GRID_BALANCED_MAX_MOVE_POINTS ? "" : " (over 1)"} | ${c5.earns.toFixed(1)} / ${c6.earns.toFixed(1)} / ${c6b.earns.toFixed(1)} |`);
}
md.push("", `Flag changes (Low contribution / Overload, any member) in S5, S6, S6b, S9, S7: ${td.map((r) => `${r.id} ${r.moved ? "yes, see the grid" : "none"}`).join("; ")}.`, "");
md.push(pickReading(td, "S5 + S6 + S6b earnings"), "");
md.push("Nothing here changes any score in the app. Adopting any rule needs its own approval and a scoring-rules version bump.", "");

const text = md.join("\n");
const out = resolve(dirname(fileURLToPath(import.meta.url)), "../../docs/STUDY_2C_STAGE1_GRID.md");
writeFileSync(out, text, "utf8");
console.log(text);
console.log(`\nWritten to ${out}`);
