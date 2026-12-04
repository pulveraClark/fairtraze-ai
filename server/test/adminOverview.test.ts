// Test cases: ADM-11 (new), INT-044 (new), ADM-05 (existing) (FairTraze test case sheet)
import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createUser, authHeaderFor, createClassSection } from "./factories.js";
import { prisma } from "../src/lib/prisma.js";

const app = createApp();

describe("GET /api/admin/overview", () => {
  // ADM-05
  it("returns account counts only, never class, group, report or dispute figures", async () => {
    const { user: admin } = await createUser({ systemRole: "ADMIN" });
    const res = await request(app).get("/api/admin/overview").set("Authorization", authHeaderFor(admin));

    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(["users"]);
    expect(Object.keys(res.body.users).sort()).toEqual(["active", "admins", "inactive", "instructors", "students", "total"]);
    expect(res.body.users.active + res.body.users.inactive).toBe(res.body.users.total);
  });

  it("is admin only", async () => {
    const { user: student } = await createUser({ systemRole: "STUDENT" });
    const res = await request(app).get("/api/admin/overview").set("Authorization", authHeaderFor(student));
    expect(res.status).toBe(403);
  });
});

describe("GET /api/admin/overview/charts", () => {
  // ADM-11: Account charts data is counts only
  it("returns counts only: status per role and distinct students per department", async () => {
    const { user: admin } = await createUser({ systemRole: "ADMIN" });
    const { user: instructor } = await createUser({ systemRole: "INSTRUCTOR" });
    const { user: pending } = await createUser({ systemRole: "INSTRUCTOR" });
    await prisma.user.update({ where: { id: pending.id }, data: { instructorStatus: "PENDING" } });
    const { user: s1 } = await createUser({ systemRole: "STUDENT" });
    const { user: s2 } = await createUser({ systemRole: "STUDENT" });
    const { user: off } = await createUser({ systemRole: "STUDENT" });
    await prisma.user.update({ where: { id: off.id }, data: { active: false } });

    const cls1 = await createClassSection(instructor.id);
    const cls2 = await createClassSection(instructor.id);
    // s1 is in two classes of the same department: counted once. s2 in one. The deactivated student is enrolled too.
    for (const [u, c] of [[s1, cls1], [s1, cls2], [s2, cls1], [off, cls1]] as const) {
      await prisma.classEnrollment.create({ data: { userId: u.id, classSectionId: c.id } });
    }

    const res = await request(app).get("/api/admin/overview/charts").set("Authorization", authHeaderFor(admin));
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(["byRole", "studentsByDepartment"]);
    expect(res.body.byRole.students).toEqual({ active: 2, pending: 0, rejected: 0, deactivated: 1 });
    expect(res.body.byRole.instructors).toEqual({ active: 1, pending: 1, rejected: 0, deactivated: 0 });
    expect(res.body.byRole.admins.active).toBe(1);
    const dept = res.body.studentsByDepartment.find((d: { id: number }) => d.id === cls1.departmentId);
    expect(dept.students).toBe(3);
    // Numbers only: no names, emails or ids of people anywhere in the answer.
    const text = JSON.stringify(res.body);
    for (const u of [admin, instructor, s1, s2]) expect(text).not.toContain(u.email);
    expect(Object.keys(dept).sort()).toEqual(["code", "id", "name", "students"]);
  });

  it("is admin only", async () => {
    const { user: instructor } = await createUser({ systemRole: "INSTRUCTOR" });
    const res = await request(app).get("/api/admin/overview/charts").set("Authorization", authHeaderFor(instructor));
    expect(res.status).toBe(403);
  });
});
