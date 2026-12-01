import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Modal } from "../ui/Modal";
import { FOCUS_LIGHT } from "../ui/styles";
import { LastAnalyzed } from "../LastAnalyzed";
import { ChartCellProvider, ChartMetaProvider, type ChartMeta } from "./ChartMeta";

export const CHARTS_BUTTON_LABEL = "View charts";

export interface ChartCardDef {
  id: string;
  title: string;
  /** The card (a ChartCard inside). It is rendered in the grid and, enlarged, on its own. */
  node: ReactNode;
}

/** What a page's hook gives the panel for Enlarge and Back (see useChartsPanel). */
export interface ChartNav {
  chartId: string | null;
  onEnlarge: (id: string) => void;
  onBack: () => void;
}

interface Props extends ChartNav {
  open: boolean;
  onClose: () => void;
  /** The "View charts" button that opened the panel; focus returns to it. */
  restoreFocusTo?: HTMLElement | null;
  title?: string;
  meta: ChartMeta;
  cards: ChartCardDef[];
}

/**
 * Charts panel, the same for every role: one header (title, last analyzed, outdated note) and a grid of equal
 * cards, or one chart enlarged with "Back to all charts". Built on Modal: focus trap, Esc, scroll lock, focus
 * return, role=dialog, never printed. An unknown chart id shows the grid.
 */
export function ChartPanel({ open, onClose, restoreFocusTo, title = "Charts", meta, cards, chartId, onEnlarge, onBack }: Props) {
  const metaValue = useMemo(() => meta, [meta]);
  const enlarged = chartId ? cards.find((c) => c.id === chartId) ?? null : null;
  const backRef = useRef<HTMLButtonElement>(null);
  const lastEnlarged = useRef<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  // Focus: into "Back to all charts" when a chart opens; back to that card's Enlarge button when it closes.
  useEffect(() => {
    if (enlarged) {
      lastEnlarged.current = enlarged.id;
      backRef.current?.focus();
    } else if (lastEnlarged.current) {
      const id = lastEnlarged.current;
      lastEnlarged.current = null;
      const btn = Array.from(gridRef.current?.querySelectorAll<HTMLElement>("[data-enlarge]") ?? []).find((b) => b.dataset.enlarge === id);
      btn?.focus();
    }
  }, [enlarged]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="xl"
      panelClassName="ft-chart-panel"
      headerClassName="ft-chart-header"
      scrimClassName="ft-chart-scrim"
      restoreFocusTo={restoreFocusTo}
      heading={
        <div>
          <h2 className="text-lg font-semibold leading-snug text-slate-900">{title}</h2>
          {meta.analyzedAt && <LastAnalyzed analyzedAt={meta.analyzedAt} variant="student" />}
          {meta.outdatedNote && <p className="text-xs font-medium text-amber-900" role="note">{meta.outdatedNote}</p>}
        </div>
      }
    >
      <ChartMetaProvider value={metaValue}>
        {enlarged ? (
          <div key={`big-${enlarged.id}`} className="ft-chart-fade space-y-3" data-testid="chart-enlarged">
            <button
              ref={backRef}
              type="button"
              onClick={onBack}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 ${FOCUS_LIGHT}`}
            >
              <span aria-hidden="true">←</span> Back to all charts
            </button>
            <ChartCellProvider value={{ id: enlarged.id, index: 0, enlarged: true, onEnlarge: null }}>{enlarged.node}</ChartCellProvider>
          </div>
        ) : (
          <div ref={gridRef} key="grid" className="ft-chart-grid ft-chart-fade" data-testid="chart-grid">
            {cards.map((c, i) => (
              <div key={c.id} className="ft-chart-card-wrap" style={{ ["--i" as string]: i }}>
                <ChartCellProvider value={{ id: c.id, index: i, enlarged: false, onEnlarge }}>{c.node}</ChartCellProvider>
              </div>
            ))}
          </div>
        )}
      </ChartMetaProvider>
    </Modal>
  );
}
