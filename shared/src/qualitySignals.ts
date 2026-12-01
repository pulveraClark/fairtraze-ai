// "Quality signals" helpers: display wording and neutral labels only. Signals describe the KIND of work;
// they are never scores. Nothing in this file is imported by any scoring, flag, Gini or team-health code.

export interface ImpactMix { structural: number; functional: number; cosmetic: number; trivial: number }

/** A label needs at least this many sampled commits; fewer reads "Not enough data yet". */
export const KIND_MIN_COMMITS = 5;
/** Share (0-1) of sampled commits that must be of one side for a label other than "Mixed". */
export const KIND_MAJORITY = 0.6;

export type KindOfWork = "substantial" | "small" | "mixed" | "not-enough";

/** The one place the label rule is written. */
export function kindOfWork(mix: ImpactMix | null): KindOfWork {
  if (!mix) return "not-enough";
  const total = mix.structural + mix.functional + mix.cosmetic + mix.trivial;
  if (!(total >= KIND_MIN_COMMITS)) return "not-enough";
  if ((mix.structural + mix.functional) / total >= KIND_MAJORITY) return "substantial";
  if ((mix.cosmetic + mix.trivial) / total >= KIND_MAJORITY) return "small";
  return "mixed";
}

export const KIND_LABELS: Record<KindOfWork, string> = {
  substantial: "Mostly substantial changes",
  small: "Mostly small edits",
  mixed: "Mixed",
  "not-enough": "Not enough data yet",
};

export interface FileTypeLines { source?: number; test?: number; docs?: number; style?: number; config?: number; other?: number }

/** Percent (one decimal) of a member's counted lines that are in test files; null when they have no counted lines. */
export function testLineSharePct(b: FileTypeLines | null | undefined): number | null {
  if (!b) return null;
  const parts = [b.source, b.test, b.docs, b.style, b.config, b.other].map((n) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0));
  const total = parts.reduce((a, c) => a + c, 0);
  if (total <= 0) return null;
  return Math.round(((b.test && b.test > 0 ? b.test : 0) / total) * 1000) / 10;
}

export const QUALITY_HELP =
  "Signals describe the kind of work. They are not scores and do not change any result. " +
  "Tests shows how much of a member's counted lines are in test files. Many projects and assignments do not need tests, so none is not a fault, and it says nothing about how good any tests are. " +
  "Kind of work covers only the newest 100 sampled commits per member. " +
  "Tasks are the ones the team marked high-priority: planning notes, not proof of difficulty. " +
  "A section the team deleted is not counted as missing.";
