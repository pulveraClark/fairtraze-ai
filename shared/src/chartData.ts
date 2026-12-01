// Shape of GET /api/groups/:id/chart-data (the "View charts" panel of the group leader and the owning
// instructor). Display only: types, no maths. Nothing here is read by scoring.
//
// It is a WHITELIST: names and percentages the leader can already see in the team view. There is no field
// for Gini, bands, a team index, a team-health label, flags, thresholds or AI text, so none can leak.

export interface ChartMember {
  userId: number;
  /** Current display name. */
  name: string;
}

/** One analysis run (the last of its day or week). `shares` is percent (0-100, one decimal) by userId. */
export interface ShareHistoryPoint {
  /** ISO time of the run. */
  at: string;
  /** Asia/Manila day (YYYY-MM-DD) of the run; for the weekly series, the Monday that starts its week. */
  day: string;
  shares: Record<string, number>;
}

/** Activity on one Asia/Manila day: commits (GitHub) or editing sessions (Docs). */
export interface DayActivity { d: string; n: number }

export interface MemberDayActivity { github?: DayActivity[]; docs?: DayActivity[] }

export interface ChartDataDto {
  sourceType: "GITHUB" | "EDITOR" | "COMBINED";
  /** ISO time of the latest analysis, or null when the group has none. */
  analyzedAt: string | null;
  /** The latest analysis was scored with older rules than the current ones. */
  rulesOutdated: boolean;
  /** 100 / members, one decimal. */
  equalSharePct: number;
  /** Members of the latest analysis. */
  members: ChartMember[];
  /** Oldest first, newest 60 days, current scoring rules only. */
  history: ShareHistoryPoint[];
  /** Same, one point per week (newest 60 weeks). */
  weekHistory: ShareHistoryPoint[];
  /** Per member (by userId) activity by day, from the latest analysis. Empty for analyses made before it was stored. */
  activity: Record<string, MemberDayActivity>;
}

/** Most points a series holds. */
export const CHART_HISTORY_MAX_POINTS = 60;
