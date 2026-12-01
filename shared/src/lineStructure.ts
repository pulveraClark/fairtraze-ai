// Rules version 5, GitHub side. Pure functions, no I/O. Moved from scripts/study-2c (same behaviour).
//
// Line structure weights are ADOPTED from UnifIDE (Cabiso et al. 2026): definition 2.0, control flow/return 1.5,
// literal assignment 0.8, import/comment 0.3, empty/closing-only/no-structure 0, other 1.0.
// The comment/import cap and the day cap are OUR OWN DESIGN: STARTING VALUES, NO SOURCE (Panel 2C study,
// docs/STUDY_2C_STAGE1_GRID.md). They are fixed, not instructor settings.

export const LINE_STRUCTURE_WEIGHTS = {
  definition: 2.0,      // function / class / interface / enum / def / method signature
  control: 1.5,         // if / else / for / while / switch / case / try / catch / return / throw
  literalAssign: 0.8,   // x = 5, name: "abc", flag = true
  importOrComment: 0.3, // import lines, comment lines, doc-comment / docstring lines
  other: 1.0,           // every other code line
  empty: 0,             // blank, closing-only (}, ), ];), or no letter/digit at all
} as const;

/** STARTING VALUE, NO SOURCE. Comment and import lines count in full only up to this share of the commit's weighted lines. */
export const COMMENT_IMPORT_SHARE_CAP = 0.3;
/** STARTING VALUE, NO SOURCE. Per member per Manila day, the day's raw weighted total counts in full up to this. */
export const GITHUB_DAY_CAP_LINES = 600;
/** STARTING VALUE, NO SOURCE. Factor for everything beyond a cap (day cap and comment/import cap). */
export const GITHUB_OVER_CAP_FACTOR = 0.1;

const W = LINE_STRUCTURE_WEIGHTS;

export type LineKind = "empty" | "comment" | "import" | "definition" | "control" | "literal" | "other";
export type LineCounts = Record<LineKind, number>;

const KIND_WEIGHT: Record<LineKind, number> = {
  empty: W.empty, comment: W.importOrComment, import: W.importOrComment,
  definition: W.definition, control: W.control, literal: W.literalAssign, other: W.other,
};

type Family = "c" | "hash" | "html" | "none";
const C_EXT = new Set(["js", "ts", "jsx", "tsx", "java", "c", "cpp", "cs", "go", "rs", "css", "scss", "less", "kt", "swift", "php"]);
const HASH_EXT = new Set(["py", "rb", "sh", "yaml", "yml"]);
const HTML_EXT = new Set(["html", "xml"]);

function familyOf(filename: string): Family {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (C_EXT.has(ext)) return "c";
  if (HASH_EXT.has(ext)) return "hash";
  if (HTML_EXT.has(ext)) return "html";
  return "none";
}

const CLOSING_ONLY = /^[)\]}>;,\s]+$/;
const END_ONLY = /^(end|fi|done|esac)\b;?$/;
const IMPORT = /^(import\b|from\s+\S+\s+import\b|#include\b|using\s+[\w.]+;|package\s|use\s+[\w:]+;|(const|let|var)\s+[\w{},\s]+=\s*require\()/;
const DEFINITION =
  /^(export\s+)?(default\s+)?(abstract\s+)?(async\s+)?(function\b|class\b|interface\b|enum\b|type\s+\w+\s*=|def\b|struct\b|fn\b|func\b)|^(export\s+)?(const|let|var)\s+\w+\s*(:[^=]+)?=\s*(async\s*)?(\([^)]*\)|\w+)\s*(:[^=]+)?=>|^(public|private|protected|static)\b[^=;]*\([^)]*\)\s*(throws [\w, ]+)?\s*\{?$/;
const CONTROL =
  /^(\}\s*)?(else\b|if\b|for\b|while\b|switch\b|case\b|default\s*:|try\b|catch\b|finally\b|return\b|throw\b|elif\b|except\b|do\b|break\s*;?$|continue\s*;?$)/;
const LITERAL_VALUE = String.raw`("[^"]*"|'[^']*'|` + "`[^`]*`" + String.raw`|-?\d[\d._]*|true|false|null|None|undefined|\[\s*\]|\{\s*\})`;
const LITERAL = new RegExp(
  String.raw`^((const|let|var|final|static)\s+)?[\w.$\[\]]+\s*(:\s*[\w<>\[\]|]+)?\s*=\s*` + LITERAL_VALUE +
    String.raw`\s*;?,?$|^["']?[\w-]+["']?\s*:\s*` + LITERAL_VALUE + ",?$",
);

/**
 * Classify the added lines of ONE file, in order. A small state machine tracks block comments
 * (C-style slash-star, HTML comment, Python triple quotes), so continuation lines of a block comment or
 * docstring are comment lines (or empty if blank), never normal code.
 * Known limits: regex, line-local, no parser. A triple-quoted string that is data, not a docstring, is
 * read as a comment. Minified code is one line. Languages with no rules fall to "other" (1.0).
 */
export function classifyStructure(filename: string, lines: readonly string[]): { counts: LineCounts; weighted: number; kinds: LineKind[] } {
  const family = familyOf(filename);
  const counts: LineCounts = { empty: 0, comment: 0, import: 0, definition: 0, control: 0, literal: 0, other: 0 };
  const kinds: LineKind[] = [];
  let inBlock = false;
  let quote: '"""' | "'''" | null = null;
  const push = (k: LineKind) => { counts[k]++; kinds.push(k); };

  for (const raw of lines) {
    const t = raw.trim();

    if (inBlock || quote) {
      if (t === "") push("empty");
      else {
        push("comment");
        if (inBlock && family === "c" && t.includes("*/")) inBlock = false;
        else if (inBlock && family === "html" && t.includes("-->")) inBlock = false;
        else if (quote && t.includes(quote)) quote = null;
      }
      continue;
    }

    if (t === "" || CLOSING_ONLY.test(t) || END_ONLY.test(t)) { push("empty"); continue; }
    if (IMPORT.test(t)) { push("import"); continue; }

    if (family === "c" && t.startsWith("//")) { push("comment"); continue; }
    if (family === "hash" && t.startsWith("#")) { push("comment"); continue; }
    if (family === "c" && t.startsWith("/*")) { push("comment"); if (!t.includes("*/", 2)) inBlock = true; continue; }
    if (family === "html" && t.startsWith("<!--")) { push("comment"); if (!t.includes("-->")) inBlock = true; continue; }
    if (family === "hash" && (t.startsWith('"""') || t.startsWith("'''"))) {
      const q = t.slice(0, 3) as '"""' | "'''";
      push("comment");
      if (!t.includes(q, 3)) quote = q;
      continue;
    }
    if (family === "c" && t.startsWith("*")) { push("comment"); continue; } // stray doc-comment continuation

    // No letter or digit anywhere (for example "-----" or "{"): no structure, worth 0.
    // This check comes AFTER the comment openers so a bare "/*" still starts a block comment.
    if (!/[A-Za-z0-9]/.test(t)) { push("empty"); continue; }

    if (DEFINITION.test(t)) push("definition");
    else if (CONTROL.test(t)) push("control");
    else if (LITERAL.test(t)) push("literal");
    else push("other");
  }

  let weighted = 0;
  (Object.keys(counts) as LineKind[]).forEach((k) => { weighted += counts[k] * KIND_WEIGHT[k]; });
  return { counts, weighted, kinds };
}

/** The first `cap` units count in full, units beyond count `factor`. */
export function capWithDiminishingReturns(value: number, cap: number, factor: number): number {
  if (value <= cap) return Math.max(0, value);
  return cap + (value - cap) * factor;
}

/** Day cap only (no per-commit cap): each Manila day's RAW total is capped once. Splitting a dump into commits on one day changes nothing. */
export function capDayOnly(
  commits: readonly { day: string; value: number }[],
  cap: number = GITHUB_DAY_CAP_LINES,
  factor: number = GITHUB_OVER_CAP_FACTOR,
): number {
  const byDay = new Map<string, number>();
  for (const c of commits) byDay.set(c.day, (byDay.get(c.day) ?? 0) + c.value);
  let total = 0;
  for (const v of byDay.values()) total += capWithDiminishingReturns(v, cap, factor);
  return total;
}

/**
 * Comment/import cap for one commit. `total` = the commit's weighted lines (comments included), `commentPart` = the part
 * of it that comes from comment and import lines. The comment part counts in full up to `share` x total, the excess at `factor`.
 */
export function applyCommentImportCap(
  total: number,
  commentPart: number,
  factor: number = GITHUB_OVER_CAP_FACTOR,
  share: number = COMMENT_IMPORT_SHARE_CAP,
): number {
  const allowed = share * total;
  if (commentPart <= allowed) return total;
  return total - commentPart + allowed + (commentPart - allowed) * factor;
}

/** One file of one commit: its structure-weighted lines times the file-type weight, and the comment/import part of that. */
export function structureFileValue(filename: string, addedLines: readonly string[], fileWeight: number): { raw: number; commentPart: number } {
  if (addedLines.length === 0) return { raw: 0, commentPart: 0 };
  const s = classifyStructure(filename, addedLines);
  return { raw: s.weighted * fileWeight, commentPart: (s.counts.comment + s.counts.import) * W.importOrComment * fileWeight };
}
