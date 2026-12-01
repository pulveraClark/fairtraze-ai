import { useMemo, useState } from "react";
import type { ChartDataDto } from "@shared/chartData";
import { ChartCard } from "./ChartCard";
import { CHART_COLORS } from "./Donut";
import { stackBands } from "../../lib/chartData";
import { FOCUS_LIGHT } from "../ui/styles";

// Stacked area of each member's share over time, one point per analysis run (the last run of each day or
// week), so the right-hand end is the share the report already shows. Dashed lines mark an equal split.
// The SVG has no text (it is stretched to fit); every number is written in the list and table beside it.

const W = 600;
const H = 200;
const MIN_POINTS = 2;

const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function ShareOverTimeCard({ data, title, help }: { data: ChartDataDto; title: string; help: string }) {
  const [unit, setUnit] = useState<"week" | "day">("week");
  const points = unit === "week" ? data.weekHistory : data.history;
  const bands = useMemo(() => stackBands(data, points), [data, points]);
  const n = data.members.length;
  const x = (i: number) => (points.length === 1 ? 0 : (i / (points.length - 1)) * W);
  const y = (v: number) => H - (Math.min(100, Math.max(0, v)) / 100) * H;

  const empty = n === 0 || points.length < MIN_POINTS
    ? `Not enough history yet. Check again after the next analysis on a different ${unit === "week" ? "week" : "day"}.`
    : null;

  const table = {
    caption: `${title}: share per ${unit === "week" ? "week" : "day"} (percent)`,
    columns: ["Member", ...points.map((p) => (unit === "week" ? `Week of ${dayLabel(p.day)}` : dayLabel(p.day)))],
    rows: bands.map((b) => [b.name, ...points.map((p) => `${(p.shares[String(b.userId)] ?? 0).toFixed(1)}%`)]),
  };

  return (
    <ChartCard title={title} help={help} empty={empty} table={table}>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm text-slate-800">
        <span className="font-medium">By</span>
        {(["week", "day"] as const).map((u) => (
          <button
            key={u}
            type="button"
            aria-pressed={unit === u}
            onClick={() => setUnit(u)}
            className={`min-h-9 rounded-lg border px-3 text-sm font-medium ${FOCUS_LIGHT} ${unit === u ? "border-indigo-700 bg-indigo-700 text-white" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"}`}
          >
            {u === "week" ? "Week" : "Day"}
          </button>
        ))}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-44 w-full rounded-lg bg-slate-50" role="img"
        aria-label={`${title}: ${bands.map((b) => `${b.name} ${b.latest === null ? "no share" : `${b.latest.toFixed(1)} percent`}`).join(", ")} at the latest analysis`}>
        <g className="ft-area-reveal">
        {bands.map((b, k) => {
          const top = b.points.map((p, i) => `${x(i)},${y(p.upper)}`);
          const bottom = [...b.points].map((p, i) => `${x(i)},${y(p.lower)}`).reverse();
          return <polygon key={b.userId} points={[...top, ...bottom].join(" ")} fill={CHART_COLORS[k % CHART_COLORS.length]} fillOpacity="0.85" stroke="#ffffff" strokeWidth="1" vectorEffect="non-scaling-stroke" />;
        })}
        {n > 1 && Array.from({ length: n - 1 }, (_, i) => (
          <line key={i} x1="0" x2={W} y1={y(((i + 1) / n) * 100)} y2={y(((i + 1) / n) * 100)} stroke="#0f172a" strokeWidth="1.5" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
        ))}
        </g>
      </svg>
      <div className="mt-1 flex justify-between text-xs tabular-nums text-slate-700">
        <span>{points.length ? (unit === "week" ? `Week of ${dayLabel(points[0].day)}` : dayLabel(points[0].day)) : ""}</span>
        <span>{points.length ? (unit === "week" ? `Week of ${dayLabel(points[points.length - 1].day)}` : dayLabel(points[points.length - 1].day)) : ""}</span>
      </div>
      <p className="mt-1 text-xs text-slate-700">Bands add up to 100%. Dashed lines mark an equal split ({data.equalSharePct}% each).</p>

      <ul className="mt-3 space-y-1.5 text-sm text-slate-800">
        {bands.map((b, k) => (
          <li key={b.userId} className="flex min-h-6 items-center gap-2">
            <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-sm" style={{ background: CHART_COLORS[k % CHART_COLORS.length] }} />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{b.name}</span>
            <span className="shrink-0 font-medium tabular-nums">{b.latest === null ? "—" : `${b.latest.toFixed(1)}%`}</span>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}
