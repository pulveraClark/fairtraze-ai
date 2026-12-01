import { useId } from "react";
import type { EvidenceReportDto } from "@shared/evidenceReport";
import { EVIDENCE_CHART_TITLE, evidenceChartCaption, planEvidenceChart, splitPartsText } from "../lib/evidenceChart";

// Chart 13: black, white and grey only. Solid = GitHub, hatched = Documents; the numbers are written beside
// each bar, so nothing depends on colour. Inline SVG, no library. Evidence, not a grade.

const INK = "#111111";
const GREY = "#555555";
const W = 300; // viewBox width; the svg is drawn at 3in, so the hatch is never stretched
const H = 12;

export function EvidenceSourceChart({ dto, compact }: { dto: Pick<EvidenceReportDto, "sourceType" | "weights" | "members">; compact: boolean }) {
  const plan = planEvidenceChart(dto);
  const patternId = `ft-hatch-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const rowH = compact ? "0.14in" : "0.19in";

  return (
    <section aria-label={EVIDENCE_CHART_TITLE} data-testid="evidence-source-chart" style={{ marginTop: "0.14in", breakInside: "avoid" }}>
      <p style={{ margin: "0 0 0.04in", fontWeight: 400 }}>
        <strong style={{ fontWeight: 700 }}>Figure 1.</strong> {EVIDENCE_CHART_TITLE}
      </p>
      {plan.kind === "note" ? (
        <p data-testid="evidence-chart-note" style={{ margin: 0, fontSize: "9.5pt", color: GREY }}>{plan.text}</p>
      ) : (
        <>
          <div style={{ display: "flex", gap: "0.2in", fontSize: "8.5pt", color: GREY, marginBottom: "0.03in", alignItems: "center" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.05in" }}>
              <svg width="14" height="9" aria-hidden="true"><rect width="14" height="9" fill={INK} /></svg>GitHub
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.05in" }}>
              <svg width="14" height="9" aria-hidden="true">
                <defs>
                  <pattern id={`${patternId}-key`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <rect width="4" height="4" fill="#ffffff" />
                    <line x1="0" y1="0" x2="0" y2="4" stroke={INK} strokeWidth="2" />
                  </pattern>
                </defs>
                <rect width="14" height="9" fill={`url(#${patternId}-key)`} stroke={INK} strokeWidth="1" />
              </svg>
              Documents
            </span>
          </div>
          <p data-testid="evidence-chart-caption" style={{ margin: "0 0 0.04in", fontSize: "8.5pt", color: GREY }}>
            {evidenceChartCaption(dto.weights as { githubPct: number; docsPct: number })}
          </p>
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <caption style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{EVIDENCE_CHART_TITLE}</caption>
            <tbody>
              {plan.rows.map((r, i) => {
                const g = (r.githubPoints / plan.scaleMax) * W;
                const d = (r.docsPoints / plan.scaleMax) * W;
                const label = splitPartsText({ github: r.githubPoints, docs: r.docsPoints, total: r.total });
                return (
                  <tr key={`${r.name}-${i}`} style={{ breakInside: "avoid" }}>
                    <td style={{ paddingRight: "0.12in", whiteSpace: "nowrap", height: rowH }}>{r.name}</td>
                    <td style={{ width: "3in", height: rowH }}>
                      <svg width="3in" height={`${H}px`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} style={{ display: "block" }}>
                        <defs>
                          <pattern id={`${patternId}-${i}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                            <rect width="4" height="4" fill="#ffffff" />
                            <line x1="0" y1="0" x2="0" y2="4" stroke={INK} strokeWidth="2" />
                          </pattern>
                        </defs>
                        <line x1="0" y1={H} x2={W} y2={H} stroke="#d4d4d4" strokeWidth="1" />
                        {g > 0 && <rect x="0" y="1" width={g} height={H - 2} fill={INK} />}
                        {d > 0 && <rect x={g} y="1" width={d} height={H - 2} fill={`url(#${patternId}-${i})`} stroke={INK} strokeWidth="1" />}
                      </svg>
                    </td>
                    <td style={{ paddingLeft: "0.1in", fontSize: "9pt", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                      {label}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
