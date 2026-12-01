// Inline-SVG donut. Every slice is also written out as text ("label: value (percent)") in a list beside it,
// so nothing depends on colour. No library.

export interface DonutSlice {
  label: string;
  value: number;
  /** A fill colour (hex). Always paired with the text in the legend. */
  color: string;
}

export function percentText(value: number, total: number): string {
  if (total <= 0) return "0%";
  const p = (value / total) * 100;
  return `${p >= 10 || Number.isInteger(p) ? Math.round(p) : p.toFixed(1)}%`;
}

const R = 40;
const C = 2 * Math.PI * R;

import { useChartCell } from "./ChartMeta";
import { TRACK, edgeFor } from "../../lib/chartColors";

export function Donut({ slices, centerLabel, ariaLabel, formatValue }: { slices: DonutSlice[]; centerLabel?: string; ariaLabel: string; formatValue?: (s: DonutSlice, total: number) => string }) {
  const { enlarged } = useChartCell();
  const total = slices.reduce((s, x) => s + x.value, 0);
  let offset = 0;
  return (
    <div className={`flex flex-col items-center gap-4 ${enlarged ? "md:flex-row md:justify-center" : ""}`}>
      <svg viewBox="0 0 100 100" className={`ft-donut-in shrink-0 ${enlarged ? "h-56 w-56" : "h-36 w-36"}`} role="img" aria-label={ariaLabel}>
        <circle cx="50" cy="50" r={R} fill="none" stroke={TRACK.fill} strokeWidth="14" />
        {total > 0 && slices.map((s) => {
          if (s.value <= 0) return null;
          const len = (s.value / total) * C;
          const el = (
            <circle
              key={s.label}
              cx="50" cy="50" r={R} fill="none" stroke={s.color} strokeWidth="14"
              strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset}
              transform="rotate(-90 50 50)"
            />
          );
          offset += len;
          return el;
        })}
        {/* A thin outline around the ring, so a light slice still shows against the card. */}
        <circle cx="50" cy="50" r={R + 7} fill="none" stroke={TRACK.edge} strokeWidth="0.6" />
        <circle cx="50" cy="50" r={R - 7} fill="none" stroke={TRACK.edge} strokeWidth="0.6" />
        <text x="50" y="50" textAnchor="middle" dominantBaseline="central" className="fill-slate-900 text-[16px] font-semibold tabular-nums">
          {centerLabel ?? total}
        </text>
      </svg>
      <ul className="w-full min-w-0 space-y-1.5 text-sm text-slate-800">
        {slices.map((s) => (
          <li key={s.label} className="flex min-h-6 items-center gap-2">
            <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-sm" style={{ background: s.color, border: `1px solid ${edgeFor(s.color)}` }} />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{s.label}</span>
            <span className="shrink-0 font-medium tabular-nums">{formatValue ? formatValue(s, total) : `${s.value} (${percentText(s.value, total)})`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
