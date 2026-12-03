import { Octokit } from "@octokit/rest";
import type { PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "./prisma.js";
import { classifyAddedLines } from "@shared/lineClassifier.js";
import { getFileWeight, categorizeFile } from "@shared/fileWeights.js";
import { classifyCommit, COMMIT_IMPACT } from "@shared/commitClassifier.js";
import { applyCommentImportCap, capDayOnly, structureFileValue } from "@shared/lineStructure.js";
import { analysisDayOf } from "@shared/analysisDay.js";
import { githubReducedRate, type ReducedRate } from "@shared/reducedRate.js";
import { gzipSync, gunzipSync } from "node:zlib";
import { isBinaryPath } from "./binaryPaths.js";

// Cap on how many of a member's commits get diff-sampled for line-level analysis.
// Kept well within GitHub's 5,000 req/hr authenticated rate limit — see CLAUDE.md's
// "Meaningful Contribution Analysis" section for the rate-limit math behind this number.
const COMMIT_DIFF_SAMPLE_CAP = 100;

export interface GitHubContributorData {
  githubUsername: string;
  commits: number;
  additions: number;
  deletions: number;
  commitDates: string[]; // ISO timestamps, most-recent-first
  codeLinesAdded: number;
  commentLinesAdded: number;
  blankLinesAdded: number;
  weightedAdditions: number;
  selfChurnRatio: number;
  commitImpactBreakdown: { structural: number; functional: number; cosmetic: number; trivial: number };
  fileTypeBreakdown: { source: number; test: number; docs: number; style: number; config: number; other: number };
  // Rules v5, display only: part of the work counted at a reduced rate (absent below the threshold).
  reducedRate?: ReducedRate;
  // Distinct filenames touched across the sampled commits. Progress display only — analyze.ts's
  // buildRawMembers copies named fields, so this never reaches RawMemberStats or scoring.
  filesChanged?: number;
}

// Cumulative collection counts reported while fetchRepoStats runs. Counts only, never scores.
// `member` is the contributor whose collection just finished; analyze.ts turns it into display
// counts and per-day buckets and never forwards it as-is.
export interface GitHubProgress {
  contributors: number;
  commits: number;
  files: number;
  member?: { login: string; commits: number; commitDates: string[] };
}

export function parseRepoUrl(repoUrl: string): { owner: string; repo: string } {
  const match = repoUrl
    .replace(/\.git$/, "")
    .match(/(?:github\.com[/:]|^)([^/]+)\/([^/]+)$/);
  if (!match) {
    throw new Error(`Cannot parse repoUrl: "${repoUrl}"`);
  }
  return { owner: match[1], repo: match[2] };
}

interface GitHubWeek {
  w: number;
  a: number;
  d: number;
  c: number;
}

interface GitHubContributorStat {
  author: { login: string } | null;
  total: number;
  weeks: GitHubWeek[];
}

interface GitHubCommitListItem {
  sha: string;
  parents?: Array<{ sha: string }>;
  commit: {
    author: { date?: string } | null;
    committer: { date?: string } | null;
  };
}

// Rules v6: the full text of a newly added file that GitHub sent without a patch. Stored on the file entry in the
// commit-diff cache. `gz` is the file's text, gzipped and base64-encoded. `skip` records a file that will never be
// read (a blob never changes, so this is safe to keep). A failed read stores nothing, so it is tried again later.
export type FullFileText = { gz: string } | { skip: "binary" | "too-large" };

interface GitHubCommitDetail {
  files?: Array<{
    filename: string;
    status?: string;
    additions?: number;
    deletions?: number;
    patch?: string;
    sha?: string;          // blob sha of the file's new version (GitHub sends it; old cached rows have it too)
    ftFull?: FullFileText; // ours, never from GitHub
  }>;
}

// ── Rules v6: large newly added files ────────────────────────────────────────
// GitHub leaves out `patch` when a file's diff is too large. For a newly ADDED text file the whole file is the
// added lines, so it is read in full (git blob) and goes through exactly the same counting as a patch. Modified,
// renamed and removed files with no patch, generated files and binary files still count 0.

/** Blob reads per analysis run (one per file; a single retry is not counted again). The rest wait for a later run. */
export const LARGE_FILE_READS_PER_RUN = 30;
/** Extra commit pages (commits with more than 300 files) per analysis run. */
export const COMMIT_EXTRA_PAGES_PER_RUN = 90;
/** A file larger than this is never read. */
export const LARGE_FILE_MAX_BYTES = 5 * 1024 * 1024;
/** Stored text (gzip, base64) longer than this is not kept; the file counts 0. Keeps the cache small on Neon. */
export const LARGE_FILE_MAX_STORED_CHARS = 500_000;
/** GitHub lists at most this many files per page of a commit, and at most 10 pages (3,000 files). */
const COMMIT_FILES_PAGE_SIZE = 300;
const COMMIT_FILES_MAX_PAGES = 10;

/** Timing for blob reads. Mutable only so tests can shorten the retry wait. */
export const largeFileTiming = { retryDelayMs: 1000, timeoutMs: 20_000 };

/** Shared by every member of one analysis run. `pending` = large files or commit pages left for a later run. */
export interface LargeFileBudget {
  readsLeft: number;
  pagesLeft: number;
  pending: number;
  rateLimited: boolean;
}

export function newLargeFileBudget(): LargeFileBudget {
  return { readsLeft: LARGE_FILE_READS_PER_RUN, pagesLeft: COMMIT_EXTRA_PAGES_PER_RUN, pending: 0, rateLimited: false };
}

type CommitFile = NonNullable<GitHubCommitDetail["files"]>[number];

/** A newly added, non-generated, non-binary file with added lines that GitHub sent without a patch. */
export function isLargeAddedCandidate(file: CommitFile): boolean {
  return !file.patch
    && file.status === "added"
    && (file.additions ?? 0) > 0
    && typeof file.sha === "string" && file.sha.length > 0
    && categorizeFile(file.filename) !== "generated"
    && !isBinaryPath(file.filename);
}

/** The added lines of a read file, split like a patch's `+` lines (no empty line after a final newline). */
function fullTextLines(full: FullFileText | undefined): string[] | null {
  if (!full || !("gz" in full)) return null;
  const text = gunzipSync(Buffer.from(full.gz, "base64")).toString("utf8");
  const lines = text.split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

function isRateLimitError(err: unknown): boolean {
  const e = (err ?? {}) as { status?: number; message?: string; response?: { headers?: Record<string, string | number | undefined> } };
  if (e.status === 429) return true;
  if (e.status !== 403) return false;
  return String(e.response?.headers?.["x-ratelimit-remaining"]) === "0" || /rate limit/i.test(e.message ?? "");
}

/**
 * Reads one blob. Retries once after a short wait; a second failure gives null (the file counts 0 and nothing is
 * stored, so a later run tries again). After a rate-limit answer no further blob is read in this run. Never throws.
 */
async function readAddedBlob(
  octokit: Octokit, owner: string, repo: string, blobSha: string, budget: LargeFileBudget,
): Promise<FullFileText | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, largeFileTiming.retryDelayMs));
    try {
      const res = await octokit.request("GET /repos/{owner}/{repo}/git/blobs/{file_sha}", {
        owner, repo, file_sha: blobSha, request: { signal: AbortSignal.timeout(largeFileTiming.timeoutMs) },
      });
      const data = res.data as { content?: string; encoding?: string; size?: number };
      if ((data.size ?? 0) > LARGE_FILE_MAX_BYTES) return { skip: "too-large" };
      if (data.encoding !== "base64" || typeof data.content !== "string") throw new Error("unexpected blob encoding");
      const bytes = Buffer.from(data.content, "base64");
      if (bytes.length > LARGE_FILE_MAX_BYTES) return { skip: "too-large" };
      if (bytes.includes(0)) return { skip: "binary" };
      const gz = gzipSync(bytes).toString("base64");
      if (gz.length > LARGE_FILE_MAX_STORED_CHARS) return { skip: "too-large" };
      return { gz };
    } catch (err) {
      if (isRateLimitError(err)) {
        budget.rateLimited = true;
        return null;
      }
      // anything else (404, timeout, network): retry once, then give up
    }
  }
  return null;
}

/** The next-page URL from a GitHub Link header, if any. */
function nextPageUrl(headers: unknown): string | null {
  const link = (headers as { link?: string } | undefined)?.link;
  if (!link) return null;
  const m = link.split(",").map((p) => p.match(/<([^>]+)>\s*;\s*rel="next"/)).find(Boolean);
  return m ? m[1]! : null;
}

async function fetchContributorStats(
  octokit: Octokit,
  owner: string,
  repo: string,
  maxRetries = 30,
  delayMs = 1000
): Promise<GitHubContributorStat[]> {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const response = await octokit.request(
      "GET /repos/{owner}/{repo}/stats/contributors",
      { owner, repo }
    );

    if (response.status === 200 && Array.isArray(response.data)) {
      return response.data as GitHubContributorStat[];
    }

    if (response.status === 202) {
      await new Promise((r) => setTimeout(r, delayMs));
      continue;
    }

    throw new Error(`Unexpected status ${response.status} from GitHub stats API`);
  }

  throw new Error(
    `GitHub stats API did not return data after ${maxRetries} retries`
  );
}

// Returns commit dates AND SHAs (most-recent-first, all pages), excluding merge commits
// (more than one parent). A merge's diff is taken against its first parent, so it repeats the
// merged branch's work (already credited to whoever wrote it) and would be double-counted.
// Single-parent squash/rebase merges are real authored commits and are kept. `parents` is part
// of the list response, so this costs no extra API calls; filtering here means callers slice
// their diff sample from real commits only. Manual conflict-resolution work inside a merge is
// therefore not counted (documented limitation).
async function fetchCommitShasAndDates(
  octokit: Octokit,
  owner: string,
  repo: string,
  login: string
): Promise<{ dates: string[]; shas: string[]; shaDates: string[] }> {
  const dates: string[] = [];
  const shas: string[] = [];
  // Same order and length as `shas` ("" when GitHub gave no date), so the day cap can match each sampled commit to its day.
  const shaDates: string[] = [];
  let page = 1;

  while (true) {
    const response = await octokit.request(
      "GET /repos/{owner}/{repo}/commits",
      { owner, repo, author: login, per_page: 100, page }
    );

    const commits = response.data as unknown as GitHubCommitListItem[];
    for (const commit of commits) {
      if ((commit.parents?.length ?? 0) > 1) continue;
      const date =
        commit.commit?.committer?.date ?? commit.commit?.author?.date;
      if (date) dates.push(date);
      shas.push(commit.sha);
      shaDates.push(date ?? "");
    }

    if (commits.length < 100) break;
    page++;
  }

  return { dates, shas, shaDates };
}

type CommitFiles = NonNullable<GitHubCommitDetail["files"]>;

// One commit's files as cached. `complete` is false while a commit with more than 300 files still has pages to
// read; `nextUrl` is where the next read starts.
interface CommitEntry {
  files: CommitFiles;
  complete: boolean;
  nextUrl?: string;
  pages: number;
}

// Cache JSON: the plain `files` array (every row written before rules v6, and every ordinary commit since), or
// { v: 2, files, complete, nextUrl?, pages } for a commit with 300+ files. An old plain row with 300+ files may
// have been cut at GitHub's first page, so it is read again from page 1.
function parseCachedFiles(json: string): CommitEntry | null {
  const parsed = JSON.parse(json) as CommitFiles | { v: 2; files?: CommitFiles; complete?: boolean; nextUrl?: string; pages?: number };
  if (Array.isArray(parsed)) {
    return parsed.length >= COMMIT_FILES_PAGE_SIZE ? null : { files: parsed, complete: true, pages: 1 };
  }
  return { files: parsed.files ?? [], complete: parsed.complete !== false, nextUrl: parsed.nextUrl, pages: parsed.pages ?? 1 };
}

function serializeEntry(e: CommitEntry): string {
  if (e.complete && e.files.length < COMMIT_FILES_PAGE_SIZE) return JSON.stringify(e.files);
  return JSON.stringify({ v: 2, files: e.files, complete: e.complete, ...(e.nextUrl ? { nextUrl: e.nextUrl } : {}), pages: e.pages });
}

/** Reads further pages of a commit with more than 300 files, as far as the run's page budget allows. */
async function readMorePages(octokit: Octokit, entry: CommitEntry, budget: LargeFileBudget): Promise<boolean> {
  let changed = false;
  while (!entry.complete && entry.nextUrl && entry.pages < COMMIT_FILES_MAX_PAGES && budget.pagesLeft > 0) {
    budget.pagesLeft--;
    const res = await octokit.request(`GET ${entry.nextUrl}`);
    entry.files.push(...((res.data as GitHubCommitDetail).files ?? []));
    entry.pages++;
    entry.nextUrl = nextPageUrl(res.headers) ?? undefined;
    if (!entry.nextUrl || entry.pages >= COMMIT_FILES_MAX_PAGES) {
      entry.complete = true;
      entry.nextUrl = undefined;
    }
    changed = true;
  }
  return changed;
}

// Commit diffs are immutable — a SHA never changes, so its diff never needs invalidating.
// Reads/writes the raw `files` array as GitHub returns it (never a derived/weighted value), plus (rules v6) the
// gzipped text of large newly added files, so every row — cached or freshly fetched — flows through the same
// classification code below. Batched: one read, one insert batch, and one update per changed cached row.
async function getFilesForShas(
  prisma: PrismaClient,
  octokit: Octokit,
  owner: string,
  repo: string,
  shas: string[],
  budget: LargeFileBudget,
): Promise<Map<string, CommitFiles>> {
  const repoKey = `${owner}/${repo}`.toLowerCase();
  const entries = new Map<string, CommitEntry>();
  const cachedShas = new Set<string>();
  const dirty = new Set<string>();

  const cached = await prisma.cachedCommitDiff.findMany({
    where: { repo: repoKey, sha: { in: shas } },
  });
  for (const row of cached) {
    cachedShas.add(row.sha);
    const entry = parseCachedFiles(row.files);
    if (entry) entries.set(row.sha, entry);
  }

  for (const sha of shas) {
    if (entries.has(sha)) continue;
    const response = await octokit.request(
      "GET /repos/{owner}/{repo}/commits/{ref}",
      { owner, repo, ref: sha }
    );
    const files = (response.data as GitHubCommitDetail).files ?? [];
    const nextUrl = files.length >= COMMIT_FILES_PAGE_SIZE ? nextPageUrl(response.headers) : null;
    entries.set(sha, { files, complete: !nextUrl, ...(nextUrl ? { nextUrl } : {}), pages: 1 });
    dirty.add(sha);
  }

  // Commits with more than 300 files: the remaining pages, oldest commit first, within the run's page budget.
  for (const sha of shas) {
    const entry = entries.get(sha)!;
    if (entry.complete) continue;
    if (await readMorePages(octokit, entry, budget)) dirty.add(sha);
    if (!entry.complete) budget.pending++;
  }

  // Large newly added files with no patch: read in full, oldest commit first, within the run's read budget.
  for (const sha of shas) {
    for (const file of entries.get(sha)!.files) {
      if (!isLargeAddedCandidate(file) || file.ftFull) continue;
      if (budget.readsLeft <= 0 || budget.rateLimited) {
        budget.pending++;
        continue;
      }
      budget.readsLeft--;
      const full = await readAddedBlob(octokit, owner, repo, file.sha!, budget);
      if (full) {
        file.ftFull = full;
        dirty.add(sha);
      } else {
        budget.pending++;
      }
    }
  }

  const toInsert: { repo: string; sha: string; files: string }[] = [];
  for (const sha of dirty) {
    if (!cachedShas.has(sha)) toInsert.push({ repo: repoKey, sha, files: serializeEntry(entries.get(sha)!) });
  }
  if (toInsert.length > 0) {
    await prisma.cachedCommitDiff.createMany({ data: toInsert, skipDuplicates: true });
  }
  for (const sha of dirty) {
    if (!cachedShas.has(sha)) continue;
    await prisma.cachedCommitDiff.updateMany({ where: { repo: repoKey, sha }, data: { files: serializeEntry(entries.get(sha)!) } });
  }

  const filesBySha = new Map<string, CommitFiles>();
  for (const [sha, entry] of entries) filesBySha.set(sha, entry.files);
  return filesBySha;
}

// Fetches per-commit diffs for the given SHAs (via the cache above, populating it on miss).
// Processes oldest-first for accurate self-churn tracking.
// Cap: caller must pass at most COMMIT_DIFF_SAMPLE_CAP SHAs.
// `shaDates` (optional, same order as `shas`, ISO timestamps) tells the per-day cap which Manila day each commit
// belongs to. A commit with no date gets a day of its own, so it is never capped against another commit.
export async function fetchCommitDiffs(
  octokit: Octokit,
  owner: string,
  repo: string,
  shas: string[],
  prisma: PrismaClient = defaultPrisma,
  shaDates: string[] = [],
  budget: LargeFileBudget = newLargeFileBudget(),
): Promise<{
  codeLinesAdded: number;
  commentLinesAdded: number;
  blankLinesAdded: number;
  weightedAdditions: number;
  selfChurnRatio: number;
  commitImpactBreakdown: { structural: number; functional: number; cosmetic: number; trivial: number };
  fileTypeBreakdown: { source: number; test: number; docs: number; style: number; config: number; other: number };
  filesChanged: number;
  reducedRate?: ReducedRate;
}> {
  const distinctFiles = new Set<string>();
  let codeLinesAdded    = 0;
  let commentLinesAdded = 0;
  let blankLinesAdded   = 0;
  // Rules v5: one value per commit, capped per member per Manila day once all commits are in.
  const commitValues: { day: string; value: number }[] = [];
  // Display only (rules v5): what the comment/import cap and the day cap took off, and what there was before them.
  // Recomputed from the commit's files every run (the commit-diff cache stores raw files only), so a cache hit
  // and a cold read give the same figures.
  let commentCapLoss = 0;
  let beforeCaps = 0;

  // Self-churn tracking: how many lines the member added to a file that were later deleted by them
  const fileAddedLines = new Map<string, number>(); // filename → running tally of lines added
  let selfDeletedTotal        = 0;
  let totalAdditionsForChurn  = 0;

  const commitImpactBreakdown = { structural: 0, functional: 0, cosmetic: 0, trivial: 0 };
  const fileTypeBreakdown     = { source: 0, test: 0, docs: 0, style: 0, config: 0, other: 0 };

  // Process oldest-first so self-churn tracking is chronologically correct
  const orderedShas = [...shas].reverse();
  const filesBySha = await getFilesForShas(prisma, octokit, owner, repo, orderedShas, budget);

  // shaDates is parallel to `shas` (newest first), orderedShas is reversed.
  const dateBySha = new Map<string, string>();
  shas.forEach((s, i) => dateBySha.set(s, shaDates[i] ?? ""));

  for (const sha of orderedShas) {
    const files = filesBySha.get(sha) ?? [];

    // Commit-level aggregates for classifyCommit
    let commitFilesChanged    = 0;
    let commitNewFilesCreated = 0;
    let commitAdditions       = 0;
    let commitDeletions       = 0;
    let commitHasSourceFiles  = false;
    let commitWeightedRaw     = 0;
    let commitCommentPart     = 0; // comment + import share of commitWeightedRaw (for the comment/import cap)

    for (const file of files) {
      const filename = file.filename;
      distinctFiles.add(filename);
      const category = categorizeFile(filename);
      const weight   = getFileWeight(filename);

      commitFilesChanged++;
      if (file.status === "added") commitNewFilesCreated++;

      const fileAdditions = file.additions ?? 0;
      const fileDeletions = file.deletions ?? 0;
      commitAdditions += fileAdditions;
      commitDeletions += fileDeletions;

      if (category === "source" || category === "test") commitHasSourceFiles = true;

      // Added lines come from the patch, or (rules v6) from the full text of a large newly added file that
      // GitHub sent without one. Everything below is the same for both. Any other file with no patch counts 0.
      let addedLines: string[] = [];
      let patchDeletedCount = 0;
      if (file.patch) {
        for (const patchLine of file.patch.split("\n")) {
          if (patchLine.startsWith("+") && !patchLine.startsWith("++")) {
            addedLines.push(patchLine.slice(1));
          } else if (patchLine.startsWith("-") && !patchLine.startsWith("--")) {
            patchDeletedCount++;
          }
        }
      } else {
        const full = isLargeAddedCandidate(file) ? fullTextLines(file.ftFull) : null;
        if (!full) continue;
        addedLines = full; // a newly added file has no deleted lines
      }

      // Self-churn: how many of the deleted lines were previously added by this member
      const priorAdded  = fileAddedLines.get(filename) ?? 0;
      const selfDeleted = Math.min(patchDeletedCount, priorAdded);
      selfDeletedTotal += selfDeleted;
      totalAdditionsForChurn += addedLines.length;
      fileAddedLines.set(filename, Math.max(0, priorAdded - selfDeleted) + addedLines.length);

      // Classify added lines once: feeds both the weighted signal and the display counts
      const counts = addedLines.length > 0
        ? classifyAddedLines(filename, addedLines)
        : { code: 0, comment: 0, blank: 0 };

      // Weighted additions (rules v5): line structure weight (definition 2.0, control 1.5, literal 0.8,
      // import/comment 0.3, other 1.0, empty 0) x file-type weight. The comment/import cap, the commit
      // impact multiplier and the per-day cap are applied after the file loop (see below).
      const sv = structureFileValue(filename, addedLines, weight);
      commitWeightedRaw += sv.raw;
      commitCommentPart += sv.commentPart;

      // File-type breakdown (generated files contribute 0 weight and are excluded)
      if (category !== "generated" && category in fileTypeBreakdown) {
        (fileTypeBreakdown as Record<string, number>)[category] += addedLines.length;
      }

      codeLinesAdded    += counts.code;
      commentLinesAdded += counts.comment;
      blankLinesAdded   += counts.blank;
    }

    // Classify commit and apply impact multiplier to this commit's weighted additions
    const impact = classifyCommit({
      filesChanged:    commitFilesChanged,
      newFilesCreated: commitNewFilesCreated,
      additions:       commitAdditions,
      deletions:       commitDeletions,
      hasSourceFiles:  commitHasSourceFiles,
    });
    commitImpactBreakdown[impact]++;
    // Order (rules v5): structure x file weight, then the comment/import cap, then the commit-impact multiplier.
    const capped = applyCommentImportCap(commitWeightedRaw, commitCommentPart);
    const date = dateBySha.get(sha) ?? "";
    commitValues.push({ day: analysisDayOf(date) ?? `commit:${sha}`, value: capped * COMMIT_IMPACT[impact] });
    commentCapLoss += (commitWeightedRaw - capped) * COMMIT_IMPACT[impact];
    beforeCaps += commitWeightedRaw * COMMIT_IMPACT[impact];
  }

  // Per member per Manila day: the day's raw total counts in full up to the day cap, the rest at the over-cap
  // factor. No per-commit cap, so splitting one dump into several commits on a day changes nothing.
  // The self-churn discount is applied later in shared/scoring.ts, after this total.
  const weightedAdditions = capDayOnly(commitValues);
  const dayCapLoss = commitValues.reduce((s, c) => s + c.value, 0) - weightedAdditions;
  const reducedRate = githubReducedRate({ before: beforeCaps, commentCapLoss, dayCapLoss });

  const selfChurnRatio =
    totalAdditionsForChurn > 0 ? selfDeletedTotal / totalAdditionsForChurn : 0;

  return {
    codeLinesAdded,
    commentLinesAdded,
    blankLinesAdded,
    weightedAdditions,
    selfChurnRatio,
    commitImpactBreakdown,
    fileTypeBreakdown,
    filesChanged: distinctFiles.size,
    ...(reducedRate ? { reducedRate } : {}),
  };
}

export async function fetchRepoStats(
  repoUrl: string,
  githubToken: string,
  requiredLogins: string[] = [],
  onProgress?: (progress: GitHubProgress) => void
): Promise<{ contributors: GitHubContributorData[]; largeFilesPending: number }> {
  const octokit = new Octokit({ auth: githubToken });
  // One budget for the whole run: at most LARGE_FILE_READS_PER_RUN blob reads and COMMIT_EXTRA_PAGES_PER_RUN pages.
  const budget = newLargeFileBudget();
  const { owner, repo } = parseRepoUrl(repoUrl);

  const contributorStats = await fetchContributorStats(octokit, owner, repo);
  console.log(`[github] stats API returned ${contributorStats.length} contributor(s)`);

  const contributors: GitHubContributorData[] = [];
  const processedLogins = new Set<string>();

  // Running totals after each contributor completes. Never throws into the fetch path.
  const reportProgress = (done: GitHubContributorData) => {
    if (!onProgress) return;
    try {
      onProgress({
        contributors: contributors.length,
        commits:      contributors.reduce((s, c) => s + c.commits, 0),
        files:        contributors.reduce((s, c) => s + (c.filesChanged ?? 0), 0),
        member:       { login: done.githubUsername, commits: done.commits, commitDates: done.commitDates },
      });
    } catch {
      // progress reporting is best-effort
    }
  };

  for (const contributor of contributorStats) {
    if (!contributor.author?.login) continue;
    const login = contributor.author.login;
    processedLogins.add(login.toLowerCase());

    const additions = contributor.weeks.reduce((s, w) => s + w.a, 0);
    const deletions = contributor.weeks.reduce((s, w) => s + w.d, 0);

    const { dates: commitDates, shas, shaDates } = await fetchCommitShasAndDates(
      octokit,
      owner,
      repo,
      login
    );

    const shasToSample = shas.slice(0, COMMIT_DIFF_SAMPLE_CAP);
    const lineCounts = await fetchCommitDiffs(octokit, owner, repo, shasToSample, defaultPrisma, shaDates.slice(0, COMMIT_DIFF_SAMPLE_CAP), budget);

    const entry: GitHubContributorData = {
      githubUsername: login,
      commits: contributor.total,
      additions,
      deletions,
      commitDates,
      ...lineCounts,
    };
    contributors.push(entry);
    reportProgress(entry);
  }

  // For any required login the stats API didn't return, fetch directly.
  // The stats API is eventually consistent and can miss low-activity contributors.
  for (const login of requiredLogins) {
    if (processedLogins.has(login.toLowerCase())) continue;

    console.log(`[github] "${login}" missing from stats API — fetching directly`);

    const { dates: commitDates, shas, shaDates } = await fetchCommitShasAndDates(
      octokit,
      owner,
      repo,
      login
    );

    if (shas.length === 0) {
      console.log(`[github] "${login}" has no commits — will appear as inactive`);
      continue;
    }

    const shasToSample = shas.slice(0, COMMIT_DIFF_SAMPLE_CAP);
    const lineCounts = await fetchCommitDiffs(octokit, owner, repo, shasToSample, defaultPrisma, shaDates.slice(0, COMMIT_DIFF_SAMPLE_CAP), budget);

    // additions/deletions come from the weekly stats breakdown in the stats API.
    // For the fallback path we derive them from the diff data instead.
    const additions = lineCounts.codeLinesAdded + lineCounts.commentLinesAdded + lineCounts.blankLinesAdded;

    console.log(`[github] "${login}" recovered: ${shas.length} commit(s) via direct fetch`);

    const recovered: GitHubContributorData = {
      githubUsername: login,
      commits: shas.length,
      additions,
      deletions: 0,
      commitDates,
      ...lineCounts,
    };
    contributors.push(recovered);
    reportProgress(recovered);
  }

  return { contributors, largeFilesPending: budget.pending };
}
