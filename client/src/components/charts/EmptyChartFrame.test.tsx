import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import InstructorChartsPanel from "./InstructorCharts";
import LeaderChartsPanel from "./LeaderCharts";
import MemberChartsPanel from "./MemberCharts";
import AdminChartsPanel from "./AdminCharts";
import { SAMPLE_LABEL } from "./EmptyChartFrame";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Empty data everywhere: every chart of every role must still draw its frame (no blank card).
const empty = vi.hoisted(() => ({
  chart: { data: undefined as unknown, isError: false },
  quality: { data: undefined as unknown, isLoading: false, isError: false },
  board: { data: undefined as unknown, isLoading: false, isError: false },
  tasks: { data: [] as unknown, isLoading: false, isError: false },
}));
vi.mock("../../hooks/useChartData", () => ({
  useChartDataQuery: () => empty.chart,
  useMyChartDataQuery: () => empty.chart,
  useQualityDataQuery: () => empty.quality,
}));
vi.mock("../../hooks/useRequirementMarks", () => ({ useRequirementMarks: () => ({ marks: [] }) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ token: "t" }) }));
vi.mock("../../hooks/useGroupQueries", () => ({ useTaskBoardQuery: () => empty.board, useGroupTasksQuery: () => empty.tasks }));

const noData = {
  sourceType: "GITHUB", analyzedAt: "2026-11-09T02:00:00Z", rulesOutdated: false, equalSharePct: 0,
  members: [], history: [], weekHistory: [], activity: {}, split: null, commitMix: null,
};
const nav = { onEnlarge: () => {}, onBack: () => {}, open: true, onClose: () => {} };
const analyzedAt = new Date(Date.now() - 3600_000).toISOString();

const adminUsers = { total: 0, admins: 0, instructors: 0, students: 0, active: 0, inactive: 0 };
const adminData = {
  byRole: { students: { active: 0, pending: 0, rejected: 0, deactivated: 0 }, instructors: { active: 0, pending: 0, rejected: 0, deactivated: 0 }, admins: { active: 0, pending: 0, rejected: 0, deactivated: 0 } },
  studentsByDepartment: [],
};

function renderAdmin(chartId: string | null) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(adminData), { status: 200 })));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><AdminChartsPanel {...nav} chartId={chartId} token="t" users={adminUsers} /></QueryClientProvider>);
}

const ROLES: Array<{ role: string; ids: string[]; mount: (id: string | null) => ReturnType<typeof render> }> = [
  { role: "instructor", ids: ["share-over-time", "commit-mix", "brief-coverage", "activity-calendar", "tasks-per-member", "quality-signals"],
    mount: (id) => render(<InstructorChartsPanel {...nav} chartId={id} members={[] as never} sourceType="GITHUB" projectId={1} analyzedAt={analyzedAt} outdated={false} />) },
  { role: "leader", ids: ["team-share", "active-days", "task-progress"],
    mount: (id) => render(<LeaderChartsPanel {...nav} chartId={id} projectId={1} analyzedAt={analyzedAt} outdated={false} />) },
  { role: "member", ids: ["my-share", "my-work"],
    mount: (id) => render(<MemberChartsPanel {...nav} chartId={id} projectId={1} analyzedAt={analyzedAt} outdated={false} />) },
  { role: "admin", ids: ["accounts", "account-status", "students-by-department"], mount: renderAdmin },
];

function setEmpty() {
  empty.chart.data = noData; empty.chart.isError = false;
  empty.quality.data = { sourceType: "GITHUB", members: [], docs: null, brief: null }; empty.quality.isError = false;
  empty.board.data = { members: [], tasks: [] };
  empty.tasks.data = [];
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function expectFrame(scope: HTMLElement) {
  const frame = within(scope).getByTestId("chart-empty-frame");
  const shape = within(frame).getByTestId("chart-sample");
  expect(shape.getAttribute("aria-hidden")).toBe("true"); // decoration only
  expect(shape.querySelector("title, desc, text")).toBeNull(); // no tooltip, no fake numbers
  expect(frame.querySelectorAll("[aria-label], [role]").length).toBe(0);
  expect(within(frame).getByTestId("chart-sample-label").textContent).toBe(SAMPLE_LABEL);
  const sentence = within(frame).getByTestId("chart-empty").textContent ?? "";
  expect(sentence.trim().length).toBeGreaterThan(10);
  expect(sentence).toMatch(/^Fills in after /);
  expect(sentence.match(/[.!?]/g)?.length).toBe(1); // one plain sentence
}

describe("empty charts keep their frame (no blank card)", () => {
  for (const { role, ids, mount } of ROLES) {
    it(`${role}: every chart in the grid shows frame, sample label and one sentence`, async () => {
      setEmpty();
      mount(null);
      const grid = await screen.findByTestId("chart-grid");
      // Admin data arrives from fetch.
      if (role === "admin") await screen.findAllByTestId("chart-empty-frame");
      const cards = within(grid).getAllByRole("region");
      expect(cards.length).toBe(ids.length);
      for (const card of cards) expectFrame(card);
    });

    for (const id of ids) {
      it(`${role}: ?charts=1&chart=${id} (Enlarge view) shows the frame too`, async () => {
        setEmpty();
        mount(id);
        if (role === "admin") await screen.findAllByTestId("chart-empty-frame");
        expectFrame(screen.getByRole("dialog"));
      });
    }
  }
});

describe("chart colours come only from chartColors.ts", () => {
  const dir = __dirname;
  const sources = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f));
  it("no hex, rgb() or hsl() literal in any chart source file", () => {
    const offenders = sources.filter((f) => /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(readFileSync(join(dir, f), "utf8")));
    expect(offenders).toEqual([]);
  });
  it("the empty frame draws only with tokens imported from chartColors", () => {
    const src = readFileSync(join(dir, "EmptyChartFrame.tsx"), "utf8");
    expect(src).toMatch(/from "\.\.\/\.\.\/lib\/chartColors"/);
  });
});

describe("print and evidence output never carry sample shapes", () => {
  const root = join(__dirname, "..");
  for (const f of ["PrintableReport.tsx", "PrintableReportBundle.tsx", "EvidenceSheet.tsx", "EvidenceSourceChart.tsx"]) {
    it(`${f} imports nothing from the charts folder`, () => {
      const src = readFileSync(join(root, f), "utf8");
      expect(src).not.toMatch(/from "\.\/charts\/|EmptyChartFrame|SAMPLE_LABEL/);
    });
  }
});
