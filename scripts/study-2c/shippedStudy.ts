// Read-only. Re-scores the study scenarios under the SHIPPED rules v5 and prints a Markdown table.
// `npx tsx scripts/study-2c/shippedStudy.ts`. It writes no file and touches no database or network.
// "Stage 1 proposal" = the earlier study rules (GitHub per-commit cap 400 then day cap 400, factor 0.25, no comment cap;
// Docs day cap 3,000, no insert limit). "Shipped v5" = GitHub day cap 600, factor 0.10, comment/import cap 30%;
// Docs insert limit 1,500 at 0.25, Docs day cap 6,000 at 0.25 (read from shared/).
import { buildScenarios, buildGridScenarios, DEADLINE } from "./synthetic.js";
import { scoreGithub, scoreDocs } from "./engine.js";
import { GITHUB_DAY_CAP_LINES, GITHUB_OVER_CAP_FACTOR } from "../../shared/src/lineStructure.js";
import { DOCS_INSERT_FULL_CHARS, DOCS_INSERT_OVER_FACTOR, DOCS_DAY_CAP_CHARS } from "../../shared/src/docsRules.js";

const shippedGh = { rule: "dayOnly" as const, cap: GITHUB_DAY_CAP_LINES, factor: GITHUB_OVER_CAP_FACTOR, commentCap: true };
const shippedDocs = { insertFullChars: DOCS_INSERT_FULL_CHARS, insertFactor: DOCS_INSERT_OVER_FACTOR, dayCapChars: DOCS_DAY_CAP_CHARS };

type M = { studentName: string; contributionShare: number; flags: string[] };
type R = { members: M[] };
const pct = (x: number) => (x * 100).toFixed(1) + "%";
const short = (f: string) => (f === "free-rider" || f === "inactive" ? "Low contribution" : f === "overload" ? "Overload" : f);
const flagText = (r: R) => {
  const parts = r.members.filter((m) => m.flags.length).map((m) => `${m.studentName.replace("Member ", "")}: ${[...new Set(m.flags.map(short))].join(", ")}`);
  return parts.length ? parts.join("; ") : "none";
};
// Low contribution / Overload only: deadline-driven is the same in every column and is not a change.
const keyFlags = (r: R) => r.members.map((m) => m.flags.filter((f) => f !== "deadline-driven").map(short).sort().join("+")).join("|");
let anyFlagChange = false;

function row(label: string, subject: number, today: R, old: R, ship: R): string {
  const changed = keyFlags(today) !== keyFlags(ship) || keyFlags(old) !== keyFlags(ship);
  if (changed) anyFlagChange = true;
  const diff = (ship.members[subject].contributionShare - old.members[subject].contributionShare) * 100;
  return `| ${label} | ${pct(today.members[subject].contributionShare)} | ${pct(old.members[subject].contributionShare)} | ${pct(ship.members[subject].contributionShare)} | ${diff >= 0 ? "+" : ""}${diff.toFixed(1)} | ${flagText(ship)} |`;
}

const out: string[] = [
  "| Scenario (member D) | Today (v4) | Stage 1 proposal | Shipped v5 | Difference (points) | Flags under shipped v5 |",
  "|---|---|---|---|---|---|",
];
for (const s of buildScenarios()) {
  const subject = s.subject ?? 3;
  if (s.github) {
    out.push(row(`S${s.id} ${s.title}${s.docs ? " (GitHub)" : ""}`, subject,
      scoreGithub(s.github, "today", DEADLINE).report, scoreGithub(s.github, "proposed", DEADLINE).report,
      scoreGithub(s.github, "proposed", DEADLINE, false, shippedGh).report));
  }
  if (s.docs) {
    out.push(row(`S${s.id} ${s.title}${s.github ? " (Docs)" : ""}`, subject,
      scoreDocs(s.docs, "today", DEADLINE).report, scoreDocs(s.docs, "proposed", DEADLINE).report,
      scoreDocs(s.docs, "proposed", DEADLINE, shippedDocs).report));
  }
}
const G = buildGridScenarios();
out.push(row("S8 Honest heavy day (GitHub)", G.subject,
  scoreGithub(G.s8, "today", DEADLINE).report, scoreGithub(G.s8, "proposed", DEADLINE).report,
  scoreGithub(G.s8, "proposed", DEADLINE, false, shippedGh).report));
for (const [name, m] of [["S5 repeated paragraph, grid version (Docs)", G.s5], ["S6 one 20,000-character insert (Docs)", G.s6], ["S6b same text in 50 inserts (Docs)", G.s6b], ["S9 honest 6,000 characters (Docs)", G.s9], ["S7 balanced team, grid version (Docs)", G.s7docs]] as const) {
  out.push(row(name, G.subject, scoreDocs([...m], "today", DEADLINE).report, scoreDocs([...m], "proposed", DEADLINE).report, scoreDocs([...m], "proposed", DEADLINE, shippedDocs).report));
}
console.log(out.join("\n"));
console.log(`\nLow contribution / Overload flag changes (today, Stage 1 proposal and shipped v5 compared): ${anyFlagChange ? "YES, see rows" : "none"}`);
