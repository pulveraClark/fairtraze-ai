import { readDocumentStructure, type DocBlock } from "../collab/documentExport.js";
import { DOCUMENT_TEMPLATES, type ProseMirrorNode } from "@shared/documentTemplates.js";
import type { QualityDataDto } from "@shared/chartData.js";

// "Docs completeness" for the instructor's Quality signals card. Read-only: it decodes the persisted
// Document.yjsState (or legacy content) into a scratch Y.Doc, exactly like documentHeadings.ts. It never
// touches the live room, never creates a Document row and writes nothing. Display only.
//
// Rules (written here, once):
//  - Sections are the document's H2 headings; if it has no H2, its H1 headings (an H1 title is then not a section
//    when H2s exist). Judged against the document's CURRENT headings: a section the team deleted is not "missing".
//  - A section has real text when the blocks under it (until the next section heading), minus the template's own
//    boilerplate sentences, hold at least SECTION_MIN_CHARS characters.

export const SECTION_MIN_CHARS = 20;

function templateBoilerplate(): Set<string> {
  const out = new Set<string>();
  const walk = (n: ProseMirrorNode, inHeading: boolean): void => {
    const isHeading = inHeading || n.type === "heading";
    if (n.type === "paragraph" || n.type === "heading") {
      const text = (n.content ?? []).map((c) => c.text ?? "").join("").trim();
      if (text && !isHeading) out.add(text);
      return;
    }
    for (const c of n.content ?? []) walk(c, isHeading);
  };
  for (const t of DOCUMENT_TEMPLATES) for (const n of t.content.content) walk(n, false);
  return out;
}

const BOILERPLATE = templateBoilerplate();

const runsText = (runs: Array<{ text: string }>): string => runs.map((r) => r.text).join("").trim();

/** Text (trimmed lines, boilerplate removed) of one non-section block, recursively. */
function blockLines(b: DocBlock, out: string[]): void {
  if (b.kind === "paragraph" || b.kind === "heading") {
    const t = runsText(b.runs);
    if (t && !BOILERPLATE.has(t)) out.push(t);
  } else if (b.kind === "listItem" || b.kind === "taskItem") {
    for (const c of b.blocks) blockLines(c, out);
  } else if (b.kind === "table") {
    for (const row of b.rows) for (const cell of row.cells) for (const c of cell.blocks) blockLines(c, out);
  }
}

export function sectionsFromBlocks(blocks: DocBlock[]): NonNullable<QualityDataDto["docs"]> {
  const level = blocks.some((b) => b.kind === "heading" && b.level === 2 && runsText(b.runs)) ? 2 : 1;
  const sections: Array<{ title: string; chars: number }> = [];
  let current: { title: string; chars: number } | null = null;
  for (const b of blocks) {
    if (b.kind === "heading" && (b.level === 1 || b.level === 2)) {
      const title = runsText(b.runs);
      if (b.level === level && title) { current = { title, chars: 0 }; sections.push(current); } else { current = null; }
      continue;
    }
    if (!current) continue;
    const lines: string[] = [];
    blockLines(b, lines);
    current.chars += lines.join("").length;
  }
  const missing = sections.filter((s) => s.chars < SECTION_MIN_CHARS).map((s) => s.title);
  return { total: sections.length, withText: sections.length - missing.length, missing };
}

/** Null when there is no heading to count. */
export function docsCompleteness(doc: { content: string; yjsState: Uint8Array | null }): QualityDataDto["docs"] {
  const result = sectionsFromBlocks(readDocumentStructure(doc));
  return result.total === 0 ? null : result;
}
