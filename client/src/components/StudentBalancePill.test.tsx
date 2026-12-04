// Test cases: LDR-01 (new), PRV-17 (new), STU-01 (new), UX-10 (new) (FairTraze test case sheet)
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StudentBalancePill } from "./StudentBalancePill";

const CLS = "text-xs font-semibold px-2.5 py-1 rounded-full border";
const pill = (over: Partial<React.ComponentProps<typeof StudentBalancePill>> = {}) =>
  <StudentBalancePill evenness="very-uneven" pillClass={CLS} memberCount={5} {...over} />;
const trigger = () => screen.getByRole("button", { name: /Work is/ });
const NAMES = ["Ana Cruz", "Ben Reyes"];

// Everything a student must never read in this popover.
const FORBIDDEN_WORDS = /risk|healthy|moderate|index|gini|threshold|band/i;
const FORBIDDEN_NUMBERS = /(?<![\d.])0\.[24]\b/;

describe("StudentBalancePill", () => {
  it("keeps the existing label and styling", () => {
    render(pill());
    expect(trigger().textContent).toBe("Work is very uneven");
    expect(trigger().querySelector("span")!.className).toBe(CLS);
  });

  // LDR-01: the leader's pill explains itself with the biggest, smallest and equal share
  it("leader (numbers): label, biggest/smallest/equal line, footer", async () => {
    const user = userEvent.setup();
    render(pill({ shares: [0.538, 0.2, 0.1, 0.1, 0.062] }));
    await user.click(trigger());
    const pop = await screen.findByTestId("balance-popover");
    expect(pop.textContent).toContain("Work is very uneven");
    expect(pop.textContent).toContain("The biggest share is 53.8% and the smallest is 6.2%. An equal share is 20%.");
    expect(pop.textContent).toContain("Based on recorded GitHub and Docs activity. Not a grade.");
  });

  it("plain member, class page, dashboard (no numbers): one plain sentence between label and footer, no digits", async () => {
    const user = userEvent.setup();
    const cases: Array<[string, string]> = [
      ["very-uneven", "A few members have much larger shares than the rest."],
      ["a-bit-uneven", "Some members have larger shares than others."],
      ["even", "Shares are close to equal."],
    ];
    for (const [evenness, sentence] of cases) {
      const { unmount } = render(pill({ evenness }));
      await user.click(trigger());
      const pop = await screen.findByTestId("balance-popover");
      expect(pop.textContent).toContain(sentence);
      expect(pop.textContent).not.toMatch(/\d/);
      expect(pop.textContent!.indexOf(sentence)).toBeLessThan(pop.textContent!.indexOf("Based on recorded"));
      unmount();
    }
  });

  it("no activity: label and footer only", async () => {
    const user = userEvent.setup();
    render(<StudentBalancePill evenness="even" noActivity pillClass={CLS} memberCount={3} />);
    await user.click(screen.getByRole("button"));
    const pop = await screen.findByTestId("balance-popover");
    expect(pop.textContent).toContain("Based on recorded GitHub and Docs activity. Not a grade.");
    expect(pop.textContent).not.toMatch(/\d/);
  });

  it("privacy: no Gini, band or threshold number, no risk/Healthy/Moderate/index wording and no member name, for every label and with or without numbers", async () => {
    const user = userEvent.setup();
    for (const evenness of ["even", "a-bit-uneven", "very-uneven"]) {
      for (const shares of [null, [0.5, 0.3, 0.2], [0.8, 0.2]]) {
        const { unmount } = render(pill({ evenness, shares, memberCount: shares ? shares.length : 4 }));
        await user.click(trigger());
        const text = (await screen.findByTestId("balance-popover")).textContent ?? "";
        const all = `${text} ${trigger().getAttribute("aria-label")}`;
        expect(all).not.toMatch(FORBIDDEN_WORDS);
        expect(all).not.toMatch(FORBIDDEN_NUMBERS);
        for (const n of NAMES) expect(all).not.toContain(n);
        unmount();
      }
    }
  });

  it("opens on focus, hover (after a short delay) and tap; Esc closes", async () => {
    vi.useFakeTimers();
    const first = render(pill());
    fireEvent.pointerEnter(trigger(), { pointerType: "mouse" });
    act(() => { vi.advanceTimersByTime(200); });
    expect(screen.getByTestId("balance-popover")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("balance-popover")).toBeNull();
    first.unmount();
    vi.useRealTimers();

    const user = userEvent.setup();
    render(pill());
    await user.tab();
    expect(await screen.findByTestId("balance-popover")).toBeTruthy();
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("balance-popover")).toBeNull();
    await user.click(trigger()); // tap
    expect(await screen.findByTestId("balance-popover")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByTestId("balance-popover")).toBeNull();
  });

  // STU-01: tapping the pill on a class card does not open the class
  it("inside a clickable card (the dashboard class card): tap, Enter and Space do not run the card's handlers", async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    const key = vi.fn();
    render(
      <div role="button" aria-label="Open class" tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") key(); }}>
        {pill()}
      </div>,
    );
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: "Close" }));
    trigger().focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(open).not.toHaveBeenCalled();
    expect(key).not.toHaveBeenCalled();
  });
});
