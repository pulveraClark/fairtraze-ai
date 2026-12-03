import { LINE_STRUCTURE_WEIGHTS, COMMENT_IMPORT_SHARE_CAP, GITHUB_DAY_CAP_LINES, GITHUB_OVER_CAP_FACTOR } from "@shared/lineStructure";
import {
  DOCS_INSERT_FULL_CHARS, DOCS_INSERT_OVER_FACTOR, DOCS_DAY_CAP_CHARS, DOCS_OVER_CAP_FACTOR,
  DOCS_REPEAT_MIN_CHARS, DOCS_HEADING_MAX_CHARS, DOCS_BLOCK_WEIGHTS,
} from "@shared/docsRules";
import { SCORING_RULES_VERSION } from "@shared/scoringRules";
import { FOCUS_LIGHT } from "./ui/styles";

// Read-only list of the counting rules that are fixed for every project (rules v6). Instructor-only: it lives in
// the Scoring settings window, which only the owning instructor can open. Every number is read from the shared
// constants, never typed here. Display only: nothing here is read by scoring.

const w = (n: number) => String(n); // 2, 1.5, 0.8, 0.3, 1, 0.7
const factor = (n: number) => n.toFixed(2); // 0.10, 0.25
const big = (n: number) => n.toLocaleString("en-US"); // 1,500

export const COUNTING_RULES_INTRO = "These rules are the same for every project. Only the settings above can be changed.";
export const UNIFIDE_NOTE = "Structure weights are adopted from UnifIDE (Cabiso, Taboada and Valdehuesa, 2026).";
export const OWN_DESIGN_NOTE = "Caps and limits are our own design.";

export function CountingRulesBlock({ showCode, showDocs }: { showCode: boolean; showDocs: boolean }) {
  const L = LINE_STRUCTURE_WEIGHTS;
  const B = DOCS_BLOCK_WEIGHTS;
  return (
    <details className="rounded-lg border border-slate-300 p-3" data-testid="counting-rules">
      <summary className={`cursor-pointer rounded py-1.5 text-sm font-semibold text-slate-900 ${FOCUS_LIGHT}`}>
        How lines and text are counted (fixed)
      </summary>
      <div className="mt-2 space-y-3 text-xs text-slate-800">
        <p>{COUNTING_RULES_INTRO}</p>
        <p className="font-medium">Rules version {SCORING_RULES_VERSION}</p>

        {showCode && (
          <div>
            <h4 className="mb-1 text-sm font-semibold text-slate-900">GitHub</h4>
            <ul className="list-disc space-y-0.5 pl-5">
              <li>Definitions (functions, classes): {w(L.definition)}</li>
              <li>Control flow and return: {w(L.control)}</li>
              <li>Literal assignments: {w(L.literalAssign)}</li>
              <li>Imports and comments: {w(L.importOrComment)}</li>
              <li>Other code: {w(L.other)}</li>
              <li>Blank or closing-only lines: {w(L.empty)}</li>
              <li>Imports and comments count in full up to {Math.round(COMMENT_IMPORT_SHARE_CAP * 100)}% of a commit; the excess counts {factor(GITHUB_OVER_CAP_FACTOR)}.</li>
              <li>Day cap: the first {big(GITHUB_DAY_CAP_LINES)} lines a member adds in a day count in full; the excess counts {factor(GITHUB_OVER_CAP_FACTOR)}.</li>
              <li>Large newly added files that GitHub does not show are read in full.</li>
            </ul>
          </div>
        )}

        {showDocs && (
          <div>
            <h4 className="mb-1 text-sm font-semibold text-slate-900">Docs</h4>
            <ul className="list-disc space-y-0.5 pl-5">
              <li>Repeated text counts once (text of {DOCS_REPEAT_MIN_CHARS}+ characters).</li>
              <li>One insert counts in full up to {big(DOCS_INSERT_FULL_CHARS)} characters; beyond that it counts {factor(DOCS_INSERT_OVER_FACTOR)}.</li>
              <li>Day cap: the first {big(DOCS_DAY_CAP_CHARS)} characters a member writes in a day count in full; the excess counts {factor(DOCS_OVER_CAP_FACTOR)}.</li>
              <li>Headings: {w(B.heading)}, only if the same member wrote body text the same day, and at most {DOCS_HEADING_MAX_CHARS} characters.</li>
              <li>Paragraphs: {w(B.sentence)}</li>
              <li>List items: {w(B.listItem)}</li>
              <li>Quotes (block quotes): {w(B.quoteCaptionBoilerplate)}</li>
            </ul>
          </div>
        )}

        <div className="space-y-0.5 text-slate-700">
          {showCode && <p>{UNIFIDE_NOTE}</p>}
          <p>{OWN_DESIGN_NOTE}</p>
        </div>
      </div>
    </details>
  );
}
