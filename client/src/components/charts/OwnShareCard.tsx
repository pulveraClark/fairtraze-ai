import { useState } from "react";
import type { MemberChartDataDto } from "@shared/chartData";
import { ChartCard } from "./ChartCard";
import { UnitToggle, unitEmptyText, type TimeUnit } from "./UnitToggle";
import { CHART_SURFACE, EQUAL_LINE, MEMBER_TONES } from "../../lib/chartColors";
import { SHARE_TREND_HINT, NO_CURRENT_SHARE, OLDER_RULES_HIDDEN_NOTE } from "./ShareOverTimeCard";

// "My share over time": the member's OWN share, one point per analysis run (the last run of each day or week),
// so the right-hand end is the share the report already shows. The dashed line is an equal split. The SVG has no
// text (it is stretched to fit); every number is written under it and in the table. Display only.

const W = 600;
const H = 200;
const MIN_POINTS = 2;
// The member's own line: the darker outline shade of the first member tone (3:1 or more against the card).
const COLOR = MEMBER_TONES[0].edge;

const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Top of the chart: room for the line and for the equal-share line, in whole tens, at most 100. */
export function ownShareScaleMax(shares: number[], equalSharePct: number): number {
  const top = Math.max(equalSharePct, ...shares, 0);
  return Math.min(100, Math.max(10, Math.ceil((top * 1.15) / 10) * 10));
}

export function OwnShareCard({ data, title, help }: { data: MemberChartDataDto; title: string; help: string }) {
  const [unit, setUnit] = useState<TimeUnit>(() => (new Set(data.history.map((p) => p.day)).size >= 2 && new Set(data.weekHistory.map((p) => p.day)).size < 2 ? "day" : "week"));
  const points = unit === "week" ? data.weekHistory : data.history;
  const max = ownShareScaleMax(points.map((p) => p.sharePct), data.equalSharePct);
  const x = (i: number) => (points.length === 1 ? 0 : (i / (points.length - 1)) * W);
  const y = (v: number) => H - (Math.min(max, Math.max(0, v)) / max) * H;
  const latest = points.length ? points[points.length - 1].sharePct : null;
  const label = (day: string) => (unit === "week" ? `Week of ${dayLabel(day)}` : dayLabel(day));

  const note = data.olderRulesHidden ? OLDER_RULES_HIDDEN_NOTE : null;
  const noTrend = new Set(data.history.map((p) => p.day)).size < MIN_POINTS;
  const current = data.history.length ? data.history[data.history.length - 1].sharePct : null;

  if (noTrend) {
    if (current === null) return <ChartCard title={title} help={help} empty={NO_CURRENT_SHARE} sample="line" note={note}><span /></ChartCard>;
    return (
      <ChartCard title={title} help={help} note={note} table={{ caption: `${title}: your current share (percent)`, columns: ["Your share", "Equal share"], rows: [[`${current.toFixed(1)}%`, `${data.equalSharePct.toFixed(1)}%`]] }}>
        <p className="text-base font-semibold text-slate-900" data-testid="own-current-share">Your current share: {Math.round(current * 10) / 10}%. Equal share: {Math.round(data.equalSharePct * 10) / 10}%.</p>
        <p className="mt-2 text-xs text-slate-700" data-testid="share-trend-hint">{SHARE_TREND_HINT}</p>
      </ChartCard>
    );
  }

  const empty = points.length < MIN_POINTS
    ? unitEmptyText(unit)
    : null;

  const table = {
    caption: `${title}: your share per ${unit} (percent)`,
    columns: ["Analysis", "Your share"],
    rows: points.map((p) => [label(p.day), `${p.sharePct.toFixed(1)}%`]),
  };

  return (
    <ChartCard title={title} help={help} empty={empty} sample="line" table={table} note={note} controls={<UnitToggle unit={unit} onChange={setUnit} />}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-44 w-full rounded-lg" style={{ background: CHART_SURFACE }} role="img"
        aria-label={`${title}: ${latest === null ? "no share" : `${latest.toFixed(1)} percent`} at the latest analysis; an equal split is ${data.equalSharePct} percent`}>
        <g className="ft-area-reveal">
          <line x1="0" x2={W} y1={y(data.equalSharePct)} y2={y(data.equalSharePct)} stroke={EQUAL_LINE} strokeWidth="1.5" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
          <polyline points={points.map((p, i) => `${x(i)},${y(p.sharePct)}`).join(" ")} fill="none" stroke={COLOR} strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
      <div className="mt-1 flex justify-between text-xs tabular-nums text-slate-700">
        <span>{points.length ? label(points[0].day) : ""}</span>
        <span>{points.length ? label(points[points.length - 1].day) : ""}</span>
      </div>
      <p className="mt-1 text-xs text-slate-700">The dashed line marks an equal split ({data.equalSharePct}%). The scale goes up to {max}%.</p>

      <ul className="mt-3 space-y-1.5 text-sm text-slate-800">
        <li className="flex min-h-6 items-center gap-2">
          <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-sm" style={{ background: COLOR }} />
          <span className="min-w-0 flex-1">Your share at the latest analysis</span>
          <span className="shrink-0 font-medium tabular-nums">{latest === null ? "—" : `${latest.toFixed(1)}%`}</span>
        </li>
        <li className="flex min-h-6 items-center gap-2">
          <span aria-hidden="true" className="h-0 w-3 shrink-0 border-t-2 border-dashed border-slate-900" />
          <span className="min-w-0 flex-1">An equal split</span>
          <span className="shrink-0 font-medium tabular-nums">{data.equalSharePct.toFixed(1)}%</span>
        </li>
      </ul>
    </ChartCard>
  );
}
