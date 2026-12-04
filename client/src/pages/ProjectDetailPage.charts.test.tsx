// Test cases: RPT-01 (existing), RPT-10 (existing) (FairTraze test case sheet)
// The instructor report page's "View charts" button and the older-rules notice.
// Display only: the page reads a stored report; nothing here touches scoring.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ScoredMember, StoredReportResponse } from "@shared/types";
import { RULES_OUTDATED_INSTRUCTOR_NOTICE } from "@shared/scoringRules";
import { RouterProvider } from "../router";
import { ProjectDetailPage } from "./ProjectDetailPage";

const auth: { user: { id: number; name: string; systemRole: "INSTRUCTOR" | "ADMIN" } } = {
  user: { id: 10, name: "Instructor One", systemRole: "INSTRUCTOR" },
};

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ token: "t", user: auth.user }),
  useAuthOptional: () => ({ token: "t", user: auth.user }),
}));
vi.mock("../components/Toast", () => ({ useToast: () => ({ showSuccessToast: vi.fn(), showToast: vi.fn(), showError: vi.fn() }) }));
vi.mock("../hooks/useInvalidateOnAlertCount", () => ({ useInvalidateOnAlertCount: () => undefined }));
vi.mock("../hooks/useAutoRefresh", () => ({ useAutoRefresh: () => ({ updating: false }) }));
vi.mock("../components/tasks/TasksTab", () => ({ TasksTab: () => <div>tasks-board</div> }));
vi.mock("../components/DocumentGate", () => ({ DocumentGate: () => <div>docs-editor</div> }));
vi.mock("../components/DocumentHistoryPanel", () => ({ DocumentHistoryPanel: () => <div>history</div> }));
vi.mock("../components/charts/InstructorCharts", () => ({ default: () => <div role="dialog" aria-label="Charts">charts-panel</div> }));

function member(name: string, share: number): ScoredMember {
  return {
    studentName: name, githubUsername: name.toLowerCase().replace(/\s/g, ""), commits: share > 0 ? 5 : 0, additions: 0, deletions: 0, churn: 0,
    activeDays: share > 0 ? 3 : 0, lastPhaseRatio: 0, commitShare: share, linesShare: share, activeDaysShare: share, contributionShare: share,
    codeLinesAdded: 0, commentLinesAdded: 0, blankLinesAdded: 0, codeToCommentRatio: 0, flags: share > 0 ? [] : ["inactive"],
    weightedAdditions: 0, selfChurnRatio: 0,
    commitImpactBreakdown: { structural: 0, functional: 0, cosmetic: 0, trivial: 0 },
    fileTypeBreakdown: { source: 0, test: 0, docs: 0, style: 0, config: 0, other: 0 },
  };
}

function storedReport(over: { noActivity?: boolean; rulesOutdated?: boolean } = {}): StoredReportResponse {
  const shares = over.noActivity ? [0, 0] : [0.6, 0.4];
  return {
    projectId: 1, assignmentId: 9, groupName: "Group 1", repoUrl: "https://github.com/org/repo",
    analyzedAt: "2026-12-03T00:00:00Z",
    report: {
      members: [member("Member A", shares[0]), member("Member B", shares[1])],
      memberCount: 2, gini: 0.1, teamHealth: "Healthy", deadlineWindowBasis: "activity-span",
    } as StoredReportResponse["report"],
    narrative: null, unmatchedGitHubLogins: [], sourceType: "GITHUB",
    scoringConfig: null, currentConfig: null as unknown as StoredReportResponse["currentConfig"],
    scoringConfigChangedAt: null, membershipChangedAt: null, memberRoles: [],
    rulesOutdated: over.rulesOutdated ?? false, dataConfidence: over.noActivity ? null : "high",
  };
}

let report: StoredReportResponse;

function json(body: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
}

beforeEach(() => {
  auth.user = { id: 10, name: "Instructor One", systemRole: "INSTRUCTOR" };
  report = storedReport();
  window.history.pushState({}, "", "/project/1?tab=report");
  vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/api/projects/1/report")) return json(report);
    if (url.endsWith("/api/projects/summary")) return json({ summary: [] });
    return json({}, 404);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); });

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <RouterProvider><ProjectDetailPage projectId={1} /></RouterProvider>
    </QueryClientProvider>,
  );
}

describe("ProjectDetailPage: View charts (RPT-01)", () => {
  it("shows View charts for an analyzed group with activity", async () => {
    renderPage();
    expect(await screen.findByRole("button", { name: "View charts" })).toBeInTheDocument();
  });

  it("has no View charts when nobody has activity, and none for an admin", async () => {
    report = storedReport({ noActivity: true });
    const { unmount } = renderPage();
    expect((await screen.findAllByText("Member A")).length).toBeGreaterThan(0); // the report has loaded
    expect(screen.queryByRole("button", { name: "View charts" })).toBeNull();
    unmount();

    report = storedReport();
    auth.user = { id: 1, name: "Admin", systemRole: "ADMIN" };
    renderPage();
    expect((await screen.findAllByText("Member A")).length).toBeGreaterThan(0); // the report has loaded
    expect(screen.queryByRole("button", { name: "View charts" })).toBeNull();
  });
});

describe("ProjectDetailPage: older scoring rules notice (RPT-10)", () => {
  it("rulesOutdated true shows the exact notice; false shows nothing", async () => {
    report = storedReport({ rulesOutdated: true });
    const { unmount } = renderPage();
    expect(await screen.findByText(RULES_OUTDATED_INSTRUCTOR_NOTICE)).toBeInTheDocument();
    expect(RULES_OUTDATED_INSTRUCTOR_NOTICE).toBe("Scoring was updated. Re-analyze to apply the new rules.");
    unmount();

    report = storedReport({ rulesOutdated: false });
    renderPage();
    expect((await screen.findAllByText("Member A")).length).toBeGreaterThan(0); // the report has loaded
    expect(screen.queryByText(/Scoring was updated/)).toBeNull();
  });
});
