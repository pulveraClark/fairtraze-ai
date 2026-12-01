// Study engine: builds scoring INPUTS for "today" (rules v4) and "proposed", then calls the REAL shared scoring
// functions for both columns. The only thing rebuilt here is the weightedAdditions assembly, which lives in
// server/src/lib/github.ts (fetchCommitDiffStats, needs Octokit + DB) and is not exported from shared.
// It mirrors that code's order exactly: per file (line-type weight x file weight), summed per commit, x commit impact,
// summed over commits; the self-churn discount is applied later inside computeTeamReport.
import { computeTeamReport, DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS } from "../../shared/src/scoring.js";
import { computeDocumentTeamReport } from "../../shared/src/documentScoring.js";
import { classifyAddedLines, LINE_TYPE_WEIGHTS } from "../../shared/src/lineClassifier.js";
import { categorizeFile, getFileWeight } from "../../shared/src/fileWeights.js";
import { classifyCommit, COMMIT_IMPACT } from "../../shared/src/commitClassifier.js";
import { analysisDayOf } from "../../shared/src/analysisDay.js";
import { EDIT_TYPE_WEIGHT, SUBSTANTIVE_MIN_CHARS } from "../../shared/src/editClassifier.js";
import type { RawMemberStats, RawDocumentMemberStats, TeamReport, ScoredMember, DocumentScoredMember } from "../../shared/src/types.js";
import { classifyStructure, capCommitsAndDays, capDayOnly, applyCommentImportCap } from "./lineWeights.js";
import { LINE_STRUCTURE_WEIGHTS, COMMENT_IMPORT_SHARE_CAP } from "./constants.js";
import { adjustDocsInserts, type DocInsert, type DocsOptions } from "./docsRules.js";

export interface StudyFile { filename: string; status: "added" | "modified"; lines: string[]; deletions?: number }
export interface StudyCommit { iso: string; files: StudyFile[] }
export interface GithubMember { name: string; username: string; commits: StudyCommit[] }
export interface DocsMember { name: string; userId: number; inserts: DocInsert[] }

export type Mode = "today" | "proposed";

/** One commit's value (file weight x line value, summed, x commit impact). `mode` picks the line value rule. */
export function commitValue(c: StudyCommit, mode: Mode, commentCapFactor?: number): { value: number; raw: number; impact: keyof typeof COMMIT_IMPACT } {
  let raw = 0, commentPart = 0, filesChanged = 0, newFiles = 0, adds = 0, dels = 0, hasSource = false;
  for (const f of c.files) {
    const category = categorizeFile(f.filename);
    const weight = getFileWeight(f.filename);
    filesChanged++;
    if (f.status === "added") newFiles++;
    adds += f.lines.length;
    dels += f.deletions ?? 0;
    if (category === "source" || category === "test") hasSource = true;
    if (f.lines.length === 0) continue;
    if (mode === "today") {
      const k = classifyAddedLines(f.filename, f.lines);
      raw += (k.code * LINE_TYPE_WEIGHTS.code + k.comment * LINE_TYPE_WEIGHTS.comment + k.blank * LINE_TYPE_WEIGHTS.blank) * weight;
    } else {
      const s = classifyStructure(f.filename, f.lines);
      raw += s.weighted * weight;
      commentPart += (s.counts.comment + s.counts.import) * LINE_STRUCTURE_WEIGHTS.importOrComment * weight;
    }
  }
  // Variant grid only: comment/import cap, after file weights and before the commit-impact multiplier.
  if (mode === "proposed" && commentCapFactor !== undefined) raw = applyCommentImportCap(raw, commentPart, commentCapFactor, COMMENT_IMPORT_SHARE_CAP);
  const impact = classifyCommit({ filesChanged, newFilesCreated: newFiles, additions: adds, deletions: dels, hasSourceFiles: hasSource });
  return { value: raw * COMMIT_IMPACT[impact], raw, impact };
}

/** Variant for the grid. Omitted = the study's current rule (per-commit cap, then day cap), no comment cap. */
export interface Variant { rule: "commitThenDay" | "dayOnly"; cap: number; factor: number; commentCap: boolean }

export function githubRaw(m: GithubMember, mode: Mode, dayCapOnRawTotal = false, variant?: Variant): RawMemberStats {
  const ccFactor = variant?.commentCap ? variant.factor : undefined;
  const values = m.commits.map((c) => ({ day: analysisDayOf(c.iso) ?? "", value: commitValue(c, mode, ccFactor).value }));
  const weightedAdditions = mode === "today"
    ? values.reduce((s, v) => s + v.value, 0)
    : variant?.rule === "dayOnly"
      ? capDayOnly(values, variant.cap, variant.factor)
      : capCommitsAndDays(values, dayCapOnRawTotal).total;
  let code = 0, comment = 0, blank = 0, additions = 0, deletions = 0;
  for (const c of m.commits) for (const f of c.files) {
    const k = classifyAddedLines(f.filename, f.lines);
    code += k.code; comment += k.comment; blank += k.blank;
    additions += f.lines.length; deletions += f.deletions ?? 0;
  }
  return {
    studentName: m.name, githubUsername: m.username,
    commits: m.commits.length, additions, deletions,
    commitDates: m.commits.map((c) => c.iso),
    codeLinesAdded: code, commentLinesAdded: comment, blankLinesAdded: blank,
    weightedAdditions, selfChurnRatio: 0, // synthetic data has no self-deleted lines
  };
}

export function scoreGithub(members: GithubMember[], mode: Mode, deadline: number, dayCapOnRawTotal = false, variant?: Variant): { raw: RawMemberStats[]; report: TeamReport<ScoredMember> } {
  const raw = members.map((m) => githubRaw(m, mode, dayCapOnRawTotal, variant));
  return { raw, report: computeTeamReport(raw, DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS, deadline) };
}

export function docsRaw(m: DocsMember, mode: Mode, opts?: DocsOptions): RawDocumentMemberStats {
  const total = m.inserts.reduce((s, i) => s + i.text.trim().length, 0);
  const common = { studentName: m.name, userId: m.userId, githubUsername: "", totalInsertedChars: total, totalDeletedChars: 0, selfDeletedChars: 0 };
  if (mode === "today") {
    // Simplified edit-type weight: an insert of SUBSTANTIVE_MIN_CHARS or more is substantive, shorter is a revision.
    let weighted = 0;
    const byDay: Record<string, number> = {};
    const sessions: string[] = [];
    for (const i of m.inserts) {
      const n = i.text.trim().length;
      weighted += n * (n >= SUBSTANTIVE_MIN_CHARS ? EDIT_TYPE_WEIGHT.substantive : EDIT_TYPE_WEIGHT.revision);
      byDay[i.day] = (byDay[i.day] ?? 0) + n;
      if (!sessions.includes(i.iso)) sessions.push(i.iso);
    }
    return { ...common, retainedChars: total, weightedRetainedChars: weighted, sessionCount: sessions.length, liveSessionCount: sessions.length, sessionDates: sessions, retainedCharsByDay: byDay };
  }
  const a = adjustDocsInserts(m.inserts, opts);
  const counted = Object.values(a.countedCharsByDay).reduce((s, v) => s + v, 0);
  return { ...common, retainedChars: counted, weightedRetainedChars: a.weightedChars, sessionCount: a.sessionDates.length, liveSessionCount: a.sessionDates.length, sessionDates: a.sessionDates, retainedCharsByDay: a.countedCharsByDay };
}

export function scoreDocs(members: DocsMember[], mode: Mode, deadline: number, opts?: DocsOptions): { raw: RawDocumentMemberStats[]; report: TeamReport<DocumentScoredMember> } {
  const raw = members.map((m) => docsRaw(m, mode, opts));
  return { raw, report: computeDocumentTeamReport(raw, undefined, DEFAULT_THRESHOLDS, deadline, undefined, 5) };
}
