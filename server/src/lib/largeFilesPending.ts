// Rules v6: large newly added files (and pages of commits with 300+ files) that one analysis run could not read
// within its GitHub budget stay "pending". The report stores how many, so the hourly run analyses the group again
// and reads the next batch. If the count stops going down for 24 hours (for example a file GitHub keeps refusing),
// the extra runs stop; the group is then analysed again only for the usual reasons.
// Stored as top-level JSON keys of Report.content (no migration), outside `report`, so no member payload carries them.

export const LARGE_FILES_STALL_LIMIT_MS = 24 * 60 * 60 * 1000;

export interface LargeFilesPendingStored {
  githubLargeFilesPending?: number;
  githubPendingStalledSince?: string;
}

/** The keys to store on the new report. Nothing when no file is pending. */
export function largeFilesPendingExtras(previous: LargeFilesPendingStored, pendingNow: number, now: Date): LargeFilesPendingStored {
  if (!(pendingNow > 0)) return {};
  const before = previous.githubLargeFilesPending ?? 0;
  // No progress since the previous report: keep (or start) the stall clock. Progress, or a first pending run, resets it.
  const stalledSince = before > 0 && pendingNow >= before ? (previous.githubPendingStalledSince ?? now.toISOString()) : null;
  return { githubLargeFilesPending: pendingNow, ...(stalledSince ? { githubPendingStalledSince: stalledSince } : {}) };
}

/** True when the latest report still has pending large files and has not been stuck for 24 hours. */
export function largeFilesStillPending(stored: LargeFilesPendingStored | null, now: Date): boolean {
  if (!stored || !((stored.githubLargeFilesPending ?? 0) > 0)) return false;
  if (!stored.githubPendingStalledSince) return true;
  const since = Date.parse(stored.githubPendingStalledSince);
  if (Number.isNaN(since)) return false;
  return now.getTime() - since < LARGE_FILES_STALL_LIMIT_MS;
}
