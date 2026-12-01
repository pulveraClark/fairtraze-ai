import { useChartCell } from "./ChartMeta";

// Horizontal stacked bars, one row per item, drawn with plain elements (no library). A number is written on a
// segment only when the segment is wide enough to hold it; every segment has a tooltip with its exact number,
// and the enlarged view writes all the numbers under each bar, so nothing depends on colour or on hovering.

export interface BarSeries {
  key: string;
  label: string;
  color: string;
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

export function StackedBars({ rows, series, ariaLabel }: { rows: BarRow[]; series: BarSeries[]; ariaLabel: string }) {
  const { enlarged } = useChartCell();
  const totals = rows.map((r) => series.reduce((s, x) => s + (r.values[x.key] ?? 0), 0));
  const max = Math.max(1, ...totals);
  return (
    <div role="group" aria-label={ariaLabel}>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-800">
        {series.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ background: s.color }} />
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
              <div role="img" aria-label={`${r.label}: ${text}`} className="my-1 flex h-6 w-full overflow-hidden rounded bg-slate-100">
                {segs.map((g, k) => g.value > 0 && (
                  <span
                    key={g.key}
                    title={`${r.label}, ${series[k].label}: ${g.value}`}
                    className="relative flex min-w-0 items-center justify-center border-r border-white text-xs font-semibold tabular-nums text-white last:border-r-0"
                    style={{ width: `${g.widthPct}%` }}
                  >
                    <span aria-hidden="true" className="ft-bar-grow absolute inset-0" style={{ background: series[k].color }} />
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
