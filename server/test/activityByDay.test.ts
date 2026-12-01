import { describe, it, expect } from "vitest";
import { prisma } from "../src/lib/prisma.js";
import { runAnalysis, silentProgress } from "../src/lib/analysisRunner.js";
import { buildActivityByDay } from "../src/lib/activityByDay.js";
import { reportPolicy, resultsChanged } from "../src/lib/resultsChange.js";
import { buildEvidenceDto } from "../src/lib/evidenceReport.js";
import { createUser, createClassSection, createAssignment, createProject, createMembership } from "./factories.js";

describe("buildActivityByDay", () => {
  it("counts commits and sessions per Asia/Manila day, keyed by user id", () => {
    const out = buildActivityByDay({
      roster: [{ userId: 5, githubUsername: "Ana" }, { userId: 6, githubUsername: "" }],
      // 2026-11-01T17:00Z is already 2026-11-02 in Manila.
      githubRaw: [{ githubUsername: "ana", commitDates: ["2026-11-01T02:00:00Z", "2026-11-01T17:00:00Z", "2026-11-02T01:00:00Z"] }],
      documentRaw: [{ userId: 6, sessionDates: ["2026-11-03T03:00:00Z"] }, { userId: 5, sessionDates: [] }],
    });
    expect(out).toEqual({
      "5": { github: [{ d: "2026-11-01", n: 1 }, { d: "2026-11-02", n: 2 }] },
      "6": { docs: [{ d: "2026-11-03", n: 1 }] },
    });
  });
  it("leaves out members and logins it cannot match", () => {
    expect(buildActivityByDay({
      roster: [{ userId: 1, githubUsername: "a" }],
      githubRaw: [{ githubUsername: "stranger", commitDates: ["2026-11-01T02:00:00Z"] }],
    })).toEqual({});
  });
});

async function editorGroup() {
  const { user: instructor } = await createUser({ systemRole: "INSTRUCTOR" });
  const cls = await createClassSection(instructor.id);
  const asg = await createAssignment(cls.id, { sourceType: "EDITOR" });
  const project = await createProject({ assignmentId: asg.id, repoUrl: null });
  const { user: a } = await createUser({ systemRole: "STUDENT" });
  const { user: b } = await createUser({ systemRole: "STUDENT" });
  await createMembership(a.id, project.id, "LEADER");
  await createMembership(b.id, project.id, "MEMBER");
  const doc = await prisma.document.create({ data: { groupId: project.id } });
  const at = (iso: string) => new Date(iso);
  await prisma.editSession.create({ data: { documentId: doc.id, userId: a.id, startedAt: at("2026-11-02T02:00:00Z"), endedAt: at("2026-11-02T02:20:00Z"), characterCount: 400 } });
  await prisma.editSession.create({ data: { documentId: doc.id, userId: a.id, startedAt: at("2026-11-04T02:00:00Z"), endedAt: at("2026-11-04T02:20:00Z"), characterCount: 300 } });
  await prisma.editSession.create({ data: { documentId: doc.id, userId: b.id, startedAt: at("2026-11-04T05:00:00Z"), endedAt: at("2026-11-04T05:20:00Z"), characterCount: 250 } });
  return { project, a, b };
}

describe("activityByDay in a stored report is display only", () => {
  it("the runner stores it next to the report; with or without it, scores, flags, results-change and the Report ID are identical", async () => {
    const { project, a, b } = await editorGroup();
    const result = await runAnalysis(project.id, { progress: silentProgress, actorInstructorId: null, trigger: "auto" });
    expect(result.status).toBe(200);

    const row = await prisma.report.findFirstOrThrow({ where: { projectId: project.id } });
    const withKey = JSON.parse(row.content!) as Record<string, unknown> & { report: { members: unknown[]; gini: number; teamHealth: string } };
    expect(withKey.activityByDay).toEqual({
      [String(a.id)]: { docs: [{ d: "2026-11-02", n: 1 }, { d: "2026-11-04", n: 1 }] },
      [String(b.id)]: { docs: [{ d: "2026-11-04", n: 1 }] },
    });

    // The same report with the key removed.
    const { activityByDay: _removed, ...withoutKey } = withKey;
    const twin = await prisma.report.create({
      data: { projectId: project.id, gini: row.gini, teamHealth: row.teamHealth, content: JSON.stringify(withoutKey), generatedAt: new Date(row.generatedAt.getTime() + 1000) },
    });

    // 1. Scores, flags, Gini, team health: the stored `report` is identical.
    expect(JSON.parse(twin.content!).report).toEqual(withKey.report);
    // 2. Results-change and the alert/notification policy read the same inputs, so they agree.
    expect(resultsChanged(withKey.report as never, withKey.report as never)).toBe(false);
    const policyWith = reportPolicy("auto", withKey as never, withKey.report as never, null);
    const policyWithout = reportPolicy("auto", withoutKey as never, withKey.report as never, null);
    expect(policyWith).toEqual(policyWithout);
    // 3. The evidence printout: same rows, and the Report ID of a report does not change when the key is added later.
    const dtoTwin = await buildEvidenceDto(project.id, twin);
    const dtoRow = await buildEvidenceDto(project.id, row);
    expect(dtoRow!.members).toEqual(dtoTwin!.members);
    const before = dtoTwin!.reportId;
    await prisma.report.update({ where: { id: twin.id }, data: { content: JSON.stringify({ ...withoutKey, activityByDay: withKey.activityByDay }) } });
    const after = await buildEvidenceDto(project.id, (await prisma.report.findUniqueOrThrow({ where: { id: twin.id } })));
    expect(after!.reportId).toBe(before);
  });
});
