// Test cases: INT-028 (new), INT-045 (new), PRV-01 (new), PRV-02 (new), PRV-16 (new), RPT-15 (new), STU-19 (new) (FairTraze test case sheet)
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
  // PRV-02: the leader's chart data has no Gini, band, index, health, flags or AI hints
  it("leader and owning instructor get names and percentages only: no Gini, bands, index, health label, flags or AI hints", async () => {
    const s = await setup();
    for (const user of [s.leader, s.instructor]) {
      const res = await get(s, user);
      expect(res.status).toBe(200);
      // colorIndex is the one allowed field with "index" in its name: a colour slot, nothing about scores.
      expect(keysOf(res.body).filter((k) => k !== "colorIndex" && /gini|band|index|health|flag|narrative|ai|hint/i.test(k))).toEqual([]);
      const text = JSON.stringify(res.body);
      expect(text).not.toMatch(/gini|0\.3137|moderate risk|healthy|worth a look|free-rider|overload|commits|additions/i);
      expect(Object.keys(res.body).sort()).toEqual(
        ["activity", "analyzedAt", "equalSharePct", "history", "members", "olderRulesHidden", "rulesOutdated", "sourceType", "weekHistory"],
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

// ── "My charts": GET /api/groups/:id/chart-data/me (a member's OWN numbers only) ─────────────────────────────
const OTHER_NAME = "Zelda Teammate";
const OTHER_NUMBERS = [81.2, 52.3, 68.2, 60]; // the teammate's GitHub, Docs, Combined and earlier Combined percent
const MIX = { structural: 2, functional: 7, cosmetic: 1, trivial: 3 };

async function setupMember() {
  const { user: instructor } = await createUser({ systemRole: "INSTRUCTOR" });
  const cls = await createClassSection(instructor.id);
  const asg = await createAssignment(cls.id, { sourceType: "COMBINED" });
  const project = await createProject({ assignmentId: asg.id });
  const { user: leader } = await createUser({ systemRole: "STUDENT" });
  const { user: member } = await createUser({ systemRole: "STUDENT" });
  await createMembership(leader.id, project.id, "LEADER");
  await createMembership(member.id, project.id, "MEMBER");
  const mk = (id: number, name: string, gh: number, dc: number, combined: number, flags: string[]) => ({
    userId: id, studentName: name, githubUsername: `u${id}`, githubContributionShare: gh, documentContributionShare: dc,
    contributionShare: combined, wGitHub: 0.55, wDocs: 0.45, flags,
    github: { commits: 9, additions: 400, commitImpactBreakdown: MIX }, document: { totalInsertedChars: 5000 },
  });
  const run = (iso: string, own: number, other: number, version = SCORING_RULES_VERSION) =>
    prisma.report.create({
      data: {
        projectId: project.id, generatedAt: new Date(iso), gini: GINI, teamHealth: "Moderate Risk",
        content: JSON.stringify({
          report: {
            members: [
              mk(leader.id, OTHER_NAME, 0.8123, 0.5231, other, ["free-rider", "overload"]),
              mk(member.id, "Old Member Name", 0.2, 0.5, own, ["deadline-driven"]),
            ],
            memberCount: 2, gini: GINI, teamHealth: "Moderate Risk",
          },
          narrative: POISON,
          scoringRulesVersion: version,
        }),
      },
    });
  await run("2026-10-20T02:00:00Z", 0.9, 0.1, SCORING_RULES_VERSION - 1); // older rules: skipped
  await run("2026-11-01T02:00:00Z", 0.4, 0.6);
  await run("2026-11-09T02:00:00Z", 0.335, 0.6822); // latest
  return { instructor, cls, project, leader, member };
}

function leaves(node: unknown, out: unknown[] = []): unknown[] {
  if (node && typeof node === "object") for (const v of Object.values(node as Record<string, unknown>)) leaves(v, out);
  else out.push(node);
  return out;
}

const getMe = (s: { project: { id: number } }, user: { id: number }, id = s.project.id) =>
  request(app).get(`/api/groups/${id}/chart-data/me`).set("Authorization", authHeaderFor(user as never));

describe("GET /api/groups/:id/chart-data/me", () => {
  // STU-19: My charts data carries only the member's own numbers
  it("a plain member gets only their own numbers: no teammate name or share, no Gini, health, flags or AI text", async () => {
    const s = await setupMember();
    const res = await getMe(s, s.member);
    expect(res.status).toBe(200);

    // The exact key set (top level and nested): adding any key makes this fail.
    expect(Object.keys(res.body).sort()).toEqual(["analyzedAt", "commitMix", "equalSharePct", "history", "olderRulesHidden", "rulesOutdated", "sourceType", "split", "weekHistory"]);
    expect(Object.keys(res.body.split).sort()).toEqual(["combinedPct", "docsPct", "githubPct", "weightDocsPct", "weightGithubPct"]);
    expect(Object.keys(res.body.commitMix).sort()).toEqual(["cosmetic", "functional", "structural", "trivial"]);
    for (const p of [...res.body.history, ...res.body.weekHistory]) expect(Object.keys(p).sort()).toEqual(["at", "day", "sharePct"]);

    // Every key and every string/number value, walked.
    expect(keysOf(res.body).filter((k) => /gini|band|index|health|flag|narrative|ai|hint|name|userId|shares|members/i.test(k))).toEqual([]);
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/gini|0\.3137|moderate risk|healthy|worth a look|free-rider|overload|deadline-driven|commits|additions/i);
    expect(text).not.toContain(OTHER_NAME);
    expect(text).not.toContain("Old Member Name");
    expect(text).not.toContain(s.leader.name);
    const values = leaves(res.body);
    for (const n of OTHER_NUMBERS) expect(values).not.toContain(n);

    // Their own numbers are there.
    expect(res.body.split).toEqual({ githubPct: 20, docsPct: 50, combinedPct: 33.5, weightGithubPct: 55, weightDocsPct: 45 });
    expect(res.body.commitMix).toEqual(MIX);
    expect(res.body.history.map((p: { day: string; sharePct: number }) => [p.day, p.sharePct])).toEqual([["2026-11-01", 40], ["2026-11-09", 33.5]]);
    expect(res.body.equalSharePct).toBe(50);
    expect(res.body.rulesOutdated).toBe(false);
  });

  it("a non-member, an admin, another instructor, the owning instructor and a member of another group get 403", async () => {
    const s = await setupMember();
    const { user: admin } = await createUser({ systemRole: "ADMIN" });
    const { user: otherInstructor } = await createUser({ systemRole: "INSTRUCTOR" });
    const { user: outsider } = await createUser({ systemRole: "STUDENT" });
    const other = await createProject({ assignmentId: (await createAssignment(s.cls.id)).id });
    const { user: otherMember } = await createUser({ systemRole: "STUDENT" });
    await createMembership(otherMember.id, other.id, "MEMBER");
    for (const user of [admin, otherInstructor, s.instructor, outsider, otherMember]) {
      const res = await getMe(s, user);
      expect(res.status).toBe(403);
      expect(JSON.stringify(res.body)).not.toMatch(/gini|0\.3137|Zelda/i);
    }
  });

  it("a member with no analysis yet, or who joined after it, gets empty series and no split", async () => {
    const s = await setupMember();
    const { user: late } = await createUser({ systemRole: "STUDENT" });
    await createMembership(late.id, s.project.id, "MEMBER");
    const lateRes = await getMe(s, late);
    expect(lateRes.status).toBe(200);
    expect(lateRes.body.history).toEqual([]);
    expect(lateRes.body.split).toBeNull();
    expect(lateRes.body.commitMix).toBeNull();

    await prisma.report.deleteMany({ where: { projectId: s.project.id } });
    const none = await getMe(s, s.member);
    expect(none.status).toBe(200);
    expect(none.body.analyzedAt).toBeNull();
    expect(none.body.history).toEqual([]);
  });

  it("members carry exactly one new field, colorIndex (join order, then membership id), and never a join date", async () => {
    const s = await setup();
    // The member joined first; the leader's row is later. Same time for a tie-break check is covered by the id order.
    await prisma.groupMembership.updateMany({ where: { projectId: s.project.id, userId: s.member.id }, data: { joinedAt: new Date("2026-01-01T00:00:00Z") } });
    await prisma.groupMembership.updateMany({ where: { projectId: s.project.id, userId: s.leader.id }, data: { joinedAt: new Date("2026-01-02T00:00:00Z") } });
    for (const user of [s.leader, s.instructor]) {
      const res = await get(s, user);
      expect(res.status).toBe(200);
      for (const m of res.body.members) expect(Object.keys(m).sort()).toEqual(["colorIndex", "name", "userId"]);
      const slot = (id: number) => res.body.members.find((m: { userId: number }) => m.userId === id).colorIndex;
      expect(slot(s.member.id)).toBe(0);
      expect(slot(s.leader.id)).toBe(1);
      expect(JSON.stringify(res.body)).not.toMatch(/joinedAt|2026-01-0[12]/);
    }
    // A member who joins later takes the next slot; nobody else changes.
    const { user: late } = await createUser({ systemRole: "STUDENT" });
    await createMembership(late.id, s.project.id, "MEMBER");
    const after = await get(s, s.leader);
    const slotAfter = (id: number) => after.body.members.find((m: { userId: number }) => m.userId === id)?.colorIndex;
    expect(slotAfter(s.member.id)).toBe(0);
    expect(slotAfter(s.leader.id)).toBe(1);
  });

  it("the leader/instructor route keeps its own answer (a plain member is still 403 there)", async () => {
    const s = await setupMember();
    expect((await get(s, s.member)).status).toBe(403);
    const res = await get(s, s.leader);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(["activity", "analyzedAt", "equalSharePct", "history", "members", "olderRulesHidden", "rulesOutdated", "sourceType", "weekHistory"]);
  });
});
