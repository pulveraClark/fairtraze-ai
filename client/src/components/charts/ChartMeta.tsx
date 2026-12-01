import { createContext, useContext } from "react";

/** What every chart card shows about the data behind it. Set once by ChartPanel (header, and the enlarged view). */
export interface ChartMeta {
  /** ISO time of the analysis the charts are drawn from; null for live counts (admin). */
  analyzedAt: string | null;
  /** "outdated, re-analyze" sentence when the report is outdated; null otherwise. */
  outdatedNote: string | null;
}

const ChartMetaContext = createContext<ChartMeta>({ analyzedAt: null, outdatedNote: null });
export const ChartMetaProvider = ChartMetaContext.Provider;
export function useChartMeta(): ChartMeta {
  return useContext(ChartMetaContext);
}

/** Where a card sits in the panel: its id, its place in the grid (for the stagger), and whether it is the enlarged one. */
export interface ChartCell {
  id: string | null;
  index: number;
  enlarged: boolean;
  /** Opens this chart enlarged; null when the card is already enlarged or not in a panel. */
  onEnlarge: ((id: string) => void) | null;
}

const ChartCellContext = createContext<ChartCell>({ id: null, index: 0, enlarged: false, onEnlarge: null });
export const ChartCellProvider = ChartCellContext.Provider;
export function useChartCell(): ChartCell {
  return useContext(ChartCellContext);
}

export const OUTDATED_CHART_NOTE = "This report is outdated. Re-analyze to update the charts.";
