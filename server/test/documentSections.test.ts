import { describe, it, expect } from "vitest";
import { sectionsFromBlocks } from "../src/lib/documentSections.js";
import type { DocBlock } from "../src/collab/documentExport.js";

const h = (level: number, text: string): DocBlock => ({ kind: "heading", level, runs: [{ text }] });
const p = (text: string): DocBlock => ({ kind: "paragraph", runs: [{ text }] });

describe("sectionsFromBlocks", () => {
  it("uses H2 as sections when the document has any, ignoring the H1 title", () => {
    const r = sectionsFromBlocks([h(1, "Title"), p("A short summary of the case and why it matters."), h(2, "Background"), p("The team studied the library system in detail."), h(2, "Testing"), p("")]);
    expect(r).toEqual({ total: 2, withText: 1, missing: ["Testing"] });
  });
  it("falls back to H1 sections when there is no H2", () => {
    const r = sectionsFromBlocks([h(1, "Intro"), p("Real words that are long enough."), h(1, "Refs")]);
    expect(r).toEqual({ total: 2, withText: 1, missing: ["Refs"] });
  });
  it("template boilerplate and short scraps do not count; text inside lists and tables does", () => {
    const r = sectionsFromBlocks([
      h(2, "A"), p("A short summary of the case and why it matters."), p("hi"),
      h(2, "B"), { kind: "listItem", listType: "bulletList", blocks: [p("a list item that is long enough")] },
    ]);
    expect(r.missing).toEqual(["A"]);
  });
  it("a deleted section is simply not there, so it is not missing", () => {
    expect(sectionsFromBlocks([h(2, "Only"), p("Plenty of words live under this one.")])).toEqual({ total: 1, withText: 1, missing: [] });
  });
  it("no headings gives zero sections", () => {
    expect(sectionsFromBlocks([p("text")]).total).toBe(0);
  });
});
