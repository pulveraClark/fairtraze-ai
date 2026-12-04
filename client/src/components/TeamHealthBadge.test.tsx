// Test cases: INS-10 (new), RPT-04 (new), RPT-17 (new), UX-10 (new) (FairTraze test case sheet)
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TeamHealthBadge } from "./TeamHealthBadge";
import { StatusPill } from "./ui/StatusPill";

const shares = [{ name: "Ana", share: 0.538 }, { name: "Ben", share: 0.3 }, { name: "Eve", share: 0.162 }];
const badge = (over: Partial<React.ComponentProps<typeof TeamHealthBadge>> = {}) =>
  <TeamHealthBadge teamHealth="High Risk" gini={0.449} shares={shares} memberCount={3} {...over} />;
const trigger = () => screen.getByRole("button", { name: /Team health/ });

afterEach(() => vi.useRealTimers());

describe("TeamHealthBadge", () => {
  it("keeps the same badge text and icon; closed by default, aria-expanded false", () => {
    render(badge());
    expect(trigger().textContent).toBe("High risk");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTestId("team-health-popover")).toBeNull();
    // identical to the plain pill
    const plain = render(<StatusPill kind="health" value="High Risk" />).container;
    expect(plain.textContent).toBe("High risk");
  });

  it("opens on keyboard focus, sets aria-describedby, closes on Esc and returns focus", async () => {
    const user = userEvent.setup();
    render(badge());
    await user.tab();
    expect(document.activeElement).toBe(trigger());
    const pop = await screen.findByTestId("team-health-popover");
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(trigger().getAttribute("aria-describedby")).toBe(pop.parentElement!.id);
    expect(pop.textContent).toContain("High risk: contributions are very uneven.");
    expect(pop.textContent).toContain("Gini 0.449 (0.4 or above).");
    expect(pop.textContent).toContain("Ana, 53.8%");
    expect(pop.textContent).toContain("Instructor only. A signal to review, not a grade.");
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("team-health-popover")).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it("opens on hover after a short delay and stays open while the mouse moves into the popover", () => {
    vi.useFakeTimers();
    render(badge());
    fireEvent.pointerEnter(trigger(), { pointerType: "mouse" });
    expect(screen.queryByTestId("team-health-popover")).toBeNull(); // not instantly
    act(() => { vi.advanceTimersByTime(200); });
    const pop = screen.getByTestId("team-health-popover");
    fireEvent.pointerLeave(trigger(), { pointerType: "mouse" });
    fireEvent.pointerEnter(pop.parentElement!, { pointerType: "mouse" });
    act(() => { vi.advanceTimersByTime(500); });
    expect(screen.getByTestId("team-health-popover")).toBeTruthy();
    fireEvent.pointerLeave(pop.parentElement!, { pointerType: "mouse" });
    act(() => { vi.advanceTimersByTime(500); });
    expect(screen.queryByTestId("team-health-popover")).toBeNull();
  });

  it("opens on tap/click with a Close button that closes it", async () => {
    const user = userEvent.setup();
    render(badge());
    await user.click(trigger());
    expect(await screen.findByTestId("team-health-popover")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByTestId("team-health-popover")).toBeNull();
  });

  it("not rated: sentence plus footer, no scale and no numbers", async () => {
    const user = userEvent.setup();
    render(badge({ teamHealth: null, gini: null, noActivity: true }));
    expect(trigger().getAttribute("aria-label")).toBe("Team health: Not rated. Show why.");
    await user.click(trigger());
    const pop = await screen.findByTestId("team-health-popover");
    expect(pop.textContent).toContain("Not enough activity to rate yet.");
    expect(pop.textContent).toContain("The rating appears after an analysis with enough activity.");
    expect(pop.textContent).toContain("Instructor only. A signal to review, not a grade.");
    expect(screen.queryByTestId("health-scale")).toBeNull();
    expect(pop.textContent).not.toMatch(/\d/);
  });

  it("inside a clickable card: click, Enter and Space open the popover and never run the card's handlers", async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    const key = vi.fn();
    render(
      <div role="button" tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") key(); }}>
        {badge()}
      </div>,
    );
    await user.click(trigger());
    expect(open).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Close" })); // a click inside the popover (portal) must not bubble either
    expect(open).not.toHaveBeenCalled();
    trigger().focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(key).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });
});
