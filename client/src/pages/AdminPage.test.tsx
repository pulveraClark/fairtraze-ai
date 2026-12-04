// Test cases: ADM-05 (new), ADM-12 (new), ADM-01 (existing), ADM-02 (existing), ADM-03 (existing), UX-10 (existing), INT-004 (existing), INT-005 (existing) (FairTraze test case sheet)
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, waitFor, within, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "../router";
import { ToastProvider } from "../components/Toast";
import { AdminPage } from "./AdminPage";

const users = [
  { id: 1, name: "Admin Self", email: "admin@x.t", systemRole: "ADMIN", githubUsername: null, active: true, lockedUntil: null, createdAt: "2026-08-01T00:00:00Z" },
  { id: 2, name: "Pat Lee", email: "pat@x.t", systemRole: "STUDENT", githubUsername: null, active: true, lockedUntil: null, createdAt: "2026-08-02T00:00:00Z" },
];

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ token: "t", user: { id: 1, name: "Admin Self", systemRole: "ADMIN" } }),
}));
const former = { id: 3, name: "Former member", email: "deleted-3@deleted.invalid", systemRole: "STUDENT", githubUsername: null, active: false, lockedUntil: null, createdAt: "2026-08-03T00:00:00Z", deletedAt: "2026-09-01T00:00:00Z" };
const usersQueryCalls: Array<{ includeFormer: boolean }> = [];
let emptyResult = false;
let lastParams: Record<string, unknown> = {};
let totalOverride: number | null = null;
let overviewData: { users: Record<string, number> } | null = null;

vi.mock("../hooks/useAdminQueries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../hooks/useAdminQueries")>()),
  useAdminUsersQuery: (_token: string | null, params: { includeFormer: boolean }) => {
    lastParams = params;
    usersQueryCalls.push({ includeFormer: params.includeFormer });
    const size = (params as unknown as { pageSize: number }).pageSize;
    const shown = emptyResult ? [] : params.includeFormer ? [...users, former] : users;
    return { data: { users: shown, total: totalOverride ?? shown.length, formerCount: 1, totalPages: totalOverride ? Math.ceil(totalOverride / size) : 1, pageSize: size }, isLoading: false, isError: false, refetch: vi.fn() };
  },
  useAdminOverviewQuery: () => ({ data: overviewData, isLoading: false, isError: false }),
  useAdminDepartmentsQuery: () => ({ data: [], isLoading: false, isError: false }),
  useAdminUserDetailsQuery: (_t: unknown, id: number | null) => ({ data: id === null ? undefined : { classCount: 3, groupCount: 2 }, isLoading: false, isError: false }),
}));
vi.mock("../components/InstructorApprovals", () => ({ InstructorApprovals: () => null }));
vi.mock("../components/DeletionRequests", () => ({ DeletionRequests: () => null }));

// The list keeps its filters in the URL, so each test starts from a clean one.
beforeEach(() => { window.history.replaceState({}, "", "/"); window.localStorage.clear(); totalOverride = null; overviewData = null; });

/** Opens the "..." menu of a row and clicks one item. */
async function menuAction(user: ReturnType<typeof userEvent.setup>, item: string, who = "Pat Lee") {
  await user.click(screen.getByRole("button", { name: `More actions for ${who}` }));
  await user.click(screen.getByRole("menuitem", { name: item }));
}

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider><RouterProvider><AdminPage /></RouterProvider></ToastProvider>
    </QueryClientProvider>,
  );
}

describe("AdminPage user rows (16)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("has no trash icon; Delete user is in a ... menu and asks in a dialog before anything is sent", async () => {
    const fetchFn = vi.fn(async () => ({ ok: true, json: async () => ({ message: "Pat Lee deleted." }) }));
    vi.stubGlobal("fetch", fetchFn);
    const confirmSpy = vi.spyOn(window, "confirm");
    renderPage();
    const user = userEvent.setup();
    expect(screen.queryByTitle("Delete user permanently")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "More actions for Pat Lee" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete user…" }));
    expect(screen.getByRole("alertdialog", { name: "Delete Pat Lee?" })).toBeInTheDocument();
    expect(fetchFn).not.toHaveBeenCalledWith(expect.stringContaining("/api/admin/users/2"), expect.anything());

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(fetchFn).not.toHaveBeenCalledWith(expect.stringContaining("/api/admin/users/2"), expect.anything());

    await user.click(screen.getByRole("button", { name: "More actions for Pat Lee" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete user…" }));
    await user.click(screen.getByRole("button", { name: "Delete user" }));
    await waitFor(() => expect(fetchFn).toHaveBeenCalledWith("/api/admin/users/2", expect.objectContaining({ method: "DELETE" })));
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it("the signed-in admin's own row has no menu", () => {
    renderPage();
    expect(screen.queryByRole("button", { name: "More actions for Admin Self" })).not.toBeInTheDocument();
  });
});

describe("AdminPage former members", () => {
  it("hides them by default, shows the count toggle, and requests includeFormer when switched on", async () => {
    renderPage();
    const user = userEvent.setup();
    expect(screen.getByText("2 users")).toBeInTheDocument();
    expect(screen.queryByText("Deleted account")).not.toBeInTheDocument();
    expect(usersQueryCalls.at(-1)).toEqual({ includeFormer: false });

    await user.click(screen.getByRole("checkbox", { name: "Show former members (1)" }));
    expect(usersQueryCalls.at(-1)).toEqual({ includeFormer: true });
    expect(screen.getByText("3 users")).toBeInTheDocument();
  });

  it("shows a former member as 'Deleted account' with no role select, Activate button or menu", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole("checkbox", { name: "Show former members (1)" }));
    const row = screen.getByText("Former member").closest("tr")!;
    expect(within(row).getByText("Deleted account")).toBeInTheDocument();
    expect(within(row).queryByTitle("Change role")).not.toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: "Activate" })).not.toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: /More actions/ })).not.toBeInTheDocument();
  });
});

describe("AdminPage role and status changes ask in a dialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  // ADM-02
  // INT-005
  it("role change: ConfirmDialog, no window.confirm; Cancel sends nothing, Confirm PATCHes", async () => {
    const fetchFn = vi.fn(async () => ({ ok: true, json: async () => ({ ...users[1], systemRole: "INSTRUCTOR" }) }));
    vi.stubGlobal("fetch", fetchFn);
    const confirmSpy = vi.spyOn(window, "confirm");
    renderPage();
    const user = userEvent.setup();
    const selects = screen.getAllByTitle("Change role");
    await user.selectOptions(selects[selects.length - 1], "INSTRUCTOR");
    expect(screen.getByRole("alertdialog", { name: "Change Pat Lee's role?" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(fetchFn).not.toHaveBeenCalledWith("/api/admin/users/2/role", expect.anything());

    await user.selectOptions(screen.getAllByTitle("Change role").at(-1)!, "INSTRUCTOR");
    await user.click(screen.getByRole("button", { name: "Change role" }));
    await waitFor(() => expect(fetchFn).toHaveBeenCalledWith("/api/admin/users/2/role", expect.objectContaining({ method: "PATCH" })));
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  // ADM-03
  // INT-004
  it("deactivate: applies at once with no dialog, then offers Undo, which sets the account active again", async () => {
    const fetchFn = vi.fn(async (_url: string, init?: RequestInit) => ({
      ok: true,
      json: async () => ({ ...users[1], active: JSON.parse(String(init?.body)).active }),
    }));
    vi.stubGlobal("fetch", fetchFn);
    const confirmSpy = vi.spyOn(window, "confirm");
    renderPage();
    const user = userEvent.setup();
    await menuAction(user, "Deactivate");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await waitFor(() => expect(fetchFn).toHaveBeenCalledWith("/api/admin/users/2/status", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ active: false }) })));
    expect(await screen.findByText("Pat Lee deactivated.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(fetchFn).toHaveBeenLastCalledWith("/api/admin/users/2/status", expect.objectContaining({ body: JSON.stringify({ active: true }) })));
    expect(await screen.findByText("Pat Lee is active again.")).toBeInTheDocument();
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it("the Undo toast stays for 10 seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ ...users[1], active: false }) })));
      renderPage();
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await menuAction(user, "Deactivate");
      await screen.findByRole("button", { name: "Undo" });
      await act(async () => { vi.advanceTimersByTime(9_000); });
      expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();
      await act(async () => { vi.advanceTimersByTime(1_500); });
      expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("delete explains that the account is anonymised and the work stays in reports", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "More actions for Pat Lee" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete user…" }));
    const dialog = screen.getByRole("alertdialog", { name: "Delete Pat Lee?" });
    expect(dialog).toHaveTextContent(/anonymised/);
    expect(dialog).toHaveTextContent(/stays in the reports/);
    expect(dialog).toHaveTextContent(/Former member/);
  });

  it("offers no role, deactivate or delete controls on the signed-in admin's own row", () => {
    renderPage();
    const row = screen.getByRole("button", { name: "Admin Self" }).closest("tr")!;
    expect(within(row).queryByTitle("Change role")).not.toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: /More actions/ })).not.toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: /More actions/ })).not.toBeInTheDocument();
  });
});

describe("AdminPage filters, sort and URL", () => {
  afterEach(() => { window.history.replaceState({}, "", "/"); vi.unstubAllGlobals(); });

  it("status and last-active filters reach the query and the URL; the page resets to 1", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole("combobox", { name: "Filter by status" }), "inactive");
    await user.selectOptions(screen.getByRole("combobox", { name: "Filter by last active" }), "30d");
    expect(lastParams).toMatchObject({ status: "inactive", lastActive: "30d", page: 1 });
    await waitFor(() => expect(window.location.search).toBe("?status=inactive&active=30d"));
  });

  it("starts from the URL (shared link / reload)", () => {
    window.history.replaceState({}, "", "/admin?role=STUDENT&status=active&sort=name&dir=asc&section=instructor-approvals");
    renderPage();
    expect(lastParams).toMatchObject({ roleFilter: "STUDENT", status: "active", sort: "name", dir: "asc" });
    expect(screen.getByRole("combobox", { name: "Filter by role" })).toHaveValue("STUDENT");
    expect(window.location.search).toContain("section=instructor-approvals");
  });

  // ADM-01
  it("column headers sort, flip direction, and expose aria-sort", async () => {
    renderPage();
    const user = userEvent.setup();
    const lastActiveTh = () => screen.getByRole("columnheader", { name: /Last active/ });
    expect(screen.getByRole("columnheader", { name: /Joined/ })).toHaveAttribute("aria-sort", "descending");
    await user.click(within(lastActiveTh()).getByRole("button"));
    expect(lastParams).toMatchObject({ sort: "lastActive", dir: "desc" });
    expect(lastActiveTh()).toHaveAttribute("aria-sort", "descending");
    await user.click(within(lastActiveTh()).getByRole("button"));
    expect(lastParams).toMatchObject({ sort: "lastActive", dir: "asc" });
    await user.click(within(screen.getByRole("columnheader", { name: /Name/ })).getByRole("button"));
    expect(lastParams).toMatchObject({ sort: "name", dir: "asc" });
  });

  it("pressing / focuses search, but not while typing in a field or with a dialog open", async () => {
    renderPage();
    const user = userEvent.setup();
    const search = screen.getByRole("searchbox", { name: /Search users/ });
    await user.keyboard("/");
    expect(search).toHaveFocus();
    expect(search).toHaveValue("");

    screen.getByRole("combobox", { name: "Filter by role" }).focus();
    await user.keyboard("/");
    expect(search).not.toHaveFocus();
  });
});

describe("AdminPage details panel", () => {
  it("opens from the name button or a row click, shows account facts and counts only, and closes with Esc", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Pat Lee" }));
    const dialog = screen.getByRole("dialog", { name: "Pat Lee - account details" });
    expect(within(dialog).getByText("pat@x.t")).toBeInTheDocument();
    expect(within(dialog).getByText("Student")).toBeInTheDocument();
    expect(within(dialog).getByText("Never")).toBeInTheDocument();
    expect(within(dialog).getByText("Not set")).toBeInTheDocument();
    const classes = within(dialog).getByText("Classes").nextElementSibling!;
    const groups = within(dialog).getByText("Groups").nextElementSibling!;
    expect(classes).toHaveTextContent("3");
    expect(groups).toHaveTextContent("2");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByText("pat@x.t"));
    expect(screen.getByRole("dialog", { name: "Pat Lee - account details" })).toBeInTheDocument();
  });

  it("does not open when a control inside the row is used", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ ...users[1], active: false }) })));
    renderPage();
    const user = userEvent.setup();
    await menuAction(user, "Deactivate");
    expect(screen.queryByRole("dialog", { name: /account details/ })).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("AdminPage bulk deactivate", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("never lets the signed-in admin or a former member be selected", async () => {
    renderPage();
    const user = userEvent.setup();
    expect(screen.getByRole("checkbox", { name: "Select Admin Self" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Select Pat Lee" })).toBeEnabled();
    await user.click(screen.getByRole("checkbox", { name: "Show former members (1)" }));
    expect(screen.getByRole("checkbox", { name: "Select Former member" })).toBeDisabled();

    // "Select all" picks only the selectable row.
    await user.click(screen.getByRole("checkbox", { name: "Select all on this page" }));
    expect(screen.getByText("1 selected")).toBeInTheDocument();
  });

  it("shows n selected, asks first, sends only the chosen ids, then offers Undo for exactly those", async () => {
    const fetchFn = vi.fn(async (_url: string, init?: RequestInit) => ({
      ok: true,
      json: async () => ({ updated: JSON.parse(String(init?.body)).ids, skipped: [] }),
    }));
    vi.stubGlobal("fetch", fetchFn);
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole("checkbox", { name: "Select Pat Lee" }));
    expect(screen.getByText("1 selected")).toBeInTheDocument();

    await user.click(within(screen.getByRole("region", { name: "Bulk actions" })).getByRole("button", { name: "Deactivate" }));
    const dialog = screen.getByRole("alertdialog", { name: "Deactivate 1 user?" });
    expect(dialog).toHaveTextContent("Pat Lee");
    expect(fetchFn).not.toHaveBeenCalledWith("/api/admin/users/bulk-status", expect.anything());

    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));
    await waitFor(() => expect(fetchFn).toHaveBeenCalledWith("/api/admin/users/bulk-status", expect.objectContaining({ body: JSON.stringify({ ids: [2], active: false }) })));
    expect(await screen.findByText("1 user deactivated.")).toBeInTheDocument();
    expect(screen.queryByText("1 selected")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(fetchFn).toHaveBeenLastCalledWith("/api/admin/users/bulk-status", expect.objectContaining({ body: JSON.stringify({ ids: [2], active: true }) })));
  });

  it("Cancel in the confirmation sends nothing and keeps the selection", async () => {
    const fetchFn = vi.fn();
    vi.stubGlobal("fetch", fetchFn);
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole("checkbox", { name: "Select Pat Lee" }));
    await user.click(within(screen.getByRole("region", { name: "Bulk actions" })).getByRole("button", { name: "Deactivate" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(fetchFn).not.toHaveBeenCalled();
    expect(screen.getByText("1 selected")).toBeInTheDocument();
  });
});

describe("AdminPage export CSV", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("requests the export with the current filters and sort, without paging", async () => {
    window.history.replaceState({}, "", "/admin?role=STUDENT&status=active&active=30d&sort=name&dir=asc&q=pat");
    const fetchFn = vi.fn(async () => ({ ok: true, blob: async () => new Blob(["x"]) }));
    vi.stubGlobal("fetch", fetchFn);
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Export CSV" }));
    await waitFor(() => expect(fetchFn).toHaveBeenCalled());
    const url = new URL((fetchFn.mock.calls[0] as unknown as [string])[0], "http://x");
    expect(url.pathname).toBe("/api/admin/users/export.csv");
    expect(Object.fromEntries(url.searchParams)).toEqual({ search: "pat", role: "STUDENT", status: "active", lastActive: "30d", sort: "name", dir: "asc" });
    expect(await screen.findByText("Exported the current list.")).toBeInTheDocument();
  });

  it("shows the server's message when the export is refused", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({ error: "Too many users to export at once." }) })));
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(await screen.findByText("Too many users to export at once.")).toBeInTheDocument();
  });
});

describe("AdminPage empty state", () => {
  afterEach(() => { emptyResult = false; });

  it("offers Clear filters when filters hide everyone, and clears search, filters and the URL", async () => {
    emptyResult = true;
    window.history.replaceState({}, "", "/admin?q=zzz&role=STUDENT&status=inactive&sort=name&dir=asc");
    renderPage();
    const user = userEvent.setup();
    expect(screen.getByText("No users match these filters")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(lastParams).toMatchObject({ search: "", roleFilter: "", status: "", lastActive: "", sort: "name" });
    expect(screen.getByRole("searchbox", { name: /Search users/ })).toHaveValue("");
    await waitFor(() => expect(window.location.search).toBe("?sort=name&dir=asc"));
  });

  it("with no filters set, does not show Clear filters", () => {
    emptyResult = true;
    renderPage();
    expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
    expect(screen.getByText("No users yet.")).toBeInTheDocument();
  });
});

describe("AdminPage busy states and calm errors", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("role change keeps the dialog open with 'Changing…' until the server answers, then confirms", async () => {
    let release!: () => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((r) => { release = () => r({ ok: true, json: async () => ({ ...users[1], systemRole: "INSTRUCTOR" }) }); })));
    renderPage();
    const user = userEvent.setup();
    await user.selectOptions(screen.getAllByTitle("Change role").at(-1)!, "INSTRUCTOR");
    await user.click(screen.getByRole("button", { name: "Change role" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Changing/ })).toBeDisabled();
    expect(screen.getAllByTitle("Change role").at(-1)).toBeDisabled(); // the row is locked meanwhile
    expect(screen.queryByText(/is now/)).not.toBeInTheDocument();
    await act(async () => { release(); });
    expect(await screen.findByText("Pat Lee is now Instructor.")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("deactivate disables the row and says 'Deactivating…' while it runs", async () => {
    let release!: () => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((r) => { release = () => r({ ok: true, json: async () => ({ ...users[1], active: false }) }); })));
    renderPage();
    const user = userEvent.setup();
    await menuAction(user, "Deactivate");
    const row = screen.getByText("Pat Lee").closest("tr")!;
    expect(within(row).getByText("Deactivating…")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "More actions for Pat Lee" })).toBeDisabled();
    await act(async () => { release(); });
    expect(await screen.findByText("Pat Lee deactivated.")).toBeInTheDocument();
  });

  it("a network failure gives the shared calm sentence, not 'Network error.'", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    renderPage();
    const user = userEvent.setup();
    await menuAction(user, "Deactivate");
    expect(await screen.findByRole("alert")).toHaveTextContent("couldn't reach the server");
    expect(screen.queryByText("Network error.")).not.toBeInTheDocument();
    // the row is usable again
    const row = screen.getByText("Pat Lee").closest("tr")!;
    await waitFor(() => expect(within(row).getByRole("button", { name: "More actions for Pat Lee" })).toBeEnabled());
    await user.click(within(row).getByRole("button", { name: "More actions for Pat Lee" }));
    expect(screen.getByRole("menuitem", { name: "Deactivate" })).toBeInTheDocument();
  });
});

describe("AdminPage compact list: menu, pagination, overview, phone", () => {
  afterEach(() => { vi.unstubAllGlobals(); window.localStorage.clear(); });

  it("menu order is Deactivate, then a separator, then Delete user last; Esc closes it and returns focus", async () => {
    renderPage();
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: "More actions for Pat Lee" });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const menu = screen.getByRole("menu");
    expect(within(menu).getAllByRole("menuitem").map((m) => m.textContent)).toEqual(["Deactivate", "Delete user…"]);
    expect(within(menu).getByRole("separator")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: "Deactivate" })).toHaveFocus(); // focus moves in on open
    await user.keyboard("{ArrowDown}");
    expect(within(menu).getByRole("menuitem", { name: "Delete user…" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("an inactive user is offered Activate in the menu", async () => {
    const original = users[1]!.active;
    users[1]!.active = false;
    try {
      renderPage();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "More actions for Pat Lee" }));
      expect(screen.getByRole("menuitem", { name: "Activate" })).toBeInTheDocument();
    } finally { users[1]!.active = original; }
  });

  it("Deactivate from the menu still applies at once (Undo, no dialog)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ ...users[1], active: false }) })));
    renderPage();
    const user = userEvent.setup();
    await menuAction(user, "Deactivate");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Undo" })).toBeInTheDocument();
  });

  // ADM-12: 5 rows per page by default and the 'x-y of n users' footer
  it("starts at 5 rows per page, asks the server for 5, and shows 'x-y of n users'", () => {
    totalOverride = 17;
    renderPage();
    expect(lastParams).toMatchObject({ pageSize: 5, page: 1 });
    expect(screen.getByRole("combobox", { name: "Rows per page" })).toHaveValue("5");
    expect(screen.getByText("1-5 of 17 users")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Prev" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });

  it("changing the page size goes back to page 1 and is remembered for this admin", async () => {
    totalOverride = 40;
    window.history.replaceState({}, "", "/admin?page=3");
    renderPage();
    const user = userEvent.setup();
    expect(lastParams).toMatchObject({ page: 3 });
    await user.selectOptions(screen.getByRole("combobox", { name: "Rows per page" }), "25");
    expect(lastParams).toMatchObject({ pageSize: 25, page: 1 });
    expect(window.localStorage.getItem("ft_admin_users_page_size:1")).toBe("25");
  });

  it("uses the remembered page size on the next visit", () => {
    window.localStorage.setItem("ft_admin_users_page_size:1", "10");
    renderPage();
    expect(lastParams).toMatchObject({ pageSize: 10 });
    expect(screen.getByRole("combobox", { name: "Rows per page" })).toHaveValue("10");
  });

  it("a filter or search change goes back to page 1", async () => {
    totalOverride = 40;
    window.history.replaceState({}, "", "/admin?page=3");
    renderPage();
    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole("combobox", { name: "Filter by role" }), "STUDENT");
    expect(lastParams).toMatchObject({ roleFilter: "STUDENT", page: 1 });
  });

  it("works when localStorage is unavailable", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    renderPage();
    const user = userEvent.setup();
    expect(lastParams).toMatchObject({ pageSize: 5 });
    await user.selectOptions(screen.getByRole("combobox", { name: "Rows per page" }), "10");
    expect(lastParams).toMatchObject({ pageSize: 10 });
    vi.restoreAllMocks();
  });

  // ADM-05: the overview shows first, above the user list
  it("shows the overview counts above the user list, unchanged", () => {
    overviewData = { users: { total: 9, admins: 1, instructors: 3, students: 5, active: 8, inactive: 1 } };
    renderPage();
    for (const [label, n] of [["Admins", "1"], ["Instructors", "3"], ["Students", "5"], ["Active", "8"], ["Inactive", "1"]] as const) {
      expect(screen.getByText(label, { selector: "dt" }).nextElementSibling).toHaveTextContent(n);
    }
    const overview = screen.getByRole("heading", { name: "Accounts overview" });
    const list = screen.getByRole("heading", { name: "User Management" });
    expect(overview.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  describe("phone", () => {
    function stubPhone() {
      vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("max-width"), media: q, addEventListener() {}, removeEventListener() {} }));
    }

    it("tapping the row expands the hidden columns (aria-expanded) and opens no side panel", async () => {
      stubPhone();
      renderPage();
      const user = userEvent.setup();
      const name = screen.getByRole("button", { name: "Pat Lee" });
      expect(name).toHaveAttribute("aria-expanded", "false");
      await user.click(name);
      expect(name).toHaveAttribute("aria-expanded", "true");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByText("Joined", { selector: "dt" })).toBeInTheDocument();
      expect(screen.getByText("Aug 2, 2026")).toBeInTheDocument(); // full date as text on touch
      await user.click(name);
      expect(name).toHaveAttribute("aria-expanded", "false");
    });

    it("the checkbox and the ... button do not expand the row", async () => {
      stubPhone();
      renderPage();
      const user = userEvent.setup();
      await user.click(screen.getByRole("checkbox", { name: "Select Pat Lee" }));
      await user.click(screen.getByRole("button", { name: "More actions for Pat Lee" }));
      expect(screen.getByRole("button", { name: "Pat Lee" })).toHaveAttribute("aria-expanded", "false");
    });

    // UX-10
    it("Filters shows and hides the filters", async () => {
      stubPhone();
      renderPage();
      const user = userEvent.setup();
      const toggle = screen.getByRole("button", { name: "Filters" });
      const panel = document.getElementById("admin-user-filters")!;
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      expect(toggle).toHaveAttribute("aria-controls", "admin-user-filters");
      expect(panel).toHaveClass("hidden");
      expect(panel).toContainElement(screen.getByRole("combobox", { name: "Filter by role" }));

      await user.click(toggle);
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(toggle).toHaveTextContent("Hide filters");
      expect(panel).not.toHaveClass("hidden");

      await user.click(toggle);
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      expect(toggle).toHaveTextContent("Filters");
      expect(toggle).not.toHaveTextContent("Hide filters");
      expect(panel).toHaveClass("hidden");
    });

    it("'Open account details' is the one way to the side panel on a phone", async () => {
      stubPhone();
      renderPage();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Pat Lee" }));
      await user.click(screen.getByRole("button", { name: "Open account details" }));
      expect(screen.getByRole("dialog", { name: "Pat Lee - account details" })).toBeInTheDocument();
    });
  });
});
