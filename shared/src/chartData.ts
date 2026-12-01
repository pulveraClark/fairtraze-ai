// Shape of GET /api/groups/:id/chart-data (the "View charts" panel of the group leader and the owning
// instructor). Display only: types, no maths. Nothing here is read by scoring.
//
// It is a WHITELIST: names and percentages the leader can already see in the team view. There is no field
// for Gini, bands, a team index, a team-health label, flags, thresholds or AI text, so none can leak.

export interface ChartMember {
  userId: number;
  /** Current display name. */
  name: string;
  /** Colour slot 0, 1, 2... in the order members joined the group (the date itself is never sent). */
  colorIndex: number;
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
  /** True only when at least one older run was left out of `history` for its scoring rules. Absent otherwise. A plain yes/no. */
  olderRulesHidden?: boolean;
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

/** One analysis run on the member's own line. `sharePct` is percent (0-100, one decimal). */
export interface OwnSharePoint {
  at: string;
  day: string;
  sharePct: number;
}

/**
 * Shape of GET /api/groups/:id/chart-data/me ("My charts" of a plain member). A WHITELIST of the requesting
 * member's OWN numbers: no names, no teammates, no Gini, bands, team index, health label, flags or AI text.
 * Built field by field on the server; never a copy of a stored report.
 */
export interface MemberChartDataDto {
  sourceType: "GITHUB" | "EDITOR" | "COMBINED";
  analyzedAt: string | null;
  rulesOutdated: boolean;
  /** Same yes/no as on ChartDataDto. Absent when nothing was left out. */
  olderRulesHidden?: boolean;
  /** 100 / members, one decimal. */
  equalSharePct: number;
  /** Own share per run, oldest first, newest 60 days, current scoring rules only. */
  history: OwnSharePoint[];
  /** Same, one point per week (newest 60 weeks). */
  weekHistory: OwnSharePoint[];
  /** Own GitHub vs Documents split (COMBINED only, percent, one decimal); null when not available. */
  split: { githubPct: number; docsPct: number; combinedPct: number; weightGithubPct: number; weightDocsPct: number } | null;
  /** Own commit-type counts from the newest 100 sampled commits; null when the stored report has none. */
  commitMix: { structural: number; functional: number; cosmetic: number; trivial: number } | null;
}

/**
 * Shape of GET /api/groups/:id/chart-data/quality ("Quality signals", owning instructor ONLY). A WHITELIST:
 * signals about the KIND of work, never scores. No shares, flags, Gini, bands, team health or AI text.
 */
export interface QualityMemberSignals {
  userId: number;
  name: string;
  /** Percent (one decimal) of the member's counted lines that are in test files; null = no data. */
  testLineSharePct: number | null;
  /** Newest-100-commit type counts; null when the stored report has none. */
  impactMix: { structural: number; functional: number; cosmetic: number; trivial: number } | null;
  kind: "substantial" | "small" | "mixed" | "not-enough";
  /** Tasks the team marked high-priority and assigned to this member: how many are done, of how many. Planning data. */
  highTasks: { done: number; total: number };
}

export interface QualityDataDto {
  sourceType: "GITHUB" | "EDITOR" | "COMBINED";
  analyzedAt: string | null;
  /** True when no member has any counted test line (the card shows one line instead of a column). */
  noTestFiles: boolean;
  /** False when the team has marked no task high-priority (the card shows "Not set up"). */
  highTasksSetUp: boolean;
  /** Sections of the group's document that have real text; null when there is no document or no section yet (GITHUB-only groups too). */
  docs: { total: number; withText: number; missing: string[] } | null;
  /** Empty for EDITOR-only groups. */
  members: QualityMemberSignals[];
}

/** Most points a series holds. */
export const CHART_HISTORY_MAX_POINTS = 60;
