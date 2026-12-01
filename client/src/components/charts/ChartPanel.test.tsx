import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, act, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef } from "react";
import { ChartPanel } from "./ChartPanel";
import { ChartsButton } from "./ChartsButton";
import { ChartCard } from "./ChartCard";
import { Donut, percentText } from "./Donut";
import { segmentWidths, StackedBars } from "./StackedBars";
import { useChartsPanel, hasChartsParam, chartIdFromSearch, withChartsParam } from "../../hooks/useChartsPanel";
import { OUTDATED_CHART_NOTE } from "./ChartMeta";

function Boom(): never { throw new Error("draw failed"); }

function Harness({ five = false }: { five?: boolean }) {
  const { open, chartId, openPanel, closePanel, openChart, backToGrid } = useChartsPanel();
  const btn = useRef<HTMLButtonElement>(null);
  const cards = [
    { id: "good", title: "Good chart", node: (
      <ChartCard title="Good chart" help="Shows recorded activity, not quality.">
        <Donut ariaLabel="demo" slices={[{ label: "Met", value: 3, color: "#4338ca" }, { label: "Not found", value: 1, color: "#475569" }]} />
      </ChartCard>
    ) },
    { id: "broken", title: "Broken chart", node: (
      <ChartCard title="Broken chart" help="x" table={{ caption: "Numbers", columns: ["Name", "Count"], rows: [["Ana", 4]] }}><Boom /></ChartCard>
    ) },
    { id: "waiting", title: "Waiting chart", node: <ChartCard title="Waiting chart" help="x" loading><span /></ChartCard> },
    ...(five ? [
      { id: "d", title: "Chart D", node: <ChartCard title="Chart D" help="x"><span>d</span></ChartCard> },
      { id: "e", title: "Chart E", node: <ChartCard title="Chart E" help="x"><span>e</span></ChartCard> },
    ] : []),
  ];
  return (
    <div>
      <ChartsButton ref={btn} onClick={openPanel} expanded={open} />
      <ChartPanel
        open={open}
        onClose={closePanel}
        restoreFocusTo={btn.current}
        meta={{ analyzedAt: new Date(Date.now() - 3 * 3600_000).toISOString(), outdatedNote: OUTDATED_CHART_NOTE }}
        cards={cards}
        chartId={chartId}
        onEnlarge={openChart}
        onBack={backToGrid}
      />
    </div>
  );
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 60)); }); // jsdom fires popstate asynchronously

afterEach(() => { window.history.replaceState(null, "", "/"); });

describe("charts URL helpers", () => {
  it("adds and removes ?charts=1 and &chart=, keeping the other parameters", () => {
    expect(withChartsParam("/group/5?tab=report&task=3", true)).toBe("/group/5?tab=report&task=3&charts=1");
    expect(withChartsParam("/group/5?tab=report", true, "a")).toBe("/group/5?tab=report&charts=1&chart=a");
    expect(withChartsParam("/group/5?tab=report&charts=1&chart=a", false)).toBe("/group/5?tab=report");
    expect(hasChartsParam("?charts=1")).toBe(true);
    expect(hasChartsParam("?charts=0")).toBe(false);
    expect(chartIdFromSearch("?charts=1&chart=a")).toBe("a");
    expect(chartIdFromSearch("?chart=a")).toBeNull(); // only meaningful with ?charts=1
  });
});

describe("ChartPanel: grid", () => {
  it("shows every card at once under one header, with last analyzed and the outdated note shown once", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "View charts" }));
    expect(screen.getByRole("dialog", { name: "Charts" })).toBeTruthy();
    const grid = screen.getByTestId("chart-grid");
    expect(within(grid).getAllByRole("region").map((r) => r.getAttribute("aria-label"))).toEqual(["Good chart", "Broken chart", "Waiting chart"]);
    expect(screen.getAllByText(/Last analyzed 3 hours ago/)).toHaveLength(1);
    expect(screen.getAllByText(OUTDATED_CHART_NOTE)).toHaveLength(1);
    expect(within(grid).queryByText(/Last analyzed/)).toBeNull();
    // One card per picture: a broken one shows its table and does not break the others; a waiting one shows a placeholder.
    expect(within(grid).getByTestId("chart-fallback")).toBeTruthy();
    expect(within(grid).getByRole("table", { name: "Numbers" })).toBeTruthy();
    expect(within(grid).getByRole("img", { name: "demo" })).toBeTruthy();
    expect(within(grid).getByTestId("chart-skeleton")).toBeTruthy();
    expect(within(grid).getByText("Met").closest("li")?.textContent).toContain("3 (75%)");
  });

  it("five cards sit in the same grid (the tablet layout spans the last one over both columns in CSS)", async () => {
    render(<Harness five />);
    await userEvent.setup().click(screen.getByRole("button", { name: "View charts" }));
    const wraps = screen.getByTestId("chart-grid").querySelectorAll(":scope > .ft-chart-card-wrap");
    expect(wraps).toHaveLength(5);
    expect(wraps[4].getAttribute("style")).toContain("--i: 4");
  });
});

describe("ChartPanel: enlarge and back", () => {
  it("Enlarge shows one chart with the full status line; Back to all charts returns to the grid and focuses that card's Enlarge", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "View charts" }));
    await user.click(screen.getByRole("button", { name: "Enlarge Good chart" }));
    expect(window.location.search).toContain("chart=good");
    const big = screen.getByTestId("chart-enlarged");
    expect(within(big).getAllByRole("region")).toHaveLength(1);
    expect(within(big).getByTestId("chart-status").textContent).toMatch(/Last analyzed 3 hours ago/);
    expect(within(big).getByTestId("chart-status").textContent).toContain(OUTDATED_CHART_NOTE);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /Back to all charts/ }));

    await user.click(screen.getByRole("button", { name: /Back to all charts/ }));
    await settle();
    expect(screen.queryByTestId("chart-enlarged")).toBeNull();
    expect(screen.getByTestId("chart-grid")).toBeTruthy();
    expect(window.location.search).toContain("charts=1");
    expect(window.location.search).not.toContain("chart=good");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Enlarge Good chart" }));
  });

  it("the browser Back key returns from the enlarged chart to the grid first, then closes the panel", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "View charts" }));
    await user.click(screen.getByRole("button", { name: "Enlarge Good chart" }));
    await act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 60)); });
    expect(screen.getByTestId("chart-grid")).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
    await act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 60)); });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.location.search).toBe("");
  });

  it("opens straight to an enlarged chart from ?charts=1&chart=<id>; an unknown id shows the grid with no error", () => {
    window.history.replaceState(null, "", "/?charts=1&chart=good");
    const first = render(<Harness />);
    expect(screen.getByTestId("chart-enlarged")).toBeTruthy();
    first.unmount();
    window.history.replaceState(null, "", "/?charts=1&chart=nope");
    render(<Harness />);
    expect(screen.getByTestId("chart-grid")).toBeTruthy();
    expect(screen.queryByTestId("chart-enlarged")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("ChartPanel: close", () => {
  it("Close from the grid returns focus to View charts and leaves no extra history entry", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "View charts" }));
    const lengthOpen = window.history.length;
    await user.click(screen.getByRole("button", { name: "Close" }));
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.location.search).toBe("");
    expect(window.history.length).toBe(lengthOpen);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "View charts" }));
  });

  it("Esc and Close from the enlarged chart close the whole panel and leave no extra history entry", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    for (const how of ["esc", "close"] as const) {
      await user.click(screen.getByRole("button", { name: "View charts" }));
      await user.click(screen.getByRole("button", { name: "Enlarge Good chart" }));
      const length = window.history.length;
      if (how === "esc") await user.keyboard("{Escape}");
      else await user.click(screen.getByRole("button", { name: "Close" }));
      await settle();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(window.location.search).toBe("");
      expect(window.history.length).toBe(length);
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "View charts" }));
    }
  });

  it("Esc closes from the grid too", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "View charts" }));
    const length = window.history.length;
    await user.keyboard("{Escape}");
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.history.length).toBe(length);
  });

  it("a page loaded with ?charts=1&chart=<id> closes cleanly (nothing of ours to go back to)", async () => {
    window.history.replaceState(null, "", "/?tab=report&charts=1&chart=good");
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Close" }));
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.location.search).toBe("?tab=report");
  });
});

describe("ChartCard, Donut and bars", () => {
  it("shows an empty state instead of the chart", () => {
    render(<ChartCard title="Empty one" help="h" empty="No data yet.">{<span>chart</span>}</ChartCard>);
    expect(screen.getByTestId("chart-empty").textContent).toBe("No data yet.");
    expect(screen.queryByText("chart")).toBeNull();
  });
  it("percentText rounds sensibly", () => {
    expect(percentText(1, 3)).toBe("33%");
    expect(percentText(1, 40)).toBe("2.5%");
    expect(percentText(0, 0)).toBe("0%");
  });
  it("writes a number on a segment only when it is wide; every segment keeps an exact tooltip", () => {
    const series = [{ key: "a", label: "Alpha", color: "#111" }, { key: "b", label: "Beta", color: "#222" }];
    const w = segmentWidths({ a: 40, b: 2 }, series, 42);
    expect(w.map((x) => x.labelled)).toEqual([true, false]);
    const { container } = render(<StackedBars rows={[{ label: "Ana", values: { a: 40, b: 2 } }]} series={series} ariaLabel="Demo" />);
    expect(screen.getByRole("img", { name: "Ana: Alpha 40 · Beta 2" })).toBeTruthy();
    expect(container.querySelector('[title="Ana, Beta: 2"]')?.textContent).toBe("");
    expect(container.querySelector('[title="Ana, Alpha: 40"]')?.textContent).toBe("40");
  });
});

describe("motion styles", () => {
  const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
  const start = css.indexOf("charts motion: start");
  const end = css.indexOf("charts motion: end");

  it("all chart animation and transition rules sit inside one prefers-reduced-motion: no-preference block", () => {
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const block = css.slice(start, end);
    expect(block).toContain("@media (prefers-reduced-motion: no-preference)");
    const outside = css.slice(0, start) + css.slice(end);
    expect(outside).not.toMatch(/\.ft-(chart-panel|chart-card-wrap|chart-fade|bar-grow|area-reveal|donut-in|cell-in)\b[^}]*\{[^}]*(animation|transition)/);
    expect(outside).not.toContain("ft-chart-card-in");
    // Nothing loops.
    expect(block).not.toContain("infinite");
  });
});
