import { useChartCell } from "./ChartMeta";
import { TRACK, WHITE, INK, edgeFor } from "../../lib/chartColors";

// Horizontal stacked bars, one row per item, drawn with plain elements (no library). A number is written on a
// segment only when the segment is wide enough to hold it; every segment has a tooltip with its exact number,
// and the enlarged view writes all the numbers under each bar, so nothing depends on colour or on hovering.

export interface BarSeries {
  key: string;
  label: string;
  color: string;
  /** Colour of the number written on the segment (from lib/chartColors). */
  text?: string;
}

export interface BarRow {
  label: string;
  values: Record<string, number>;
}

/** A segment must be at least this share of the bar's full width to carry its own number. */
export const WIDE_SEGMENT_PERCENT = 12;

/** Which segments are wide enough for a label, given the row values. Pure, for tests. */
export function segmentWidths(values: Record<string, number>, series: BarSeries[], max: number): Array<{ key: string; value: number; widthPct: number; labelled: boolean }> {
  return series.map((s) => {
    const value = values[s.key] ?? 0;
    const widthPct = max > 0 ? (value / max) * 100 : 0;
    return { key: s.key, value, widthPct, labelled: value > 0 && widthPct >= WIDE_SEGMENT_PERCENT };
  });
}

/** Text on a segment: the series' own text colour when given, else white on dark / ink on light. */
function textOn(s: BarSeries): string {
  return s.text ?? (isDark(s.color) ? WHITE : INK);
}
function isDark(hex: string): boolean {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] < 140;
}

export function StackedBars({ rows, series, ariaLabel }: { rows: BarRow[]; series: BarSeries[]; ariaLabel: string }) {
  const { enlarged } = useChartCell();
  const totals = rows.map((r) => series.reduce((s, x) => s + (r.values[x.key] ?? 0), 0));
  const max = Math.max(1, ...totals);
  return (
    <div role="group" aria-label={ariaLabel}>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-800">
        {series.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ background: s.color, border: `1px solid ${edgeFor(s.color)}` }} />
            {s.label}
          </li>
        ))}
      </ul>
      <ul className="space-y-3">
        {rows.map((r, i) => {
          const text = series.map((s) => `${s.label} ${r.values[s.key] ?? 0}`).join(" · ");
          const segs = segmentWidths(r.values, series, max);
          return (
            <li key={r.label}>
              <div className="flex items-baseline justify-between gap-2 text-sm text-slate-900">
                <span className="min-w-0 [overflow-wrap:anywhere] font-medium">{r.label}</span>
                <span className="shrink-0 tabular-nums">{totals[i]}</span>
              </div>
              <div role="img" aria-label={`${r.label}: ${text}`} className="my-1 flex h-6 w-full overflow-hidden rounded" style={{ background: TRACK.fill, border: `1px solid ${TRACK.edge}` }}>
                {segs.map((g, k) => g.value > 0 && (
                  <span
                    key={g.key}
                    title={`${r.label}, ${series[k].label}: ${g.value}`}
                    className="relative flex min-w-0 items-center justify-center border-r border-white text-xs font-semibold tabular-nums last:border-r-0"
                    style={{ width: `${g.widthPct}%`, color: textOn(series[k]) }}
                  >
                    <span aria-hidden="true" className="ft-bar-grow absolute inset-0" style={{ background: series[k].color, boxShadow: `inset 0 0 0 1px ${edgeFor(series[k].color)}` }} />
                    <span className="ft-chart-fade relative">{g.labelled ? g.value : ""}</span>
                  </span>
                ))}
              </div>
              {enlarged && <p className="text-sm tabular-nums text-slate-800">{text}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
