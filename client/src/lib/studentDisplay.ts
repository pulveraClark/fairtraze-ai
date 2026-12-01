// Display wording for student-facing screens. Display mapping only. The team-health label and the Gini
// value are never sent to a student: the server sends one plain evenness word (even / a-bit-uneven /
// very-uneven) and this file turns it into a sentence. Instructors keep the original terms.
import { isLowContributionFlag, LOW_CONTRIBUTION_LABEL } from "./flagLabel";

/** "free-rider" and "inactive" read as "Low contribution" (the word every role sees); other flags keep their names here. */
export function studentFlagLabel(flag: string): string {
  return isLowContributionFlag(flag) ? LOW_CONTRIBUTION_LABEL : flag;
}

/** Student-facing labels for a list of flags, without repeats (both of the two above map to one label). */
export function studentFlagLabels(flags: readonly string[]): string[] {
  return [...new Set(flags.map(studentFlagLabel))];
}

const HEALTH_WORDS: Record<string, string> = {
  even: "Work is evenly shared",
  "a-bit-uneven": "Work is a bit uneven",
  "very-uneven": "Work is very uneven",
};

const EVENNESS_LINE: Record<string, string> = {
  even: "No one is far above or below the others.",
  "a-bit-uneven": "Some members are a bit above or below the others.",
  "very-uneven": "Some members are far above or below the others.",
};

/** The one plain line under the evenness chip, finishing the sentence the chip starts ("Work is evenly shared"). */
export function evennessLine(evenness: string): string {
  return EVENNESS_LINE[evenness] ?? "";
}

/** Plain words for the evenness word on student screens ("a-bit-uneven" becomes "Work is a bit uneven"). */
export function studentHealthLabel(evenness: string): string {
  return HEALTH_WORDS[evenness] ?? evenness;
}

// ── Popover text for the team balance pill (students and leaders) ───────────────────────────────────
// Built on the client from numbers already on the page, never from a new field. By design it carries no Gini value,
// band, threshold, "risk"/"Healthy"/"Moderate"/"index" wording and no member name. Numbers appear only when the page
// already shows every member's share (the leader's team view); everyone else gets one plain sentence. For Combined
// groups the shares are the overall (GitHub plus Docs blend) shares.
export const STUDENT_BALANCE_FOOTER = "Based on recorded GitHub and Docs activity. Not a grade.";

const NO_NUMBERS_SENTENCE: Record<string, string> = {
  "very-uneven": "A few members have much larger shares than the rest.",
  "a-bit-uneven": "Some members have larger shares than others.",
  even: "Shares are close to equal.",
};

const pctText = (percent: number) => `${+percent.toFixed(1)}%`;

export interface StudentBalanceReason { label: string; detail: string | null; footer: string }

/**
 * `shares` are 0-1 overall shares of ALL members, or null when the page does not show them (a plain member, the class
 * page, the dashboard). `noActivity` gives the label plus footer only.
 */
export function studentBalanceReason(evenness: string, shares: readonly number[] | null, memberCount: number, noActivity = false): StudentBalanceReason {
  const label = studentHealthLabel(evenness);
  if (noActivity) return { label, detail: null, footer: STUDENT_BALANCE_FOOTER };
  if (shares && shares.length > 0 && memberCount > 0) {
    const biggest = Math.max(...shares) * 100;
    const smallest = Math.min(...shares) * 100;
    return { label, detail: `The biggest share is ${pctText(biggest)} and the smallest is ${pctText(smallest)}. An equal share is ${pctText(100 / memberCount)}.`, footer: STUDENT_BALANCE_FOOTER };
  }
  return { label, detail: NO_NUMBERS_SENTENCE[evenness] ?? null, footer: STUDENT_BALANCE_FOOTER };
}

/** The one calm line above a student's flags on early data. Never accusatory; null when no tag applies. */
export function earlyDataFlagsNote(level: "low" | "medium" | "high" | "final" | null | undefined): string | null {
  if (level === "low") return "This is early data, so these notes may change as more work is recorded.";
  if (level === "medium") return "These notes may change as more work is recorded.";
  return null;
}

/** The one note under the AI parts of the leader's Team overview card. Replaces the five earlier disclaimers. */
export const AI_CARD_NOTE = "AI findings can be wrong and are not a grade.";
