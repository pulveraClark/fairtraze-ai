import { describe, it, expect } from "vitest";
import { computeTeamReport } from "./scoring.js";
import { computeDocumentTeamReport } from "./documentScoring.js";
import type { RawMemberStats, RawDocumentMemberStats } from "./types.js";
import type { ReducedRate } from "./reducedRate.js";

// reducedRate is display only: the same input with and without it must give identical scores, flags, Gini and health.
const rr: ReducedRate = { githubWeightedLines: 900, docsChars: 5000, reasons: ["day-cap", "comment-cap", "large-insert", "repeated-text"] };

const stripReduced = <T extends { reducedRate?: unknown }>(m: T): Omit<T, "reducedRate"> => {
  const { reducedRate: _drop, ...rest } = m;
  return rest;
};

describe("reducedRate never changes a score", () => {
  it("GitHub: scores, flags, Gini and team health are identical with and without the field", () => {
    const raw: RawMemberStats[] = [
      { studentName: "A", githubUsername: "a", commits: 30, additions: 3000, deletions: 100, commitDates: ["2026-11-01T01:00:00Z", "2026-11-09T01:00:00Z"], weightedAdditions: 2500, selfChurnRatio: 0.1 },
      { studentName: "B", githubUsername: "b", commits: 2, additions: 40, deletions: 0, commitDates: ["2026-11-09T02:00:00Z"], weightedAdditions: 30, selfChurnRatio: 0 },
      { studentName: "C", githubUsername: "c", commits: 0, additions: 0, deletions: 0, commitDates: [] },
    ];
    const without = computeTeamReport(raw);
    const withField = computeTeamReport(raw.map((m, i) => (i === 0 ? { ...m, reducedRate: rr } : m)));
    expect(withField.members[0].reducedRate).toEqual(rr);
    expect(withField.gini).toBe(without.gini);
    expect(withField.teamHealth).toBe(without.teamHealth);
    expect(withField.members.map(stripReduced)).toEqual(without.members.map(stripReduced));
  });

  it("Docs: scores, flags, Gini and team health are identical with and without the field", () => {
    const raw: RawDocumentMemberStats[] = [
      { studentName: "A", userId: 1, githubUsername: "", retainedChars: 9000, totalInsertedChars: 12000, totalDeletedChars: 500, selfDeletedChars: 300, sessionCount: 6, sessionDates: ["2026-11-01T01:00:00Z", "2026-11-09T01:00:00Z"], weightedRetainedChars: 8000 },
      { studentName: "B", userId: 2, githubUsername: "", retainedChars: 400, totalInsertedChars: 500, totalDeletedChars: 0, selfDeletedChars: 0, sessionCount: 1, sessionDates: ["2026-11-09T02:00:00Z"], weightedRetainedChars: 380 },
    ];
    const without = computeDocumentTeamReport(raw);
    const withField = computeDocumentTeamReport(raw.map((m, i) => (i === 0 ? { ...m, reducedRate: rr } : m)));
    expect(withField.members[0].reducedRate).toEqual(rr);
    expect(withField.gini).toBe(without.gini);
    expect(withField.teamHealth).toBe(without.teamHealth);
    expect(withField.members.map(stripReduced)).toEqual(without.members.map(stripReduced));
  });

  it("a member without the field gets no key at all (old reports and below-threshold members)", () => {
    const raw: RawMemberStats[] = [{ studentName: "A", githubUsername: "a", commits: 1, additions: 1, deletions: 0, commitDates: [] }];
    expect("reducedRate" in computeTeamReport(raw).members[0]).toBe(false);
  });
});
