import { useCallback, useEffect, useRef, useState } from "react";

// "View charts" panel state, kept in the URL so the browser's Back button works the way people expect:
//   ?charts=1               the panel (grid of charts)
//   ?charts=1&chart=<id>    one chart enlarged inside the panel
// Opening pushes one history entry; Enlarge pushes a second. Back from an enlarged chart returns to the grid
// first, the next Back closes the panel. Close and Esc undo every entry we pushed in one step (history.go(-n)),
// so they never add an entry of their own. A page loaded with ?charts=1 (or &chart=) opens directly; with no
// earlier entry of ours, closing replaces the URL instead. Other parameters (?tab=, ?task=...) are kept.
// Display only.

export const CHARTS_PARAM = "charts";
export const CHART_PARAM = "chart";

export function hasChartsParam(search: string): boolean {
  return new URLSearchParams(search).get(CHARTS_PARAM) === "1";
}

/** The enlarged chart id in a query string, or null. Only meaningful while ?charts=1 is set. */
export function chartIdFromSearch(search: string): string | null {
  const p = new URLSearchParams(search);
  const id = p.get(CHART_PARAM);
  return p.get(CHARTS_PARAM) === "1" && id ? id : null;
}

/** The same address with ?charts=1 (and optionally &chart=<id>) set, or both removed. Every other parameter is kept. */
export function withChartsParam(href: string, on: boolean, chartId: string | null = null): string {
  const url = new URL(href, "http://localhost");
  if (on) {
    url.searchParams.set(CHARTS_PARAM, "1");
    if (chartId) url.searchParams.set(CHART_PARAM, chartId); else url.searchParams.delete(CHART_PARAM);
  } else {
    url.searchParams.delete(CHARTS_PARAM);
    url.searchParams.delete(CHART_PARAM);
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export interface ChartsPanelState {
  open: boolean;
  /** The enlarged chart's id, or null for the grid. An id the panel does not know shows the grid. */
  chartId: string | null;
  openPanel: () => void;
  closePanel: () => void;
  openChart: (id: string) => void;
  backToGrid: () => void;
}

export function useChartsPanel(): ChartsPanelState {
  const [open, setOpen] = useState(() => typeof window !== "undefined" && hasChartsParam(window.location.search));
  const [chartId, setChartId] = useState<string | null>(() => (typeof window === "undefined" ? null : chartIdFromSearch(window.location.search)));
  // How many history entries this hook pushed and that are still behind us, and whether the top one is the chart's.
  const pushed = useRef(0);
  const chartPushed = useRef(false);
  const closing = useRef(false);

  const openPanel = useCallback(() => {
    window.history.pushState(window.history.state, "", withChartsParam(window.location.href, true));
    pushed.current += 1;
    setChartId(null);
    setOpen(true);
  }, []);

  const openChart = useCallback((id: string) => {
    window.history.pushState(window.history.state, "", withChartsParam(window.location.href, true, id));
    pushed.current += 1;
    chartPushed.current = true;
    setChartId(id);
  }, []);

  const backToGrid = useCallback(() => {
    if (chartPushed.current) {
      window.history.back(); // the popstate handler returns to the grid
      return;
    }
    window.history.replaceState(window.history.state, "", withChartsParam(window.location.href, true));
    setChartId(null);
  }, []);

  const closePanel = useCallback(() => {
    if (pushed.current > 0) {
      closing.current = true;
      window.history.go(-pushed.current); // undo what we pushed; the popstate handler closes the panel
      return;
    }
    window.history.replaceState(window.history.state, "", withChartsParam(window.location.href, false));
    setChartId(null);
    setOpen(false);
  }, []);

  useEffect(() => {
    const onPop = () => {
      const on = hasChartsParam(window.location.search);
      if (closing.current) {
        // Closing from a page that was loaded with ?charts=1: the entry we landed on still carries it.
        closing.current = false;
        pushed.current = 0;
        chartPushed.current = false;
        if (on) window.history.replaceState(window.history.state, "", withChartsParam(window.location.href, false));
        setChartId(null);
        setOpen(false);
        return;
      }
      if (!on) {
        pushed.current = 0;
        chartPushed.current = false;
      } else if (!chartIdFromSearch(window.location.search) && chartPushed.current) {
        chartPushed.current = false;
        pushed.current = Math.max(0, pushed.current - 1);
      }
      setOpen(on);
      setChartId(on ? chartIdFromSearch(window.location.search) : null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  return { open, chartId, openPanel, closePanel, openChart, backToGrid };
}
