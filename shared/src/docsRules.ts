// Rules version 5, Docs side. Pure functions, no I/O. Moved from scripts/study-2c (same behaviour).
//
// ALL numbers here are OUR OWN DESIGN: STARTING VALUES, NO SOURCE (Panel 2C study, docs/STUDY_2C_STAGE1_GRID.md).
// They are fixed, not instructor settings.
import { capWithDiminishingReturns } from "./lineStructure.js";

/** STARTING VALUE, NO SOURCE. One insert counts in full up to this many characters. Size only, no paste flag. */
export const DOCS_INSERT_FULL_CHARS = 1500;
/** STARTING VALUE, NO SOURCE. Share of an insert's characters beyond DOCS_INSERT_FULL_CHARS that still counts. */
export const DOCS_INSERT_OVER_FACTOR = 0.25;
/** STARTING VALUE, NO SOURCE. Per member per Manila day, weighted characters counted in full. */
export const DOCS_DAY_CAP_CHARS = 6000;
/** STARTING VALUE, NO SOURCE. Share of weighted characters beyond the day cap that still counts. */
export const DOCS_OVER_CAP_FACTOR = 0.25;
/** STARTING VALUE, NO SOURCE. Text shorter than this (normalised) is never treated as "repeated". */
export const DOCS_REPEAT_MIN_CHARS = 20;
/** STARTING VALUE, NO SOURCE. A heading counts only up to this many characters (block weights, a later commit). */
export const DOCS_HEADING_MAX_CHARS = 80;
/** STARTING VALUES, NO SOURCE. Block-type weights (used from the block-weights commit on). */
export const DOCS_BLOCK_WEIGHTS = {
  heading: 1.0, // only counts when body text follows it the same day, and is capped by DOCS_HEADING_MAX_CHARS
  sentence: 1.0,
  listItem: 0.7,
  quoteCaptionBoilerplate: 0.3,
  emptyRepeatedFormatOnly: 0,
} as const;

/** trim, lowercase, collapse whitespace. */
export function normalizeText(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

/** The insert rule on its own: characters that count for ONE insert of `chars` characters. */
export function applyInsertRule(chars: number, fullChars: number = DOCS_INSERT_FULL_CHARS, factor: number = DOCS_INSERT_OVER_FACTOR): number {
  return chars <= fullChars ? chars : fullChars + (chars - fullChars) * factor;
}

/** Fraction (0..1) of an insert's characters that count under the insert rule. */
export function insertCountFraction(chars: number): number {
  return chars <= 0 ? 0 : applyInsertRule(chars) / chars;
}

/**
 * Repeated-text rule, per insert (not per paragraph). Returns true when this insert's normalised text is at least
 * DOCS_REPEAT_MIN_CHARS long and `seen` already holds it (same member); otherwise remembers it and returns false.
 * `seen` is that member's own set; call once per insert, in time order.
 */
export function isRepeatedInsert(text: string, seen: Set<string>): boolean {
  const norm = normalizeText(text);
  if (norm.length < DOCS_REPEAT_MIN_CHARS) return false;
  if (seen.has(norm)) return true;
  seen.add(norm);
  return false;
}

/** Per-day cap: a day's weighted characters count in full up to DOCS_DAY_CAP_CHARS, the rest at DOCS_OVER_CAP_FACTOR. */
export function applyDocsDayCap(weightedForDay: number, cap: number = DOCS_DAY_CAP_CHARS, factor: number = DOCS_OVER_CAP_FACTOR): number {
  return capWithDiminishingReturns(weightedForDay, cap, factor);
}

// ---- Pure reference implementation over a member's insert list (used by the study and the tests). ----

export type BlockType = "heading" | "sentence" | "listItem" | "quote" | "caption" | "boilerplate";

export interface DocInsert {
  day: string;   // Asia/Manila day, YYYY-MM-DD
  iso: string;   // session start timestamp
  block: BlockType;
  text: string;
}

function blockWeight(b: BlockType): number {
  if (b === "heading") return DOCS_BLOCK_WEIGHTS.heading;
  if (b === "sentence") return DOCS_BLOCK_WEIGHTS.sentence;
  if (b === "listItem") return DOCS_BLOCK_WEIGHTS.listItem;
  return DOCS_BLOCK_WEIGHTS.quoteCaptionBoilerplate;
}

export interface DocsAdjusted {
  weightedChars: number;                      // after repeat rule, block weights and the per-day cap
  countedCharsByDay: Record<string, number>;  // chars that still count (feeds the 30-char active-day rule)
  sessionDates: string[];                     // inserts with at least one counted character
  repeatedChars: number;                      // characters dropped by the repeat rule
  beforeDayCap: number;                       // weighted chars before the per-day cap
}

export interface DocsOptions {
  /** Insert rule: one insert counts in full up to this many characters, the rest at insertFactor. Off when undefined. */
  insertFullChars?: number;
  insertFactor?: number;
  /** false switches the per-day cap off. Default true. */
  dayCap?: boolean;
  /** Characters counted in full per member per day (default DOCS_DAY_CAP_CHARS). The rest counts at DOCS_OVER_CAP_FACTOR. */
  dayCapChars?: number;
}

/**
 * Reference rules over one member's inserts, in order. Repeated text counts once; a heading counts only if a non-heading
 * insert by the same member follows it the same day, and only up to DOCS_HEADING_MAX_CHARS; block weights apply; then
 * the per-day cap. (The app's replay applies the repeat rule, the insert rule and the day cap; block weights are added
 * from the saved document in a later step.)
 */
export function adjustDocsInserts(inserts: readonly DocInsert[], opts: DocsOptions = {}): DocsAdjusted {
  const seen = new Set<string>();
  const byDay = new Map<string, number>();
  const counted: Record<string, number> = {};
  const sessionDates: string[] = [];
  let repeatedChars = 0;

  inserts.forEach((ins, i) => {
    const norm = normalizeText(ins.text);
    let chars = norm.length === 0 ? 0 : ins.text.trim().length;
    if (chars > 0 && isRepeatedInsert(ins.text, seen)) { repeatedChars += chars; chars = 0; }
    if (chars > 0 && ins.block === "heading") {
      const bodyFollows = inserts.slice(i + 1).some((n) => n.day === ins.day && n.block !== "heading" && n.text.trim().length > 0);
      chars = bodyFollows ? Math.min(chars, DOCS_HEADING_MAX_CHARS) : 0;
    }
    if (chars > 0 && opts.insertFullChars !== undefined) chars = applyInsertRule(chars, opts.insertFullChars, opts.insertFactor ?? 1);
    if (chars > 0) {
      counted[ins.day] = (counted[ins.day] ?? 0) + chars;
      byDay.set(ins.day, (byDay.get(ins.day) ?? 0) + chars * blockWeight(ins.block));
      if (!sessionDates.includes(ins.iso)) sessionDates.push(ins.iso); // inserts sharing a timestamp are one session
    }
  });

  let weightedChars = 0;
  let beforeDayCap = 0;
  for (const v of byDay.values()) {
    beforeDayCap += v;
    weightedChars += opts.dayCap === false ? v : applyDocsDayCap(v, opts.dayCapChars ?? DOCS_DAY_CAP_CHARS);
  }
  return { weightedChars, countedCharsByDay: counted, sessionDates, repeatedChars, beforeDayCap };
}
