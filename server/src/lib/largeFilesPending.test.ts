import { describe, it, expect } from "vitest";
import { largeFilesPendingExtras, largeFilesStillPending, LARGE_FILES_STALL_LIMIT_MS } from "./largeFilesPending.js";

// Pure, no database. The stall clock decides how long the hourly run keeps re-analysing a group for unread large files.
const T0 = new Date("2026-12-01T00:00:00Z");
const hours = (h: number) => new Date(T0.getTime() + h * 3600_000);

describe("large files pending: stall counter", () => {
  it("nothing pending stores nothing and never forces a run", () => {
    expect(largeFilesPendingExtras({ githubLargeFilesPending: 5, githubPendingStalledSince: T0.toISOString() }, 0, T0)).toEqual({});
    expect(largeFilesStillPending({}, T0)).toBe(false);
    expect(largeFilesStillPending(null, T0)).toBe(false);
  });

  it("first run with pending files: no stall clock, and the group runs again", () => {
    const stored = largeFilesPendingExtras({}, 40, T0);
    expect(stored).toEqual({ githubLargeFilesPending: 40 });
    expect(largeFilesStillPending(stored, hours(1))).toBe(true);
  });

  it("count goes down: the stall clock is cleared (progress resets it)", () => {
    const stalled = { githubLargeFilesPending: 40, githubPendingStalledSince: T0.toISOString() };
    const next = largeFilesPendingExtras(stalled, 10, hours(30));
    expect(next).toEqual({ githubLargeFilesPending: 10 });
    expect(largeFilesStillPending(next, hours(31))).toBe(true);
  });

  it("count stays flat: the clock starts once and is kept; after 24 h the extra runs stop", () => {
    const r1 = largeFilesPendingExtras({}, 3, T0);                // first: no clock
    const r2 = largeFilesPendingExtras(r1, 3, hours(1));           // no progress: clock starts now
    expect(r2.githubPendingStalledSince).toBe(hours(1).toISOString());
    const r3 = largeFilesPendingExtras(r2, 3, hours(20));          // still flat: same clock
    expect(r3.githubPendingStalledSince).toBe(hours(1).toISOString());
    expect(largeFilesStillPending(r3, hours(20))).toBe(true);
    expect(largeFilesStillPending(r3, new Date(hours(1).getTime() + LARGE_FILES_STALL_LIMIT_MS - 1))).toBe(true);
    expect(largeFilesStillPending(r3, new Date(hours(1).getTime() + LARGE_FILES_STALL_LIMIT_MS))).toBe(false);
    expect(largeFilesStillPending(r3, hours(26))).toBe(false);
  });

  it("the limit is 24 hours", () => {
    expect(LARGE_FILES_STALL_LIMIT_MS).toBe(24 * 60 * 60 * 1000);
  });
});
