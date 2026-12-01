// Inline-SVG horizontal stacked bars, one row per item. The numbers are written under each bar as text
// ("Active 5 · Pending 1"), so nothing depends on colour. No library.

export interface BarSeries {
  key: string;
  label: string;
  color: string;
}

export interface BarRow {
  label: string;
  values: Record<string, number>;
}

export function StackedBars({ rows, series, ariaLabel }: { rows: BarRow[]; series: BarSeries[]; ariaLabel: string }) {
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
          let x = 0;
          const text = series.map((s) => `${s.label} ${r.values[s.key] ?? 0}`).join(" · ");
          return (
            <li key={r.label}>
              <div className="flex items-baseline justify-between gap-2 text-sm text-slate-900">
                <span className="min-w-0 [overflow-wrap:anywhere] font-medium">{r.label}</span>
                <span className="shrink-0 tabular-nums">{totals[i]}</span>
              </div>
              <svg viewBox="0 0 100 8" preserveAspectRatio="none" className="my-1 h-3 w-full" role="img" aria-label={`${r.label}: ${text}`}>
                <rect x="0" y="0" width="100" height="8" fill="#f1f5f9" />
                {series.map((s) => {
                  const v = r.values[s.key] ?? 0;
                  if (v <= 0) return null;
                  const w = (v / max) * 100;
                  const el = <rect key={s.key} x={x} y="0" width={w} height="8" fill={s.color} stroke="#ffffff" strokeWidth="0.3" />;
                  x += w;
                  return el;
                })}
              </svg>
              <p className="text-xs tabular-nums text-slate-700">{text}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
