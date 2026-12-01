import { createContext, useContext } from "react";

/** What every chart card shows about the data behind it. Set once by ChartPanel. */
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

export const OUTDATED_CHART_NOTE = "This report is outdated. Re-analyze to update the charts.";
