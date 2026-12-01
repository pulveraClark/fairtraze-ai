// Rule C (Docs). Pure functions over a member's insert events.
import {
  DOCS_BLOCK_WEIGHTS, DOCS_DAY_CAP_CHARS, DOCS_OVER_CAP_FACTOR, DOCS_REPEAT_MIN_CHARS, DOCS_HEADING_MAX_CHARS,
} from "./constants.js";
import { capWithDiminishingReturns } from "./lineWeights.js";

export type BlockType = "heading" | "sentence" | "listItem" | "quote" | "caption" | "boilerplate";

export interface DocInsert {
  day: string;   // Asia/Manila day, YYYY-MM-DD
  iso: string;   // session start timestamp
  block: BlockType;
  text: string;
}

/** trim, lowercase, collapse whitespace. */
export function normalizeText(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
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

/**
 * Repeated text counts once per member: a paragraph (normalised) of at least DOCS_REPEAT_MIN_CHARS that the
 * same member already inserted counts 0 the next time. A heading counts only if a non-heading insert by the
 * same member follows it the same day, and only up to DOCS_HEADING_MAX_CHARS. Block weights apply, then the
 * per-day cap (full up to DOCS_DAY_CAP_CHARS, the rest at DOCS_OVER_CAP_FACTOR).
 */
export interface DocsOptions {
  /** Insert rule (grid only): one insert counts in full up to this many characters, the rest at insertFactor. Size only, no paste flag. */
  insertFullChars?: number;
  insertFactor?: number;
  /** false switches the per-day cap off (grid only). Default true = the Stage 1 proposal. */
  dayCap?: boolean;
  /** Characters counted in full per member per day (default DOCS_DAY_CAP_CHARS = 3,000). The rest counts at DOCS_OVER_CAP_FACTOR. */
  dayCapChars?: number;
}

/** The insert rule on its own: characters that count for ONE insert of `chars` characters. */
export function applyInsertRule(chars: number, fullChars: number, factor: number): number {
  return chars <= fullChars ? chars : fullChars + (chars - fullChars) * factor;
}

export function adjustDocsInserts(inserts: readonly DocInsert[], opts: DocsOptions = {}): DocsAdjusted {
  const seen = new Set<string>();
  const byDay = new Map<string, number>();
  const counted: Record<string, number> = {};
  const sessionDates: string[] = [];
  let repeatedChars = 0;

  inserts.forEach((ins, i) => {
    const norm = normalizeText(ins.text);
    let chars = norm.length === 0 ? 0 : ins.text.trim().length;
    if (chars > 0 && norm.length >= DOCS_REPEAT_MIN_CHARS) {
      if (seen.has(norm)) { repeatedChars += chars; chars = 0; } else seen.add(norm);
    }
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
    weightedChars += opts.dayCap === false ? v : capWithDiminishingReturns(v, opts.dayCapChars ?? DOCS_DAY_CAP_CHARS, DOCS_OVER_CAP_FACTOR);
  }
  return { weightedChars, countedCharsByDay: counted, sessionDates, repeatedChars, beforeDayCap };
}
