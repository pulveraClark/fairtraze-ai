import { HEALTHY_GINI_THRESHOLD, MODERATE_RISK_GINI_THRESHOLD } from "@shared/scoring";
import type { TeamHealth } from "@shared/types";

// The ONE wording function behind the instructor's Team health popover (group card and report header), so both
// always say the same. Display only: it explains numbers that are already computed. The state comes from the
// code-computed `teamHealth` label (never recomputed from Gini here), so a Gini of exactly 0.2 or 0.4 follows the
// scorer. Band numbers come from the shared constants. Never shown to students or leaders (they have
// `studentBalanceReason` in studentDisplay.ts, which carries no Gini, band, risk word or name).
//
// Combined groups: each member's share here is the OVERALL contribution share (the GitHub/Docs blend), so the
// largest and smallest share are overall shares, not one source's.

export const TEAM_HEALTH_FOOTER = "Instructor only. A signal to review, not a grade.";
export const NOT_RATED_HEADLINE = "Not enough activity to rate yet.";
export const NOT_RATED_DETAIL = "The rating appears after an analysis with enough activity.";

export interface ShareInput { name: string; /** 0-1 overall share */ share: number }

export interface TeamHealthReasonInput {
  teamHealth: TeamHealth | null;
  gini: number | null;
  /** True while the group has no recorded activity. */
  noActivity?: boolean;
  shares: readonly ShareInput[];
  memberCount: number;
}

export interface ScaleSegment { health: TeamHealth; label: string; from: number; to: number | null }

export interface TeamHealthReason {
  rated: boolean;
  headline: string;
  /** e.g. "Gini 0.449 (0.4 or above)." null when not rated. */
  giniLine: string | null;
  /** Scale bar: the three bands, and the marker as a 0-1 fraction of the bar (null when not rated). */
  scale: { segments: ScaleSegment[]; marker: number | null } | null;
  rows: Array<{ label: string; value: string }>;
  footer: string;
}

const HEADLINE: Record<TeamHealth, string> = {
  "High Risk": "High risk: contributions are very uneven.",
  "Moderate Risk": "Moderate: some members contribute more than others.",
  Healthy: "Healthy: contributions are fairly even.",
};

/** The scale ends at one band width above the High risk start (0.6), so the last band has room; larger values pin to the end. */
const SCALE_MAX = MODERATE_RISK_GINI_THRESHOLD + (MODERATE_RISK_GINI_THRESHOLD - HEALTHY_GINI_THRESHOLD);

export const fmtPct = (percent: number): string => `${+percent.toFixed(1)}%`;

function rangeText(health: TeamHealth): string {
  if (health === "Healthy") return `below ${HEALTHY_GINI_THRESHOLD}`;
  if (health === "Moderate Risk") return `${HEALTHY_GINI_THRESHOLD} to below ${MODERATE_RISK_GINI_THRESHOLD}`;
  return `${MODERATE_RISK_GINI_THRESHOLD} or above`;
}

/** Name(s) at the extreme share: the first by name order, plus "and N more" for ties (equal at one decimal of a percent). */
function extreme(shares: readonly ShareInput[], pick: "max" | "min"): string | null {
  if (shares.length === 0) return null;
  const pct = (s: ShareInput) => +(s.share * 100).toFixed(1);
  const target = pick === "max" ? Math.max(...shares.map(pct)) : Math.min(...shares.map(pct));
  const tied = shares.filter((s) => pct(s) === target).map((s) => s.name).sort((a, b) => a.localeCompare(b));
  return `${tied[0]}${tied.length > 1 ? ` and ${tied.length - 1} more` : ""}, ${fmtPct(target)}`;
}

export function teamHealthReason(input: TeamHealthReasonInput): TeamHealthReason {
  const { teamHealth, gini, noActivity, shares, memberCount } = input;
  if (noActivity || !teamHealth || gini === null || !Number.isFinite(gini)) {
    return { rated: false, headline: NOT_RATED_HEADLINE, giniLine: NOT_RATED_DETAIL, scale: null, rows: [], footer: TEAM_HEALTH_FOOTER };
  }
  const rows: Array<{ label: string; value: string }> = [];
  const largest = extreme(shares, "max");
  const smallest = extreme(shares, "min");
  if (largest) rows.push({ label: "Largest share", value: largest });
  if (smallest) rows.push({ label: "Smallest share", value: smallest });
  if (memberCount > 0) rows.push({ label: "Equal share", value: fmtPct(100 / memberCount) });
  return {
    rated: true,
    headline: HEADLINE[teamHealth],
    giniLine: `Gini ${gini.toFixed(3)} (${rangeText(teamHealth)}).`,
    scale: {
      segments: [
        { health: "Healthy", label: "Healthy", from: 0, to: HEALTHY_GINI_THRESHOLD },
        { health: "Moderate Risk", label: "Moderate", from: HEALTHY_GINI_THRESHOLD, to: MODERATE_RISK_GINI_THRESHOLD },
        { health: "High Risk", label: "High risk", from: MODERATE_RISK_GINI_THRESHOLD, to: null },
      ],
      marker: Math.min(Math.max(gini, 0), SCALE_MAX) / SCALE_MAX,
    },
    rows,
    footer: TEAM_HEALTH_FOOTER,
  };
}
