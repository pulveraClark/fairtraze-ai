// Rule C (Docs). Since rules version 5 the rules live in shared/src/docsRules.ts; this file re-exports them so the
// study keeps running unchanged. The one study-only difference: the study's own default per-day cap is
// DOCS_DAY_CAP_CHARS from ./constants.ts (the Stage 1 proposal, 3,000), not the shipped 6,000.
import { adjustDocsInserts as adjustShared, type DocInsert, type DocsAdjusted, type DocsOptions } from "../../shared/src/docsRules.js";
import { DOCS_DAY_CAP_CHARS } from "./constants.js";

export { normalizeText, applyInsertRule, type BlockType, type DocInsert, type DocsAdjusted, type DocsOptions } from "../../shared/src/docsRules.js";

export function adjustDocsInserts(inserts: readonly DocInsert[], opts: DocsOptions = {}): DocsAdjusted {
  return adjustShared(inserts, { dayCapChars: DOCS_DAY_CAP_CHARS, ...opts });
}
