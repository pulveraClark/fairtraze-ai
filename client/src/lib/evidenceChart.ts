// Chart 13 of the evidence report: "Where the work came from (GitHub vs Documents)".
// Display only. It splits each member's printed Combined share into its GitHub and Documents parts with the
// same arithmetic as shareSegments.ts#splitShare (blend weight x that source's share). Nothing is recomputed
// from raw activity and nothing is stored; the two parts add up to the Combined number already in Table 1.
import type { EvidenceReportDto } from "@shared/evidenceReport";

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

export function planEvidenceChart(dto: Pick<EvidenceReportDto, "sourceType" | "weights" | "members">): EvidenceChartPlan {
  if (dto.sourceType === "GITHUB") return { kind: "note", text: "GitHub only: no comparison." };
  if (dto.sourceType === "EDITOR") return { kind: "note", text: "Documents only: no comparison." };
  const w = dto.weights;
  if (!w) return { kind: "note", text: "No comparison available." };
  if (w.docsPct === 0) return { kind: "note", text: "GitHub only: no comparison." };
  if (w.githubPct === 0) return { kind: "note", text: "Documents only: no comparison." };
  const rows = dto.members.map((m) => {
    const githubPoints = ((m.githubPct ?? 0) * w.githubPct) / 100;
    const docsPoints = ((m.docsPct ?? 0) * w.docsPct) / 100;
    return { name: m.name, githubPoints, docsPoints, total: githubPoints + docsPoints };
  });
  const top = Math.max(0, ...rows.map((r) => r.total));
  const scaleMax = Math.max(10, Math.ceil(top / 5) * 5);
  return { kind: "chart", rows, scaleMax };
}
