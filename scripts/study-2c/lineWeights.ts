// Rule A (structure-weighted lines) and Rule B (cap with diminishing returns).
// Since rules version 5 the adopted pieces live in shared/src/lineStructure.ts; this file re-exports them so the
// study keeps running unchanged, and keeps ONLY the study-only per-commit-cap variant (V0, not adopted).
import { COMMIT_CAP_LINES, OVER_CAP_FACTOR, DAY_CAP_LINES } from "./constants.js";
import { capWithDiminishingReturns as capShared } from "../../shared/src/lineStructure.js";

export {
  classifyStructure, capDayOnly, applyCommentImportCap,
  type LineKind, type LineCounts,
} from "../../shared/src/lineStructure.js";

/** Rule B (study default: the study's own per-commit cap numbers). */
export function capWithDiminishingReturns(value: number, cap: number = COMMIT_CAP_LINES, factor: number = OVER_CAP_FACTOR): number {
  return capShared(value, cap, factor);
}

/**
 * Per-commit cap, then the per-member per-day cap on the sum of that day's capped commits (study variant V0 only).
 * `commits` are one member's commit values (already file weight x commit impact), each with its Manila day.
 */
export function capCommitsAndDays(
  commits: readonly { day: string; value: number }[],
  /** false (default, the brief's order): cap each commit, then cap the day's sum of capped commits.
   *  true (alternative): cap only the day's raw total, so splitting a dump into commits changes nothing. */
  dayCapOnRawTotal = false,
): { total: number; perCommitOnly: number } {
  const byDay = new Map<string, number>();
  let perCommitOnly = 0;
  for (const c of commits) {
    const capped = capWithDiminishingReturns(c.value, COMMIT_CAP_LINES, OVER_CAP_FACTOR);
    perCommitOnly += capped;
    byDay.set(c.day, (byDay.get(c.day) ?? 0) + (dayCapOnRawTotal ? c.value : capped));
  }
  let total = 0;
  for (const v of byDay.values()) total += capWithDiminishingReturns(v, DAY_CAP_LINES, OVER_CAP_FACTOR);
  return { total, perCommitOnly };
}
