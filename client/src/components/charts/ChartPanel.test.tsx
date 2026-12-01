import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, act, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef } from "react";
import { ChartPanel } from "./ChartPanel";
import { ChartsButton } from "./ChartsButton";
import { ChartCard } from "./ChartCard";
import { Donut, percentText } from "./Donut";
import { segmentWidths, StackedBars } from "./StackedBars";
import { useChartsPanel, hasChartsParam, chartIdFromSearch, withChartsParam } from "../../hooks/useChartsPanel";
import { OUTDATED_CHART_NOTE } from "./ChartMeta";
import { placeTip } from "../ui/InfoTip";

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

describe("(?) tooltips on the cards", () => {
  const open = async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "View charts" }));
    return user;
  };

  it("is drawn outside the card (on document.body), so no neighbouring card can cover it", async () => {
    const user = await open();
    const card = screen.getByRole("region", { name: "Good chart" });
    await user.click(screen.getByRole("button", { name: "About Good chart" }));
    const tip = screen.getByRole("tooltip");
    expect(tip.textContent).toContain("recorded activity");
    expect(card.contains(tip)).toBe(false);
    expect(tip.parentElement).toBe(document.body);
    // Still reachable: the trigger names it, and nothing hides it from screen readers.
    expect(screen.getByRole("button", { name: "About Good chart" }).getAttribute("aria-describedby")).toBe(tip.id);
    expect(tip.closest("[aria-hidden='true']")).toBeNull();
  });

  it("the enlarged view uses the same portalled tooltip", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Enlarge Good chart" }));
    await user.click(screen.getByRole("button", { name: "About Good chart" }));
    expect(screen.getByRole("tooltip").parentElement).toBe(document.body);
  });

  it("touch: tapping (?) opens it, tapping it again closes it, tapping elsewhere closes it", async () => {
    await open();
    const trigger = screen.getByRole("button", { name: "About Good chart" });
    const tap = (el: Element) => { fireEvent.pointerDown(el, { pointerType: "touch" }); fireEvent.click(el); };
    tap(trigger);
    expect(screen.getByRole("tooltip")).toBeTruthy();
    tap(trigger);
    expect(screen.queryByRole("tooltip")).toBeNull();
    tap(trigger);
    expect(screen.getByRole("tooltip")).toBeTruthy();
    fireEvent.pointerDown(screen.getByTestId("chart-grid"), { pointerType: "touch" });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("opens on keyboard focus and on hover; closes on blur and after the pointer leaves", async () => {
    const user = await open();
    const trigger = screen.getByRole("button", { name: "About Good chart" });
    act(() => trigger.focus());
    expect(screen.getByRole("tooltip")).toBeTruthy();
    act(() => trigger.blur());
    expect(screen.queryByRole("tooltip")).toBeNull();
    await user.hover(trigger);
    expect(screen.getByRole("tooltip")).toBeTruthy();
    await user.unhover(trigger);
    await act(async () => { await new Promise((r) => setTimeout(r, 250)); });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("Esc closes the tooltip first and leaves the panel open; the next Esc closes the panel", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "About Good chart" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(screen.getByRole("dialog")).toBeTruthy();
    await user.keyboard("{Escape}");
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("placeTip", () => {
  const size = { width: 256, height: 100 };
  const viewport = { width: 400, height: 600 };
  it("goes below the trigger by default", () => {
    expect(placeTip({ top: 100, bottom: 120, left: 50 }, size, viewport)).toMatchObject({ top: 126, left: 50, placement: "below" });
  });
  it("flips above when there is no room below", () => {
    const p = placeTip({ top: 560, bottom: 580, left: 50 }, size, viewport);
    expect(p.placement).toBe("above");
    expect(p.top).toBe(560 - 6 - 100);
  });
  it("shifts left so it never leaves the right edge, and right so it never leaves the left edge", () => {
    expect(placeTip({ top: 100, bottom: 120, left: 380 }, size, viewport).left).toBe(400 - 256 - 8);
    expect(placeTip({ top: 100, bottom: 120, left: -20 }, size, viewport).left).toBe(8);
  });
});

describe("solid panel styles", () => {
  const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
  const noComments = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "");
  const region = noComments(css.slice(css.indexOf('"View charts" panel: grid layout'), css.indexOf("charts motion: end")));

  it("the charts panel styles contain no backdrop-filter, and neither does the Modal or the panel", () => {
    expect(region.length).toBeGreaterThan(500);
    expect(region).not.toMatch(/backdrop-filter/i);
    for (const file of ["src/components/ui/Modal.tsx", "src/components/charts/ChartPanel.tsx", "src/components/charts/ChartCard.tsx"]) {
      expect(readFileSync(resolve(process.cwd(), file), "utf8")).not.toMatch(/backdrop-(filter|blur)/i);
    }
  });

  it("cards are solid white and contained; only opacity and transform are animated, and nothing keeps its fill afterwards", () => {
    expect(region).toMatch(/\.ft-chart-card \{ background-color: #ffffff; contain: layout paint; \}/);
    const motion = noComments(css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)", css.indexOf("charts motion: start")), css.indexOf("charts motion: end")));
    expect(motion).not.toMatch(/clip-path|box-shadow|filter|width|height|left|top/);
    expect(motion).not.toMatch(/both|forwards/);
    expect(motion).toContain("backwards");
    expect(motion).toContain("@media (prefers-reduced-motion: no-preference)");
  });

  it("the panel body is a light grey and the panel and header stay the normal white", async () => {
    render(<Harness />);
    await userEvent.setup().click(screen.getByRole("button", { name: "View charts" }));
    expect(screen.getByTestId("chart-grid").parentElement?.className).toContain("bg-slate-50");
    expect(screen.getByTestId("modal-scrim").className).toContain("bg-slate-900/60");
    expect(screen.getByRole("dialog").className).toContain("bg-white");
  });

  it("an empty card centres its message and has no Enlarge button", async () => {
    const user = userEvent.setup();
    render(<ChartCard title="Sparse" help="h" empty="Not enough history yet. Check again after the next analysis on a different day.">{<span>chart</span>}</ChartCard>);
    const msg = screen.getByTestId("chart-empty");
    expect(msg.parentElement?.className).toMatch(/items-center/);
    expect(msg.parentElement?.className).toMatch(/justify-center/);
    expect(screen.queryByRole("button", { name: /Enlarge/ })).toBeNull();
    void user;
  });
});
