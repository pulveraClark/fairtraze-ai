import { applyDocsDayCap } from "@shared/docsRules.js";
import type { SlotInfo } from "./editReplay.js";

// Rules v5, Docs side, the part that needs every member's surviving characters together: what counts toward
// retained text after the per-day cap, and which characters count toward the 30-character active-day rule.
// Plain arithmetic over the replay's slots; never reads the database and never calls AI.
//
// Per slot, `credit` (set by replayEditEvents) is the share of that character that counts after the repeated-text
// rule (0) and the insert rule (1, or less inside a very large single insert). `weight` is the edit-type weight.
// Per member per Manila day: the day's sum of weight x credit counts in full up to DOCS_DAY_CAP_CHARS, the rest at
// DOCS_OVER_CAP_FACTOR. Imported text goes through the same day cap; its share is scaled by the same ratio so the
// import-session estimate stays consistent with the capped total.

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

export function computeDocsCredit(slots: readonly SlotInfo[]): Map<number, MemberDocsCredit> {
  interface DayAcc { raw: number; imported: number }
  const perMember = new Map<number, { days: Map<string, DayAcc>; counted: Record<string, number>; rep: number; ins: number }>();

  for (const s of slots) {
    let m = perMember.get(s.userId);
    if (!m) {
      m = { days: new Map(), counted: {}, rep: 0, ins: 0 };
      perMember.set(s.userId, m);
    }
    const credit = s.credit ?? 1;
    if (credit < 1) {
      if (s.creditReason === "repeated") m.rep += s.weight * (1 - credit);
      else m.ins += s.weight * (1 - credit);
    }
    const day = m.days.get(s.day) ?? { raw: 0, imported: 0 };
    day.raw += s.weight * credit;
    if (s.source === "IMPORT") day.imported += s.weight * credit;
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
