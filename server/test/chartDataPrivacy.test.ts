import { describe, it, expect } from "vitest";
import request from "supertest";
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

type Seed = Awaited<ReturnType<typeof setup>>;

function content(s: { leader: { id: number }; member: { id: number } }, shares: [number, number], version: number, withActivity = false) {
  const mk = (id: number, name: string, share: number, flags: string[]) => ({
    userId: id, studentName: name, githubUsername: `u${id}`, contributionShare: share, flags,
    commits: 9, additions: 400, deletions: 20, activeDays: 4,
  });
  return JSON.stringify({
    report: {
      members: [mk(s.leader.id, "Old Leader Name", shares[0], ["free-rider"]), mk(s.member.id, "Old Member Name", shares[1], ["overload"])],
      memberCount: 2, gini: GINI, teamHealth: "Moderate Risk",
    },
    narrative: POISON,
    scoringRulesVersion: version,
    ...(withActivity ? { activityByDay: {
      [s.leader.id]: { github: [{ d: "2026-11-02", n: 3 }], docs: [{ d: "2026-11-03", n: 1 }], secret: "x" },
      "99999": { github: [{ d: "2026-11-02", n: 9 }] }, // not a member of this group
    } } : {}),
  });
}

async function setup() {
  const { user: instructor } = await createUser({ systemRole: "INSTRUCTOR" });
  const cls = await createClassSection(instructor.id);
  const asg = await createAssignment(cls.id, { sourceType: "GITHUB" });
  const project = await createProject({ assignmentId: asg.id });
  const { user: leader } = await createUser({ systemRole: "STUDENT" });
  const { user: member } = await createUser({ systemRole: "STUDENT" });
  await createMembership(leader.id, project.id, "LEADER");
  await createMembership(member.id, project.id, "MEMBER");
  const s = { leader, member };
  const run = (iso: string, shares: [number, number], version = SCORING_RULES_VERSION, withActivity = false) =>
    prisma.report.create({
      data: { projectId: project.id, generatedAt: new Date(iso), gini: GINI, teamHealth: "Moderate Risk", content: content(s, shares, version, withActivity) },
    });
  await run("2026-10-20T02:00:00Z", [0.9, 0.1], SCORING_RULES_VERSION - 1); // older rules: skipped
  await run("2026-11-01T02:00:00Z", [0.7, 0.3]); // same Manila day as the next one: the later run wins
  await run("2026-11-01T10:00:00Z", [0.6, 0.4]);
  await run("2026-11-09T02:00:00Z", [0.55, 0.45], SCORING_RULES_VERSION, true); // latest
  return { instructor, cls, project, leader, member };
}

const get = (s: Seed, user: { id: number }, id = s.project.id) =>
  request(app).get(`/api/groups/${id}/chart-data`).set("Authorization", authHeaderFor(user as never));

describe("GET /api/groups/:id/chart-data", () => {
  it("leader and owning instructor get names and percentages only: no Gini, bands, index, health label, flags or AI hints", async () => {
    const s = await setup();
    for (const user of [s.leader, s.instructor]) {
      const res = await get(s, user);
      expect(res.status).toBe(200);
      expect(keysOf(res.body).filter((k) => /gini|band|index|health|flag|narrative|ai|hint/i.test(k))).toEqual([]);
      const text = JSON.stringify(res.body);
      expect(text).not.toMatch(/gini|0\.3137|moderate risk|healthy|worth a look|free-rider|overload|commits|additions/i);
      expect(Object.keys(res.body).sort()).toEqual(
        ["activity", "analyzedAt", "equalSharePct", "history", "members", "rulesOutdated", "sourceType", "weekHistory"],
      );
    }
  });

  it("the series matches the reports: last run of each day or week, current rules only, last point equals the latest report", async () => {
    const s = await setup();
    const res = await get(s, s.leader);
    const L = String(s.leader.id), M = String(s.member.id);
    expect(res.body.history.map((p: { day: string }) => p.day)).toEqual(["2026-11-01", "2026-11-09"]);
    expect(res.body.history[0].shares).toEqual({ [L]: 60, [M]: 40 });
    expect(res.body.history[1].shares).toEqual({ [L]: 55, [M]: 45 });
    expect(res.body.weekHistory.map((p: { day: string }) => p.day)).toEqual(["2026-10-26", "2026-11-09"]);
    expect(res.body.equalSharePct).toBe(50);
    expect(res.body.rulesOutdated).toBe(false);
    // Current names, not the names stored in the report.
    expect(res.body.members.map((m: { name: string }) => m.name).sort()).toEqual([s.leader.name, s.member.name].sort());
  });

  it("activity by day: only the group's members, only day counts", async () => {
    const s = await setup();
    const res = await get(s, s.leader);
    expect(res.body.activity).toEqual({ [String(s.leader.id)]: { github: [{ d: "2026-11-02", n: 3 }], docs: [{ d: "2026-11-03", n: 1 }] } });
  });

  it("a group with no analysis answers with empty series", async () => {
    const s = await setup();
    await prisma.report.deleteMany({ where: { projectId: s.project.id } });
    const res = await get(s, s.leader);
    expect(res.status).toBe(200);
    expect(res.body.history).toEqual([]);
    expect(res.body.analyzedAt).toBeNull();
  });

  it("a plain member, an admin, another instructor and a leader of another group all get 403", async () => {
    const s = await setup();
    const { user: admin } = await createUser({ systemRole: "ADMIN" });
    const { user: otherInstructor } = await createUser({ systemRole: "INSTRUCTOR" });
    const other = await createProject({ assignmentId: (await createAssignment(s.cls.id)).id });
    const { user: otherLeader } = await createUser({ systemRole: "STUDENT" });
    await createMembership(otherLeader.id, other.id, "LEADER");
    for (const user of [s.member, admin, otherInstructor, otherLeader]) {
      const res = await get(s, user);
      expect(res.status).toBe(403);
      expect(JSON.stringify(res.body)).not.toMatch(/gini|0\.3137/i);
    }
  });
});
