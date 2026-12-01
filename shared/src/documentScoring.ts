import type {
  RawDocumentMemberStats, DocumentScoredMember, TeamReport, TeamHealth,
  DocumentScoringWeights, ScoringThresholds, Flag,
} from "./types.js";
import { countDistinctAnalysisDays } from "./analysisDay.js";
import { gini, round3, DEFAULT_THRESHOLDS, HEALTHY_GINI_THRESHOLD, MODERATE_RISK_GINI_THRESHOLD } from "./scoring.js";

import { DOCUMENT_DEFAULT_WEIGHTS, resolveDocumentWeights } from "./weights.js";
import { IMAGE_CREDIT_CHARS, DEFAULT_DOCS_IMAGE_LIMIT, applyImageLimit, resolveDocsImageLimit } from "./imageCredit.js";
export { DOCUMENT_DEFAULT_WEIGHTS };

// A day counts as an "active day" only if the member wrote at least this many characters that day
// that are still in the final document (retained). One place for the threshold.
export const MIN_ACTIVE_DAY_RETAINED_CHARS = 30;

/**
 * Active days for one member: Asia/Manila days with >= MIN_ACTIVE_DAY_RETAINED_CHARS retained
 * characters. Falls back to the distinct session-start days when per-day retention is not supplied.
 */
export function countActiveDays(m: Pick<RawDocumentMemberStats, "sessionDates" | "retainedCharsByDay">): number {
  if (!m.retainedCharsByDay) return countDistinctAnalysisDays(m.sessionDates);
  return Object.values(m.retainedCharsByDay).filter((n) => n >= MIN_ACTIVE_DAY_RETAINED_CHARS).length;
}

// Reference volume for converting imported character count into proportional "phantom" session
// credit (step 3, docx-import hybrid policy) — see computeDocumentTeamReport's logSessions.
export const TYPICAL_SESSION_CHARS_DEFAULT = 600;

export function computeDocumentTeamReport(
  rawMembers: RawDocumentMemberStats[],
  weightsInput: DocumentScoringWeights = DOCUMENT_DEFAULT_WEIGHTS,
  thresholds: ScoringThresholds = DEFAULT_THRESHOLDS,
  deadline?: number | null,
  typicalSessionChars: number = TYPICAL_SESSION_CHARS_DEFAULT,
  // Per-member cap on counted images: 3, 5, 10 or null (no limit). Default 5.
  imageLimit: number | null = DEFAULT_DOCS_IMAGE_LIMIT
): TeamReport<DocumentScoredMember> {
  // Invalid weights (not 0-1, or not adding up to 1.00) fall back to the defaults with a warning.
  const weights = resolveDocumentWeights(weightsInput);
  const limit = resolveDocsImageLimit(imageLimit);
  if (rawMembers.length === 0) {
    return { members: [], memberCount: 0, gini: 0, teamHealth: "Healthy", deadlineWindowBasis: "activity-span" };
  }

  const memberCount = rawMembers.length;
  const equalShare = 1 / memberCount;

  const baseStats = rawMembers.map((m) => {
    const selfChurnRatio = m.totalInsertedChars > 0
      ? Math.min(1, Math.max(0, m.selfDeletedChars / m.totalInsertedChars))
      : 0;
    // Edit-type weighting (Step 4b) is applied before the self-churn discount, replacing the
    // unweighted retainedChars input from Step 4. Falls back to retainedChars when absent so
    // existing callers/tests without the new field are unaffected.
    const weightedRetainedChars = m.weightedRetainedChars ?? m.retainedChars;
    // Images add to the retained-text term only, after the self-churn discount (an image that is
    // still in the document was not deleted). They never touch sessions or active days.
    const countedImageCount = applyImageLimit(m.countedImageCount ?? 0, limit);
    const effectiveRetainedChars = weightedRetainedChars * (1 - 0.5 * selfChurnRatio) + countedImageCount * IMAGE_CREDIT_CHARS;
    const editTypeBreakdown = m.editTypeBreakdown ?? { substantive: 0, revision: 0, formatting: 0, trivial: 0 };
    const liveSessionCount = m.liveSessionCount ?? m.sessionCount;
    const importedRetainedChars = m.importedRetainedChars ?? 0;
    const importedWeightedRetainedChars = m.importedWeightedRetainedChars ?? 0;
    const insertedImageCount = m.insertedImageCount ?? 0;
    // Hybrid policy (step 3): real sessions count as before; imported volume converts into
    // proportional "phantom" session credit (importedWeightedRetainedChars / typicalSessionChars)
    // inside the same log-scale diminishing-returns treatment, rather than stacking a full
    // session's credit on top for the one bookkeeping EditSession row an import produces.
    const logSessions = Math.log(liveSessionCount + importedWeightedRetainedChars / typicalSessionChars + 1);
    const activeDays = countActiveDays(m);
    const churn = m.totalInsertedChars + m.totalDeletedChars;
    return { ...m, selfChurnRatio, effectiveRetainedChars, weightedRetainedChars, editTypeBreakdown, logSessions, activeDays, churn, importedRetainedChars, insertedImageCount, countedImageCount };
  });

  const totalLogSessions            = baseStats.reduce((s, m) => s + m.logSessions, 0);
  const totalEffectiveRetainedChars = baseStats.reduce((s, m) => s + m.effectiveRetainedChars, 0);
  const totalActiveDays             = baseStats.reduce((s, m) => s + m.activeDays, 0);

  const allTimestamps = rawMembers.flatMap((m) => m.sessionDates).map((d) => new Date(d).getTime());
  let phaseStart: number | null = null;
  let deadlineWindowBasis: "assignment-deadline" | "activity-span" = "activity-span";
  if (allTimestamps.length > 0) {
    const minTime = Math.min(...allTimestamps);
    if (deadline != null && deadline > minTime) {
      phaseStart = minTime + (2 / 3) * (deadline - minTime);
      deadlineWindowBasis = "assignment-deadline";
    } else {
      const maxTime = Math.max(...allTimestamps);
      const span = maxTime - minTime;
      if (span > 0) phaseStart = minTime + (2 / 3) * span;
    }
  }

  const withShares = baseStats.map((m) => {
    const sessionShare      = totalLogSessions > 0 ? m.logSessions / totalLogSessions : 0;
    const retainedTextShare = totalEffectiveRetainedChars > 0 ? m.effectiveRetainedChars / totalEffectiveRetainedChars : 0;
    const activeDaysShare   = totalActiveDays > 0 ? m.activeDays / totalActiveDays : 0;
    const contributionShare =
      weights.retainedText * retainedTextShare +
      weights.sessions     * sessionShare +
      weights.activeDays   * activeDaysShare;

    let lastPhaseRatio = 0;
    if (phaseStart !== null && m.sessionDates.length > 0) {
      const timestamps = m.sessionDates.map((d) => new Date(d).getTime());
      lastPhaseRatio = timestamps.filter((t) => t >= phaseStart!).length / timestamps.length;
    }
    return { ...m, sessionShare, retainedTextShare, activeDaysShare, contributionShare, lastPhaseRatio };
  });

  const giniValue = gini(withShares.map((m) => m.contributionShare));
  const teamHealth: TeamHealth =
    giniValue < HEALTHY_GINI_THRESHOLD ? "Healthy"
    : giniValue < MODERATE_RISK_GINI_THRESHOLD ? "Moderate Risk"
    : "High Risk";

  const members: DocumentScoredMember[] = withShares.map((m) => {
    const flags: Flag[] = [];
    if (m.sessionCount === 0) {
      flags.push("inactive");
    } else {
      if (m.contributionShare < thresholds.freeRider * equalShare) flags.push("free-rider");
      if (m.lastPhaseRatio > thresholds.deadlineDriven) flags.push("deadline-driven");
    }
    if (m.contributionShare > thresholds.overload * equalShare) flags.push("overload");

    return {
      studentName: m.studentName, userId: m.userId, githubUsername: m.githubUsername,
      sessionCount: m.sessionCount, totalInsertedChars: m.totalInsertedChars,
      totalDeletedChars: m.totalDeletedChars, retainedChars: m.retainedChars,
      effectiveRetainedChars: round3(m.effectiveRetainedChars), churn: m.churn,
      activeDays: m.activeDays, lastPhaseRatio: round3(m.lastPhaseRatio),
      sessionShare: round3(m.sessionShare), retainedTextShare: round3(m.retainedTextShare),
      activeDaysShare: round3(m.activeDaysShare), contributionShare: round3(m.contributionShare),
      selfChurnRatio: round3(m.selfChurnRatio), flags,
      weightedRetainedChars: round3(m.weightedRetainedChars),
      editTypeBreakdown: m.editTypeBreakdown,
      importedRetainedChars: m.importedRetainedChars,
      importNote: m.importedRetainedChars > 0
        ? `Includes ${m.importedRetainedChars} characters imported from .docx — session credit includes an estimate based on import volume; active-day count reflects only the day of upload, not offline drafting time.`
        : null,
      insertedImageCount: m.insertedImageCount,
      countedImageCount: m.countedImageCount,
      // Display only (rules v5): copied through, never read by any formula above.
      ...(m.reducedRate ? { reducedRate: m.reducedRate } : {}),
    };
  });

  return { members, memberCount, gini: round3(giniValue), teamHealth, deadlineWindowBasis };
}
