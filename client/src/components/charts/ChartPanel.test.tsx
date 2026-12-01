import { describe, it, expect, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef } from "react";
import { ChartPanel } from "./ChartPanel";
import { ChartsButton } from "./ChartsButton";
import { ChartCard } from "./ChartCard";
import { Donut, percentText } from "./Donut";
import { useChartsPanel, hasChartsParam, withChartsParam } from "../../hooks/useChartsPanel";
import { OUTDATED_CHART_NOTE } from "./ChartMeta";

function Boom(): never { throw new Error("draw failed"); }

function Harness({ twoGroups = false }: { twoGroups?: boolean }) {
  const { open, openPanel, closePanel } = useChartsPanel();
  const btn = useRef<HTMLButtonElement>(null);
  return (
    <div>
      <ChartsButton ref={btn} onClick={openPanel} expanded={open} />
      <ChartPanel
        open={open}
        onClose={closePanel}
        restoreFocusTo={btn.current}
        meta={{ analyzedAt: new Date(Date.now() - 3 * 3600_000).toISOString(), outdatedNote: OUTDATED_CHART_NOTE }}
        groups={[
          { id: "a", title: "Group A", children: (
            <ChartCard title="Good chart" help="Shows recorded activity, not quality.">
              <Donut ariaLabel="demo" slices={[{ label: "Met", value: 3, color: "#4338ca" }, { label: "Not found", value: 1, color: "#475569" }]} />
            </ChartCard>
          ) },
          ...(twoGroups ? [{ id: "b", title: "Group B", children: (
            <ChartCard title="Broken chart" help="x" table={{ caption: "Numbers", columns: ["Name", "Count"], rows: [["Ana", 4]] }}><Boom /></ChartCard>
          ) }] : []),
        ]}
      />
    </div>
  );
}

afterEach(() => { window.history.replaceState(null, "", "/"); });

describe("charts URL helpers", () => {
  it("adds and removes ?charts=1 and keeps the other parameters", () => {
    expect(withChartsParam("/group/5?tab=report&task=3", true)).toBe("/group/5?tab=report&task=3&charts=1");
    expect(withChartsParam("/group/5?tab=report&charts=1", false)).toBe("/group/5?tab=report");
    expect(hasChartsParam("?charts=1")).toBe(true);
    expect(hasChartsParam("?charts=0")).toBe(false);
  });
});

describe("ChartPanel", () => {
  it("opens as a named dialog with last analyzed and the outdated note, then Close returns focus to the button", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "View charts" }));
    expect(screen.getByRole("dialog", { name: "Charts" })).toBeTruthy();
    expect(window.location.search).toContain("charts=1");
    expect(screen.getAllByText(/Last analyzed 3 hours ago/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(OUTDATED_CHART_NOTE).length).toBeGreaterThan(0);
    expect(screen.getByText("Met").closest("li")?.textContent).toContain("3 (75%)");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); }); // jsdom fires popstate asynchronously
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.location.search).not.toContain("charts");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "View charts" }));
  });

  it("Esc and the browser Back button both close it", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "View charts" }));
    await user.keyboard("{Escape}");
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: "View charts" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    await act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens straight away when the page loads with ?charts=1", () => {
    window.history.replaceState(null, "", "/?charts=1");
    render(<Harness />);
    expect(screen.getByRole("dialog", { name: "Charts" })).toBeTruthy();
  });

  it("with several groups: first is open, others collapsed, jump menu opens one; a broken chart shows its table", async () => {
    const user = userEvent.setup();
    render(<Harness twoGroups />);
    await user.click(screen.getByRole("button", { name: "View charts" }));
    const headB = screen.getAllByRole("button", { name: "Group B" }).find((b) => b.hasAttribute("aria-expanded"))!;
    expect(headB.getAttribute("aria-expanded")).toBe("false");
    await user.click(screen.getByRole("navigation", { name: "Chart groups" }).querySelectorAll("button")[1]);
    expect(headB.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByTestId("chart-fallback")).toBeTruthy();
    expect(screen.getByRole("table", { name: "Numbers" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "demo" })).toBeTruthy(); // the other chart still works
  });
});

describe("ChartCard and Donut", () => {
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
});
