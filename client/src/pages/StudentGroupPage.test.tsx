// Test cases: RPT-01 (existing), INT-011 (existing), INT-020 (existing), INT-024 (existing), INT-025 (existing), INT-028 (existing), INT-030 (existing), LDR-05 (existing), LDR-06 (existing), PRV-01 (existing), PRV-02 (existing), STU-08 (existing), STU-09 (existing), STU-11 (existing), STU-13 (existing), UX-01 (existing) (FairTraze test case sheet)
import { describe, it, expect, vi, beforeEach } from "vitest";
import { cleanup, render, screen, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "../router";
import { StudentGroupPage } from "./StudentGroupPage";
import { quietSourceText } from "../lib/groupActivity";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const state: { data: any; notes: any[]; setup: any; tasks: any[] } = { data: null, notes: [], setup: undefined, tasks: [] };

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ token: "t", user: { id: 1, name: "Ana Cruz", role: "STUDENT" } }),
  useAuthOptional: () => ({ token: "t", user: { id: 1, name: "Ana Cruz", role: "STUDENT" } }),
}));
vi.mock("../hooks/useGroupQueries", () => ({
  ApiError: class ApiError extends Error { status = 0; },
  classKeys: { all: () => ["c"] },
  disputeKeys: { mine: () => ["d"] },
  groupKeys: { all: () => ["g"], detail: () => ["g", 1], setup: () => ["g", "setup", 1] },
  useGroupSetupQuery: () => ({ data: state.setup }),
  useGroupTasksQuery: () => ({ data: state.tasks }),
  useMyDisputesQuery: () => ({ data: state.notes, isPending: false }),
  useStudentGroupQuery: () => ({ data: state.data, isLoading: false, error: null }),
}));
const toast = vi.fn();
vi.mock("../components/Toast", () => ({ useToast: () => ({ showSuccessToast: toast, showToast: vi.fn(), showError: vi.fn() }) }));
vi.mock("../hooks/useInvalidateOnAlertCount", () => ({ useInvalidateOnAlertCount: () => undefined }));
vi.mock("../components/tasks/TasksTab", () => ({ TasksTab: () => <div>tasks-board</div> }));
vi.mock("../components/DocumentGate", () => ({ DocumentGate: () => <div>docs-editor</div> }));
vi.mock("../components/GroupManageModal", () => ({ GroupManageModal: () => <div>manage-modal</div> }));
// The two chart panels are stubbed so the test sees which one a role gets; their own tests cover the contents.
vi.mock("../components/charts/MemberCharts", () => ({ default: ({ open }: { open: boolean }) => (open ? <div role="dialog" aria-label="My charts">member-panel</div> : null) }));
vi.mock("../components/charts/LeaderCharts", () => ({ default: ({ open }: { open: boolean }) => (open ? <div role="dialog" aria-label="Team charts">leader-panel</div> : null) }));

export function groupFixture(over: Record<string, unknown> = {}) {
  return {
    classSection: { id: 5, subjectCode: "IT-ELEC 2", subjectName: "Electives", department: null, edpCode: "UXA634062" },
    assignment: { id: 9, title: "Project", deadline: null, sourceType: "COMBINED", description: null, attachments: [] },
    project: { id: 1, groupName: "Group 1", repoUrl: "" },
    membership: { role: "MEMBER", functionalRoles: ["DEVELOPER"], joinedAt: "2026-10-01T00:00:00Z", roleSuggestion: null },
    hasReport: true,
    report: {
      evenness: "a-bit-uneven", analyzedAt: "2026-10-18T00:00:00Z", memberCount: 3,
      deadlineWindowBasis: "activity-span",
      myContribution: {
        sourceType: "COMBINED", contributionShare: 0.4, githubContributionShare: 0.5, documentContributionShare: 0.3,
        wGitHub: 0.5, wDocs: 0.5, flags: [], commits: 3, activeDays: 2,
      },
    },
    ...over,
  };
}

const REPORT = "/student/group/1?tab=report";

function renderPage() {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <RouterProvider><StudentGroupPage projectId={1} /></RouterProvider>
    </QueryClientProvider>,
  );
}

function cleanupModal() {
  const cancel = screen.queryByRole("button", { name: /^cancel$/i });
  if (cancel) fireEvent.click(cancel);
}

describe("StudentGroupPage", () => {
  beforeEach(() => {
    state.data = groupFixture();
    state.notes = [];
    state.setup = undefined;
    state.tasks = [];
    window.history.pushState({}, "", "/student/group/1");
  });

  const flagged = () => groupFixture({ report: { ...(groupFixture().report as object), myContribution: { ...(groupFixture().report.myContribution as object), flags: ["inactive"] } } });

  // LDR-06
  // INT-030
  it("a plain member sees no Print evidence report button", () => {
    renderPage();
    expect(screen.queryByRole("button", { name: "Print evidence report" })).toBeNull();
  });

  it("a plain member opens \"My charts\" and sees no team panel, instructor chart card or teammate data; the leader gets the team panel", async () => {
    window.history.pushState({}, "", REPORT);
    renderPage();
    // The one shared button opens the member's own panel.
    await userEvent.setup().click(screen.getByRole("button", { name: "View charts" }));
    expect(await screen.findByRole("dialog", { name: "My charts" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Team charts" })).toBeNull();
    for (const instructorOnly of ["Share over time", "Commit type mix", "Quality signals", "Tasks per member", "Brief check coverage", "Activity calendar"]) {
      expect(screen.queryByText(instructorOnly)).toBeNull();
    }
    // The member payload has no team view: no teammate name or share is on the page.
    expect(screen.queryByText("Ana Cruz's team")).toBeNull();
    expect((state.data as { report: { team?: unknown } }).report.team).toBeUndefined();
    cleanup();
    state.data = groupFixture({
      membership: { role: "LEADER", functionalRoles: ["DEVELOPER"], joinedAt: "", roleSuggestion: null },
      report: {
        ...(groupFixture().report as object),
        team: [{ userId: 1, name: "Ana Cruz", isLeader: true, functionalRoles: ["DEVELOPER"], hasAvatar: false, avatarUpdatedAt: null, contributionShare: 1, githubContributionShare: 1, documentContributionShare: 0, flags: [], tasks: { open: 0, done: 0 } }],
      },
    });
    renderPage();
    await userEvent.setup().click(screen.getByRole("button", { name: "View charts" }));
    expect(await screen.findByRole("dialog", { name: "Team charts" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "My charts" })).toBeNull();
  });

  // RPT-01
  it("the leader sees View charts on an analyzed group, and not when report.noActivity", () => {
    const leaderData = (noActivity: boolean) => groupFixture({
      membership: { role: "LEADER", functionalRoles: ["DEVELOPER"], joinedAt: "", roleSuggestion: null },
      report: {
        ...(groupFixture().report as object),
        noActivity,
        team: [{ userId: 1, name: "Ana Cruz", isLeader: true, functionalRoles: ["DEVELOPER"], hasAvatar: false, avatarUpdatedAt: null, contributionShare: noActivity ? 0 : 1, githubContributionShare: noActivity ? 0 : 1, documentContributionShare: 0, flags: noActivity ? ["inactive"] : [], tasks: { open: 0, done: 0 } }],
      },
    });
    window.history.pushState({}, "", REPORT);
    state.data = leaderData(false);
    renderPage();
    expect(screen.getAllByRole("button", { name: "View charts" })).toHaveLength(1);
    cleanup();
    state.data = leaderData(true);
    renderPage();
    expect(screen.queryByRole("button", { name: "View charts" })).toBeNull();
  });

  it("neither a member's page nor a leader's page shows the fixed counting rules (instructor-only)", () => {
    const hidden = () => {
      const text = document.body.textContent ?? "";
      expect(text).not.toContain("How lines and text are counted");
      expect(text).not.toContain("These rules are the same for every project");
      expect(text).not.toContain("UnifIDE");
      expect(text).not.toContain("Caps and limits are our own design");
    };
    window.history.pushState({}, "", REPORT);
    renderPage();
    hidden();
    cleanup();
    state.data = groupFixture({
      membership: { role: "LEADER", functionalRoles: ["DEVELOPER"], joinedAt: "", roleSuggestion: null },
      report: {
        ...(groupFixture().report as object),
        team: [{ userId: 1, name: "Ana Cruz", isLeader: true, functionalRoles: ["DEVELOPER"], hasAvatar: false, avatarUpdatedAt: null, contributionShare: 1, githubContributionShare: 1, documentContributionShare: 0, flags: [], tasks: { open: 0, done: 0 } }],
      },
    });
    renderPage();
    hidden();
  });

  // LDR-05
  // INT-024
  it("Print evidence report is enabled for the leader when the group has an analysis", () => {
    state.data = groupFixture({ membership: { role: "LEADER", functionalRoles: ["DEVELOPER"], joinedAt: "2026-10-01T00:00:00Z", roleSuggestion: null } });
    renderPage();
    const button = screen.getByRole("button", { name: "Print evidence report" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(screen.queryByText("No analysis yet.")).toBeNull();
  });

  it("Print evidence report is disabled with the visible message \"No analysis yet.\" before the first analysis", () => {
    state.data = groupFixture({ hasReport: false, report: null, membership: { role: "LEADER", functionalRoles: ["DEVELOPER"], joinedAt: "2026-10-01T00:00:00Z", roleSuggestion: null } });
    renderPage();
    const button = screen.getByRole("button", { name: "Print evidence report" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText("No analysis yet.")).toBeTruthy();
  });

  // UX-01: at 375px the button row must wrap, not clip "Manage Group".
  it("the header buttons wrap on narrow screens and keep a 44px touch height", () => {
    state.data = groupFixture({
      membership: { role: "LEADER", functionalRoles: ["DEVELOPER"], joinedAt: "2026-10-01T00:00:00Z", roleSuggestion: null },
      assignment: { id: 9, title: "Project", deadline: null, sourceType: "COMBINED", description: "Do the work", attachments: [] },
    });
    renderPage();
    const row = screen.getByTestId("group-header-actions");
    expect(row.className).toContain("flex-wrap");
    expect(row.className).not.toMatch(/(^|\s)shrink-0(\s|$)/);
    for (const name of ["Instructions", "Print evidence report", "Manage Group"]) {
      const btn = within(row).getByRole("button", { name });
      expect(btn.className, name).toContain("min-h-11");
      expect(btn.className, name).toContain("sm:min-h-10");
    }
  });

  it("a plain member's row wraps too and keeps Manage Group", () => {
    renderPage();
    const row = screen.getByTestId("group-header-actions");
    expect(row.className).toContain("flex-wrap");
    expect(within(row).getByRole("button", { name: "Manage Group" }).className).toContain("min-h-11");
  });

  // Part of a live check that showed old wording: the Report tab must show the one shared notice text.
  it("the Report tab shows the quiet-source notice exactly as quietSourceText words it", () => {
    window.history.pushState({}, "", REPORT);
    const base = groupFixture();
    for (const source of ["Docs", "GitHub"] as const) {
      state.data = groupFixture({ report: { ...(base.report as object), quietSource: source } });
      const { unmount } = renderPage();
      const notice = screen.getByRole("note");
      expect(notice.textContent).toBe(quietSourceText(source));
      unmount();
    }
    expect(quietSourceText("Docs")).toBe("No Docs activity yet. Shares are based on GitHub only for now.");
  });

  it("calls it a note everywhere a student sees it: Add a note, Send note, Note status", () => {
    window.history.pushState({}, "", REPORT);
    state.data = flagged();
    renderPage();
    expect(screen.queryByText(/dispute|Flag for review/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    expect(screen.getByRole("heading", { name: "Add a note" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Send note" })).toBeTruthy();
  });

  // STU-13
  // INT-025
  it("sending a note says 'Note sent.' only after the server accepted it, and a refusal shows its message", async () => {
    window.history.pushState({}, "", REPORT);
    state.data = flagged();
    toast.mockClear();
    const record = { id: 5, status: "OPEN", reason: "Worked offline.", createdAt: "2026-11-01T00:00:00Z" };
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => record })));
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    await userEvent.type(screen.getByPlaceholderText(/offline/i), "Worked offline.");
    await userEvent.click(screen.getByRole("button", { name: "Send note" }));
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith("Note sent."));

    toast.mockClear();
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 400, json: async () => ({ error: "You already sent a note for this report." }) })));
    cleanupModal();
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    await userEvent.type(screen.getByPlaceholderText(/offline/i), "Again.");
    await userEvent.click(screen.getByRole("button", { name: "Send note" }));
    expect(await screen.findByText("You already sent a note for this report.")).toBeTruthy();
    expect(toast).not.toHaveBeenCalledWith("Note sent.");
    vi.unstubAllGlobals();
  });

  it("an unopened note reads 'Note status: Sent' and 'Your note is open…'", () => {
    window.history.pushState({}, "", REPORT);
    state.data = flagged();
    state.notes = [{ id: 1, projectId: 1, status: "OPEN", reason: "Offline work", instructorResponse: null, disputedFlags: '["inactive"]', createdAt: "2026-10-18T10:00:00Z", resolvedAt: null }];
    renderPage();
    expect(screen.getByText("Note status:")).toBeTruthy();
    expect(screen.getAllByText("Sent").length).toBeGreaterThan(0);
    expect(screen.getByText("Your note is open and awaiting instructor review.")).toBeTruthy();
    expect(screen.queryByText(/dispute/i)).toBeNull();
  });

  it("the per-flag badge states the instructor's decision in plain words, with no verdict on the student", () => {
    window.history.pushState({}, "", REPORT);
    state.data = flagged();
    const base = { id: 1, projectId: 1, reason: "Offline work", disputedFlags: '["inactive"]', createdAt: "2026-10-18T10:00:00Z", resolvedAt: "2026-10-19T10:00:00Z" };
    state.notes = [{ ...base, status: "RESOLVED", instructorResponse: "Thanks." }];
    const { unmount } = renderPage();
    expect(screen.getAllByText("Your instructor accepted your note").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Reviewed|Accepted|Upheld/)).toBeNull();
    unmount();
    state.notes = [{ ...base, status: "DISMISSED", instructorResponse: "Result stands." }];
    renderPage();
    expect(screen.getAllByText("Your instructor kept the result").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Reviewed|Accepted|Upheld/)).toBeNull();
  });

  it("shows one calm line when the report uses older scoring rules, and nothing otherwise", () => {
    window.history.pushState({}, "", REPORT);
    state.data = groupFixture({ rulesOutdated: true });
    const { unmount } = renderPage();
    expect(screen.getByText("This report uses older scoring rules. It updates when your instructor re-analyzes.")).toBeTruthy();
    unmount();
    state.data = groupFixture({ rulesOutdated: false });
    renderPage();
    expect(screen.queryByText(/older scoring rules/)).toBeNull();
  });

  describe("Early data note above Your Flags", () => {
    const withFlags = (flags: string[], dataConfidence: string | null) => groupFixture({
      report: { ...(groupFixture().report as object), dataConfidence, myContribution: { ...(groupFixture().report.myContribution as object), flags } },
    });
    const LOW_NOTE = "This is early data, so these notes may change as more work is recorded.";
    const MEDIUM_NOTE = "These notes may change as more work is recorded.";

    it("low and medium with zero flags show no note", () => {
      window.history.pushState({}, "", REPORT);
      for (const level of ["low", "medium"]) {
        state.data = withFlags([], level);
        const { unmount } = renderPage();
        expect(screen.getByText("No flags on your contributions.")).toBeTruthy();
        expect(screen.queryByText(LOW_NOTE)).toBeNull();
        expect(screen.queryByText(MEDIUM_NOTE)).toBeNull();
        unmount();
      }
    });

    it("with one flag: low shows the early-data note, medium the shorter one", () => {
      window.history.pushState({}, "", REPORT);
      state.data = withFlags(["free-rider"], "low");
      const low = renderPage();
      expect(screen.getByText(LOW_NOTE)).toBeTruthy();
      expect(screen.getByText("Early data")).toBeTruthy();
      low.unmount();
      state.data = withFlags(["free-rider"], "medium");
      const medium = renderPage();
      expect(screen.getByText(MEDIUM_NOTE)).toBeTruthy();
      expect(screen.queryByText(LOW_NOTE)).toBeNull();
      medium.unmount();
    });

    it("high, final and no level show no note and no tag, even with a flag", () => {
      window.history.pushState({}, "", REPORT);
      for (const level of ["high", "final", null]) {
        state.data = withFlags(["free-rider"], level);
        const { unmount } = renderPage();
        expect(screen.queryByText(LOW_NOTE)).toBeNull();
        expect(screen.queryByText(MEDIUM_NOTE)).toBeNull();
        expect(screen.queryByText(/Early data/)).toBeNull();
        unmount();
      }
    });
  });

  it("has no header Tasks button; Tasks stays a tab (R1)", () => {
    renderPage();
    expect(screen.queryByRole("button", { name: /^Tasks$/ })).toBeNull();
    expect(screen.getByRole("tab", { name: "Tasks" })).toBeTruthy();
  });

  it("leader's role helper sentence lives in a (?) tooltip, not on the page (R3)", () => {
    window.history.pushState({}, "", REPORT);
    state.data = groupFixture({ membership: { role: "LEADER", functionalRoles: ["DEVELOPER"], joinedAt: "", roleSuggestion: null } });
    renderPage();
    expect(screen.queryByText(/Assign roles for all members/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "About roles" }));
    expect(screen.getByRole("group", { name: "About roles" }).textContent).toMatch(/labels for context and never change anyone's score/);
  });

  it("explains how evenly work is shared in a (?) tip instead of a paragraph under Team overview (P7)", () => {
    window.history.pushState({}, "", REPORT);
    renderPage();
    expect(screen.queryByText(/worked out from everyone's recorded activity/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "About how evenly work is shared" }));
    expect(screen.getByRole("group", { name: "About how evenly work is shared" })).toHaveTextContent(/describes the team, not you/);
  });

  it("has no hero card; a member sees one compact 'Your share' tile (R4)", () => {
    window.history.pushState({}, "", REPORT);
    renderPage();
    expect(screen.queryByText("Your contribution share")).toBeNull();
    expect(screen.getAllByText("Your share")).toHaveLength(1);
    expect(screen.getByText("40.0%")).toBeTruthy();
    expect(screen.getByTestId("share-bar-tick")).toBeTruthy();
  });

  it("a leader gets no tile and no hero card; their own row is marked You (R4)", () => {
    window.history.pushState({}, "", REPORT);
    state.data = groupFixture({
      membership: { role: "LEADER", functionalRoles: ["DEVELOPER"], joinedAt: "", roleSuggestion: null },
      report: {
        ...(groupFixture().report as object),
        team: [
          { userId: 1, name: "Ana Cruz", isLeader: true, functionalRoles: ["DEVELOPER"], hasAvatar: false, avatarUpdatedAt: null, contributionShare: 0.4, githubContributionShare: 0.5, documentContributionShare: 0.3, flags: [], tasks: { open: 0, done: 0 } },
          { userId: 2, name: "Ben Lim", isLeader: false, functionalRoles: ["DEVELOPER"], hasAvatar: false, avatarUpdatedAt: null, contributionShare: 0.6, githubContributionShare: 0.5, documentContributionShare: 0.7, flags: [], tasks: { open: 0, done: 0 } },
        ],
      },
    });
    renderPage();
    expect(screen.queryByText("Your contribution share")).toBeNull();
    expect(screen.queryByText("Your share")).toBeNull();
    expect(screen.getAllByText("You")).toHaveLength(1);
  });

  // INT-011
  it("keeps the project instructions out of the page; an Instructions button in the header opens them (12)", () => {
    const withBrief = groupFixture();
    (withBrief.assignment as { description: string | null }).description = "Build a fair grading tool.";
    state.data = withBrief;
    renderPage();
    expect(screen.queryByText("Build a fair grading tool.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Instructions" }));
    expect(screen.getByRole("dialog", { name: /Project instructions/ })).toBeTruthy();
    expect(screen.getByText("Build a fair grading tool.")).toBeTruthy();
  });

  it("shows no Instructions button when the assignment has no instructions (12)", () => {
    renderPage();
    expect(screen.queryByRole("button", { name: "Instructions" })).toBeNull();
  });

  it("tabs read FairTraze Docs, Tasks, Report and open on Docs (17)", () => {
    renderPage();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["FairTraze Docs", "Tasks", "Report"]);
    expect(screen.getByRole("tab", { name: "FairTraze Docs" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("docs-editor")).toBeTruthy();
  });

  it("?tab= links still land on the named tab (17)", () => {
    window.history.pushState({}, "", "/student/group/1?tab=tasks");
    renderPage();
    expect(screen.getByRole("tab", { name: "Tasks" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("tasks-board")).toBeTruthy();
  });

  it("choosing the Report tab puts ?tab=report in the address so a reload stays there (17)", () => {
    renderPage();
    fireEvent.click(screen.getByRole("tab", { name: "Report" }));
    expect(window.location.search).toContain("tab=report");
    expect(screen.getByRole("tab", { name: "Report" })).toHaveAttribute("aria-selected", "true");
  });

  it("a GitHub-only project has Tasks then Report (17)", () => {
    state.data = groupFixture({ assignment: { id: 9, title: "P", deadline: null, sourceType: "GITHUB", description: null, attachments: [] } });
    renderPage();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Tasks", "Report"]);
  });

  it("Combined report: no weight tiles, one muted 'Score blend' line (18)", () => {
    window.history.pushState({}, "", REPORT);
    renderPage();
    expect(screen.queryByText("GitHub Weight")).toBeNull();
    expect(screen.queryByText("Docs Weight")).toBeNull();
    expect(screen.getByText("GitHub Share")).toBeTruthy();
    expect(screen.getByText("Docs Share")).toBeTruthy();
    expect(screen.getByText("Score blend: 50% GitHub / 50% Docs")).toBeTruthy();
  });

  // STU-09
  // INT-020
  it("a student's own free-rider flag reads 'Low contribution' in a soft warning tone (20)", () => {
    window.history.pushState({}, "", REPORT);
    const f = groupFixture();
    (f.report as { myContribution: { flags: string[] } }).myContribution.flags = ["free-rider"];
    state.data = f;
    renderPage();
    const tag = screen.getByText("Low contribution").closest("span")!;
    expect(tag.className).toContain("bg-amber-50");
    expect(screen.queryByText("free-rider")).toBeNull();
  });

  it("hides the Gini and says 'Work is a bit uneven' instead of Moderate Risk, for members (21)", () => {
    window.history.pushState({}, "", REPORT);
    renderPage();
    expect(screen.queryByText(/Gini/i)).toBeNull();
    expect(screen.queryByText("0.30")).toBeNull();
    expect(screen.queryByText(/Moderate Risk/)).toBeNull();
    expect(screen.getAllByText("Work is a bit uneven").length).toBeGreaterThan(0);
  });

  // PRV-02
  // INT-028
  it("applies to the leader too (21)", () => {
    window.history.pushState({}, "", REPORT);
    state.data = groupFixture({ membership: { role: "LEADER", functionalRoles: ["DEVELOPER"], joinedAt: "", roleSuggestion: null } });
    renderPage();
    expect(screen.queryByText(/Gini/i)).toBeNull();
    expect(screen.queryByText(/Moderate Risk|High Risk/)).toBeNull();
    expect(screen.getAllByText("Work is a bit uneven").length).toBeGreaterThan(0);
  });

  it("the breadcrumb shows the subject code only, with SUBJECT CODE · EDP as its tooltip (I12)", () => {
    renderPage();
    const crumbs = screen.getByRole("navigation", { name: /breadcrumb/i });
    expect(crumbs.textContent).toContain("IT-ELEC 2");
    expect(crumbs.textContent).not.toContain("UXA634062");
    expect(screen.getByRole("link", { name: "IT-ELEC 2" })).toHaveAttribute("title", "IT-ELEC 2 · EDP UXA634062");
  });
});

describe("StudentGroupPage - Set up your group", () => {
  const setup = (over = {}) => ({
    needsRepo: true, repoUrl: null, repoLinked: false, isLeader: false, canLinkRepo: true, canChangeRepo: false,
    viewerHasGithubUsername: false, usernames: { linked: 0, total: 3, missingNames: ["Ana Cruz", "Ben Lim", "Cy Dee"] }, ...over,
  });
  beforeEach(() => {
    state.data = groupFixture();
    state.notes = [];
    window.history.pushState({}, "", "/student/group/1");
  });

  it("shows one slim nudge line (not the card) while setup is incomplete", () => {
    state.setup = setup({ viewerHasGithubUsername: true });
    renderPage();
    expect(screen.getByText("Setup 0 of 3")).toBeInTheDocument();
    expect(screen.getByText("Paste the repository link")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Set up your group" })).toBeNull();
  });
  it("the nudge is on every tab, and Finish setup opens the steps", async () => {
    state.setup = setup();
    window.history.pushState({}, "", "/student/group/1?tab=tasks");
    renderPage();
    expect(screen.getByText("Paste the repository link")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Finish setup" }));
    expect(screen.getByRole("dialog", { name: "Finish group setup" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Set up your group" })).toBeInTheDocument();
  });
  it("a leader without a repo link sees the setup screen first; Do this later is remembered and Finish setup still reopens it", async () => {
    window.localStorage.clear();
    state.setup = setup({ isLeader: true });
    const { unmount } = renderPage();
    expect(screen.getByRole("heading", { name: "Set up your group" })).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Do this later" }));
    expect(screen.queryByRole("heading", { name: "Set up your group" })).toBeNull();
    expect(screen.getByText("Paste the repository link")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Finish setup" }));
    expect(screen.getByRole("heading", { name: "Set up your group" })).toBeInTheDocument();
    unmount();

    // A later visit: the skip is remembered, so no setup screen.
    renderPage();
    expect(screen.queryByRole("heading", { name: "Set up your group" })).toBeNull();
    expect(screen.getByRole("button", { name: "Finish setup" })).toBeInTheDocument();
    window.localStorage.clear();
  });
  it("a member never gets the setup screen", () => {
    window.localStorage.clear();
    state.setup = setup({ isLeader: false });
    renderPage();
    expect(screen.queryByRole("button", { name: "Do this later" })).toBeNull();
  });
  it("is gone once all three steps are done", () => {
    state.setup = setup({ repoLinked: true, repoUrl: "https://github.com/a/b", canLinkRepo: false, usernames: { linked: 3, total: 3, missingNames: [] } });
    renderPage();
    expect(screen.queryByRole("heading", { name: "Set up your group" })).toBeNull();
  });
  it("never shows for a Docs-only group", () => {
    state.setup = setup({ needsRepo: false, canLinkRepo: false });
    renderPage();
    expect(screen.queryByRole("heading", { name: "Set up your group" })).toBeNull();
    expect(screen.queryByText(/GitHub repository/)).toBeNull();
  });

  const done = () => setup({ repoLinked: true, repoUrl: "https://github.com/a/b", canLinkRepo: false, usernames: { linked: 3, total: 3, missingNames: [] } });
  const task = (dueDate: string | null) => ({ id: 1, key: "FT-1", title: "Write intro", assignedToUserId: 1, status: "TODO", dueDate });

  it("setup done: the card becomes one calm Next step line from existing task data", () => {
    state.setup = done();
    const soon = new Date(Date.now() + 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
    state.tasks = [task(soon)];
    renderPage();
    expect(screen.queryByRole("heading", { name: "Set up your group" })).toBeNull();
    expect(screen.getByText("Next step")).toBeInTheDocument();
    expect(screen.getByText("You have 1 task due tomorrow")).toBeInTheDocument();
  });
  it("setup done and nothing useful to say: no line at all", () => {
    state.setup = done();
    state.tasks = [task(null)];
    renderPage();
    expect(screen.queryByText("Next step")).toBeNull();
  });
  it("while setup is incomplete there is no Next step line", () => {
    state.setup = setup();
    state.tasks = [task("2099-01-01")];
    renderPage();
    expect(screen.queryByText("Next step")).toBeNull();
  });

  it("goes from incomplete to complete in the visit: one 'Setup complete ✓' toast, never repeated", () => {
    window.localStorage.clear();
    toast.mockClear();
    state.setup = setup();
    const { rerender } = renderPage();
    expect(toast).not.toHaveBeenCalled();
    state.setup = done();
    const again = () => rerender(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider><StudentGroupPage projectId={1} /></RouterProvider>
      </QueryClientProvider>,
    );
    again();
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith("Setup complete ✓");
    again();
    expect(toast).toHaveBeenCalledTimes(1);
    window.localStorage.clear();
  });
  it("an already-complete group (or a later visit) shows no toast and no All set line", () => {
    window.localStorage.clear();
    toast.mockClear();
    state.setup = done();
    state.tasks = [];
    renderPage();
    expect(toast).not.toHaveBeenCalled();
    expect(screen.queryByText(/All set/)).toBeNull();
  });
  it("the flag stops a repeat even if the page is opened incomplete then complete again", () => {
    window.localStorage.setItem("ft.setup.completeShown.1.1", "1");
    toast.mockClear();
    state.setup = setup();
    const { rerender } = renderPage();
    state.setup = done();
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider><StudentGroupPage projectId={1} /></RouterProvider>
      </QueryClientProvider>,
    );
    expect(toast).not.toHaveBeenCalled();
    window.localStorage.clear();
  });
});


describe("StudentGroupPage: member window and team overview", () => {
  const leaderFixture = (over: Record<string, unknown> = {}) => groupFixture({
    membership: { role: "LEADER", functionalRoles: ["DEVELOPER"], joinedAt: "", roleSuggestion: null },
    report: {
      ...(groupFixture().report as object),
      evenness: "even",
      narrative: "The team shares the work fairly evenly.",
      team: [
        { userId: 1, name: "Ana Cruz", isLeader: true, functionalRoles: ["DEVELOPER"], hasAvatar: false, avatarUpdatedAt: null, contributionShare: 0.4, githubContributionShare: 0.5, documentContributionShare: 0.3, flags: [], tasks: { open: 0, done: 0 } },
        { userId: 2, name: "Ben Lim", isLeader: false, functionalRoles: ["DEVELOPER"], hasAvatar: false, avatarUpdatedAt: null, contributionShare: 0.6, githubContributionShare: 0.5, documentContributionShare: 0.7, flags: [], tasks: { open: 1, done: 1 } },
      ],
      ...over,
    },
  });
  const aiBody = {
    enabled: true, running: false, canGenerate: false, hasReport: true, generatedAt: "2026-10-26T01:00:00Z", basedOnReportAt: "2026-10-24T01:00:00Z", outdated: false,
    summaries: [
      { userId: 1, name: "Ana Cruz", githubUsername: "ana", isYou: true, summary: "Added the login page.", source: "ai", evidence: { files: [], docSections: [], commitCount: 1, otherCommits: 0 } },
      { userId: 2, name: "Ben Lim", githubUsername: "ben", isYou: false, summary: "Wrote the User Guide.", source: "ai", evidence: { files: [], docSections: [], commitCount: 0, otherCommits: 0 } },
    ],
  };
  beforeEach(() => {
    window.history.pushState({}, "", REPORT);
    state.notes = [];
    state.setup = undefined;
    state.tasks = [];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => aiBody }));
  });

  it("a leader opens any member's window from the Team contributions rows, with arrows, and Esc returns focus to the row", async () => {
    state.data = leaderFixture();
    renderPage();
    const row = screen.getByRole("button", { name: "Open Ben Lim's details" });
    row.focus();
    await userEvent.click(row);
    const dialog = await screen.findByRole("dialog", { name: /Ben Lim/ });
    expect(dialog).toBeTruthy();
    expect(await screen.findByText("Wrote the User Guide.")).toBeTruthy();
    expect(screen.getByText("Member 2 of 2")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Previous member" }));
    expect(await screen.findByText("Added the login page.")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /Ana Cruz|Ben Lim/ })).toBeNull();
  });

  // STU-08
  it("a member opens only their own window: no arrows, no other member's findings", async () => {
    state.data = groupFixture();
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "See your details" }));
    const memberDialog = await screen.findByRole("dialog", { name: /Ana Cruz/ });
    expect(await within(memberDialog).findByText("Added the login page.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Next member" })).toBeNull();
    expect(screen.queryByText("Wrote the User Guide.")).toBeNull();
  });

  it("the separate summary card is gone", async () => {
    state.data = leaderFixture();
    renderPage();
    await screen.findByText("Team overview");
    expect(screen.queryByText("What each member worked on")).toBeNull();
    expect(screen.queryByText("AI findings on your work")).toBeNull();
    expect(screen.queryByText("Summary of your work")).toBeNull();
  });

  it("Team overview: the evenness line (the label is the header pill), the leader's AI text, then the grey last-analyzed line, in that order", async () => {
    state.data = leaderFixture();
    renderPage();
    const card = (await screen.findByText("Team overview")).closest("section")!;
    const text = card.textContent ?? "";
    const order = ["No one is far above or below the others.", "The team shares the work fairly evenly.", "Last analyzed"].map((t) => text.indexOf(t));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).toMatch(/Last analyzed .*\. Updates again when there is new activity\./);
  });

  it("a member's Team overview has no AI text and no instructions check", async () => {
    state.data = groupFixture();
    renderPage();
    const card = (await screen.findByText("Team overview")).closest("section")!;
    expect(card.textContent).not.toContain("The team shares");
    expect(card.textContent).not.toContain("Project instructions check");
    expect(card.textContent).toMatch(/Updates again when there is new activity\./);
  });

  const withCheck = {
    ...aiBody,
    briefCheck: {
      requirements: [
        { text: "Has a login page", state: "COVERED", evidence: [], sourceQuote: "Has a login page" },
        { text: "Has a survey", state: "NOT_FOUND", evidence: [] },
      ],
      nothingFound: false, generatedAt: "2026-10-26T01:00:00Z", outdated: false,
    },
  };

  it("leader: Team contributions rows hold a closed 'What … worked on'; opening it does not open the member window", async () => {
    state.data = leaderFixture();
    renderPage();
    const ben = await screen.findByRole("button", { name: "What Ben worked on" });
    expect(ben).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "What you worked on" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Wrote the User Guide.")).toBeNull();
    await userEvent.click(ben);
    expect(screen.getByText("Wrote the User Guide.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText("Added the login page.")).toBeNull(); // the leader's own row stays closed
  });

  // STU-11
  it("plain member: own summary is always open in the Team overview, above the instructions check, and no teammate's summary exists", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ...withCheck, summaries: [aiBody.summaries[0]] }) }));
    state.data = groupFixture();
    renderPage();
    const card = (await screen.findByText("Team overview")).closest("section")!;
    const heading = await screen.findByRole("heading", { name: "What you worked on" });
    expect(card.contains(heading)).toBe(true);
    expect(screen.queryByRole("button", { name: "What you worked on" })).toBeNull(); // no toggle
    expect(card.textContent).toContain("Added the login page."); // open without a click
    const check = await screen.findByRole("button", { name: "Project instructions: 1 of 2 covered" });
    expect(heading.compareDocumentPosition(check) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(/Ben Lim|User Guide/)).toBeNull();
    expect(screen.queryByRole("button", { name: /What Ben/ })).toBeNull();
  });

  it("plain member: the instructions check is there, closed, read-only, with no 'We have this'", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => withCheck }));
    state.data = groupFixture();
    renderPage();
    const header = await screen.findByRole("button", { name: "Project instructions: 1 of 2 covered" });
    expect(header).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(header);
    expect(screen.getByText("Covered")).toBeTruthy();
    expect(screen.getByText("Not found yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "We have this" })).toBeNull();
  });

  it("AI off for the class, or nothing generated: no AI parts, no AI pill, no note", async () => {
    for (const body of [{ enabled: false }, { enabled: true, running: false, hasReport: true, summaries: null }]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => body }));
      state.data = groupFixture();
      const { unmount } = renderPage();
      const card = (await screen.findByText("Team overview")).closest("section")!;
      expect(card.textContent).not.toMatch(/worked on|Project instructions|AI findings can be wrong/);
      unmount();
    }
  });

  // PRV-01
  // INT-028
  it("a plain member never sees the Gini value, a band or the team index, in the Team overview or in their window", async () => {
    state.data = groupFixture();
    renderPage();
    const overview = (await screen.findByText("Team overview")).closest("section")!;
    await userEvent.click(screen.getByRole("button", { name: "See your details" }));
    const dialog = await screen.findByRole("dialog", { name: /Ana Cruz/ });
    await within(dialog).findByText("Added the login page.");
    const MEASURE = /gini|inequality|coefficient|concentration|\bband\b|team index|0\.3\d\d/i;
    expect(overview.textContent).not.toMatch(MEASURE);
    expect(dialog.textContent).not.toMatch(MEASURE);
    // The word boundary matters: "husband" is not a band, a real band still is one.
    expect("A husband and his handbook").not.toMatch(MEASURE);
    expect("In the 0.4 band").toMatch(MEASURE);
  });
});

describe("StudentGroupPage: Manage Group badge", () => {
  const leader = { role: "LEADER", functionalRoles: ["DEVELOPER"], joinedAt: "", roleSuggestion: null };

  it("the leader sees the total of join and role requests, in the button's name", () => {
    state.data = groupFixture({ membership: leader, pendingCounts: { joinRequests: 2, roleRequests: 1 } });
    renderPage();
    const btn = screen.getByRole("button", { name: "Manage Group, 3 pending requests" });
    expect(btn).toHaveTextContent("3");
  });

  it("one request reads as singular", () => {
    state.data = groupFixture({ membership: leader, pendingCounts: { joinRequests: 0, roleRequests: 1 } });
    renderPage();
    expect(screen.getByRole("button", { name: "Manage Group, 1 pending request" })).toBeTruthy();
  });

  it("zero = no number and the plain name", () => {
    state.data = groupFixture({ membership: leader, pendingCounts: { joinRequests: 0, roleRequests: 0 } });
    renderPage();
    const btn = screen.getByRole("button", { name: "Manage Group" });
    expect(btn.textContent).toBe("Manage Group");
  });

  it("a plain member shows no number even if a count were present", () => {
    state.data = groupFixture({ pendingCounts: { joinRequests: 4, roleRequests: 4 } });
    renderPage();
    const btn = screen.getByRole("button", { name: "Manage Group" });
    expect(btn.textContent).toBe("Manage Group");
  });
});

describe("StudentGroupPage: team balance pill popover", () => {
  const teamOf = (shares: number[]) => shares.map((s, i) => ({ userId: i + 1, name: `Member ${i}`, isLeader: i === 0, functionalRoles: ["DEVELOPER"], hasAvatar: false, avatarUpdatedAt: null, contributionShare: s, githubContributionShare: s, documentContributionShare: 0, flags: [], tasks: { open: 0, done: 0 } }));
  const forbidden = /risk|healthy|moderate|index|gini/i;

  beforeEach(() => { state.notes = []; state.setup = undefined; state.tasks = []; window.history.pushState({}, "", "/student/group/1?tab=report"); });

  it("a plain member's pill explains itself in one plain sentence with no numbers, names or risk words", async () => {
    state.data = groupFixture({ report: { ...(groupFixture().report as object), evenness: "very-uneven", memberCount: 5 } });
    renderPage();
    await userEvent.setup().click(await screen.findByRole("button", { name: "Work is very uneven. Show why." }));
    const pop = await screen.findByTestId("balance-popover");
    expect(pop.textContent).toContain("A few members have much larger shares than the rest.");
    expect(pop.textContent).not.toMatch(/\d/);
    expect(pop.textContent).not.toMatch(forbidden);
    expect(pop.textContent).not.toContain("Ana Cruz");
  });

  it("the leader's pill adds the biggest, smallest and equal share from the team view, still no names or risk words", async () => {
    state.data = groupFixture({
      membership: { role: "LEADER", functionalRoles: ["DEVELOPER"], joinedAt: "", roleSuggestion: null },
      report: { ...(groupFixture().report as object), evenness: "very-uneven", memberCount: 5, team: teamOf([0.538, 0.2, 0.1, 0.1, 0.062]) },
    });
    renderPage();
    await userEvent.setup().click(await screen.findByRole("button", { name: "Work is very uneven. Show why." }));
    const pop = await screen.findByTestId("balance-popover");
    expect(pop.textContent).toContain("The biggest share is 53.8% and the smallest is 6.2%. An equal share is 20%.");
    expect(pop.textContent).not.toMatch(forbidden);
    expect(pop.textContent).not.toContain("Member 0");
  });
});
