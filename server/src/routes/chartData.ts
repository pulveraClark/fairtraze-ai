import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireRole } from "../middleware/auth.js";
import { LATEST_REPORT_ORDER } from "../lib/latestReport.js";
import { currentPeopleFrom } from "../lib/currentNames.js";
import { docsCompleteness } from "../lib/documentSections.js";
import { buildChartData, buildMemberChartData, buildQualityData } from "../lib/chartData.js";

export const chartDataRouter = Router();

// Newest stored analyses read per request. Each is one run; the series keeps the last run of each day/week.
const MAX_RUNS_READ = 200;

// GET /api/groups/:id/chart-data
// Data behind the "View charts" panel. Display only, built from STORED analyses (nothing recomputed).
// Who may read it: the group's LEADER and the instructor who OWNS the class. A plain member, another
// instructor, a leader of another group and an admin all get the same 403 (admins manage accounts, never
// class content). The answer is the ChartDataDto whitelist (shared/src/chartData.ts): names and percentages
// only, built field by field, never a copy of the stored report, so Gini, bands, team index, team-health
// label, flags and AI text cannot appear.
chartDataRouter.get(
  "/api/groups/:id/chart-data",
  ...requireRole("STUDENT", "INSTRUCTOR"),
  async (req, res) => {
    const idResult = z.coerce.number().int().positive().safeParse(req.params.id);
    if (!idResult.success) {
      res.status(400).json({ error: "Invalid group id" });
      return;
    }
    const projectId = idResult.data;
    const userId = req.user!.sub;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        assignment: { select: { sourceType: true, classSection: { select: { instructorId: true } } } },
        groupMemberships: {
          select: { id: true, joinedAt: true, userId: true, role: true, user: { select: { name: true, githubUsername: true, deletedAt: true } } },
        },
      },
    });
    if (!project) {
      res.status(404).json({ error: "Group not found." });
      return;
    }

    const isLeader = project.groupMemberships.some((m) => m.userId === userId && m.role === "LEADER");
    const isOwner = req.user!.role === "INSTRUCTOR" && project.assignment?.classSection.instructorId === userId;
    if (!isLeader && !isOwner) {
      res.status(403).json({ error: "Only the group leader or your instructor can open the charts." });
      return;
    }
    if (!project.assignment) {
      res.status(404).json({ error: "This group has no assignment." });
      return;
    }

    const runs = await prisma.report.findMany({
      where: { projectId },
      orderBy: [...LATEST_REPORT_ORDER],
      take: MAX_RUNS_READ,
      select: { generatedAt: true, content: true },
    });

    res.json(buildChartData(runs, project.assignment.sourceType, currentPeopleFrom(project.groupMemberships)));
  },
);

// GET /api/groups/:id/chart-data/quality
// "Quality signals": OWNING INSTRUCTOR only (a leader, member, admin or another instructor gets 403).
// Separate from the leader/instructor DTO above on purpose. Display only, never scoring.
chartDataRouter.get(
  "/api/groups/:id/chart-data/quality",
  ...requireRole("INSTRUCTOR"),
  async (req, res) => {
    const idResult = z.coerce.number().int().positive().safeParse(req.params.id);
    if (!idResult.success) {
      res.status(400).json({ error: "Invalid group id" });
      return;
    }
    const projectId = idResult.data;
    const userId = req.user!.sub;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        assignment: { select: { sourceType: true, classSection: { select: { instructorId: true } } } },
        groupMemberships: {
          select: { userId: true, user: { select: { name: true, githubUsername: true, deletedAt: true } } },
        },
      },
    });
    if (!project) {
      res.status(404).json({ error: "Group not found." });
      return;
    }
    if (project.assignment?.classSection.instructorId !== userId) {
      res.status(403).json({ error: "Only your instructor can open quality signals." });
      return;
    }

    const runs = await prisma.report.findMany({
      where: { projectId },
      orderBy: [...LATEST_REPORT_ORDER],
      take: 1,
      select: { generatedAt: true, content: true },
    });

    // Planning data only: tasks the team marked HIGH priority, per assignee (done of all assigned).
    const grouped = await prisma.task.groupBy({
      by: ["assignedToUserId", "status"],
      where: { projectId, priority: "HIGH", assignedToUserId: { not: null } },
      _count: { _all: true },
    });
    const high = new Map<number, { done: number; total: number }>();
    for (const g of grouped) {
      if (g.assignedToUserId === null) continue;
      const c = high.get(g.assignedToUserId) ?? { done: 0, total: 0 };
      c.total += g._count._all;
      if (g.status === "DONE") c.done += g._count._all;
      high.set(g.assignedToUserId, c);
    }

    // Document sections with real text (read-only decode of the saved state; never creates a Document row).
    let docs: ReturnType<typeof docsCompleteness> = null;
    if (project.assignment.sourceType !== "GITHUB") {
      const doc = await prisma.document.findUnique({ where: { groupId: projectId }, select: { content: true, yjsState: true } });
      if (doc) {
        try { docs = docsCompleteness({ content: doc.content as string, yjsState: doc.yjsState }); } catch { docs = null; }
      }
    }

    res.json(buildQualityData(runs, project.assignment.sourceType, currentPeopleFrom(project.groupMemberships), high, docs));
  },
);

// GET /api/groups/:id/chart-data/me
// "My charts" of a group MEMBER: only the caller's own numbers (MemberChartDataDto whitelist). The caller is
// matched to their stored row by user id. The instructor, an admin, a non-member and a member of another group
// all get the same 403. The leader/instructor route above is unchanged.
chartDataRouter.get(
  "/api/groups/:id/chart-data/me",
  ...requireRole("STUDENT"),
  async (req, res) => {
    const idResult = z.coerce.number().int().positive().safeParse(req.params.id);
    if (!idResult.success) {
      res.status(400).json({ error: "Invalid group id" });
      return;
    }
    const projectId = idResult.data;
    const userId = req.user!.sub;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        assignment: { select: { sourceType: true } },
        groupMemberships: {
          select: { userId: true, user: { select: { name: true, githubUsername: true, deletedAt: true } } },
        },
      },
    });
    if (!project) {
      res.status(404).json({ error: "Group not found." });
      return;
    }
    if (!project.groupMemberships.some((m) => m.userId === userId)) {
      res.status(403).json({ error: "Only members of this group can open its charts." });
      return;
    }
    if (!project.assignment) {
      res.status(404).json({ error: "This group has no assignment." });
      return;
    }

    const runs = await prisma.report.findMany({
      where: { projectId },
      orderBy: [...LATEST_REPORT_ORDER],
      take: MAX_RUNS_READ,
      select: { generatedAt: true, content: true },
    });

    res.json(buildMemberChartData(runs, project.assignment.sourceType, currentPeopleFrom(project.groupMemberships), userId));
  },
);
