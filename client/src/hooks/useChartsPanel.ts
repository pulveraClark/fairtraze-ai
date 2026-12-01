import { useCallback, useEffect, useRef, useState } from "react";

// "View charts" panel state, kept in the URL as ?charts=1 so the browser's Back button closes it.
// Opening pushes one history entry; Close and Esc call history.back() when we pushed it (so Back and Close
// agree and no stray entry is left). A page loaded with ?charts=1 opens the panel directly; closing that
// one replaces the URL instead (there is no earlier entry of ours to go back to). Display only.

export const CHARTS_PARAM = "charts";

export function hasChartsParam(search: string): boolean {
  return new URLSearchParams(search).get(CHARTS_PARAM) === "1";
}

/** The same address with ?charts=1 set or removed; every other parameter (?tab=, ?task=...) is kept. */
export function withChartsParam(href: string, on: boolean): string {
  const url = new URL(href, "http://localhost");
  if (on) url.searchParams.set(CHARTS_PARAM, "1");
  else url.searchParams.delete(CHARTS_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}

export interface ChartsPanelState {
  open: boolean;
  openPanel: () => void;
  closePanel: () => void;
}

export function useChartsPanel(): ChartsPanelState {
  const [open, setOpen] = useState(() => typeof window !== "undefined" && hasChartsParam(window.location.search));
  const pushed = useRef(false);

  const openPanel = useCallback(() => {
    window.history.pushState(window.history.state, "", withChartsParam(window.location.href, true));
    pushed.current = true;
    setOpen(true);
  }, []);

  const closePanel = useCallback(() => {
    if (pushed.current) {
      window.history.back(); // the popstate handler below closes the panel
      return;
    }
    window.history.replaceState(window.history.state, "", withChartsParam(window.location.href, false));
    setOpen(false);
  }, []);

  useEffect(() => {
    const onPop = () => {
      const on = hasChartsParam(window.location.search);
      if (!on) pushed.current = false;
      setOpen(on);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  return { open, openPanel, closePanel };
}
