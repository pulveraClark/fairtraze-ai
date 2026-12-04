// Test cases: INS-05 (new), INS-15 (new), UX-07 (new) (FairTraze test case sheet)
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { CountingRulesBlock, COUNTING_RULES_INTRO, UNIFIDE_NOTE, OWN_DESIGN_NOTE } from "./CountingRulesBlock";
import { LINE_STRUCTURE_WEIGHTS, COMMENT_IMPORT_SHARE_CAP, GITHUB_DAY_CAP_LINES, GITHUB_OVER_CAP_FACTOR } from "@shared/lineStructure";
import {
  DOCS_INSERT_FULL_CHARS, DOCS_INSERT_OVER_FACTOR, DOCS_DAY_CAP_CHARS, DOCS_OVER_CAP_FACTOR, DOCS_HEADING_MAX_CHARS, DOCS_BLOCK_WEIGHTS,
} from "@shared/docsRules";
import { SCORING_RULES_VERSION } from "@shared/scoringRules";

afterEach(() => { cleanup(); vi.resetModules(); vi.doUnmock("@shared/lineStructure"); vi.doUnmock("@shared/docsRules"); });

const text = () => screen.getByTestId("counting-rules").textContent ?? "";

describe("CountingRulesBlock", () => {
  // INS-05: the closed "How lines and text are counted (fixed)" section shows
  it("is collapsed by default and has the agreed title, intro, version and notes", () => {
    render(<CountingRulesBlock showCode showDocs />);
    const el = screen.getByTestId("counting-rules") as HTMLDetailsElement;
    expect(el.open).toBe(false);
    expect(screen.getByText("How lines and text are counted (fixed)")).toBeTruthy();
    expect(text()).toContain(COUNTING_RULES_INTRO);
    expect(COUNTING_RULES_INTRO).toBe("These rules are the same for every project. Only the settings above can be changed.");
    expect(text()).toContain(`Rules version ${SCORING_RULES_VERSION}`);
    expect(text()).toContain(UNIFIDE_NOTE);
    expect(UNIFIDE_NOTE).toBe("Structure weights are adopted from UnifIDE (Cabiso, Taboada and Valdehuesa, 2026).");
    expect(text()).toContain(OWN_DESIGN_NOTE);
    expect(OWN_DESIGN_NOTE).toBe("Caps and limits are our own design.");
    expect(text()).not.toContain("Shares show recorded activity, not quality.");
    expect(text()).not.toMatch(/fallback|unknown/i);
  });

  // INS-15: every fixed counting-rule number shows, from the shared constants
  it("shows every number from the shared constants", () => {
    render(<CountingRulesBlock showCode showDocs />);
    const t = text();
    const L = LINE_STRUCTURE_WEIGHTS;
    expect(t).toContain(`Definitions (functions, classes): ${L.definition}`);
    expect(t).toContain(`Control flow and return: ${L.control}`);
    expect(t).toContain(`Literal assignments: ${L.literalAssign}`);
    expect(t).toContain(`Imports and comments: ${L.importOrComment}`);
    expect(t).toContain(`Other code: ${L.other}`);
    expect(t).toContain(`Blank or closing-only lines: ${L.empty}`);
    expect(t).toContain("Large newly added files that GitHub does not show are read in full.");
    expect(t).toContain(`up to ${Math.round(COMMENT_IMPORT_SHARE_CAP * 100)}% of a commit; the excess counts ${GITHUB_OVER_CAP_FACTOR.toFixed(2)}`);
    expect(t).toContain(`first ${GITHUB_DAY_CAP_LINES.toLocaleString("en-US")} lines`);
    expect(t).toContain(`up to ${DOCS_INSERT_FULL_CHARS.toLocaleString("en-US")} characters; beyond that it counts ${DOCS_INSERT_OVER_FACTOR.toFixed(2)}`);
    expect(t).toContain(`first ${DOCS_DAY_CAP_CHARS.toLocaleString("en-US")} characters a member writes in a day count in full; the excess counts ${DOCS_OVER_CAP_FACTOR.toFixed(2)}`);
    expect(t).toContain(`Headings: ${DOCS_BLOCK_WEIGHTS.heading}, only if the same member wrote body text the same day, and at most ${DOCS_HEADING_MAX_CHARS} characters`);
    expect(t).toContain(`Paragraphs: ${DOCS_BLOCK_WEIGHTS.sentence}`);
    expect(t).toContain(`List items: ${DOCS_BLOCK_WEIGHTS.listItem}`);
    expect(t).toContain(`Quotes (block quotes): ${DOCS_BLOCK_WEIGHTS.quoteCaptionBoilerplate}`);
  });

  it("follows the constants: change one and the displayed number changes (nothing is typed twice)", async () => {
    vi.resetModules();
    vi.doMock("@shared/lineStructure", async (orig) => ({
      ...(await orig<typeof import("@shared/lineStructure")>()),
      GITHUB_DAY_CAP_LINES: 777,
      COMMENT_IMPORT_SHARE_CAP: 0.42,
      LINE_STRUCTURE_WEIGHTS: { definition: 9, control: 8, literalAssign: 7, importOrComment: 6, other: 5, empty: 4 },
    }));
    vi.doMock("@shared/docsRules", async (orig) => ({
      ...(await orig<typeof import("@shared/docsRules")>()),
      DOCS_INSERT_FULL_CHARS: 4321,
      DOCS_DAY_CAP_CHARS: 8765,
      DOCS_HEADING_MAX_CHARS: 33,
      DOCS_BLOCK_WEIGHTS: { heading: 0.9, sentence: 0.8, listItem: 0.6, quoteCaptionBoilerplate: 0.2, emptyRepeatedFormatOnly: 0 },
    }));
    const { CountingRulesBlock: Fresh } = await import("./CountingRulesBlock");
    render(<Fresh showCode showDocs />);
    const t = text();
    for (const expected of [
      "Definitions (functions, classes): 9", "Control flow and return: 8", "Literal assignments: 7", "Imports and comments: 6",
      "Other code: 5", "Blank or closing-only lines: 4", "up to 42% of a commit", "first 777 lines",
      "up to 4,321 characters", "first 8,765 characters", "at most 33 characters",
      "Headings: 0.9", "Paragraphs: 0.8", "List items: 0.6", "Quotes (block quotes): 0.2",
    ]) expect(t).toContain(expected);
  });

  it("shows only the rules of the project's source", () => {
    const { unmount } = render(<CountingRulesBlock showCode showDocs={false} />);
    expect(text()).toContain("Definitions");
    expect(text()).not.toContain("Repeated text counts once");
    unmount();
    render(<CountingRulesBlock showCode={false} showDocs />);
    expect(text()).toContain("Repeated text counts once");
    expect(text()).not.toContain("Definitions");
    expect(text()).not.toContain("UnifIDE");
    expect(text()).toContain(OWN_DESIGN_NOTE);
  });
});
