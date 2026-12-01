import type { RawDocumentMemberStats, RawMemberStats } from "@shared/types.js";
import { countByDay, type DayCount } from "./dayCounts.js";

// Per-member activity by Asia/Manila day, stored in Report.content.activityByDay so the "View charts"
// activity calendar can be drawn later without another GitHub read. Display only: it is written next to
// (never inside) `report`, and nothing in scoring, flags, results-change, the narrative or the Report ID
// reads it. Counts and day strings only.

export interface MemberActivityByDay {
  /** GitHub commits per day (the dates the analysis already read). */
  github?: DayCount[];
  /** Docs editing sessions per day (sessions that typed characters, as the scoring counts them). */
  docs?: DayCount[];
}

/** Keyed by User.id (as a string). Members with no dated activity are left out. */
export type ActivityByDay = Record<string, MemberActivityByDay>;

export function buildActivityByDay(input: {
  roster: ReadonlyArray<{ userId: number; githubUsername: string }>;
  githubRaw?: ReadonlyArray<Pick<RawMemberStats, "githubUsername" | "commitDates">>;
  documentRaw?: ReadonlyArray<Pick<RawDocumentMemberStats, "userId" | "sessionDates">>;
}): ActivityByDay {
  const out: ActivityByDay = {};
  const userByLogin = new Map(
    input.roster.filter((r) => r.githubUsername).map((r) => [r.githubUsername.toLowerCase(), r.userId]),
  );
  for (const g of input.githubRaw ?? []) {
    const userId = userByLogin.get(g.githubUsername.toLowerCase());
    if (userId === undefined) continue;
    const days = countByDay(g.commitDates);
    if (days.length > 0) (out[String(userId)] ??= {}).github = days;
  }
  for (const d of input.documentRaw ?? []) {
    const days = countByDay(d.sessionDates);
    if (days.length > 0) (out[String(d.userId)] ??= {}).docs = days;
  }
  return out;
}
