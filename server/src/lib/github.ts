import { Octokit } from "@octokit/rest";
import type { PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "./prisma.js";
import { classifyAddedLines } from "@shared/lineClassifier.js";
import { getFileWeight, categorizeFile } from "@shared/fileWeights.js";
import { classifyCommit, COMMIT_IMPACT } from "@shared/commitClassifier.js";
import { applyCommentImportCap, capDayOnly, structureFileValue } from "@shared/lineStructure.js";
import { analysisDayOf } from "@shared/analysisDay.js";
import { githubReducedRate, type ReducedRate } from "@shared/reducedRate.js";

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

interface GitHubCommitDetail {
  files?: Array<{
    filename: string;
    status?: string;
    additions?: number;
    deletions?: number;
    patch?: string;
  }>;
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

// Commit diffs are immutable — a SHA never changes, so its diff never needs invalidating.
// Reads/writes the raw `files` array as GitHub returns it (never a derived/weighted value),
// so every row — cached or freshly fetched — flows through the same classification code
// below. Batched: one read + one write per fetchCommitDiffs call, not one per SHA.
async function getFilesForShas(
  prisma: PrismaClient,
  octokit: Octokit,
  owner: string,
  repo: string,
  shas: string[]
): Promise<Map<string, CommitFiles>> {
  const repoKey = `${owner}/${repo}`.toLowerCase();
  const filesBySha = new Map<string, CommitFiles>();

  const cached = await prisma.cachedCommitDiff.findMany({
    where: { repo: repoKey, sha: { in: shas } },
  });
  for (const row of cached) {
    filesBySha.set(row.sha, JSON.parse(row.files) as CommitFiles);
  }

  const toInsert: { repo: string; sha: string; files: string }[] = [];
  for (const sha of shas) {
    if (filesBySha.has(sha)) continue;
    const response = await octokit.request(
      "GET /repos/{owner}/{repo}/commits/{ref}",
      { owner, repo, ref: sha }
    );
    const files = (response.data as GitHubCommitDetail).files ?? [];
    filesBySha.set(sha, files);
    toInsert.push({ repo: repoKey, sha, files: JSON.stringify(files) });
  }

  if (toInsert.length > 0) {
    await prisma.cachedCommitDiff.createMany({ data: toInsert, skipDuplicates: true });
  }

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
  shaDates: string[] = []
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
  const filesBySha = await getFilesForShas(prisma, octokit, owner, repo, orderedShas);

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

      if (!file.patch) continue;

      // Parse patch: collect added lines and count deleted lines
      const addedLines: string[] = [];
      let   patchDeletedCount = 0;
      for (const patchLine of file.patch.split("\n")) {
        if (patchLine.startsWith("+") && !patchLine.startsWith("++")) {
          addedLines.push(patchLine.slice(1));
        } else if (patchLine.startsWith("-") && !patchLine.startsWith("--")) {
          patchDeletedCount++;
        }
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
): Promise<{ contributors: GitHubContributorData[] }> {
  const octokit = new Octokit({ auth: githubToken });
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
    const lineCounts = await fetchCommitDiffs(octokit, owner, repo, shasToSample, defaultPrisma, shaDates.slice(0, COMMIT_DIFF_SAMPLE_CAP));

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
    const lineCounts = await fetchCommitDiffs(octokit, owner, repo, shasToSample, defaultPrisma, shaDates.slice(0, COMMIT_DIFF_SAMPLE_CAP));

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

  return { contributors };
}
