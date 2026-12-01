import { describe, it, expect } from "vitest";
import { Y } from "../src/collab/yjsCjs.js";
import { computeDocsCredit } from "../src/collab/docsCredit.js";
import { blockPerSlot, readBlockSpans, type SlotBlock } from "../src/collab/docsBlocks.js";
import { extractPlainText } from "../src/collab/authorshipCapture.js";
import type { SlotInfo } from "../src/collab/editReplay.js";
import { DOCS_HEADING_MAX_CHARS } from "@shared/docsRules.js";

// No database. A = 1.
const A = 1;
const DAY = "2026-11-10";
const slotsOf = (n: number, day = DAY): SlotInfo[] => Array.from({ length: n }, () => ({ userId: A, weight: 1, source: "LIVE" as const, day }));
const blocks = (parts: [SlotBlock["kind"], number, number?][]): SlotBlock[] =>
  parts.flatMap(([kind, n, id]) => Array.from({ length: n }, () => ({ kind, id: id ?? -1 })));
const weighted = (slots: SlotInfo[], b?: SlotBlock[] | null) => computeDocsCredit(slots, b).get(A)!;

describe("docs block weights (pure)", () => {
  it("list item 0.7, blockquote 0.3, body 1.0", () => {
    const b = blocks([["body", 100], ["listItem", 100], ["quote", 100]]);
    expect(weighted(slotsOf(300), b).weighted).toBeCloseTo(100 + 70 + 30, 6);
  });

  it("the active-day count is not scaled by block weight", () => {
    const r = weighted(slotsOf(100), blocks([["quote", 100]]));
    expect(r.countedByDay[DAY]).toBe(100);
  });

  it("a heading with no body text by the same member the same day counts 0, also for the active-day rule", () => {
    const r = weighted(slotsOf(40), blocks([["heading", 40, 0]]));
    expect(r.weighted).toBe(0);
    expect(r.countedByDay[DAY] ?? 0).toBe(0);
  });

  it("a heading counts when body text follows the same day, capped at 80 characters per heading", () => {
    const long = DOCS_HEADING_MAX_CHARS + 50;
    const r = weighted(slotsOf(long + 10), blocks([["heading", long, 0], ["body", 10]]));
    expect(r.weighted).toBe(DOCS_HEADING_MAX_CHARS + 10);
  });

  it("the cap is per heading: two 60-character headings both count in full", () => {
    const r = weighted(slotsOf(130), blocks([["heading", 60, 0], ["heading", 60, 1], ["body", 10]]));
    expect(r.weighted).toBe(130);
  });

  it("body text on another day does not unlock a heading", () => {
    const slots = [...slotsOf(30, "2026-11-09"), ...slotsOf(30, "2026-11-10")];
    const r = weighted(slots, blocks([["heading", 30, 0], ["body", 30]]));
    expect(r.weighted).toBe(30); // only the body of day 10
  });

  it("a member's repeated body text (credit 0) does not unlock a heading", () => {
    const slots = [...slotsOf(30), ...slotsOf(30).map((s) => ({ ...s, credit: 0, creditReason: "repeated" as const }))];
    const r = weighted(slots, blocks([["heading", 30, 0], ["body", 30]]));
    expect(r.weighted).toBe(0);
  });
});

describe("docs block weights (fallback to weight 1.0)", () => {
  const slots = slotsOf(100);
  it("no block info gives today's result", () => {
    expect(weighted(slots).weighted).toBe(100);
    expect(weighted(slots, null).weighted).toBe(100);
  });
  it("missing, empty or unreadable yjsState, or a length mismatch, gives no block info", () => {
    expect(readBlockSpans(null)).toBeNull();
    expect(readBlockSpans(new Uint8Array())).toBeNull();
    expect(readBlockSpans(new Uint8Array([255, 255, 255, 1, 2, 3]))).toBeNull();
    const doc = new Y.Doc();
    const p = new Y.XmlElement("paragraph");
    doc.getXmlFragment("default").insert(0, [p]);
    p.insert(0, [new Y.XmlText("hello")]);
    const spans = readBlockSpans(Y.encodeStateAsUpdate(doc));
    expect(blockPerSlot(spans, 5)).not.toBeNull();
    expect(blockPerSlot(spans, 6)).toBeNull();
    expect(blockPerSlot(null, 5)).toBeNull();
  });
});

describe("docs block weights (saved document offsets)", () => {
  function el(name: string, children: (Y.XmlElement | Y.XmlText)[], attrs: Record<string, string> = {}) {
    const e = new Y.XmlElement(name);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.insert(0, children);
    return e;
  }
  const t = (s: string) => new Y.XmlText(s);

  it("each character maps to the block it is in, in the capture's offset model", () => {
    const doc = new Y.Doc();
    doc.getXmlFragment("default").insert(0, [
      el("heading", [t("Title")], { level: "1" }), // 0-5 heading #0
      el("paragraph", [t("Body one.")]), // 5-14 body
      el("bulletList", [el("listItem", [el("paragraph", [t("item")])])]), // 14-18 list
      el("image", []), // no text
      el("blockquote", [el("paragraph", [t("quoted")])]), // 18-24 quote
      el("heading", [t("Second")], { level: "2" }), // 24-30 heading #1
      el("table", [el("tableRow", [el("tableCell", [el("paragraph", [t("cell")])])])]), // 30-34 body
    ]);
    const plain = extractPlainText(doc.getXmlFragment("default"));
    expect(plain).toBe("TitleBody one.itemquotedSecondcell");

    const per = blockPerSlot(readBlockSpans(Y.encodeStateAsUpdate(doc)), plain.length)!;
    expect(per).not.toBeNull();
    const kindAt = (needle: string) => per[plain.indexOf(needle)]!;
    expect(kindAt("Title").kind).toBe("heading");
    expect(kindAt("Body").kind).toBe("body");
    expect(kindAt("item").kind).toBe("listItem");
    expect(kindAt("quoted").kind).toBe("quote");
    expect(kindAt("Second").kind).toBe("heading");
    expect(kindAt("Second").id).not.toBe(kindAt("Title").id);
    expect(kindAt("cell").kind).toBe("body");
    expect(per[plain.indexOf("Title") + 4]!.kind).toBe("heading"); // last char of "Title"
    expect(per[plain.indexOf("Body") - 1]!.kind).toBe("heading");
  });
});
