// Test cases: ADM-11 (new), INT-044 (new) (FairTraze test case sheet)
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminChartsPanel from "./AdminCharts";

const users = { total: 10, admins: 1, instructors: 2, students: 7, active: 8, inactive: 2 };
const data = {
  byRole: {
    students: { active: 6, pending: 0, rejected: 0, deactivated: 1 },
    instructors: { active: 1, pending: 1, rejected: 0, deactivated: 0 },
    admins: { active: 1, pending: 0, rejected: 0, deactivated: 0 },
  },
  studentsByDepartment: [
    { id: 1, name: "Computer Studies", code: "CCS", students: 5 },
    { id: 2, name: "Business", code: "CBA", students: 0 },
  ],
};

function mount(fetchImpl: () => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(fetchImpl));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AdminChartsPanel open onClose={() => {}} chartId={null} onEnlarge={() => {}} onBack={() => {}} token="t" users={users} />
    </QueryClientProvider>,
  );
}
afterEach(() => vi.unstubAllGlobals());

describe("AdminChartsPanel", () => {
  // ADM-11: Account charts draws the three charts from counts only
  it("draws the three admin charts from counts, with the numbers written out", async () => {
    mount(async () => new Response(JSON.stringify(data), { status: 200 }));
    expect(screen.getByRole("dialog", { name: "Account charts" })).toBeTruthy();
    expect(screen.getByText("Students").closest("li")?.textContent).toContain("7 (70%)");
    expect(await screen.findByText("Computer Studies (CCS)")).toBeTruthy();
    expect(screen.getByText("Computer Studies (CCS)").closest("li")?.textContent).toContain("5 (100%)");
    expect(screen.queryByText(/Business/)).toBeNull(); // empty departments are left out
    expect(screen.getByRole("img", { name: /Instructors: Active 1 · Pending approval 1/ })).toBeTruthy();
  });

  it("shows exactly 3 cards in one grid", async () => {
    mount(async () => new Response(JSON.stringify(data), { status: 200 }));
    const grid = screen.getByTestId("chart-grid");
    expect(within(grid).getAllByRole("region").map((r) => r.getAttribute("aria-label"))).toEqual(["Accounts overview", "Account status", "Students by department"]);
  });

  it("shows a calm message for the broken endpoint and still shows the role chart", async () => {
    mount(async () => new Response(JSON.stringify({ error: "x" }), { status: 500 }));
    expect(await screen.findAllByText("Could not load these counts. Close and try again.")).toHaveLength(2);
    expect(screen.getByRole("img", { name: /Accounts by role/ })).toBeTruthy();
  });
});
