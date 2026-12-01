import { Component, type ErrorInfo, type ReactNode } from "react";
import { CARD, FOCUS_LIGHT } from "../ui/styles";
import { InfoTip } from "../ui/InfoTip";
import { formatAnalyzedExact, formatLastAnalyzedShort } from "../../lib/analysisFreshness";
import { EmptyChartFrame, type SampleKind } from "./EmptyChartFrame";
import { useChartCell, useChartMeta } from "./ChartMeta";

export interface ChartTableData {
  caption: string;
  columns: string[];
  rows: Array<Array<string | number>>;
}

/** Plain table of the same numbers; shown when a chart cannot be drawn. */
export function ChartTable({ data }: { data: ChartTableData }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm tabular-nums">
        <caption className="sr-only">{data.caption}</caption>
        <thead>
          <tr>
            {data.columns.map((c) => (
              <th key={c} scope="col" className="border-b border-slate-300 px-2 py-1.5 font-semibold text-slate-900">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                j === 0
                  ? <th key={j} scope="row" className="border-b border-slate-200 px-2 py-1.5 font-normal text-slate-800">{cell}</th>
                  : <td key={j} className="border-b border-slate-200 px-2 py-1.5 text-slate-800">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface BoundaryProps { fallback: ReactNode; children: ReactNode }
/** One chart that throws never takes the panel down: its card shows the table instead. */
class ChartBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(_error: Error, _info: ErrorInfo) { /* the card already says what happened; nothing to log with student data */ }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

interface Props {
  title: string;
  /** What the chart means and does not mean (1-2 sentences, shown in the (?) tip). */
  help: ReactNode;
  /** Message instead of the chart when there is nothing to draw; null/undefined draws the chart. */
  empty?: string | null;
  /** The data is still loading: a quiet static placeholder (no spinner) instead of the chart. */
  loading?: boolean;
  /** The same numbers as a table, for when the chart fails to draw. */
  table?: ChartTableData;
  /** Optional short neutral badge under the title (e.g. "Signals, not scores"). */
  badge?: string;
  /** Always shown above the body (also while it is empty or loading), e.g. a Day/Week toggle that must never vanish. */
  controls?: ReactNode;
  /** Sample shape for the empty state. Pass it only for a real "no data yet" (not for a load error). */
  sample?: SampleKind;
  /** One small muted line under the body, shown in every state except loading (also when the chart is empty). */
  note?: string | null;
  children: ReactNode;
}

/** Quiet placeholder while data loads. Static, so it never moves. */
function Skeleton() {
  return (
    <div data-testid="chart-skeleton" role="status" aria-label="Loading" className="space-y-2" aria-live="polite">
      <div className="h-28 rounded-lg bg-slate-100" />
      <div className="h-3 w-2/3 rounded bg-slate-100" />
      <div className="h-3 w-1/2 rounded bg-slate-100" />
    </div>
  );
}

export function ChartCard({ title, help, empty, loading = false, table, badge, controls, sample, note, children }: Props) {
  const meta = useChartMeta();
  const cell = useChartCell();
  const body = loading ? <Skeleton /> : empty && sample ? <EmptyChartFrame kind={sample} message={empty} /> : empty ? (
    // Centred in the card, so a card with nothing to draw still looks deliberate next to the others.
    <div className="flex min-h-40 flex-1 items-center justify-center rounded-lg bg-slate-50 px-4 py-6 text-center">
      <p className="max-w-xs text-sm leading-relaxed text-slate-700" data-testid="chart-empty">{empty}</p>
    </div>
  ) : (
    <ChartBoundary
      fallback={
        <div data-testid="chart-fallback">
          <p className="mb-2 text-sm text-slate-700">This chart could not be drawn. Here are the numbers.</p>
          {table ? <ChartTable data={table} /> : null}
        </div>
      }
    >
      {children}
    </ChartBoundary>
  );
  return (
    <section className={`${CARD} ft-chart-card flex h-full flex-col p-4`} aria-label={title}>
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold leading-snug text-slate-900">{title}</h3>
          {badge && <span className="mt-1 inline-block rounded-full border border-slate-300 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-800">{badge}</span>}
        </div>
        <span className="flex shrink-0 items-center gap-1">
          <InfoTip label={`About ${title}`} portal>{help}</InfoTip>
          {cell.onEnlarge && cell.id && !cell.enlarged && !loading && !empty && (
            <button
              type="button"
              data-enlarge={cell.id}
              aria-label={`Enlarge ${title}`}
              onClick={() => cell.onEnlarge!(cell.id!)}
              className={`min-h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 ${FOCUS_LIGHT}`}
            >
              Enlarge
            </button>
          )}
        </span>
      </div>
      {cell.enlarged && (
        <div className="mb-3 space-y-1" data-testid="chart-status">
          {meta.analyzedAt && <p className="text-sm text-slate-700" title={formatAnalyzedExact(meta.analyzedAt)}>{formatLastAnalyzedShort(meta.analyzedAt)} ({formatAnalyzedExact(meta.analyzedAt)})</p>}
          {meta.outdatedNote && <p className="text-sm font-medium text-amber-900" role="note">{meta.outdatedNote}</p>}
        </div>
      )}
      {controls}
      <div className="flex min-h-0 flex-1 flex-col">{body}</div>
      {note && !loading && <p className="mt-2 text-xs text-slate-700" data-testid="chart-note">{note}</p>}
    </section>
  );
}
