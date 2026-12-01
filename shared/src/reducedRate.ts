// Rules v5, display only. Which parts of a member's work were counted at a reduced rate, and why.
// Never read by scoring, flags, Gini, team health or the AI prompt: it is stored beside the member in
// Report.content so the report can say "Part of this work was counted at a reduced rate."
//
// The amounts are in the same units the score uses (weighted lines for GitHub, weighted characters for Docs).
// The thresholds below are STARTING VALUES, NO SOURCE: they only decide whether the one line is shown.

export type ReducedReason = "day-cap" | "comment-cap" | "large-insert" | "repeated-text";

export interface ReducedRate {
  githubWeightedLines?: number;
  docsChars?: number;
  reasons: ReducedReason[];
}

/** The reduced amount must be at least this share of what the member produced before any reduction... */
export const REDUCED_MIN_SHARE = 0.1;
/** ...and at least this many weighted lines (GitHub) / weighted characters (Docs). */
export const REDUCED_MIN_GITHUB_LINES = 50;
export const REDUCED_MIN_DOCS_CHARS = 300;
/** A reason is listed when it accounts for at least this share of the total reduction. */
const REASON_MIN_SHARE_OF_REDUCTION = 0.1;

const round1 = (n: number) => Math.round(n * 10) / 10;

function build(
  before: number,
  parts: ReadonlyArray<readonly [ReducedReason, number]>,
  minAbsolute: number,
): { total: number; reasons: ReducedReason[] } | undefined {
  const total = parts.reduce((s, [, v]) => s + Math.max(0, v), 0);
  if (before <= 0 || total < minAbsolute || total < REDUCED_MIN_SHARE * before) return undefined;
  const reasons = parts.filter(([, v]) => v > 0 && v >= REASON_MIN_SHARE_OF_REDUCTION * total).map(([r]) => r);
  return { total, reasons };
}

/** GitHub: `before` = weighted lines before the comment/import cap and the day cap (after the impact multiplier). */
export function githubReducedRate(i: { before: number; commentCapLoss: number; dayCapLoss: number }): ReducedRate | undefined {
  const r = build(i.before, [["comment-cap", i.commentCapLoss], ["day-cap", i.dayCapLoss]], REDUCED_MIN_GITHUB_LINES);
  return r ? { githubWeightedLines: round1(r.total), reasons: r.reasons } : undefined;
}

/** Docs: `weighted` = weighted characters that counted; the three losses come from computeDocsCredit. */
export function docsReducedRate(i: { weighted: number; repeated: number; insertRule: number; dayCap: number }): ReducedRate | undefined {
  const before = i.weighted + Math.max(0, i.repeated) + Math.max(0, i.insertRule) + Math.max(0, i.dayCap);
  const r = build(
    before,
    [["repeated-text", i.repeated], ["large-insert", i.insertRule], ["day-cap", i.dayCap]],
    REDUCED_MIN_DOCS_CHARS,
  );
  return r ? { docsChars: round1(r.total), reasons: r.reasons } : undefined;
}

/** Any member shape (GitHub, Docs or Combined with nested github/document): is there a reduced-rate record? */
export function hasReducedRate(member: unknown): boolean {
  const m = member as { reducedRate?: unknown; github?: { reducedRate?: unknown } | null; document?: { reducedRate?: unknown } | null } | null;
  return !!(m && (m.reducedRate || m.github?.reducedRate || m.document?.reducedRate));
}

/** The one sentence shown to instructors and, on their own row only, to students. No numbers, no reasons. */
export const REDUCED_RATE_LINE = "Part of this work was counted at a reduced rate.";
