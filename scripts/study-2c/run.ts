// Runs the study. `npx tsx scripts/study-2c/run.ts` prints the tables and writes docs/STUDY_2C_STAGE1.md.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { computeCombinedTeamReport } from "../../shared/src/combinedScoring.js";
import { DEFAULT_THRESHOLDS, DEFAULT_WEIGHTS } from "../../shared/src/scoring.js";
import type { Flag, TeamReport } from "../../shared/src/types.js";
import {
  COMMIT_CAP_LINES, OVER_CAP_FACTOR, DAY_CAP_LINES, DOCS_DAY_CAP_CHARS, DOCS_OVER_CAP_FACTOR,
  DOCS_REPEAT_MIN_CHARS, DOCS_HEADING_MAX_CHARS, LINE_STRUCTURE_WEIGHTS, DOCS_BLOCK_WEIGHTS,
} from "./constants.js";
import { buildScenarios, DEADLINE, type Scenario } from "./synthetic.js";
import { scoreGithub, scoreDocs, commitValue, githubRaw, type GithubMember } from "./engine.js";
import { capWithDiminishingReturns } from "./lineWeights.js";
import { adjustDocsInserts } from "./docsRules.js";
import { narrate } from "./narratives.js";

import type { Table } from "./types.js";

const pct = (x: number) => (x * 100).toFixed(1) + "%";
const pts = (x: number) => (x >= 0 ? "+" : "") + (x * 100).toFixed(1);
const lc = (f: Flag[]) => f.includes("free-rider") || f.includes("inactive");
const ol = (f: Flag[]) => f.includes("overload");

function table(label: string, a: TeamReport<{ studentName: string; contributionShare: number; flags: Flag[] }>, b: TeamReport<{ studentName: string; contributionShare: number; flags: Flag[] }>): Table {
  return {
    label,
    rows: a.members.map((m, i) => ({
      name: m.studentName, today: m.contributionShare, proposed: b.members[i].contributionShare,
      lcToday: lc(m.flags), lcProp: lc(b.members[i].flags), olToday: ol(m.flags), olProp: ol(b.members[i].flags),
    })),
    giniToday: a.gini, giniProp: b.gini, healthToday: a.teamHealth, healthProp: b.teamHealth,
  };
}

const yn = (t: boolean, p: boolean) => (t === p ? (t ? "Yes, no change" : "No") : `${t ? "Yes" : "No"} -> ${p ? "Yes" : "No"}`);

function renderTable(t: Table): string {
  const out = [`**${t.label}**`, "", "| Member | Share today (v4) | Share proposed | Change (points) | Low contribution flag | Overload flag |", "|---|---|---|---|---|---|"];
  for (const r of t.rows) out.push(`| ${r.name} | ${pct(r.today)} | ${pct(r.proposed)} | ${pts(r.proposed - r.today)} | ${yn(r.lcToday, r.lcProp)} | ${yn(r.olToday, r.olProp)} |`);
  out.push("", `Gini (instructor view only, not shown to students): today ${t.giniToday.toFixed(3)} (${t.healthToday}), proposed ${t.giniProp.toFixed(3)} (${t.healthProp}).`, "");
  return out.join("\n");
}

import type { Extra } from "./types.js";

function runScenario(s: Scenario): Extra {
  const tables: Table[] = [];
  const facts: Record<string, number> = {};
  let ghT, ghP, dcT, dcP;
  if (s.github) {
    ghT = scoreGithub(s.github, "today", DEADLINE);
    ghP = scoreGithub(s.github, "proposed", DEADLINE);
    tables.push(table(s.docs ? "GitHub only" : "Shares (GitHub)", ghT.report, ghP.report));
    if (s.subject !== undefined) {
      const m = s.github[s.subject];
      const t = ghT.raw[s.subject], p = ghP.raw[s.subject];
      facts.weightedToday = t.weightedAdditions ?? 0;
      facts.weightedProposed = p.weightedAdditions ?? 0;
      facts.rawLines = m.commits.reduce((n, c) => n + c.files.reduce((k, f) => k + f.lines.length, 0), 0);
      const sT = ghT.report.members[s.subject], sP = ghP.report.members[s.subject];
      facts.commitShareToday = sT.commitShare; facts.commitSharePropd = sP.commitShare;
      facts.linesShareToday = sT.linesShare; facts.linesSharePropd = sP.linesShare;
      facts.activeDaysShareToday = sT.activeDaysShare; facts.activeDaysSharePropd = sP.activeDaysShare;
      facts.commitsD = m.commits.length;
      // The biggest single commit, uncapped vs capped
      const big = m.commits.map((c) => commitValue(c, "proposed").value);
      facts.biggestCommitProposedUncapped = Math.max(...big);
      facts.biggestCommitToday = Math.max(...m.commits.map((c) => commitValue(c, "today").value));
      const alt = scoreGithub(s.github, "proposed", DEADLINE, true);
      facts.altWeightedProposed = alt.raw[s.subject].weightedAdditions ?? 0;
      facts.altShare = alt.report.members[s.subject].contributionShare;
      facts.altLinesShare = alt.report.members[s.subject].linesShare;
      facts.altGini = alt.report.gini;
      if (s.stripFrom !== undefined) {
        const stripped = s.github.map((g, i) => (i === s.subject ? { ...g, commits: g.commits.slice(0, s.stripFrom) } : g));
        facts.ghWithoutToday = scoreGithub(stripped, "today", DEADLINE).report.members[s.subject].contributionShare;
        facts.ghWithoutProposed = scoreGithub(stripped, "proposed", DEADLINE).report.members[s.subject].contributionShare;
      }
    }
  }
  if (s.docs) {
    dcT = scoreDocs(s.docs, "today", DEADLINE);
    dcP = scoreDocs(s.docs, "proposed", DEADLINE);
    tables.push(table(s.github ? "Docs only" : "Shares (Docs)", dcT.report, dcP.report));
    if (s.subject !== undefined) {
      const m = s.docs[s.subject];
      const a = adjustDocsInserts(m.inserts);
      facts.docsTypedChars = m.inserts.reduce((n, i) => n + i.text.trim().length, 0);
      facts.docsRepeatedChars = a.repeatedChars;
      facts.docsWeightedToday = dcT.raw[s.subject].weightedRetainedChars ?? 0;
      facts.docsWeightedProposed = dcP.raw[s.subject].weightedRetainedChars ?? 0;
      facts.docsBeforeDayCap = a.beforeDayCap;
      if (s.stripFrom !== undefined) {
        const stripped = s.docs.map((d, i) => (i === s.subject ? { ...d, inserts: d.inserts.slice(0, s.stripFrom) } : d));
        facts.docsWithoutToday = scoreDocs(stripped, "today", DEADLINE).report.members[s.subject].contributionShare;
        facts.docsWithoutProposed = scoreDocs(stripped, "proposed", DEADLINE).report.members[s.subject].contributionShare;
      }
    }
  }
  if (s.github && s.docs && ghT && ghP && dcT && dcP) {
    const roster = s.github.map((g, i) => ({ userId: s.docs![i].userId, studentName: g.name, githubUsername: g.username }));
    const cT = computeCombinedTeamReport(roster, ghT.raw, ghT.report.members, dcT.raw, dcT.report.members, undefined, DEFAULT_THRESHOLDS, DEADLINE);
    const cP = computeCombinedTeamReport(roster, ghP.raw, ghP.report.members, dcP.raw, dcP.report.members, undefined, DEFAULT_THRESHOLDS, DEADLINE);
    tables.push(table("Combined (55% GitHub / 45% Docs)", cT, cP));
  }
  return { tables, facts };
}

const here = dirname(fileURLToPath(import.meta.url));
const scenarios = buildScenarios();
const md: string[] = [];

md.push("# Panel 2C, Stage 1: sensitivity study (read-only)", "");
md.push("**Question from the panel:** \"contribution percentage stays high if a lot of lines are added.\"", "");
md.push("This study changes **no** score in the app. It takes fixed, made-up data for a team of four (Members A to D), scores it with the real shared scoring code (\"today\", rules v4), and scores it again with three proposed fixes (\"proposed\"). Names are made up. No database, network or keys are used. Re-run with `npx tsx scripts/study-2c/run.ts`.", "");
md.push("## What was tested", "");
md.push("- **A. Structure-weighted lines** (idea from UnifIDE, Cabiso et al. 2026): definitions 2.0, control flow and return 1.5, literal assignment 0.8, imports and comments 0.3, empty / closing-only / no-letter lines 0, all other code 1.0. Replaces today's code 1.0 / comment 0.25 / blank 0. File-type weights, commit impact and the self-churn discount are kept.");
md.push(`- **B. Cap with diminishing returns:** the first ${COMMIT_CAP_LINES} weighted lines of a commit count in full, lines beyond count ${OVER_CAP_FACTOR * 100}%. The same cap applies to a member's total per Manila day (${DAY_CAP_LINES} in full, then ${OVER_CAP_FACTOR * 100}%).`);
md.push(`- **C. Docs:** a paragraph of ${DOCS_REPEAT_MIN_CHARS}+ characters counts once per member; a heading counts only when body text follows it that day (at most ${DOCS_HEADING_MAX_CHARS} characters); block weights (sentence 1.0, list item 0.7, quote/caption/boilerplate 0.3); per-day cap of ${DOCS_DAY_CAP_CHARS} weighted characters in full, then ${DOCS_OVER_CAP_FACTOR * 100}%. A write that is entirely repeated text no longer counts as a session.`, "");
md.push("**All constants are starting guesses with no source** (the 400, the 25%, the 3,000, the 20-character repeat minimum, the 80-character heading limit, and the line weights taken from the brief). Edit `scripts/study-2c/constants.ts` and re-run to see how the results move.", "");
md.push("## How \"today\" was computed (baseline truth check)", "");
md.push("- Shares, flags, Gini and team health come from the **real** `computeTeamReport`, `computeDocumentTeamReport` and `computeCombinedTeamReport` in `shared/` (imported, not copied). The proposed column calls the same functions with different inputs, so formulas, thresholds (free-rider < 0.5 of an equal share, overload > 1.75) and weights are identical.");
md.push("- The one piece rebuilt in the study is the assembly of `weightedAdditions`, because it lives in `server/src/lib/github.ts` (`fetchCommitDiffStats`, which needs Octokit and a database) and is not exported from `shared/`. It was read and mirrored in the same order: per file (code 1.0 / comment 0.25 / blank 0) x file-type weight, summed per commit, x commit-impact multiplier, summed over commits. The self-churn discount is applied later inside `computeTeamReport`, as in the app. A test checks a known commit against a hand calculation of that order. **Differences found: none that affect these results.** Two simplifications: synthetic data has no self-deleted lines (self-churn 0), and the server skips files with no patch while still counting them for commit impact; every study file has a patch.");
md.push("- Docs \"today\" is built from the synthetic inserts with a simplified edit-type weight (an insert of 30+ characters is substantive 1.0, shorter is revision 0.7); the real pipeline classifies each edit from its shape. All inserts are retained (nothing deleted).", "");
md.push("## Honest limits of the line classifier", "");
md.push("It uses regular expressions, not a parser, line by line, with a small state for block comments and docstrings. A triple-quoted string that is data is read as a comment. Minified code is one line. A language with no rules falls to 1.0. Someone who writes real-looking but useless statements (for example `if (x) {}`) still earns structure weight: this checks shape, not quality.", "");

const results: Extra[] = [];
for (const s of scenarios) {
  const r = runScenario(s);
  results.push(r);
  md.push(`## Scenario ${s.id}: ${s.title}`, "", `*Setup:* ${s.setup}`, "");
  for (const t of r.tables) md.push(renderTable(t));
  md.push("**What this shows**", "", narrate(s.id, r, results), "");
}

md.push("## Summary", "");
md.push(summary(results));

function summary(rs: Extra[]): string {
  const row = (i: number) => {
    const t = rs[i].tables[0];
    const d = t.rows[3];
    return `| ${scenarios[i].id}. ${scenarios[i].title} | ${pct(d.today)} | ${pct(d.proposed)} | ${pts(d.proposed - d.today)} |`;
  };
  const lines = ["Member D's share (the member the scenario is about; first table of each scenario; Combined is not used here):", "", "| Scenario | D today | D proposed | Change (points) |", "|---|---|---|---|"];
  for (let i = 0; i < 7; i++) lines.push(row(i));
  lines.push("", "Fix B limits how much one commit or one day can add; it does not remove commit-count or active-day effects. See scenario 4. Nothing here changes any score in the app; adopting any of it needs its own approval and a scoring-rules version bump.", "");
  return lines.join("\n");
}

const text = md.join("\n");
const out = resolve(here, "../../docs/STUDY_2C_STAGE1.md");
writeFileSync(out, text, "utf8");
console.log(text);
console.log(`\nWritten to ${out}`);
void DEFAULT_WEIGHTS; void LINE_STRUCTURE_WEIGHTS; void DOCS_BLOCK_WEIGHTS; void capWithDiminishingReturns; void githubRaw;
export type { GithubMember };
