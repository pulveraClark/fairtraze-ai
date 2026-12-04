// Test cases: RPT-16 (new) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import request from "supertest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "../src/lib/prisma.js";
import { createApp } from "../src/app.js";
import { createUser, authHeaderFor, createClassSection, createAssignment, createProject, createMembership } from "./factories.js";
import { SCORING_RULES_VERSION } from "@shared/scoringRules.js";

const app = createApp();
const GINI = 0.31377;
const POISON = "Worth a look: Gini 0.31377, Moderate Risk";

function keysOf(node: unknown, out: string[] = []): string[] {
  if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) { out.push(k); keysOf(v, out); }
  }
  return out;
}

async function setup(sourceType: "GITHUB" | "EDITOR" | "COMBINED" = "GITHUB", withTests = true) {
  const { user: instructor } = await createUser({ systemRole: "INSTRUCTOR" });
  const cls = await createClassSection(instructor.id);
  const asg = await createAssignment(cls.id, { sourceType });
  const project = await createProject({ assignmentId: asg.id });
  const { user: leader } = await createUser({ systemRole: "STUDENT" });
  const { user: member } = await createUser({ systemRole: "STUDENT" });
  await createMembership(leader.id, project.id, "LEADER");
  await createMembership(member.id, project.id, "MEMBER");
  const mk = (id: number, name: string, test: number, mix: object) => ({
    userId: id, studentName: name, githubUsername: `u${id}`, contributionShare: 0.5, flags: ["free-rider"],
    commits: 9, additions: 400, deletions: 20, activeDays: 4,
    fileTypeBreakdown: { source: 80, test, docs: 0, style: 0, config: 0, other: 0 },
    commitImpactBreakdown: mix,
  });
  await prisma.report.create({
    data: {
      projectId: project.id, generatedAt: new Date("2026-11-09T02:00:00Z"), gini: GINI, teamHealth: "Moderate Risk",
      content: JSON.stringify({
        report: {
          members: [
            mk(leader.id, "Old Leader", withTests ? 20 : 0, { structural: 2, functional: 5, cosmetic: 1, trivial: 0 }),
            mk(member.id, "Old Member", 0, { structural: 0, functional: 1, cosmetic: 2, trivial: 1 }),
          ],
          memberCount: 2, gini: GINI, teamHealth: "Moderate Risk",
        },
        narrative: POISON,
        scoringRulesVersion: SCORING_RULES_VERSION,
      }),
    },
  });
  return { instructor, cls, project, leader, member };
}

const get = (project: { id: number }, user: { id: number }) =>
  request(app).get(`/api/groups/${project.id}/chart-data/quality`).set("Authorization", authHeaderFor(user as never));

describe("GET /api/groups/:id/chart-data/quality", () => {
  it("the owning instructor gets only the whitelisted signals: no shares, flags, Gini, health, AI text", async () => {
    const s = await setup();
    const res = await get(s.project, s.instructor);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(["analyzedAt", "docs", "highTasksSetUp", "members", "noTestFiles", "sourceType"]);
    expect(keysOf(res.body).filter((k) => /gini|band|index|health|flag|narrative|share$|hint/i.test(k.replace("testLineSharePct", "")))).toEqual([]);
    expect(JSON.stringify(res.body)).not.toMatch(/gini|0\.3137|moderate risk|worth a look|free-rider|contributionShare|additions/i);
    expect(res.body.noTestFiles).toBe(false);
    const byId = Object.fromEntries(res.body.members.map((m: { userId: number }) => [m.userId, m]));
    expect(byId[s.leader.id].testLineSharePct).toBe(20);
    expect(byId[s.leader.id].kind).toBe("substantial");
    expect(byId[s.member.id].testLineSharePct).toBe(0);
    expect(byId[s.member.id].kind).toBe("not-enough"); // 4 sampled commits
    expect(Object.keys(byId[s.leader.id]).sort()).toEqual(["highTasks", "impactMix", "kind", "name", "testLineSharePct", "userId"]);
  });

  it("high-priority tasks: done of assigned per member, planning data only; none marked = not set up", async () => {
    const s = await setup();
    let res = await get(s.project, s.instructor);
    expect(res.body.highTasksSetUp).toBe(false);
    const mkTask = (number: number, assignee: number | null, status: "DONE" | "TODO", priority: "HIGH" | "LOW") =>
      prisma.task.create({ data: { projectId: s.project.id, number, title: `Secret title ${number}`, assignedToUserId: assignee, createdByUserId: s.leader.id, status, priority, done: status === "DONE" } });
    await mkTask(1, s.leader.id, "DONE", "HIGH");
    await mkTask(2, s.leader.id, "DONE", "HIGH");
    await mkTask(3, s.leader.id, "TODO", "HIGH");
    await mkTask(4, s.leader.id, "DONE", "LOW");
    await mkTask(5, null, "DONE", "HIGH");
    res = await get(s.project, s.instructor);
    expect(res.body.highTasksSetUp).toBe(true);
    const byId = Object.fromEntries(res.body.members.map((m: { userId: number }) => [m.userId, m]));
    expect(byId[s.leader.id].highTasks).toEqual({ done: 2, total: 3 });
    expect(byId[s.member.id].highTasks).toEqual({ done: 0, total: 0 });
    expect(JSON.stringify(res.body)).not.toMatch(/Secret title/);
  });

  it("says noTestFiles when nobody has a counted test line", async () => {
    const s = await setup("GITHUB", false);
    const res = await get(s.project, s.instructor);
    expect(res.body.noTestFiles).toBe(true);
  });

  it("an EDITOR-only group has no member signals", async () => {
    const s = await setup("EDITOR");
    const res = await get(s.project, s.instructor);
    expect(res.status).toBe(200);
    expect(res.body.members).toEqual([]);
    expect(res.body.docs).toBeNull(); // no Document row: never created by this route
    expect(await prisma.document.count({ where: { groupId: s.project.id } })).toBe(0);
  });

  it("leader, member, admin, another instructor and a stranger all get 403 with no data", async () => {
    const s = await setup();
    const { user: admin } = await createUser({ systemRole: "ADMIN" });
    const { user: otherInstructor } = await createUser({ systemRole: "INSTRUCTOR" });
    const { user: stranger } = await createUser({ systemRole: "STUDENT" });
    for (const user of [s.leader, s.member, admin, otherInstructor, stranger]) {
      const res = await get(s.project, user);
      expect(res.status).toBe(403);
      expect(JSON.stringify(res.body)).not.toMatch(/testLineSharePct|impactMix|gini/i);
    }
  });

  it("the leader/instructor and member chart bodies carry none of the quality fields", async () => {
    const s = await setup();
    for (const [path, user] of [["chart-data", s.leader], ["chart-data", s.instructor], ["chart-data/me", s.member]] as const) {
      const res = await request(app).get(`/api/groups/${s.project.id}/${path}`).set("Authorization", authHeaderFor(user as never));
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toMatch(/testLineSharePct|noTestFiles|\"kind\"|impactMix/);
    }
  });
});

describe("quality signals are isolated from scoring", () => {
  it("no scoring, flag, results-change, evidence or AI file mentions them", () => {
    const root = join(__dirname, "..", "..");
    const files = [
      "shared/src/scoring.ts", "shared/src/combinedScoring.ts", "shared/src/documentScoring.ts",
      "server/src/lib/resultsChange.ts", "server/src/lib/evidenceReport.ts", "server/src/lib/reportId.ts",
      "server/src/lib/gemini.ts", "server/src/lib/analysisRunner.ts",
    ];
    for (const f of files) {
      let text = "";
      try { if (statSync(join(root, f)).isFile()) text = readFileSync(join(root, f), "utf8"); } catch { continue; }
      expect(text, f).not.toMatch(/qualitySignals|buildQualityData|QualityDataDto/);
    }
    void readdirSync;
  });
});
