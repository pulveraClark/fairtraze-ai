// Chart 13 of the evidence report: "Where the work came from (GitHub vs Documents)".
// Display only. It splits each member's printed Combined share into its GitHub and Documents parts with the
// same arithmetic as shareSegments.ts#splitShare (blend weight x that source's share). Nothing is recomputed
// from raw activity and nothing is stored; the two parts add up to the Combined number already in Table 1.
import type { EvidenceReportDto } from "@shared/evidenceReport";
import { pctText } from "./evidenceText";

export interface EvidenceChartRow {
  name: string;
  /** Points (0-100) of the member's combined share that came from GitHub. */
  githubPoints: number;
  /** Points (0-100) that came from Documents. */
  docsPoints: number;
  total: number;
}

export type EvidenceChartPlan =
  | { kind: "chart"; rows: EvidenceChartRow[]; scaleMax: number }
  | { kind: "note"; text: string };

export const EVIDENCE_CHART_TITLE = "Where the work came from (GitHub vs Documents)";

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Splits a printed Combined share into its GitHub part and its Documents part. The GitHub part is the member's
 * GitHub share x its blend weight; the Documents part is what is left, so the two ALWAYS add up to the Combined
 * number shown in Table 1 (no 0.1 rounding gap). Display only; shared by the evidence report and "My charts".
 */
export function splitCombinedParts(
  combinedPct: number,
  githubPct: number | null,
  githubWeightPct: number,
): { github: number; docs: number; total: number } {
  const total = round1(combinedPct);
  const github = Math.min(total, round1(((githubPct ?? 0) * githubWeightPct) / 100));
  const docs = round1(total - github);
  return { github, docs, total };
}

/** "7.7% from GitHub + 10.4% from Documents = 18.1%". */
export function splitPartsText(parts: { github: number; docs: number; total: number }): string {
  return `${pctText(parts.github)} from GitHub + ${pctText(parts.docs)} from Documents = ${pctText(parts.total)}`;
}

/** Caption under the figure; weights come from the report, never fixed numbers. */
export function evidenceChartCaption(weights: { githubPct: number; docsPct: number }): string {
  return `Each bar is the member's Combined share in Table 1, split into the part from GitHub (${weights.githubPct}% weight) and the part from Documents (${weights.docsPct}% weight).`;
}

export function planEvidenceChart(dto: Pick<EvidenceReportDto, "sourceType" | "weights" | "members">): EvidenceChartPlan {
  if (dto.sourceType === "GITHUB") return { kind: "note", text: "GitHub only: no comparison." };
  if (dto.sourceType === "EDITOR") return { kind: "note", text: "Documents only: no comparison." };
  const w = dto.weights;
  if (!w) return { kind: "note", text: "No comparison available." };
  if (w.docsPct === 0) return { kind: "note", text: "GitHub only: no comparison." };
  if (w.githubPct === 0) return { kind: "note", text: "Documents only: no comparison." };
  const rows = dto.members.map((m) => {
    const p = splitCombinedParts(m.combinedPct, m.githubPct, w.githubPct);
    return { name: m.name, githubPoints: p.github, docsPoints: p.docs, total: p.total };
  });
  const top = Math.max(0, ...rows.map((r) => r.total));
  const scaleMax = Math.max(10, Math.ceil(top / 5) * 5);
  return { kind: "chart", rows, scaleMax };
}
