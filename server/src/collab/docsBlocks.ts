import type * as YTypes from "yjs";
import { Y } from "./yjsCjs.js";

// Rules v5, Docs side: which kind of block each surviving character sits in, read from the SAVED document
// (Document.yjsState) into a scratch Y.Doc that is never registered with y-websocket, so it cannot create a Yjs
// update, EditEvent or EditSession (same approach as documentExport.ts's readDocumentStructure).
//
// Offsets use the capture's own model (authorshipCapture.ts extractPlainText): every Y.XmlText's string inserts
// joined in document order, no separators, images and other nodes contribute no text. Slot i of the replay is
// character i of that text, so span ranges line up with `ReplayResult.slots`.
//
// KNOWN LIMITS (by design):
//  - Only text that is still in the saved document has a block type. Deleted text carries no block weight.
//  - If yjsState is missing or unreadable, or its text length does not match the replay, `blockPerSlot` returns null
//    and every character keeps weight 1.0 (the behaviour before block weights).
//  - Quote/caption/boilerplate: only `blockquote` nodes are detected. A caption has no node type, so it stays at 1.0,
//    and templates are never scored (they are written before any collaboration room exists), so need no rule.
//  - The block type is the document's state now, not at typing time: restyling a paragraph into a list item later
//    changes the weight of text already written.

export type BlockKind = "heading" | "body" | "listItem" | "quote";

export interface BlockSpan {
  start: number; // first character offset (inclusive)
  end: number; // last character offset (exclusive)
  kind: BlockKind;
  id: number; // one id per heading element, so the 80-character cap applies per heading
}

export interface SlotBlock {
  kind: BlockKind;
  id: number;
}

export function readBlockSpans(yjsState: Uint8Array | null | undefined): BlockSpan[] | null {
  if (!yjsState || yjsState.length === 0) return null;
  const scratch = new Y.Doc();
  try {
    Y.applyUpdate(scratch, yjsState);
    const spans: BlockSpan[] = [];
    let offset = 0;
    let nextId = 0;
    const walk = (node: YTypes.XmlFragment | YTypes.XmlElement, kind: BlockKind, id: number): void => {
      for (const child of node.toArray()) {
        if (child instanceof Y.XmlText) {
          let len = 0;
          for (const op of child.toDelta() as { insert?: unknown }[]) {
            if (typeof op.insert === "string") len += op.insert.length;
          }
          if (len > 0) spans.push({ start: offset, end: offset + len, kind, id });
          offset += len;
        } else if (child instanceof Y.XmlElement) {
          const name = child.nodeName;
          if (name === "heading") walk(child, "heading", nextId++);
          else if (name === "blockquote") walk(child, "quote", id);
          else if (name === "listItem" || name === "taskItem") walk(child, kind === "quote" ? "quote" : "listItem", id);
          else walk(child, kind, id);
        }
      }
    };
    walk(scratch.getXmlFragment("default"), "body", -1);
    return spans;
  } catch {
    return null; // unreadable: fall back to weight 1.0
  } finally {
    scratch.destroy();
  }
}

/** One entry per replay slot, or null when the saved text does not line up with the replay (then nothing is weighted). */
export function blockPerSlot(spans: readonly BlockSpan[] | null, slotCount: number): (SlotBlock | undefined)[] | null {
  if (!spans) return null;
  const total = spans.length > 0 ? spans[spans.length - 1].end : 0;
  if (total !== slotCount) return null;
  const out: (SlotBlock | undefined)[] = new Array(slotCount);
  for (const s of spans) for (let i = s.start; i < s.end; i++) out[i] = { kind: s.kind, id: s.id };
  return out;
}
