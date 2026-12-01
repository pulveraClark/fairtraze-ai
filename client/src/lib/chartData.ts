// Pure helpers that turn data the pages already have into chart rows. Display only; nothing here scores,
// flags or stores anything.
import type { ChartDataDto, MemberDayActivity } from "@shared/chartData";
import { analysisDayOf } from "@shared/analysisDay";
import { TASK_STATUS } from "./chartColors";
import { TASK_STATUSES, TASK_STATUS_LABELS, type TaskStatus } from "@shared/taskTypes";

export interface StatusCount { status: TaskStatus; label: string; count: number }

/** Group totals per status, in board order (To do, In progress, In review, Done), zero counts kept. */
export function countTasksByStatus(tasks: ReadonlyArray<{ status: TaskStatus }>): StatusCount[] {
  return TASK_STATUSES.map((status) => ({
    status,
    label: TASK_STATUS_LABELS[status],
    count: tasks.filter((t) => t.status === status).length,
  }));
}

/** Same colour per status in every task chart. Always shown with its text label. */
export const TASK_STATUS_COLOR: Record<TaskStatus, string> = {
  TODO: TASK_STATUS.TODO.fill,
  IN_PROGRESS: TASK_STATUS.IN_PROGRESS.fill,
  IN_REVIEW: TASK_STATUS.IN_REVIEW.fill,
  DONE: TASK_STATUS.DONE.fill,
};

// ── Activity calendar (charts 5 and 8) ───────────────────────────────────────────────────────────────
const DAY_MS = 86_400_000;
const utc = (day: string): number => {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const dayString = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Activity (commits + editing sessions) per Manila day for one member, or the whole group when `userId` is null. */
export function dayTotals(activity: ChartDataDto["activity"], userId: number | null): Map<string, number> {
  const out = new Map<string, number>();
  const add = (a: MemberDayActivity | undefined) => {
    for (const list of [a?.github, a?.docs]) for (const x of list ?? []) out.set(x.d, (out.get(x.d) ?? 0) + x.n);
  };
  if (userId === null) for (const a of Object.values(activity)) add(a);
  else add(activity[String(userId)]);
  return out;
}

export interface CalendarCell {
  day: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  /** False for a day before the first drawn day or after today: drawn as a faint empty cell, never counted. */
  inRange: boolean;
}
/** Weeks (Monday first) as columns of exactly 7 cells. */
export interface CalendarWeek { cells: CalendarCell[] }

export const CALENDAR_MAX_WEEKS = 26;
export const CALENDAR_MIN_WEEKS = 8;

/**
 * Monday-first calendar. It starts on the earliest recorded activity day (never more than 26 weeks back, never fewer
 * than 8 weeks shown) and ends with the week that contains `today` (an Asia/Manila day). Every week has all 7 cells:
 * days before the start or after today are `inRange: false` so every row has the same length. Level 1-4 is the count
 * relative to the busiest drawn day. Returns [] when there is no activity.
 */
export function calendarWeeks(totals: ReadonlyMap<string, number>, today: string = analysisDayOf(new Date()) ?? dayString(Date.now())): CalendarWeek[] {
  const days = [...totals.keys()].sort();
  if (days.length === 0) return [];
  const mondayOf = (ms: number) => ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY_MS;
  const end = utc(today);
  const endMonday = mondayOf(end);
  const earliest = Math.min(utc(days[0]), end);
  const rangeStart = Math.max(Math.min(earliest, endMonday - (CALENDAR_MIN_WEEKS - 1) * 7 * DAY_MS), endMonday - (CALENDAR_MAX_WEEKS - 1) * 7 * DAY_MS);
  const drawn = [...totals].filter(([d]) => utc(d) >= rangeStart && utc(d) <= end).map(([, n]) => n);
  const max = Math.max(1, ...drawn);
  const weeks: CalendarWeek[] = [];
  for (let weekStart = mondayOf(rangeStart); weekStart <= endMonday; weekStart += 7 * DAY_MS) {
    const cells: CalendarCell[] = [];
    for (let i = 0; i < 7; i++) {
      const ms = weekStart + i * DAY_MS;
      const day = dayString(ms);
      const inRange = ms >= rangeStart && ms <= end;
      const count = inRange ? totals.get(day) ?? 0 : 0;
      cells.push({ day, count, inRange, level: count === 0 ? 0 : (Math.min(4, Math.max(1, Math.ceil((count / max) * 4))) as 1 | 2 | 3 | 4) });
    }
    weeks.push({ cells });
  }
  return weeks;
}

// ── Share over time (charts 1 and 7) ─────────────────────────────────────────────────────────────────
export interface StackBand { userId: number; name: string; points: Array<{ lower: number; upper: number }>; latest: number | null }

/** Stacks each member's share (percent) run by run, in member order. A member missing from a run counts 0. */
export function stackBands(data: Pick<ChartDataDto, "members">, points: ReadonlyArray<{ shares: Record<string, number> }>): StackBand[] {
  const running = points.map(() => 0);
  return data.members.map((m) => {
    const band: StackBand = { userId: m.userId, name: m.name, points: [], latest: null };
    points.forEach((p, i) => {
      const v = p.shares[String(m.userId)] ?? 0;
      band.points.push({ lower: running[i], upper: running[i] + v });
      running[i] += v;
    });
    const last = points.length ? points[points.length - 1].shares[String(m.userId)] : undefined;
    band.latest = last ?? null;
    return band;
  });
}

// ── Tasks per member (chart 6) ───────────────────────────────────────────────────────────────────────
export interface MemberTaskRow { label: string; values: Record<TaskStatus, number> }

/** Tasks per assignee and status (planning data, never a score). Unassigned tasks get their own row when there are any. */
export function countTasksByMember(
  tasks: ReadonlyArray<{ status: TaskStatus; assignedToUserId: number | null }>,
  members: ReadonlyArray<{ userId: number; name: string }>,
): MemberTaskRow[] {
  const blank = (): Record<TaskStatus, number> => ({ TODO: 0, IN_PROGRESS: 0, IN_REVIEW: 0, DONE: 0 });
  const rows = members.map((m) => ({ id: m.userId as number | null, label: m.name, values: blank() }));
  const unassigned = { id: null as number | null, label: "Unassigned", values: blank() };
  for (const t of tasks) {
    const row = rows.find((r) => r.id === t.assignedToUserId) ?? unassigned;
    row.values[t.status] += 1;
  }
  const withUnassigned = Object.values(unassigned.values).some((n) => n > 0) ? [...rows, unassigned] : rows;
  return withUnassigned.map(({ label, values }) => ({ label, values }));
}

// ── Commit type mix (chart 2) ────────────────────────────────────────────────────────────────────────
export const COMMIT_CLASSES = ["structural", "functional", "cosmetic", "trivial"] as const;
export type CommitClass = (typeof COMMIT_CLASSES)[number];
export interface CommitMixRow { label: string; values: Record<CommitClass, number> }

type MixShape = Record<CommitClass, number>;
interface MixMember { studentName: string; commitImpactBreakdown?: MixShape; github?: { commitImpactBreakdown?: MixShape } | null }

/** Each member's stored commit classes (GitHub and Combined reports; Docs-only members have none and are left out). */
export function commitMixRows(members: ReadonlyArray<MixMember>): CommitMixRow[] {
  const rows: CommitMixRow[] = [];
  for (const m of members) {
    const mix = m.commitImpactBreakdown ?? m.github?.commitImpactBreakdown;
    if (!mix) continue;
    rows.push({ label: m.studentName, values: { structural: mix.structural, functional: mix.functional, cosmetic: mix.cosmetic, trivial: mix.trivial } });
  }
  return rows;
}
