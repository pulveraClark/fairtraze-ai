import { Component, type ErrorInfo, type ReactNode } from "react";
import { CARD } from "../ui/styles";
import { InfoTip } from "../ui/InfoTip";
import { formatAnalyzedExact, formatLastAnalyzedShort } from "../../lib/analysisFreshness";
import { useChartMeta } from "./ChartMeta";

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
  /** The same numbers as a table, for when the chart fails to draw. */
  table?: ChartTableData;
  children: ReactNode;
}

export function ChartCard({ title, help, empty, table, children }: Props) {
  const meta = useChartMeta();
  const body = empty ? (
    <p className="rounded-lg bg-slate-50 px-3 py-4 text-sm text-slate-700" data-testid="chart-empty">{empty}</p>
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
    <section className={`${CARD} h-full p-4`} aria-label={title}>
      <div className="mb-1 flex items-start justify-between gap-2">
        <h3 className="text-base font-semibold leading-snug text-slate-900">{title}</h3>
        <InfoTip label={`About ${title}`}>{help}</InfoTip>
      </div>
      {meta.analyzedAt && (
        <p className="mb-2 text-xs text-slate-700" title={formatAnalyzedExact(meta.analyzedAt)}>{formatLastAnalyzedShort(meta.analyzedAt)}</p>
      )}
      {meta.outdatedNote && (
        <p className="mb-2 text-xs font-medium text-amber-900" role="note">{meta.outdatedNote}</p>
      )}
      {body}
    </section>
  );
}
