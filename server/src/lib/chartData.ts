import { analysisDayOf } from "@shared/analysisDay.js";
import { SCORING_RULES_VERSION, isRulesOutdated } from "@shared/scoringRules.js";
import { CHART_HISTORY_MAX_POINTS, type ChartDataDto, type DayActivity, type MemberDayActivity, type ShareHistoryPoint } from "@shared/chartData.js";
import type { AnyScoredMember, TeamReport } from "@shared/types.js";
import { resolveUserId, withCurrentNames, type CurrentPerson } from "./currentNames.js";

// Builds the chart payload from STORED analyses only. Nothing is recomputed: each point is the share the
// report of that run already showed, so the last point equals the report's own numbers. Display only.

const pct = (share: number): number => Math.round(share * 1000) / 10;

export interface StoredRun { generatedAt: Date; content: string | null }

interface StoredShape {
  report?: TeamReport<AnyScoredMember>;
  scoringRulesVersion?: number;
  activityByDay?: Record<string, { github?: unknown; docs?: unknown }>;
}

function parse(content: string | null): StoredShape | null {
  if (!content) return null;
  try { return JSON.parse(content) as StoredShape; } catch { return null; }
}

/** Copies only well-formed {d, n} entries, so nothing else in a stored object can pass through. */
function cleanDays(value: unknown): DayActivity[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = value.filter((x): x is DayActivity => !!x && typeof x.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.d) && Number.isFinite(x.n))
    .map((x) => ({ d: x.d, n: x.n }));
  return out.length ? out : undefined;
}

/** The Monday (YYYY-MM-DD) of the week a Manila day belongs to. */
export function weekStartOf(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  const back = (t.getUTCDay() + 6) % 7; // Monday = 0
  t.setUTCDate(t.getUTCDate() - back);
  return t.toISOString().slice(0, 10);
}

/** Keep the last run of each bucket, oldest first, newest `max`. Input is oldest first. */
function lastPerBucket(points: Array<ShareHistoryPoint & { bucket: string }>, max: number): ShareHistoryPoint[] {
  const byBucket = new Map<string, ShareHistoryPoint & { bucket: string }>();
  for (const p of points) byBucket.set(p.bucket, p); // later runs replace earlier ones
  return [...byBucket.values()].slice(-max).map(({ at, day, shares }) => ({ at, day, shares }));
}

/**
 * `runs`: stored analyses, in any order. Runs scored with older rules are skipped (not comparable).
 * `people`: current group members, for current names and member ids.
 */
export function buildChartData(
  runs: StoredRun[],
  sourceType: ChartDataDto["sourceType"],
  people: ReadonlyMap<number, CurrentPerson>,
): ChartDataDto {
  const ordered = [...runs].sort((a, b) => a.generatedAt.getTime() - b.generatedAt.getTime());
  const latest = ordered.length ? ordered[ordered.length - 1] : null;
  const latestStored = latest ? parse(latest.content) : null;

  const dayPoints: Array<ShareHistoryPoint & { bucket: string }> = [];
  const weekPoints: Array<ShareHistoryPoint & { bucket: string }> = [];
  for (const run of ordered) {
    const stored = parse(run.content);
    if (!stored?.report || (stored.scoringRulesVersion ?? 1) !== SCORING_RULES_VERSION) continue;
    const day = analysisDayOf(run.generatedAt);
    if (!day) continue;
    const shares: Record<string, number> = {};
    for (const m of stored.report.members) {
      const id = resolveUserId(m as { userId?: number; githubUsername?: string }, people);
      if (id === null) continue;
      shares[String(id)] = pct(m.contributionShare);
    }
    const at = run.generatedAt.toISOString();
    dayPoints.push({ at, day, shares, bucket: day });
    const week = weekStartOf(day);
    weekPoints.push({ at, day: week, shares, bucket: week });
  }

  const members: ChartDataDto["members"] = [];
  if (latestStored?.report) {
    for (const m of withCurrentNames(latestStored.report, people).members) {
      const id = resolveUserId(m as { userId?: number; githubUsername?: string }, people);
      if (id !== null) members.push({ userId: id, name: m.studentName });
    }
  }

  // Activity by day from the latest analysis, only for current members.
  const activity: Record<string, MemberDayActivity> = {};
  if (latestStored?.activityByDay) {
    for (const m of members) {
      const raw = latestStored.activityByDay[String(m.userId)];
      if (!raw) continue;
      const github = cleanDays(raw.github);
      const docs = cleanDays(raw.docs);
      if (github || docs) activity[String(m.userId)] = { ...(github ? { github } : {}), ...(docs ? { docs } : {}) };
    }
  }

  return {
    sourceType,
    analyzedAt: latest ? latest.generatedAt.toISOString() : null,
    rulesOutdated: isRulesOutdated(latestStored),
    equalSharePct: members.length > 0 ? Math.round(1000 / members.length) / 10 : 0,
    members,
    history: lastPerBucket(dayPoints, CHART_HISTORY_MAX_POINTS),
    weekHistory: lastPerBucket(weekPoints, CHART_HISTORY_MAX_POINTS),
    activity,
  };
}
