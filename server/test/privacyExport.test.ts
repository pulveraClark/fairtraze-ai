// Test cases: PRV-15 (new), INT-031 (existing), STU-17 (existing), INT-040 (existing), PRV-11 (existing), PRV-12 (existing) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import request from "supertest";
import { prisma } from "../src/lib/prisma.js";
import { createApp } from "../src/app.js";
import {
  createUser, authHeaderFor, createClassSection, createAssignment, createProject, createMembership,
} from "./factories.js";

const app = createApp();

describe("GET /api/privacy/export", () => {
  it("requires authentication", async () => {
    expect((await request(app).get("/api/privacy/export")).status).toBe(401);
  });

  // STU-17
  // INT-031
  it("contains the caller's own data and nothing of another member's", async () => {
    const { user: instructor } = await createUser({ systemRole: "INSTRUCTOR" });
    const cs = await createClassSection(instructor.id);
    const asgn = await createAssignment(cs.id, { sourceType: "COMBINED" });
    const project = await createProject({ assignmentId: asgn.id });

    const { user: me } = await createUser({ systemRole: "STUDENT", name: "Maria Santos", email: "maria@uclm.edu.ph" });
    const { user: other } = await createUser({ systemRole: "STUDENT", name: "Pedro Reyes", email: "pedro@uclm.edu.ph" });
    await prisma.user.update({ where: { id: me.id }, data: { githubUsername: "msantos" } });
    await prisma.user.update({ where: { id: other.id }, data: { githubUsername: "preyes" } });
    await createMembership(me.id, project.id, "LEADER");
    await createMembership(other.id, project.id);

    await prisma.report.create({
      data: {
        projectId: project.id,
        content: JSON.stringify({
          report: {
            memberCount: 2,
            members: [
              { studentName: "Maria Santos", githubUsername: "msantos", userId: me.id, contributionShare: 0.62, flags: [] },
              { studentName: "Pedro Reyes", githubUsername: "preyes", userId: other.id, contributionShare: 0.38, flags: ["free-rider"] },
            ],
          },
          narrative: "Pedro Reyes contributed less.",
        }),
      },
    });
    await prisma.task.create({ data: { projectId: project.id, number: 1, title: "My task", createdByUserId: me.id, assignedToUserId: me.id } });
    await prisma.task.create({ data: { projectId: project.id, number: 2, title: "Pedro private task", createdByUserId: other.id, assignedToUserId: other.id } });
    await prisma.dispute.create({ data: { projectId: project.id, studentUserId: other.id, memberName: "Pedro Reyes", reason: "Pedro dispute text" } });

    const res = await request(app).get("/api/privacy/export").set("Authorization", authHeaderFor(me));
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain("attachment");

    const body = JSON.parse(res.text);
    expect(body.profile.email).toBe("maria@uclm.edu.ph");
    expect(body.profile.passwordHash).toBeUndefined();
    expect(body.groups).toHaveLength(1);
    expect(body.groups[0].latestReport.myContribution.contributionShare).toBe(0.62);
    expect(body.tasks.map((t: { title: string }) => t.title)).toEqual(["My task"]);

    const raw = res.text;
    for (const leak of ["Pedro", "preyes", "pedro@uclm.edu.ph", "free-rider", "0.38", "passwordHash"]) {
      expect(raw).not.toContain(leak);
    }
  });

  // PRV-15: the export shows the reduced rate as yes/no only
  it("shows reduced-rate as yes/no only: reducedNote true, no reducedRate, amounts or reasons; absent when none", async () => {
    const { user: instructor } = await createUser({ systemRole: "INSTRUCTOR" });
    const cs = await createClassSection(instructor.id);
    const asgn = await createAssignment(cs.id, { sourceType: "COMBINED" });
    const project = await createProject({ assignmentId: asgn.id });
    const { user: me } = await createUser({ systemRole: "STUDENT", name: "Maria Santos", email: "maria3@uclm.edu.ph" });
    const { user: other } = await createUser({ systemRole: "STUDENT", name: "Pedro Reyes", email: "pedro3@uclm.edu.ph" });
    await createMembership(me.id, project.id, "LEADER");
    await createMembership(other.id, project.id);
    const rr = (n: number) => ({ docsChars: n, reasons: ["day-cap", "large-insert", "repeated-text"] });
    await prisma.report.create({
      data: {
        projectId: project.id,
        content: JSON.stringify({
          report: {
            memberCount: 2,
            members: [
              { studentName: "Maria Santos", userId: me.id, githubUsername: "", contributionShare: 0.6, flags: [], document: { reducedRate: rr(7654321), sessionCount: 3 } },
              { studentName: "Pedro Reyes", userId: other.id, githubUsername: "", contributionShare: 0.4, flags: [], reducedRate: rr(1234567) },
            ],
          },
        }),
      },
    });

    const res = await request(app).get("/api/privacy/export").set("Authorization", authHeaderFor(me));
    expect(res.status).toBe(200);
    const mine = JSON.parse(res.text).groups[0].latestReport.myContribution;
    expect(mine.reducedNote).toBe(true);
    expect(mine.document.sessionCount).toBe(3);
    expect(res.text).not.toMatch(/reducedRate|docsChars|githubWeightedLines|day-cap|comment-cap|large-insert|repeated-text|7654321|1234567|Pedro/);

    // No reduced-rate part: the key is absent, not false.
    await prisma.report.deleteMany({ where: { projectId: project.id } });
    await prisma.report.create({
      data: {
        projectId: project.id,
        content: JSON.stringify({
          report: { memberCount: 1, members: [{ studentName: "Maria Santos", userId: me.id, githubUsername: "", contributionShare: 1, flags: [] }] },
        }),
      },
    });
    const res2 = await request(app).get("/api/privacy/export").set("Authorization", authHeaderFor(me));
    expect(JSON.parse(res2.text).groups[0].latestReport.myContribution).not.toHaveProperty("reducedNote");
  });

  it("exports when the instructor opened the caller's own note (seenAt)", async () => {
    const { user: instructor } = await createUser({ systemRole: "INSTRUCTOR" });
    const cs = await createClassSection(instructor.id);
    const asgn = await createAssignment(cs.id, { sourceType: "COMBINED" });
    const project = await createProject({ assignmentId: asgn.id });
    const { user: me } = await createUser({ systemRole: "STUDENT", name: "Maria Santos", email: "maria2@uclm.edu.ph" });
    await createMembership(me.id, project.id, "LEADER");
    const seenAt = new Date("2026-10-19T15:45:00Z");
    await prisma.dispute.create({ data: { projectId: project.id, studentUserId: me.id, memberName: "Maria Santos", reason: "Offline work", seenAt } });

    const res = await request(app).get("/api/privacy/export").set("Authorization", authHeaderFor(me));
    expect(res.status).toBe(200);
    expect(JSON.parse(res.text).disputes[0].seenAt).toBe(seenAt.toISOString());
  });

  // PRV-11
  // INT-040
  it("an instructor's file has only the instructor's own data, nothing of their students", async () => {
    const { user: instructor } = await createUser({ systemRole: "INSTRUCTOR", name: "Prof Ramos", email: "ramos@uclm.edu.ph" });
    const cs = await createClassSection(instructor.id);
    const asgn = await createAssignment(cs.id, { sourceType: "COMBINED" });
    const project = await createProject({ assignmentId: asgn.id });
    const { user: student } = await createUser({ systemRole: "STUDENT", name: "Lena Villanueva", email: "lena@uclm.edu.ph" });
    await prisma.user.update({ where: { id: student.id }, data: { githubUsername: "lenavv" } });
    await createMembership(student.id, project.id, "LEADER");
    await prisma.report.create({
      data: {
        projectId: project.id,
        content: JSON.stringify({
          report: { memberCount: 1, members: [{ studentName: "Lena Villanueva", githubUsername: "lenavv", userId: student.id, contributionShare: 1, flags: [] }] },
          narrative: "Lena Villanueva did all the work.",
        }),
      },
    });
    await prisma.dispute.create({ data: { projectId: project.id, studentUserId: student.id, memberName: "Lena Villanueva", reason: "Lena dispute text" } });

    const res = await request(app).get("/api/privacy/export").set("Authorization", authHeaderFor(instructor));
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain("attachment");
    const body = JSON.parse(res.text);
    expect(body.profile.email).toBe("ramos@uclm.edu.ph");
    expect(body.profile.passwordHash).toBeUndefined();
    for (const leak of ["Lena", "lena@uclm.edu.ph", "lenavv", "passwordHash"]) {
      expect(res.text).not.toContain(leak);
    }
  });

  // PRV-12
  it("an admin's file has only the admin's own data, nothing of other users", async () => {
    const { user: admin } = await createUser({ systemRole: "ADMIN", name: "Ada Admin", email: "ada.admin@uclm.edu.ph" });
    const { user: other } = await createUser({ systemRole: "STUDENT", name: "Nico Bautista", email: "nico@uclm.edu.ph" });
    await prisma.user.update({ where: { id: other.id }, data: { githubUsername: "nicobb" } });

    const res = await request(app).get("/api/privacy/export").set("Authorization", authHeaderFor(admin));
    expect(res.status).toBe(200);
    const body = JSON.parse(res.text);
    expect(body.profile.email).toBe("ada.admin@uclm.edu.ph");
    expect(body.profile.passwordHash).toBeUndefined();
    for (const leak of ["Nico", "nico@uclm.edu.ph", "nicobb", "passwordHash"]) {
      expect(res.text).not.toContain(leak);
    }
  });
});
