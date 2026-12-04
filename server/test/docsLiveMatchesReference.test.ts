// Test cases: DOC-09 (new), INT-014 (new) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import type { EditEvent } from "@prisma/client";
import { Y } from "../src/collab/yjsCjs.js";
import { replayEditEvents } from "../src/collab/editReplay.js";
import { readBlockSpans, blockPerSlot } from "../src/collab/docsBlocks.js";
import { computeDocsCredit } from "../src/collab/docsCredit.js";
import {
  adjustDocsInserts, DOCS_INSERT_FULL_CHARS, DOCS_INSERT_OVER_FACTOR, DOCS_DAY_CAP_CHARS, DOCS_OVER_CAP_FACTOR, DOCS_HEADING_MAX_CHARS,
  type DocInsert,
} from "@shared/docsRules.js";

// Equivalence check, no database. The same member's writing is run through two paths and the weighted characters must match:
//  - the REFERENCE function `adjustDocsInserts` (shared/src/docsRules.ts), used by the study and by tests only;
//  - the LIVE path: the edit log replay (`replayEditEvents`, repeated-text and insert rule) + block kinds read from a saved
//    document (`readBlockSpans` / `blockPerSlot`) + `computeDocsCredit` (block weights, heading rule, day cap).
// The live path is the intended behaviour. Inputs have no captions or boilerplate: the live app does not detect them
// (the reference counts them at 0.3, the live path at 1.0). Two further known differences are pinned at the end.

type Kind = "heading" | "sentence" | "listItem" | "quote" | "table";
interface Piece { kind: Kind; text: string; day?: string }

const DAY = "2026-11-10";
const A = 1;
const uniq = (n: number, tag: string) => Array.from({ length: Math.ceil(n / 10) }, (_, i) => `${tag}${i}`.padEnd(10, "x")).join("").slice(0, n);
const shipped = { insertFullChars: DOCS_INSERT_FULL_CHARS, insertFactor: DOCS_INSERT_OVER_FACTOR, dayCapChars: DOCS_DAY_CAP_CHARS };

const refBlock = (k: Kind): DocInsert["block"] => (k === "table" ? "sentence" : k);

function reference(pieces: Piece[]) {
  const inserts: DocInsert[] = pieces.map((p, i) => {
    const day = p.day ?? DAY;
    return { day, iso: `${day}T02:00:${String(i % 60).padStart(2, "0")}Z`, block: refBlock(p.kind), text: p.text };
  });
  return adjustDocsInserts(inserts, shipped);
}

const el = (name: string, children: (Y.XmlElement | Y.XmlText)[], attrs: Record<string, string> = {}) => {
  const e = new Y.XmlElement(name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.insert(0, children);
  return e;
};
const para = (s: string) => el("paragraph", [new Y.XmlText(s)]);
function node(p: Piece): Y.XmlElement {
  switch (p.kind) {
    case "heading": return el("heading", [new Y.XmlText(p.text)], { level: "1" });
    case "listItem": return el("bulletList", [el("listItem", [para(p.text)])]);
    case "quote": return el("blockquote", [para(p.text)]);
    case "table": return el("table", [el("tableRow", [el("tableCell", [para(p.text)])])]);
    default: return para(p.text);
  }
}

function live(pieces: Piece[]) {
  let pos = 0;
  const events = pieces.map((p, i) => {
    const day = p.day ?? DAY;
    const e = {
      id: i + 1, documentId: 1, userId: A, eventType: "INSERT", position: pos, length: p.text.length, editType: null, source: "LIVE",
      insertedText: p.text, deletedText: null, timestamp: new Date(`${day}T02:00:${String(i % 60).padStart(2, "0")}Z`),
    } as unknown as EditEvent;
    pos += p.text.length;
    return e;
  });
  const doc = new Y.Doc();
  doc.getXmlFragment("default").insert(0, pieces.map(node));
  const { slots } = replayEditEvents(events);
  const blocks = blockPerSlot(readBlockSpans(Y.encodeStateAsUpdate(doc)), slots.length);
  expect(blocks).not.toBeNull(); // the saved document lines up with the replay
  return computeDocsCredit(slots, blocks).get(A)!;
}

function expectSame(pieces: Piece[]) {
  const ref = reference(pieces);
  const lv = live(pieces);
  expect(lv.weighted).toBeCloseTo(ref.weightedChars, 6);
  const days = new Set([...Object.keys(ref.countedCharsByDay), ...Object.keys(lv.countedByDay)]);
  for (const d of days) expect(lv.countedByDay[d] ?? 0).toBeCloseTo(ref.countedCharsByDay[d] ?? 0, 6);
  return { ref, lv };
}

const SENT = "This sentence is long enough to count as text.";

describe("live Docs path matches the study reference (no captions or boilerplate)", () => {
  // DOC-09: repeated text counts once on the live Docs path
  it("repeated text counts once (case and spacing ignored)", () => {
    const { lv } = expectSame([
      { kind: "sentence", text: SENT },
      { kind: "sentence", text: SENT.toUpperCase() },
      { kind: "sentence", text: uniq(60, "b") },
    ]);
    expect(lv.weighted).toBeCloseTo(SENT.length + 60, 6);
  });

  it("text under 20 characters is never a repeat", () => {
    expectSame([{ kind: "sentence", text: "short text one" }, { kind: "sentence", text: "short text one" }]);
  });

  it("an insert of exactly 1,500 characters counts in full", () => {
    const { lv } = expectSame([{ kind: "sentence", text: uniq(DOCS_INSERT_FULL_CHARS, "a") }]);
    expect(lv.weighted).toBe(DOCS_INSERT_FULL_CHARS);
  });

  it("an insert of 1,700 characters: 1,500 in full, the rest at 0.25", () => {
    const { lv } = expectSame([{ kind: "sentence", text: uniq(1700, "a") }]);
    expect(lv.weighted).toBeCloseTo(1500 + 200 * DOCS_INSERT_OVER_FACTOR, 6);
  });

  it("day cap: 6,500 characters in one day (13 inserts of 500) = 6,000 + 500 x 0.25", () => {
    const pieces: Piece[] = Array.from({ length: 13 }, (_, i) => ({ kind: "sentence" as const, text: uniq(500, `d${i}_`) }));
    const { lv } = expectSame(pieces);
    expect(lv.weighted).toBeCloseTo(DOCS_DAY_CAP_CHARS + 500 * DOCS_OVER_CAP_FACTOR, 6);
  });

  it("the day cap is per day: 4,000 characters on each of two days is not reduced", () => {
    const pieces: Piece[] = [
      ...Array.from({ length: 8 }, (_, i) => ({ kind: "sentence" as const, text: uniq(500, `x${i}_`), day: "2026-11-10" })),
      ...Array.from({ length: 8 }, (_, i) => ({ kind: "sentence" as const, text: uniq(500, `y${i}_`), day: "2026-11-11" })),
    ];
    const { lv } = expectSame(pieces);
    expect(lv.weighted).toBe(8000);
  });

  it("a very large insert, then the day cap (20,000 characters in one insert)", () => {
    expectSame([{ kind: "sentence", text: uniq(20000, "z") }]);
  });

  it("a heading counts when body text follows it the same day", () => {
    const { lv } = expectSame([{ kind: "heading", text: "Project overview" }, { kind: "sentence", text: uniq(200, "body") }]);
    expect(lv.weighted).toBe("Project overview".length + 200);
  });

  it("a heading over 80 characters counts only its first 80", () => {
    const { lv } = expectSame([{ kind: "heading", text: uniq(130, "h") }, { kind: "sentence", text: uniq(100, "body") }]);
    expect(lv.weighted).toBe(DOCS_HEADING_MAX_CHARS + 100);
  });

  it("a heading with no body text counts 0", () => {
    const { lv } = expectSame([{ kind: "heading", text: "Lonely heading" }]);
    expect(lv.weighted).toBe(0);
  });

  it("body text on another day does not unlock a heading", () => {
    expectSame([
      { kind: "heading", text: "Day one heading", day: "2026-11-10" },
      { kind: "sentence", text: uniq(100, "body"), day: "2026-11-11" },
    ]);
  });

  it("paragraph 1.0, list item 0.7, block quote 0.3, table cell 1.0", () => {
    const { lv } = expectSame([
      { kind: "sentence", text: uniq(100, "p") },
      { kind: "listItem", text: uniq(100, "l") },
      { kind: "quote", text: uniq(100, "q") },
      { kind: "table", text: uniq(100, "t") },
    ]);
    expect(lv.weighted).toBeCloseTo(100 + 70 + 30 + 100, 6);
  });

  it("a mixed day: headings with later body, lists, quotes, table cells, a repeat and a big insert, over two days", () => {
    expectSame([
      { kind: "heading", text: "Introduction" },
      { kind: "sentence", text: uniq(400, "intro") },
      { kind: "listItem", text: uniq(300, "item") },
      { kind: "quote", text: uniq(250, "quote") },
      { kind: "table", text: uniq(150, "cell") },
      { kind: "sentence", text: uniq(400, "intro") }, // repeat of the intro paragraph
      { kind: "sentence", text: uniq(2500, "big") },
      { kind: "heading", text: "Second day heading", day: "2026-11-11" },
      { kind: "sentence", text: uniq(600, "next"), day: "2026-11-11" },
    ]);
  });
});

// Known differences between the reference and the live path. The live path is the intended behaviour; the reference
// function is used only by the study and by tests. Pinned so they cannot change without notice.
describe("known differences (live path is the intended behaviour)", () => {
  it("1. body text written BEFORE a heading the same day: the live path counts the heading, the reference does not", () => {
    const pieces: Piece[] = [{ kind: "sentence", text: uniq(100, "body") }, { kind: "heading", text: "Added after the body" }];
    const ref = reference(pieces);
    const lv = live(pieces);
    expect(ref.weightedChars).toBe(100); // reference: only a LATER insert unlocks a heading
    expect(lv.weighted).toBe(100 + "Added after the body".length); // live: any counted body text by the member that day
  });

  it("2. repeated body text does not unlock a heading in the live path, but it does in the reference", () => {
    const body = uniq(100, "body");
    const pieces: Piece[] = [
      { kind: "sentence", text: body, day: "2026-11-10" },
      { kind: "heading", text: "Second day heading", day: "2026-11-11" },
      { kind: "sentence", text: body, day: "2026-11-11" }, // exact repeat: counts 0
    ];
    const ref = reference(pieces);
    const lv = live(pieces);
    expect(ref.countedCharsByDay["2026-11-11"]).toBe("Second day heading".length); // reference: the repeat still "follows" the heading
    expect(lv.countedByDay["2026-11-11"] ?? 0).toBe(0); // live: a repeat is not body text, the heading stays 0
    expect(lv.weighted).toBe(100);
  });
});
