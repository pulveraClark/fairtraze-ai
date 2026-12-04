// Test cases: INT-041 (new), PRV-14 (new) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import request from "supertest";
import type { ScoredMember, DocumentScoredMember, CombinedScoredMember, TeamReport, AnyScoredMember } from "@shared/types.js";
import { prisma } from "../src/lib/prisma.js";
import { SCORING_RULES_VERSION } from "@shared/scoringRules.js";
import { createApp } from "../src/app.js";
import {
  createUser, authHeaderFor, createClassSection, createAssignment, createProject, createMembership,
} from "./factories.js";

const app = createApp();

// A student sees only a yes/no for their OWN row. Another member's reducedRate (amounts, reasons) never leaves the server,
// not in myContribution and not in the leader's team view.
const OTHERS_AMOUNT = 7654321;
const OTHERS_RR = { githubWeightedLines: OTHERS_AMOUNT, docsChars: OTHERS_AMOUNT, reasons: ["day-cap", "comment-cap", "large-insert", "repeated-text"] as const };
const OWN_RR = { githubWeightedLines: 1234567, docsChars: 1234567, reasons: ["day-cap"] as const };

function gh(over: Partial<ScoredMember> = {}): ScoredMember {
  return {
    studentName: "S", githubUsername: "s", commits: 10, additions: 100, deletions: 10, churn: 110, activeDays: 3,
    lastPhaseRatio: 0.3, commitShare: 0.5, linesShare: 0.5, activeDaysShare: 0.5, contributionShare: 0.5,
    codeLinesAdded: 80, commentLinesAdded: 10, blankLinesAdded: 10, codeToCommentRatio: 8, weightedAdditions: 100,
    selfChurnRatio: 0, commitImpactBreakdown: { structural: 0, functional: 10, cosmetic: 0, trivial: 0 },
    fileTypeBreakdown: { source: 10, test: 0, docs: 0, style: 0, config: 0, other: 0 }, flags: [], ...over,
  } as ScoredMember;
}
function doc(over: Partial<DocumentScoredMember> = {}): DocumentScoredMember {
  return {
    studentName: "S", userId: 0, githubUsername: "", sessionCount: 4, totalInsertedChars: 1000, totalDeletedChars: 100,
    retainedChars: 900, effectiveRetainedChars: 900, churn: 1100, activeDays: 3, lastPhaseRatio: 0.3, sessionShare: 0.5,
    retainedTextShare: 0.5, activeDaysShare: 0.5, contributionShare: 0.5, selfChurnRatio: 0, weightedRetainedChars: 900,
    editTypeBreakdown: { substantive: 900, revision: 0, formatting: 0, trivial: 0 }, flags: [],
    importedRetainedChars: 0, importNote: null, insertedImageCount: 0, ...over,
  };
}
function combined(over: Partial<CombinedScoredMember> = {}): CombinedScoredMember {
  return {
    studentName: "S", userId: 0, githubUsername: "", githubContributionShare: 0.5, documentContributionShare: 0.5,
    wGitHub: 0.5, wDocs: 0.5, contributionShare: 0.5, lastPhaseRatio: 0.3, flags: [], github: gh(), document: doc(), ...over,
  };
}
const team = <M extends AnyScoredMember>(members: M[]): TeamReport<M> =>
  ({ members, memberCount: members.length, gini: 0.37, teamHealth: "Moderate Risk", deadlineWindowBasis: "activity-span" });

async function setup(sourceType: "GITHUB" | "EDITOR" | "COMBINED", leaderIsViewer = false) {
  const { user: instructor } = await createUser({ systemRole: "INSTRUCTOR" });
  const cls = await createClassSection(instructor.id);
  const asg = await createAssignment(cls.id, { sourceType });
  const project = await createProject({ assignmentId: asg.id });
  const { user: a } = await createUser({ systemRole: "STUDENT" });
  const { user: b } = await createUser({ systemRole: "STUDENT" });
  await createMembership(a.id, project.id, leaderIsViewer ? "LEADER" : "MEMBER");
  await createMembership(b.id, project.id, leaderIsViewer ? "MEMBER" : "LEADER");
  return { project, a, b };
}
const save = (projectId: number, report: TeamReport<AnyScoredMember>) =>
  prisma.report.create({ data: { projectId, gini: report.gini, teamHealth: report.teamHealth, content: JSON.stringify({ report, narrative: null, scoringRulesVersion: SCORING_RULES_VERSION }) } });
const get = (projectId: number, user: Parameters<typeof authHeaderFor>[0]) =>
  request(app).get(`/api/student/group/${projectId}`).set("Authorization", authHeaderFor(user));

describe("student payload: reducedRate", () => {
  // INT-041: the member's own report gets the reduced-rate note; other members' amounts are not sent
  it("GITHUB: own row gets reducedNote true; the other member's amounts and reasons are not sent", async () => {
    const { project, a, b } = await setup("GITHUB");
    await prisma.user.update({ where: { id: a.id }, data: { githubUsername: "alice-gh" } });
    await prisma.user.update({ where: { id: b.id }, data: { githubUsername: "bob-gh" } });
    await save(project.id, team([gh({ studentName: "Alice", githubUsername: "alice-gh", reducedRate: OWN_RR }), gh({ studentName: "Bob", githubUsername: "bob-gh", reducedRate: OTHERS_RR })]));
    const res = await get(project.id, a);
    expect(res.status).toBe(200);
    expect(res.body.report.myContribution.reducedNote).toBe(true);
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/reducedRate|githubWeightedLines|docsChars|day-cap|comment-cap|large-insert|repeated-text/);
    expect(text).not.toContain(String(OTHERS_AMOUNT));
    expect(text).not.toContain("1234567");
  });

  it("GITHUB: a member whose own row has none gets no reducedNote even when another member does", async () => {
    const { project, a, b } = await setup("GITHUB");
    await prisma.user.update({ where: { id: a.id }, data: { githubUsername: "alice-gh" } });
    await prisma.user.update({ where: { id: b.id }, data: { githubUsername: "bob-gh" } });
    await save(project.id, team([gh({ studentName: "Alice", githubUsername: "alice-gh" }), gh({ studentName: "Bob", githubUsername: "bob-gh", reducedRate: OTHERS_RR })]));
    const res = await get(project.id, a);
    expect(res.body.report.myContribution).not.toHaveProperty("reducedNote");
    expect(JSON.stringify(res.body)).not.toContain(String(OTHERS_AMOUNT));
  });

  it("EDITOR: same rule", async () => {
    const { project, a, b } = await setup("EDITOR");
    await save(project.id, team([doc({ studentName: "Alice", userId: a.id, reducedRate: OWN_RR }), doc({ studentName: "Bob", userId: b.id, reducedRate: OTHERS_RR })]));
    const res = await get(project.id, a);
    expect(res.body.report.myContribution.reducedNote).toBe(true);
    expect(JSON.stringify(res.body)).not.toMatch(/reducedRate|docsChars|7654321|1234567/);
  });

  it("COMBINED: reducedNote when either side has it; nested sent objects carry no reducedRate", async () => {
    const { project, a, b } = await setup("COMBINED");
    await save(project.id, team([
      combined({ studentName: "Alice", userId: a.id, document: doc({ userId: a.id, reducedRate: OWN_RR }) }),
      combined({ studentName: "Bob", userId: b.id, github: gh({ reducedRate: OTHERS_RR }), document: doc({ userId: b.id, reducedRate: OTHERS_RR }) }),
    ]));
    const res = await get(project.id, a);
    expect(res.body.report.myContribution.reducedNote).toBe(true);
    expect(JSON.stringify(res.body)).not.toMatch(/reducedRate|githubWeightedLines|docsChars|7654321|1234567/);
  });

  it("a leader's team view carries no reducedRate for any member", async () => {
    const { project, a, b } = await setup("EDITOR", true);
    await save(project.id, team([doc({ studentName: "Alice", userId: a.id, reducedRate: OWN_RR }), doc({ studentName: "Bob", userId: b.id, reducedRate: OTHERS_RR })]));
    const res = await get(project.id, a);
    expect(res.body.report.team).toBeDefined();
    expect(JSON.stringify(res.body.report.team)).not.toMatch(/reducedRate|reducedNote|docsChars|7654321|1234567/);
  });
});
