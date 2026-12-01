// "What this shows" text per scenario. The wording is fixed; every number is read from the run, so the text
// stays true if you change a constant and re-run. (Sentences that describe a *kind* of result, for example
// "still earns points", were checked against the default constants; re-read them after changing constants.)
import type { Extra } from "./types.js";
import { COMMIT_CAP_LINES, OVER_CAP_FACTOR, DAY_CAP_LINES, DOCS_DAY_CAP_CHARS } from "./constants.js";
import { capWithDiminishingReturns } from "./lineWeights.js";

const p = (x: number) => (x * 100).toFixed(1);
const n = (x: number) => Math.round(x).toLocaleString("en-US");
const D = 3;

function maxMove(r: Extra): number {
  return Math.max(...r.tables.flatMap((t) => t.rows.map((row) => Math.abs(row.proposed - row.today))));
}
function flagChanges(r: Extra): string {
  const changes = r.tables.flatMap((t) => t.rows.filter((x) => x.lcToday !== x.lcProp || x.olToday !== x.olProp));
  return changes.length === 0 ? "No Low contribution or Overload flag changes." : `${changes.length} flag change(s); see the tables.`;
}

export function narrate(id: number, r: Extra, all: Extra[]): string {
  const f = r.facts;
  const t0 = r.tables[0];
  const d = t0.rows[D];

  if (id === 1) {
    return `With honest, steady work the two columns are almost the same. The largest move for any member is ${p(maxMove(r))} points. ${flagChanges(r)} The fixes do not punish normal work here.`;
  }

  if (id === 2) {
    return [
      `Without the padding, D would hold ${p(f.ghWithoutToday)}% today. With it, D holds ${p(d.today)}% (+${p(d.today - f.ghWithoutToday)} points), because today closing braces count as full code lines, comments count 0.25, and the lines of a block comment (which have no \`//\`) count as code.`,
      `With the proposed rules D holds ${p(d.proposed)}% (+${p(d.proposed - f.ghWithoutProposed)} points over the no-padding case). Blank lines, closing braces and block-comment continuation now count 0.3 or 0, so the 3,000 padding lines of each commit are worth about ${n(f.biggestCommitProposedUncapped)} weighted lines instead of about ${n(f.biggestCommitToday)}.`,
      `**Not fully fixed:** the padding still earns about ${p(d.proposed - f.ghWithoutProposed)} points. The reason is that comment lines are worth 0.3 under the brief's weights (today's rate is 0.25), so thousands of comment lines still add up. A cap on comment lines per commit, or a lower comment weight, would close this; it is not part of the brief, so it was not tried.`,
      `${flagChanges(r)} In this team D was not flagged for overload even before the fix (the limit is 175% of an equal share); with a smaller team or heavier padding the flag could appear today.`,
    ].join("\n\n");
  }

  if (id === 3) {
    const raw = f.biggestCommitProposedUncapped;
    const afterCommitCap = capWithDiminishingReturns(raw, COMMIT_CAP_LINES, OVER_CAP_FACTOR);
    const afterDayCap = capWithDiminishingReturns(afterCommitCap, DAY_CAP_LINES, OVER_CAP_FACTOR);
    return [
      `D's 5,000 lines of real working code are worth ${n(raw)} weighted lines under the structure weights (about ${(raw / 5000).toFixed(2)} per line: definitions count double, closing braces and blank lines count 0). The commit cap cuts that to ${n(afterCommitCap)} (${COMMIT_CAP_LINES} in full, ${OVER_CAP_FACTOR * 100}% of the rest), and the same-day cap, applied to that result, cuts it again to ${n(afterDayCap)}. D's total weighted lines go from ${n(f.weightedToday)} today to ${n(f.weightedProposed)}.`,
      `D's share goes from ${p(d.today)}% to ${p(d.proposed)}%. Without the paste D would hold ${p(f.ghWithoutProposed)}%, so **the paste still earns D ${p(d.proposed - f.ghWithoutProposed)} points** (today it earns ${p(d.today - f.ghWithoutToday)}).`,
      `**Not fully fixed:** this is working code, so the system cannot tell it is a paste, and part of it must count. Note the two caps are applied one after the other, so a single huge commit is reduced twice. If the day cap is instead applied to the day's raw total (the alternative, shown in scenario 4), the same paste leaves D at ${p(f.altShare)}% (${p(f.altShare - f.ghWithoutProposed)} points over the no-paste case, ${n(f.altWeightedProposed)} weighted lines in total).`,
      `${flagChanges(r)}`,
    ].join("\n\n");
  }

  if (id === 4) {
    const s3 = all[2];
    const d3 = s3.tables[0].rows[D];
    const f3 = s3.facts;
    const dCommit = 0.4 * (f.commitSharePropd - f3.commitSharePropd);
    const dLines = 0.4 * (f.linesSharePropd - f3.linesSharePropd);
    const dDays = 0.2 * (f.activeDaysSharePropd - f3.activeDaysSharePropd);
    const dToday = d.today - d3.today;
    return [
      `Splitting the same 5,000 lines into 8 commits on one day moves D from ${p(d3.today)}% to ${p(d.today)}% today (+${p(dToday)} points). **Today, all of that gain comes from the commit-count signal**: the lines are identical, and the log of the commit count rises. Under the proposed rules D goes from ${p(d3.proposed)}% (one commit) to ${p(d.proposed)}% (eight commits), **+${p(d.proposed - d3.proposed)} points, so splitting still helps noticeably**.`,
      `Where those points come from (proposed rules, contribution points = weight x change in that signal's share):`,
      `| Signal | Weight | D's share of the signal, 1 commit | 8 commits | Points gained |\n|---|---|---|---|---|\n| Commit count (log scale) | 0.4 | ${p(f3.commitSharePropd)}% | ${p(f.commitSharePropd)}% | +${p(dCommit)} |\n| Lines | 0.4 | ${p(f3.linesSharePropd)}% | ${p(f.linesSharePropd)}% | +${p(dLines)} |\n| Active days | 0.2 | ${p(f3.activeDaysSharePropd)}% | ${p(f.activeDaysSharePropd)}% | +${p(dDays)} |`,
      `The commit-count and active-day signals are **not touched by the caps**: the extra 8 commits add about ${p(dCommit)} points through commit count, and nothing through active days (it all happens on one day). The remaining ${p(dLines)} points come from the lines signal, and they are an effect of the order of the two caps: the single 5,000-line commit is cut by the commit cap and then by the day cap, while eight 625-line commits are cut less by the commit cap and are then limited once by the day cap (D's weighted lines: ${n(f3.weightedProposed)} in scenario 3, ${n(f.weightedProposed)} here).`,
      `**Alternative order (day cap on the day's raw total, no cap stacking):** the one commit and the eight commits then give the same weighted lines (${n(f.altWeightedProposed)}), D holds ${p(f3.altShare)}% (one commit) and ${p(f.altShare)}% (eight commits), and the only gain from splitting is the commit-count signal, **+${p(f.altShare - f3.altShare)} points**. This version does not reward splitting through the lines signal, but it lets the giant paste earn more (${p(f3.altShare - f3.ghWithoutProposed)} points over the no-paste case instead of ${p(d3.proposed - f3.ghWithoutProposed)}). Trade-off for you to decide.`,
      `Gini (instructor view only): today ${t0.giniToday.toFixed(3)}, proposed ${t0.giniProp.toFixed(3)}. ${flagChanges(r)}`,
    ].join("\n\n");
  }

  if (id === 5) {
    return [
      `D typed or pasted ${n(f.docsTypedChars)} characters, of which ${n(f.docsRepeatedChars)} (${Math.round((f.docsRepeatedChars / f.docsTypedChars) * 100)}%) are copies of a paragraph D already wrote. Today every copy counts, so D holds ${p(d.today)}% (without the pasting: ${p(f.docsWithoutToday)}%, so the pasting earns ${p(d.today - f.docsWithoutToday)} points).`,
      `With the repeat rule D's weighted retained text goes from ${n(f.docsWeightedToday)} to ${n(f.docsWeightedProposed)}, and D holds ${p(d.proposed)}% (${p(d.proposed - f.docsWithoutProposed)} points over the no-pasting case: the first copy of the paragraph still counts once, and the write still counts as one session).`,
      `The Gini value rises from ${t0.giniToday.toFixed(3)} to ${t0.giniProp.toFixed(3)}. This is the fix working: the team looks less even because D's real contribution is small, not because anything is wrong. D is close to the Low contribution line (12.5% for four members) but not flagged.`,
      `**Limit:** the rule matches the same text after trimming, lower-casing and collapsing spaces. If D changed one word in every copy, or pasted many different filler paragraphs, this rule would not catch it. ${flagChanges(r)}`,
    ].join("\n\n");
  }

  if (id === 6) {
    return [
      `D inserted ${n(f.docsTypedChars)} characters in total, nearly all in one sitting of different text. Today D holds ${p(d.today)}% (${p(d.today - f.docsWithoutToday)} points more than the ${p(f.docsWithoutToday)}% D would hold without the big insert).`,
      `With the proposed rules the day is capped at ${n(DOCS_DAY_CAP_CHARS)} weighted characters in full and ${OVER_CAP_FACTOR * 100}% of the rest: D's weighted retained text goes from ${n(f.docsWeightedToday)} to ${n(f.docsWeightedProposed)}, and D holds ${p(d.proposed)}%. **The big insert still earns ${p(d.proposed - f.docsWithoutProposed)} points**, because 25% of a very large block is still a lot of text.`,
      `**Not fully fixed:** text that is all different cannot be recognised as filler. A lower cap, a smaller beyond-the-cap factor, or a weaker per-day cap for a single insert would reduce it further. The existing "added in one go" hint for instructors remains the human check. ${flagChanges(r)}`,
    ].join("\n\n");
  }

  // id === 7
  return `For a balanced team the two columns are almost the same in GitHub (largest move ${p(Math.max(...r.tables[0].rows.map((x) => Math.abs(x.proposed - x.today))))} points), in Docs (${p(Math.max(...r.tables[1].rows.map((x) => Math.abs(x.proposed - x.today))))} points) and in the Combined blend (${p(Math.max(...r.tables[2].rows.map((x) => Math.abs(x.proposed - x.today))))} points). ${flagChanges(r)} The fixes do not punish normal work.`;
}
