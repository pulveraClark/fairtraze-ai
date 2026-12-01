import { useQuery } from "@tanstack/react-query";
import { ChartPanel, type ChartCardDef, type ChartNav } from "./ChartPanel";
import { ChartCard } from "./ChartCard";
import { Donut } from "./Donut";
import { ACCOUNT_STATUS, MEMBER_TONES, ROLE_TONE } from "../../lib/chartColors";
import { StackedBars } from "./StackedBars";

// Admin charts: counts only. No names, no class, group, report or document content (the server answers
// with numbers; the admin has no access to that content anyway). Loaded only when the panel opens.

export interface AdminOverviewUsers {
  total: number; admins: number; instructors: number; students: number; active: number; inactive: number;
}
interface StatusCounts { active: number; pending: number; rejected: number; deactivated: number }
export interface AdminChartsData {
  byRole: { students: StatusCounts; instructors: StatusCounts; admins: StatusCounts };
  studentsByDepartment: Array<{ id: number; name: string; code: string; students: number }>;
}

const STATUS_SERIES = [
  { key: "active", label: "Active", color: ACCOUNT_STATUS.active.fill, text: ACCOUNT_STATUS.active.text },
  { key: "pending", label: "Pending approval", color: ACCOUNT_STATUS.pending.fill, text: ACCOUNT_STATUS.pending.text },
  { key: "rejected", label: "Rejected", color: ACCOUNT_STATUS.rejected.fill, text: ACCOUNT_STATUS.rejected.text },
  { key: "deactivated", label: "Deactivated", color: ACCOUNT_STATUS.deactivated.fill, text: ACCOUNT_STATUS.deactivated.text },
];

export function departmentLabel(d: { name: string; code: string }): string {
  return d.code && d.code !== d.name ? `${d.name} (${d.code})` : d.name;
}

interface Props extends ChartNav {
  open: boolean;
  onClose: () => void;
  restoreFocusTo?: HTMLElement | null;
  token: string | null;
  users: AdminOverviewUsers | null;
}

export default function AdminChartsPanel({ open, onClose, restoreFocusTo, token, users, chartId, onEnlarge, onBack }: Props) {
  const q = useQuery({
    queryKey: ["admin-overview-charts"],
    queryFn: async () => {
      const res = await fetch("/api/admin/overview/charts", { headers: { Authorization: `Bearer ${token}` } });
      const json = (await res.json()) as AdminChartsData & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not load the charts.");
      return json;
    },
    enabled: open && !!token,
    retry: false,
  });
  const data = q.data;

  // Chart 10: the three roles.
  const roleTotal = users ? users.admins + users.instructors + users.students : 0;
  const roleSlices = users
    ? [
        { label: "Students", value: users.students, color: ROLE_TONE.students.fill },
        { label: "Instructors", value: users.instructors, color: ROLE_TONE.instructors.fill },
        { label: "Admins", value: users.admins, color: ROLE_TONE.admins.fill },
      ]
    : [];

  // Chart 11: status per role.
  const roleRows = data
    ? [
        { label: "Students", values: { ...data.byRole.students } },
        { label: "Instructors", values: { ...data.byRole.instructors } },
        { label: "Admins", values: { ...data.byRole.admins } },
      ]
    : [];

  // Chart 12: students by department.
  const deptSlices = (data?.studentsByDepartment ?? [])
    .filter((d) => d.students > 0)
    .map((d, i) => ({ label: departmentLabel(d), value: d.students, color: MEMBER_TONES[i % MEMBER_TONES.length].fill }));

  const failed = q.isError ? "Could not load these counts. Close and try again." : null;

  const cards: ChartCardDef[] = [
    {
      id: "accounts",
      title: "Accounts overview",
      node: (
        <ChartCard
          title="Accounts overview"
          help="How many accounts each role has right now. It counts accounts only, not activity or quality."
          empty={!users || roleTotal === 0 ? "Fills in after the first account is created." : null}
          sample="donut"
          table={{ caption: "Accounts by role", columns: ["Role", "Accounts"], rows: roleSlices.map((s) => [s.label, s.value]) }}
        >
          <Donut slices={roleSlices} centerLabel={String(roleTotal)} ariaLabel={`Accounts by role: ${roleSlices.map((s) => `${s.label} ${s.value}`).join(", ")}`} />
        </ChartCard>
      ),
    },
    {
      id: "account-status",
      title: "Account status",
      node: (
        <ChartCard
          title="Account status"
          help="For each role: accounts that are active, waiting for approval (instructors), rejected, or deactivated. Counts only."
          loading={q.isLoading}
          empty={failed ?? (!q.isLoading && roleRows.every((r) => STATUS_SERIES.every((s) => r.values[s.key as keyof StatusCounts] === 0)) ? "Fills in after the first account is created." : null)}
          sample={failed ? undefined : "bars"}
          table={{
            caption: "Account status by role",
            columns: ["Role", ...STATUS_SERIES.map((s) => s.label)],
            rows: roleRows.map((r) => [r.label, ...STATUS_SERIES.map((s) => r.values[s.key as keyof StatusCounts])]),
          }}
        >
          <StackedBars rows={roleRows} series={STATUS_SERIES} ariaLabel="Account status by role" />
        </ChartCard>
      ),
    },
    {
      id: "students-by-department",
      title: "Students by department",
      node: (
        <ChartCard
          title="Students by department"
          help="Students enrolled in at least one class of each department. A student in classes of two departments counts once in each. Counts only; no names."
          loading={q.isLoading}
          empty={failed ?? (!q.isLoading && deptSlices.length === 0 ? "Fills in after a student joins a class." : null)}
          sample={failed ? undefined : "donut"}
          table={{ caption: "Students by department", columns: ["Department", "Students"], rows: deptSlices.map((s) => [s.label, s.value]) }}
        >
          <Donut
            slices={deptSlices}
            centerLabel={String(deptSlices.reduce((s, x) => s + x.value, 0))}
            ariaLabel={`Students by department: ${deptSlices.map((s) => `${s.label} ${s.value}`).join(", ")}`}
          />
        </ChartCard>
      ),
    },
  ];

  return (
    <ChartPanel
      open={open}
      onClose={onClose}
      restoreFocusTo={restoreFocusTo}
      title="Account charts"
      meta={{ analyzedAt: null, outdatedNote: null }}
      cards={cards}
      chartId={chartId}
      onEnlarge={onEnlarge}
      onBack={onBack}
    />
  );
}
