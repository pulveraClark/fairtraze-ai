// Test cases: INT-013 (new), RPT-18 (new) (FairTraze test case sheet)
import { describe, it, expect, vi, beforeAll } from "vitest";

// The global setupFile (test/setupEnv.ts) mocks this whole module for every other test
// file, since real GitHub calls must never happen from the test suite. This file is the
// one place that needs the real implementation (driven by a stub Octokit, never real
// network I/O) to exercise the cache itself, so undo that mock just here.
vi.unmock("./github.js");

import type { Octokit } from "@octokit/rest";
import { fetchCommitDiffs } from "./github.js";
import { prisma } from "./prisma.js";

interface FakeFile {
  filename: string;
  status?: string;
  additions?: number;
  deletions?: number;
  patch?: string;
}

// Builds a stub Octokit whose `request` resolves canned per-SHA file data and records
// every call, so tests can assert exactly which SHAs actually hit "GitHub".
function stubOctokit(filesBySha: Record<string, FakeFile[]>) {
  const calls: string[] = [];
  const request = vi.fn(async (_route: string, params: { ref: string }) => {
    calls.push(params.ref);
    return { data: { files: filesBySha[params.ref] ?? [] } };
  });
  return { octokit: { request } as unknown as Octokit, calls };
}

const FILES_A: Record<string, FakeFile[]> = {
  sha1: [{ filename: "src/foo.ts", status: "modified", additions: 2, deletions: 0, patch: "@@ -0,0 +1,2 @@\n+const a = 1;\n+const b = 2;" }],
  sha2: [{ filename: "src/bar.ts", status: "added", additions: 1, deletions: 0, patch: "@@ -0,0 +1 @@\n+const c = 3;" }],
  sha3: [{ filename: "README.md", status: "modified", additions: 1, deletions: 0, patch: "@@ -1,0 +1 @@\n+docs line" }],
};

describe("fetchCommitDiffs commit-diff cache", () => {
  it("cache miss: fetches from GitHub and populates CachedCommitDiff", async () => {
    const { octokit, calls } = stubOctokit(FILES_A);

    const result = await fetchCommitDiffs(octokit, "acme", "widgets-miss", ["sha2", "sha1"]);

    expect(calls.sort()).toEqual(["sha1", "sha2"]);
    expect(result.codeLinesAdded).toBeGreaterThan(0);

    const rows = await prisma.cachedCommitDiff.findMany({ where: { repo: "acme/widgets-miss" } });
    expect(rows.map((r) => r.sha).sort()).toEqual(["sha1", "sha2"]);
    expect(JSON.parse(rows.find((r) => r.sha === "sha1")!.files)).toEqual(FILES_A.sha1);
  });

  it("cache hit: a second call for the same repo+SHAs makes zero GitHub requests and returns identical output", async () => {
    const first = stubOctokit(FILES_A);
    const resultFresh = await fetchCommitDiffs(first.octokit, "acme", "widgets-hit", ["sha2", "sha1"]);
    expect(first.calls.length).toBe(2);

    const second = stubOctokit(FILES_A);
    const resultCached = await fetchCommitDiffs(second.octokit, "acme", "widgets-hit", ["sha2", "sha1"]);

    expect(second.calls.length).toBe(0);
    expect(resultCached).toEqual(resultFresh);
  });

  it("mixed hit/miss: only the uncached SHA is fetched, and the result matches a fully-fresh run", async () => {
    const warm = stubOctokit(FILES_A);
    await fetchCommitDiffs(warm.octokit, "acme", "widgets-mixed", ["sha2", "sha1"]);

    const mixed = stubOctokit(FILES_A);
    const resultMixed = await fetchCommitDiffs(mixed.octokit, "acme", "widgets-mixed", ["sha3", "sha2", "sha1"]);
    expect(mixed.calls).toEqual(["sha3"]);

    const fresh = stubOctokit(FILES_A);
    const resultFresh = await fetchCommitDiffs(fresh.octokit, "acme", "widgets-mixed-control", ["sha3", "sha2", "sha1"]);
    expect(fresh.calls.sort()).toEqual(["sha1", "sha2", "sha3"]);

    expect(resultMixed).toEqual(resultFresh);
  });

  it("scopes the cache by repo: the same SHA in a different repo is fetched independently", async () => {
    const repoA = stubOctokit({ deadbeef: FILES_A.sha1 });
    await fetchCommitDiffs(repoA.octokit, "acme", "repo-a", ["deadbeef"]);

    const otherFiles = [{ filename: "totally-different.txt", status: "added", additions: 5, deletions: 0, patch: "@@ -0,0 +1,5 @@\n+x\n+x\n+x\n+x\n+x" }];
    const repoB = stubOctokit({ deadbeef: otherFiles });
    const resultB = await fetchCommitDiffs(repoB.octokit, "acme", "repo-b", ["deadbeef"]);

    expect(repoB.calls).toEqual(["deadbeef"]);
    expect(resultB.codeLinesAdded).toBe(5);
  });

  it("filesChanged counts distinct filenames across the sampled commits (progress display only)", async () => {
    const touchesFooAgain = [{ filename: "src/foo.ts", status: "modified", additions: 1, deletions: 0, patch: "@@ -1 +1 @@\n+const z = 0;" }];
    const { octokit } = stubOctokit({ ...FILES_A, sha4: touchesFooAgain });

    const result = await fetchCommitDiffs(octokit, "acme", "widgets-files", ["sha4", "sha3", "sha2", "sha1"]);

    // foo.ts (sha1, sha4), bar.ts (sha2), README.md (sha3) → 3 distinct
    expect(result.filesChanged).toBe(3);
  });
});

// The cache stores each commit's raw `files` array only, so the reduced-rate figures are recomputed from it every run.
// A cold read and a warm (cached) read must therefore give the same reducedRate, with no stored loss field and no version bump.
describe("reducedRate and the commit-diff cache", () => {
  const big = (n: number, line: string) => Array.from({ length: n }, () => `+${line}`).join("\n");
  // 900 comment lines against 100 code lines in one commit: the comment/import cap takes off a large share.
  const HEAVY: Record<string, FakeFile[]> = {
    h1: [{ filename: "src/a.ts", status: "added", additions: 1000, deletions: 0, patch: `@@ -0,0 +1,1000 @@\n${big(900, "// note about this part")}\n${big(100, "const x = compute(a, b);")}` }],
  };

  it("same commit, cold cache and warm cache: identical reducedRate", async () => {
    const cold = stubOctokit(HEAVY);
    const resultCold = await fetchCommitDiffs(cold.octokit, "acme", "reduced-cache", ["h1"], prisma, ["2026-11-02T01:00:00Z"]);
    expect(cold.calls).toEqual(["h1"]);
    expect(resultCold.reducedRate).toBeDefined();
    expect(resultCold.reducedRate!.reasons).toContain("comment-cap");

    const warm = stubOctokit(HEAVY);
    const resultWarm = await fetchCommitDiffs(warm.octokit, "acme", "reduced-cache", ["h1"], prisma, ["2026-11-02T01:00:00Z"]);
    expect(warm.calls).toEqual([]); // really served from the cache
    expect(resultWarm.reducedRate).toEqual(resultCold.reducedRate);
    expect(resultWarm).toEqual(resultCold);
  });

  it("a small ordinary commit has no reducedRate", async () => {
    const { octokit } = stubOctokit(FILES_A);
    const result = await fetchCommitDiffs(octokit, "acme", "reduced-none", ["sha1"], prisma, ["2026-11-02T01:00:00Z"]);
    expect(result.reducedRate).toBeUndefined();
  });
});

// fetchRepoStats builds its own Octokit, so stub the constructor to drive it without network I/O.
describe("fetchRepoStats onProgress", () => {
  it("reports cumulative contributors/commits/files after each contributor, and never reports scores", async () => {
    vi.resetModules();
    const filesBySha: Record<string, FakeFile[]> = {
      s1: [{ filename: "a.ts", status: "modified", additions: 1, deletions: 0, patch: "@@ -0,0 +1 @@\n+x" }],
      s2: [{ filename: "b.ts", status: "modified", additions: 1, deletions: 0, patch: "@@ -0,0 +1 @@\n+y" }],
    };
    vi.doMock("@octokit/rest", () => ({
      Octokit: class {
        async request(route: string, params: { author?: string; ref?: string }) {
          if (route.includes("stats/contributors")) {
            return {
              status: 200,
              data: [
                { author: { login: "ann" }, total: 1, weeks: [{ w: 0, a: 1, d: 0, c: 1 }] },
                { author: { login: "bob" }, total: 1, weeks: [{ w: 0, a: 1, d: 0, c: 1 }] },
              ],
            };
          }
          if (route.endsWith("/commits")) {
            const sha = params.author === "ann" ? "s1" : "s2";
            return { data: [{ sha, commit: { author: { date: "2026-01-01T00:00:00Z" }, committer: { date: "2026-01-01T00:00:00Z" } } }] };
          }
          return { data: { files: filesBySha[params.ref ?? ""] ?? [] } };
        }
      },
    }));
    const { fetchRepoStats } = await import("./github.js");

    const seen: Array<{ contributors: number; commits: number; files: number }> = [];
    const result = await fetchRepoStats("https://github.com/acme/progress-repo", "token", [], (p) => seen.push(p));

    expect(seen).toEqual([
      { contributors: 1, commits: 1, files: 1, member: { login: "ann", commits: 1, commitDates: ["2026-01-01T00:00:00Z"] } },
      { contributors: 2, commits: 2, files: 2, member: { login: "bob", commits: 1, commitDates: ["2026-01-01T00:00:00Z"] } },
    ]);
    expect(result.contributors).toHaveLength(2);
    vi.doUnmock("@octokit/rest");
  });
});

// Merge commits (2+ parents) repeat the merged branch's work, so they must be excluded from every
// per-member input: sample, diffs, line totals, impact counts, commit dates and the fallback count.
describe("fetchRepoStats merge-commit exclusion", () => {
  type ListItem = { sha: string; parents: Array<{ sha: string }>; date: string };
  const one = [{ sha: "p" }];
  const two = [{ sha: "p1" }, { sha: "p2" }];
  const FILE = (name: string, lines: number, status = "modified"): FakeFile => ({
    filename: name, status, additions: lines, deletions: 0,
    patch: `@@ -0,0 +1,${lines} @@\n${Array.from({ length: lines }, () => "+const x = 1;").join("\n")}`,
  });

  async function run(list: ListItem[], filesBySha: Record<string, FakeFile[]>, opts: { required?: string[]; stats?: boolean } = {}) {
    vi.resetModules();
    const diffCalls: string[] = [];
    vi.doMock("@octokit/rest", () => ({
      Octokit: class {
        async request(route: string, params: { ref?: string; page?: number }) {
          if (route.includes("stats/contributors")) {
            return { status: 200, data: opts.stats === false ? [] : [{ author: { login: "lead" }, total: list.filter((c) => c.parents.length < 2).length, weeks: [{ w: 0, a: 1, d: 0, c: 1 }] }] };
          }
          if (route.endsWith("/commits")) {
            const page = params.page ?? 1;
            const slice = list.slice((page - 1) * 100, page * 100);
            return { data: slice.map((c) => ({ sha: c.sha, parents: c.parents, commit: { author: { date: c.date }, committer: { date: c.date } } })) };
          }
          diffCalls.push(params.ref ?? "");
          return { data: { files: filesBySha[params.ref ?? ""] ?? [] } };
        }
      },
    }));
    const { fetchRepoStats } = await import("./github.js");
    const repo = `merge-${Math.random().toString(36).slice(2)}`;
    const result = await fetchRepoStats(`https://github.com/acme/${repo}`, "token", opts.required ?? []);
    vi.doUnmock("@octokit/rest");
    return { member: result.contributors[0], diffCalls };
  }

  const sum = (b: Record<string, number>) => Object.values(b).reduce((s, v) => s + v, 0);

  it("skips a 2-parent merge: not fetched, and absent from lines, file types, impact, weighted lines and dates", async () => {
    const mergeFiles = Array.from({ length: 8 }, (_, i) => FILE(`teammate${i}.ts`, 50, "added"));
    const { member, diffCalls } = await run(
      [
        { sha: "n1", parents: one, date: "2026-01-03T00:00:00Z" },
        { sha: "m1", parents: two, date: "2026-01-02T00:00:00Z" },
        { sha: "n2", parents: one, date: "2026-01-01T00:00:00Z" },
      ],
      { n1: [FILE("a.ts", 2)], n2: [FILE("b.ts", 3)], m1: mergeFiles },
    );
    expect(diffCalls.sort()).toEqual(["n1", "n2"]);
    expect(sum(member.commitImpactBreakdown)).toBe(2);
    expect(member.commitImpactBreakdown.structural).toBe(0);
    expect(member.codeLinesAdded).toBe(5);
    expect(member.fileTypeBreakdown.source).toBe(5);
    // rules v5: `const x = 1;` is a literal assignment line (0.8), 5 lines x source weight 1.0
    expect(member.weightedAdditions).toBeCloseTo(4);
    expect(member.commitDates).toEqual(["2026-01-03T00:00:00Z", "2026-01-01T00:00:00Z"]);
    expect(member.filesChanged).toBe(2);
    // The analyzed total now matches the stats-API commit count (which also excludes merges).
    expect(sum(member.commitImpactBreakdown)).toBe(member.commits);
  });

  // INT-013: GitHub lines are counted with rules v5
  it("weights lines by structure (rules v5): literal 0.8, comment 0.3, blank 0 in weightedAdditions, display counts unchanged", async () => {
    const patch = ["@@ -0,0 +1,6 @@", "+const a = 1;", "+const b = 2;", "+// note", "+// note 2", "+", "+"].join("\n");
    const { member } = await run(
      [{ sha: "c1", parents: one, date: "2026-01-01T00:00:00Z" }],
      { c1: [{ filename: "a.ts", status: "modified", additions: 6, deletions: 0, patch }] },
    );
    expect(member.codeLinesAdded).toBe(2);
    expect(member.commentLinesAdded).toBe(2);
    expect(member.blankLinesAdded).toBe(2);
    // (2 literal * 0.8 + 2 comment * 0.3 + 2 blank * 0) x source weight 1.0 x functional 1.0; comments are 27%
    // of the commit's weighted lines, under the 30% comment/import cap
    expect(member.weightedAdditions).toBeCloseTo(2.2);
  });

  it("caps a member's Manila day at 600 weighted lines (rest at 0.10), however many commits it was split into", async () => {
    // 4 commits on the same Manila day, 400 `doWork();` lines each in a source file = 1,600 weighted lines
    const big = (name: string): FakeFile => ({
      filename: name, status: "modified", additions: 400, deletions: 0,
      patch: `@@ -0,0 +1,400 @@\n${Array.from({ length: 400 }, () => "+doWork();").join("\n")}`,
    });
    const list: ListItem[] = ["a", "b", "c", "d"].map((s, i) => ({ sha: s, parents: one, date: `2026-01-05T0${i}:00:00Z` }));
    const { member } = await run(list, { a: [big("a.ts")], b: [big("b.ts")], c: [big("c.ts")], d: [big("d.ts")] });
    // each commit is structural? 1 file, 400 lines, not new -> functional x1.0; day total 1600 -> 600 + 1000 x 0.1
    expect(member.weightedAdditions).toBeCloseTo(700);
  });

  it("different Manila days are capped separately", async () => {
    const big = (name: string): FakeFile => ({
      filename: name, status: "modified", additions: 500, deletions: 0,
      patch: `@@ -0,0 +1,500 @@\n${Array.from({ length: 500 }, () => "+doWork();").join("\n")}`,
    });
    const list: ListItem[] = [
      { sha: "x", parents: one, date: "2026-01-06T02:00:00Z" },
      { sha: "y", parents: one, date: "2026-01-05T02:00:00Z" },
    ];
    const { member } = await run(list, { x: [big("a.ts")], y: [big("b.ts")] });
    expect(member.weightedAdditions).toBeCloseTo(1000);
  });

  it("keeps a single-parent (squash) merge", async () => {
    const { member, diffCalls } = await run(
      [{ sha: "sq", parents: one, date: "2026-01-02T00:00:00Z" }, { sha: "n1", parents: one, date: "2026-01-01T00:00:00Z" }],
      { sq: [FILE("a.ts", 4)], n1: [FILE("b.ts", 1)] },
    );
    expect(diffCalls.sort()).toEqual(["n1", "sq"]);
    expect(sum(member.commitImpactBreakdown)).toBe(2);
    expect(member.codeLinesAdded).toBe(5);
  });

  it("applies the 100-commit sample cap after filtering merges", async () => {
    // 60 merges interleaved first, then 110 real commits: the sample must be 100 real commits.
    const list: ListItem[] = [];
    const filesBySha: Record<string, FakeFile[]> = {};
    for (let i = 0; i < 60; i++) list.push({ sha: `m${i}`, parents: two, date: "2026-02-01T00:00:00Z" });
    for (let i = 0; i < 110; i++) {
      list.push({ sha: `n${i}`, parents: one, date: "2026-01-01T00:00:00Z" });
      filesBySha[`n${i}`] = [FILE("a.ts", 1)];
    }
    const { member, diffCalls } = await run(list, filesBySha);
    expect(diffCalls).toHaveLength(100);
    expect(diffCalls.every((s) => s.startsWith("n"))).toBe(true);
    expect(sum(member.commitImpactBreakdown)).toBe(100);
    expect(member.commitDates).toHaveLength(110);
  });

  it("required-login fallback excludes merges from the commit count and analysis", async () => {
    const { member, diffCalls } = await run(
      [
        { sha: "m1", parents: two, date: "2026-01-02T00:00:00Z" },
        { sha: "n1", parents: one, date: "2026-01-01T00:00:00Z" },
      ],
      { n1: [FILE("a.ts", 2)], m1: [FILE("x.ts", 90, "added")] },
      { required: ["lead"], stats: false },
    );
    expect(member.githubUsername).toBe("lead");
    expect(member.commits).toBe(1);
    expect(diffCalls).toEqual(["n1"]);
    expect(sum(member.commitImpactBreakdown)).toBe(1);
  });
});

// ── Rules v6: large newly added files that GitHub sends without a patch ─────────
// The stub answers the commit route, the git-blob route and full next-page URLs (commits with 300+ files).
import { largeFileTiming, newLargeFileBudget, LARGE_FILE_READS_PER_RUN } from "./github.js";

interface BigFile extends FakeFile { sha?: string }
type BlobAnswer = { text: string; size?: number } | { error: number } | { raw: Buffer };

function stubLarge(filesBySha: Record<string, BigFile[]>, blobs: Record<string, BlobAnswer | BlobAnswer[]>, pages: Record<string, { files: BigFile[]; next?: string }> = {}) {
  const commitCalls: string[] = [];
  const blobCalls: string[] = [];
  const pageCalls: string[] = [];
  const blobAttempts = new Map<string, number>();
  const request = vi.fn(async (route: string, params: { ref?: string; file_sha?: string } = {}) => {
    if (route.includes("/git/blobs/")) {
      const sha = params.file_sha!;
      blobCalls.push(sha);
      const n = blobAttempts.get(sha) ?? 0;
      blobAttempts.set(sha, n + 1);
      const spec = blobs[sha];
      const a = Array.isArray(spec) ? spec[Math.min(n, spec.length - 1)] : spec;
      if (!a) throw Object.assign(new Error("Not Found"), { status: 404 });
      if ("error" in a) throw Object.assign(new Error("boom"), { status: a.error });
      const bytes = "raw" in a ? a.raw : Buffer.from(a.text, "utf8");
      return { data: { content: bytes.toString("base64"), encoding: "base64", size: "raw" in a ? bytes.length : (a.size ?? bytes.length) } };
    }
    if (route.startsWith("GET https://")) {
      const url = route.slice(4);
      pageCalls.push(url);
      const p = pages[url]!;
      return { data: { files: p.files }, headers: p.next ? { link: `<${p.next}>; rel="next", <x>; rel="last"` } : {} };
    }
    commitCalls.push(params.ref!);
    const firstPage = pages[`first:${params.ref}`];
    if (firstPage) return { data: { files: firstPage.files }, headers: firstPage.next ? { link: `<${firstPage.next}>; rel="next"` } : {} };
    return { data: { files: filesBySha[params.ref!] ?? [] }, headers: {} };
  });
  return { octokit: { request } as unknown as Octokit, commitCalls, blobCalls, pageCalls };
}

const DAY = ["2026-11-02T01:00:00Z"];
const repoName = (p: string) => `${p}-${Math.random().toString(36).slice(2)}`;
const asPatch = (lines: string[]) => `@@ -0,0 +1,${lines.length} @@\n${lines.map((l) => `+${l}`).join("\n")}`;
const cacheRow = async (repo: string, sha: string) =>
  prisma.cachedCommitDiff.findUnique({ where: { repo_sha: { repo: `acme/${repo}`.toLowerCase(), sha } } });

const MIXED = ["export function build(a: number) {", "  if (a > 1) {", "    return a * 2;", "  }", "  const limit = 5;", "  doWork(a);", "  // explain this step", "", "}"];
const bigLines = (n: number, pool = MIXED) => Array.from({ length: n }, (_, i) => pool[i % pool.length]);

describe("rules v6: large newly added files with no patch", () => {
  beforeAll(() => { largeFileTiming.retryDelayMs = 0; });

  it("(a) a 5,000-line added file with no patch counts exactly like the same content sent as a patch", async () => {
    const lines = bigLines(5000);
    const withPatch = stubLarge({ c1: [{ filename: "src/big.ts", status: "added", additions: 5000, deletions: 0, patch: asPatch(lines) }] }, {});
    const expected = await fetchCommitDiffs(withPatch.octokit, "acme", repoName("v6-patch"), ["c1"], prisma, DAY);

    const noPatch = stubLarge({ c1: [{ filename: "src/big.ts", status: "added", additions: 5000, deletions: 0, sha: "b1" }] }, { b1: { text: lines.join("\n") + "\n" } });
    const repo = repoName("v6-blob");
    const got = await fetchCommitDiffs(noPatch.octokit, "acme", repo, ["c1"], prisma, DAY);
    expect(noPatch.blobCalls).toEqual(["b1"]);
    expect(expected.weightedAdditions).toBeGreaterThan(0);
    expect(got).toEqual(expected);

    // The text is cached gzipped: a second run reads nothing from GitHub and gives the same result.
    const again = stubLarge({}, {});
    expect(await fetchCommitDiffs(again.octokit, "acme", repo, ["c1"], prisma, DAY)).toEqual(expected);
    expect(again.commitCalls).toEqual([]);
    expect(again.blobCalls).toEqual([]);
    const stored = JSON.parse((await cacheRow(repo, "c1"))!.files);
    expect(Array.isArray(stored)).toBe(true);
    expect(typeof stored[0].ftFull.gz).toBe("string");
  });

  // RPT-18: a comment-padded file is counted at a reduced rate
  it("(b) a padded file goes through the comment cap and the day cap, and the reduced-rate line can show", async () => {
    const padded = [
      ...Array.from({ length: 6000 }, () => "// explaining the obvious"),
      ...Array.from({ length: 1500 }, () => "doWork();"),
      ...Array.from({ length: 1000 }, () => ""),
      ...Array.from({ length: 500 }, () => "}"),
    ];
    const withPatch = stubLarge({ c1: [{ filename: "src/pad.ts", status: "added", additions: padded.length, deletions: 0, patch: asPatch(padded) }] }, {});
    const expected = await fetchCommitDiffs(withPatch.octokit, "acme", repoName("v6-pad-p"), ["c1"], prisma, DAY);
    const noPatch = stubLarge({ c1: [{ filename: "src/pad.ts", status: "added", additions: padded.length, deletions: 0, sha: "bp" }] }, { bp: { text: padded.join("\n") } });
    const got = await fetchCommitDiffs(noPatch.octokit, "acme", repoName("v6-pad"), ["c1"], prisma, DAY);
    expect(got).toEqual(expected);
    // 6000 x 0.3 + 1500 = 3300 raw; comment part 1800 > 30% (990) -> 2571; day cap 600 + 1971 x 0.1 = 797.1
    expect(got.weightedAdditions).toBeCloseTo(797.1);
    expect(got.blankLinesAdded).toBeGreaterThan(0);
    expect(got.reducedRate).toBeDefined();
    expect(got.reducedRate!.reasons).toEqual(expect.arrayContaining(["comment-cap", "day-cap"]));
  });

  it("(c) a lockfile and an image with no patch are never read and count 0", async () => {
    const s = stubLarge({ c1: [
      { filename: "package-lock.json", status: "added", additions: 9000, deletions: 0, sha: "lock" },
      { filename: "assets/logo.png", status: "added", additions: 0, deletions: 0, sha: "png" },
      { filename: "dist/app.js", status: "added", additions: 4000, deletions: 0, sha: "dist" },
    ] }, { lock: { text: "x = 1" }, png: { text: "x = 1" }, dist: { text: "x = 1" } });
    const r = await fetchCommitDiffs(s.octokit, "acme", repoName("v6-gen"), ["c1"], prisma, DAY);
    expect(s.blobCalls).toEqual([]);
    expect(r.weightedAdditions).toBe(0);
    expect(r.codeLinesAdded + r.commentLinesAdded + r.blankLinesAdded).toBe(0);
  });

  it("(d) a modified file with no patch is not read and counts 0, as before", async () => {
    const s = stubLarge({ c1: [{ filename: "src/huge.ts", status: "modified", additions: 4000, deletions: 10, sha: "m1" }] }, { m1: { text: "doWork();" } });
    const r = await fetchCommitDiffs(s.octokit, "acme", repoName("v6-mod"), ["c1"], prisma, DAY);
    expect(s.blobCalls).toEqual([]);
    expect(r.weightedAdditions).toBe(0);
  });

  it("(e) a failed read is retried once, then counts 0; the run finishes and nothing is cached for it", async () => {
    const files = { c1: [
      { filename: "src/big.ts", status: "added", additions: 3, deletions: 0, sha: "bad" },
      { filename: "src/ok.ts", status: "modified", additions: 1, deletions: 0, patch: "@@ -0,0 +1 @@\n+doWork();" },
    ] };
    const repo = repoName("v6-fail");
    const budget = newLargeFileBudget();
    const s = stubLarge(files, { bad: { error: 500 } });
    const r = await fetchCommitDiffs(s.octokit, "acme", repo, ["c1"], prisma, DAY, budget);
    expect(s.blobCalls).toEqual(["bad", "bad"]);
    expect(r.weightedAdditions).toBeCloseTo(1); // only the patched file
    expect(budget.pending).toBe(1);
    const stored = JSON.parse((await cacheRow(repo, "c1"))!.files);
    expect(stored[0].ftFull).toBeUndefined();

    // The next run tries again (the failure was not cached) and now counts the file.
    const later = stubLarge({}, { bad: { text: "doWork();\ndoWork();\ndoWork();" } });
    const r2 = await fetchCommitDiffs(later.octokit, "acme", repo, ["c1"], prisma, DAY);
    expect(later.commitCalls).toEqual([]);
    expect(later.blobCalls).toEqual(["bad"]);
    expect(r2.weightedAdditions).toBeCloseTo(4);
  });

  it("(e2) a rate-limit answer stops further reads in this run, without a retry", async () => {
    const budget = newLargeFileBudget();
    const s = stubLarge({ c1: [
      { filename: "a.ts", status: "added", additions: 1, deletions: 0, sha: "r1" },
      { filename: "b.ts", status: "added", additions: 1, deletions: 0, sha: "r2" },
    ] }, { r1: { error: 429 }, r2: { text: "doWork();" } });
    await fetchCommitDiffs(s.octokit, "acme", repoName("v6-rl"), ["c1"], prisma, DAY, budget);
    expect(s.blobCalls).toEqual(["r1"]);
    expect(budget.pending).toBe(2);
  });

  it("(f) more than 30 eligible files: 30 are read in one run, the rest on the next", async () => {
    const n = LARGE_FILE_READS_PER_RUN + 5;
    const filesBySha: Record<string, BigFile[]> = {};
    const blobs: Record<string, BlobAnswer> = {};
    const shas: string[] = [];
    for (let i = 0; i < n; i++) {
      filesBySha[`c${i}`] = [{ filename: `src/f${i}.ts`, status: "added", additions: 2, deletions: 0, sha: `b${i}` }];
      blobs[`b${i}`] = { text: "doWork();\ndoWork();\n" };
      shas.push(`c${i}`);
    }
    const repo = repoName("v6-cap");
    const dates = shas.map(() => DAY[0]);
    const b1 = newLargeFileBudget();
    const run1 = stubLarge(filesBySha, blobs);
    const r1 = await fetchCommitDiffs(run1.octokit, "acme", repo, shas, prisma, dates, b1);
    expect(run1.blobCalls).toHaveLength(LARGE_FILE_READS_PER_RUN);
    expect(b1.pending).toBe(5);
    expect(r1.weightedAdditions).toBeCloseTo(LARGE_FILE_READS_PER_RUN * 2);

    const b2 = newLargeFileBudget();
    const run2 = stubLarge(filesBySha, blobs);
    const r2 = await fetchCommitDiffs(run2.octokit, "acme", repo, shas, prisma, dates, b2);
    expect(run2.commitCalls).toEqual([]);
    expect(run2.blobCalls).toHaveLength(5);
    expect(b2.pending).toBe(0);
    expect(r2.weightedAdditions).toBeCloseTo(n * 2);
  });

  it("(g) binary content (a NUL byte) is skipped, remembered, and never read again", async () => {
    const repo = repoName("v6-nul");
    const files = { c1: [{ filename: "src/data.ts", status: "added", additions: 10, deletions: 0, sha: "nul" }] };
    const s = stubLarge(files, { nul: { raw: Buffer.from([0x61, 0x00, 0x62, 0x0a]) } });
    const r = await fetchCommitDiffs(s.octokit, "acme", repo, ["c1"], prisma, DAY);
    expect(r.weightedAdditions).toBe(0);
    expect(JSON.parse((await cacheRow(repo, "c1"))!.files)[0].ftFull).toEqual({ skip: "binary" });
    const again = stubLarge({}, {});
    await fetchCommitDiffs(again.octokit, "acme", repo, ["c1"], prisma, DAY);
    expect(again.blobCalls).toEqual([]);
  });

  it("(h) a file over 5 MB is skipped", async () => {
    const repo = repoName("v6-5mb");
    const s = stubLarge({ c1: [{ filename: "src/huge.ts", status: "added", additions: 200000, deletions: 0, sha: "big" }] },
      { big: { text: "doWork();", size: 5 * 1024 * 1024 + 1 } });
    const r = await fetchCommitDiffs(s.octokit, "acme", repo, ["c1"], prisma, DAY);
    expect(r.weightedAdditions).toBe(0);
    expect(JSON.parse((await cacheRow(repo, "c1"))!.files)[0].ftFull).toEqual({ skip: "too-large" });
  });

  it("(i) a commit with 301 files: the second page is read and every file counts", async () => {
    const mk = (i: number): BigFile => ({ filename: `src/m${i}.ts`, status: "modified", additions: 1, deletions: 0, patch: "@@ -0,0 +1 @@\n+doWork();" });
    const page2 = "https://api.github.com/repositories/1/commits/c1?page=2";
    const s = stubLarge({}, {}, {
      "first:c1": { files: Array.from({ length: 300 }, (_, i) => mk(i)), next: page2 },
      [page2]: { files: [mk(300)] },
    });
    const repo = repoName("v6-301");
    const r = await fetchCommitDiffs(s.octokit, "acme", repo, ["c1"], prisma, ["2026-11-02T01:00:00Z"]);
    expect(s.pageCalls).toEqual([page2]);
    expect(r.filesChanged).toBe(301);
    expect(r.codeLinesAdded).toBe(301);
    const stored = JSON.parse((await cacheRow(repo, "c1"))!.files);
    expect(stored.complete).toBe(true);
    expect(stored.files).toHaveLength(301);

    // A complete row is served from the cache: no commit call, no page call.
    const again = stubLarge({}, {});
    const r2 = await fetchCommitDiffs(again.octokit, "acme", repo, ["c1"], prisma, ["2026-11-02T01:00:00Z"]);
    expect(again.commitCalls).toEqual([]);
    expect(again.pageCalls).toEqual([]);
    expect(r2).toEqual(r);
  });

  it("an old plain-array cached row (written before v6) is read as before", async () => {
    const repo = repoName("v6-legacy");
    const files = [{ filename: "src/a.ts", status: "modified", additions: 2, deletions: 0, patch: "@@ -0,0 +1,2 @@\n+doWork();\n+doWork();" }];
    await prisma.cachedCommitDiff.create({ data: { repo: `acme/${repo}`, sha: "old", files: JSON.stringify(files) } });
    const s = stubLarge({}, {});
    const r = await fetchCommitDiffs(s.octokit, "acme", repo, ["old"], prisma, DAY);
    expect(s.commitCalls).toEqual([]);
    expect(r.weightedAdditions).toBeCloseTo(2);
  });
});
