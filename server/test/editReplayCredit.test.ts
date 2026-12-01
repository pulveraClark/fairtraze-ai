import { describe, it, expect } from "vitest";
import type { EditEvent } from "@prisma/client";
import { replayEditEvents } from "../src/collab/editReplay.js";
import { DOCS_INSERT_FULL_CHARS, DOCS_INSERT_OVER_FACTOR } from "@shared/docsRules.js";

// Pure replay tests (no database) for the rules v5 per-character credit. A = 1, B = 2.
const A = 1, B = 2;
const T0 = Date.UTC(2026, 10, 10, 2, 0, 0);
let nextId = 1;
const ev = (e: Partial<EditEvent> & Pick<EditEvent, "userId" | "eventType" | "position" | "length">, at = T0): EditEvent =>
  ({ id: nextId++, documentId: 1, timestamp: new Date(at), editType: "SUBSTANTIVE", source: "LIVE", insertedText: null, deletedText: null, ...e }) as EditEvent;
const ins = (userId: number, position: number, text: string, at = T0) =>
  ev({ userId, eventType: "INSERT", position, length: text.length, insertedText: text }, at);
const del = (userId: number, position: number, text: string, at = T0) =>
  ev({ userId, eventType: "DELETE", position, length: text.length, deletedText: text }, at);

const SENTENCE = "This sentence is long enough to count.";

describe("replayEditEvents - Docs credit (rules v5)", () => {
  it("1. normal text keeps full credit", () => {
    const r = replayEditEvents([ins(A, 0, SENTENCE)]);
    expect(r.slots.every((s) => (s.credit ?? 1) === 1 && s.creditReason === undefined)).toBe(true);
  });

  it("2. the same member inserting the same text again (20+ chars) gets credit 0 for the repeat", () => {
    const r = replayEditEvents([ins(A, 0, SENTENCE), ins(A, SENTENCE.length, "  " + SENTENCE.toUpperCase(), T0 + 1000)]);
    expect(r.slots).toHaveLength(SENTENCE.length * 2 + 2);
    expect(r.slots.slice(0, SENTENCE.length).every((s) => (s.credit ?? 1) === 1)).toBe(true);
    expect(r.slots.slice(SENTENCE.length).every((s) => s.credit === 0 && s.creditReason === "repeated")).toBe(true);
  });

  it("3. short text, or the same text from another member, is never a repeat", () => {
    const short = "ok ok ok ok";
    const r = replayEditEvents([ins(A, 0, short), ins(A, 11, short, T0 + 1000), ins(A, 22, SENTENCE, T0 + 2000), ins(B, 0, SENTENCE, T0 + 3000)]);
    expect(r.slots.every((s) => (s.credit ?? 1) === 1)).toBe(true);
  });

  it("4. a very large single insert counts in full up to the limit and at the reduced rate beyond", () => {
    const exact = replayEditEvents([ins(A, 0, "a".repeat(DOCS_INSERT_FULL_CHARS))]);
    expect(exact.slots.every((s) => (s.credit ?? 1) === 1)).toBe(true);

    const n = DOCS_INSERT_FULL_CHARS * 2;
    const big = replayEditEvents([ins(A, 0, "b".repeat(n))]);
    const expected = (DOCS_INSERT_FULL_CHARS + (n - DOCS_INSERT_FULL_CHARS) * DOCS_INSERT_OVER_FACTOR) / n;
    expect(big.slots[0].creditReason).toBe("insert");
    expect(big.slots[0].credit).toBeCloseTo(expected, 10);
    expect(big.slots.reduce((t, s) => t + (s.credit ?? 1), 0)).toBeCloseTo(DOCS_INSERT_FULL_CHARS * (1 + DOCS_INSERT_OVER_FACTOR), 6);
  });

  it("5. text handed back by ownership return keeps its owner's credit and is not read as a repeat", () => {
    const base = "q".repeat(30);
    const r = replayEditEvents([ins(A, 0, base), del(B, 0, base, T0 + 1000), ins(B, 0, base, T0 + 2000)]);
    expect(r.slots).toHaveLength(30);
    expect(r.slots.every((s) => s.userId === A && (s.credit ?? 1) === 1 && s.creditReason === undefined)).toBe(true);
  });
});
