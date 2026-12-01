import { applyDocsDayCap, DOCS_BLOCK_WEIGHTS, DOCS_HEADING_MAX_CHARS } from "@shared/docsRules.js";
import type { SlotInfo } from "./editReplay.js";
import type { SlotBlock } from "./docsBlocks.js";

// Rules v5, Docs side, the part that needs every member's surviving characters together: what counts toward
// retained text after the per-day cap, and which characters count toward the 30-character active-day rule.
// Plain arithmetic over the replay's slots; never reads the database and never calls AI.
//
// Per slot, `credit` (set by replayEditEvents) is the share of that character that counts after the repeated-text
// rule (0) and the insert rule (1, or less inside a very large single insert). `weight` is the edit-type weight.
// Per member per Manila day: the day's sum of weight x credit counts in full up to DOCS_DAY_CAP_CHARS, the rest at
// DOCS_OVER_CAP_FACTOR. Imported text goes through the same day cap; its share is scaled by the same ratio so the
// import-session estimate stays consistent with the capped total.
//
// Block types (optional second argument, one entry per slot, from docsBlocks.ts): list item 0.7, blockquote 0.3,
// body text 1.0. A heading counts only when the same member also wrote body text that same Manila day, and at most
// DOCS_HEADING_MAX_CHARS characters per heading per member per day; otherwise it is worth 0 (also toward the
// 30-character active-day rule). The block weight multiplies `weighted` only; the active-day count is not scaled by
// it. No entry for a slot (or no argument) = weight 1.0, the behaviour before block weights.

export interface MemberDocsCredit {
  /** Weighted retained characters after repeated-text, insert rule and day cap. Feeds weightedRetainedChars. */
  weighted: number;
  /** The imported part of `weighted` (same day-cap ratio applied). Feeds importedWeightedRetainedChars. */
  importedWeighted: number;
  /** Characters that count, per Manila day (credit-weighted). Feeds retainedCharsByDay (the 30-character day rule). */
  countedByDay: Record<string, number>;
  /** Weighted characters that were reduced (repeated text, large insert, day cap), before the day cap's own cut. */
  reducedByRepeated: number;
  reducedByInsertRule: number;
  reducedByDayCap: number;
}

export function computeDocsCredit(slots: readonly SlotInfo[], blocks?: readonly (SlotBlock | undefined)[] | null): Map<number, MemberDocsCredit> {
  interface DayAcc { raw: number; imported: number }
  const perMember = new Map<number, { days: Map<string, DayAcc>; counted: Record<string, number>; rep: number; ins: number }>();

  const bodyDays = new Set<string>(); // "userId|day" where the member has counted body text
  if (blocks) {
    slots.forEach((s, i) => {
      const b = blocks[i];
      if (b && b.kind !== "heading" && (s.credit ?? 1) > 0) bodyDays.add(`${s.userId}|${s.day}`);
    });
  }
  const headingCount = new Map<string, number>(); // "userId|day|headingId" -> characters seen

  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    const b = blocks?.[i];
    let blockWeight = 1;
    let headingFactor = 1;
    if (b) {
      if (b.kind === "listItem") blockWeight = DOCS_BLOCK_WEIGHTS.listItem;
      else if (b.kind === "quote") blockWeight = DOCS_BLOCK_WEIGHTS.quoteCaptionBoilerplate;
      else if (b.kind === "heading") {
        const key = `${s.userId}|${s.day}|${b.id}`;
        const n = (headingCount.get(key) ?? 0) + 1;
        headingCount.set(key, n);
        headingFactor = bodyDays.has(`${s.userId}|${s.day}`) && n <= DOCS_HEADING_MAX_CHARS ? 1 : 0;
      }
    }
    let m = perMember.get(s.userId);
    if (!m) {
      m = { days: new Map(), counted: {}, rep: 0, ins: 0 };
      perMember.set(s.userId, m);
    }
    const ruleCredit = s.credit ?? 1;
    const credit = ruleCredit * headingFactor;
    if (ruleCredit < 1) {
      if (s.creditReason === "repeated") m.rep += s.weight * (1 - ruleCredit);
      else m.ins += s.weight * (1 - ruleCredit);
    }
    const day = m.days.get(s.day) ?? { raw: 0, imported: 0 };
    day.raw += s.weight * blockWeight * credit;
    if (s.source === "IMPORT") day.imported += s.weight * blockWeight * credit;
    m.days.set(s.day, day);
    if (s.day && credit > 0) m.counted[s.day] = (m.counted[s.day] ?? 0) + credit;
  }

  const out = new Map<number, MemberDocsCredit>();
  for (const [userId, m] of perMember) {
    let weighted = 0;
    let importedWeighted = 0;
    let reducedByDayCap = 0;
    for (const d of m.days.values()) {
      const capped = applyDocsDayCap(d.raw);
      const ratio = d.raw > 0 ? capped / d.raw : 1;
      weighted += capped;
      importedWeighted += d.imported * ratio;
      reducedByDayCap += d.raw - capped;
    }
    out.set(userId, {
      weighted, importedWeighted, countedByDay: m.counted,
      reducedByRepeated: m.rep, reducedByInsertRule: m.ins, reducedByDayCap,
    });
  }
  return out;
}
