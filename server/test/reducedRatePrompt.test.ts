import { describe, it, expect, vi } from "vitest";
import type { ScoredMember, DocumentScoredMember, CombinedScoredMember, TeamReport, AnyScoredMember } from "@shared/types.js";

// The AI prompt is built from named fields only. reducedRate must never reach it, so the prompt text and the stored-narrative
// input hash are identical with and without the field (no stored narrative becomes "changed" because of it).
const RR = { githubWeightedLines: 4242, docsChars: 4242, reasons: ["day-cap", "comment-cap", "large-insert", "repeated-text"] as const };

const gh = (over: Partial<ScoredMember> = {}): ScoredMember => ({
  studentName: "Member A", githubUsername: "a", commits: 10, additions: 100, deletions: 10, churn: 110, activeDays: 3,
  lastPhaseRatio: 0.3, commitShare: 0.5, linesShare: 0.5, activeDaysShare: 0.5, contributionShare: 0.5,
  codeLinesAdded: 80, commentLinesAdded: 10, blankLinesAdded: 10, codeToCommentRatio: 8, weightedAdditions: 100,
  selfChurnRatio: 0, commitImpactBreakdown: { structural: 0, functional: 10, cosmetic: 0, trivial: 0 },
  fileTypeBreakdown: { source: 10, test: 0, docs: 0, style: 0, config: 0, other: 0 }, flags: [], ...over,
});
const doc = (over: Partial<DocumentScoredMember> = {}): DocumentScoredMember => ({
  studentName: "Member A", userId: 1, githubUsername: "", sessionCount: 4, totalInsertedChars: 1000, totalDeletedChars: 100,
  retainedChars: 900, effectiveRetainedChars: 900, churn: 1100, activeDays: 3, lastPhaseRatio: 0.3, sessionShare: 0.5,
  retainedTextShare: 0.5, activeDaysShare: 0.5, contributionShare: 0.5, selfChurnRatio: 0, weightedRetainedChars: 900,
  editTypeBreakdown: { substantive: 900, revision: 0, formatting: 0, trivial: 0 }, flags: [],
  importedRetainedChars: 0, importNote: null, insertedImageCount: 0, ...over,
});
const combo = (g: ScoredMember, d: DocumentScoredMember): CombinedScoredMember => ({
  studentName: "Member A", userId: 1, githubUsername: "a", githubContributionShare: 0.5, documentContributionShare: 0.5,
  wGitHub: 0.55, wDocs: 0.45, contributionShare: 0.5, lastPhaseRatio: 0.3, flags: [], github: g, document: d,
});
const team = (members: AnyScoredMember[]): TeamReport<AnyScoredMember> =>
  ({ members, memberCount: members.length, gini: 0.12, teamHealth: "Healthy", deadlineWindowBasis: "activity-span" });

describe("AI prompt ignores reducedRate", () => {
  it("same prompt and same input hash for GitHub, Docs and Combined reports", async () => {
    const { formatPrompt, narrativeInputHash } = await vi.importActual<typeof import("../src/lib/gemini.js")>("../src/lib/gemini.js");
    const pairs: Array<[string, TeamReport<AnyScoredMember>, TeamReport<AnyScoredMember>]> = [
      ["github", team([gh()]), team([gh({ reducedRate: RR })])],
      ["docs", team([doc()]), team([doc({ reducedRate: RR })])],
      ["combined", team([combo(gh(), doc())]), team([combo(gh({ reducedRate: RR }), doc({ reducedRate: RR }))])],
    ];
    for (const [, without, withField] of pairs) {
      expect(formatPrompt("Group 1", withField)).toBe(formatPrompt("Group 1", without));
      expect(formatPrompt("Group 1", withField)).not.toContain("4242");
      expect(narrativeInputHash("Group 1", withField)).toBe(narrativeInputHash("Group 1", without));
    }
  });
});
