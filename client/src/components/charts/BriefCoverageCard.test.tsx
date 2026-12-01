import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BriefCoverageCard, coverageSlices } from "./BriefCoverageCard";
import type { AiBriefCheck } from "../../lib/aiReview";

const ev = (quote: string, hidden = false) => ({ type: "doc" as const, ref: "Intro", quote, quoteHidden: hidden });
const req = (text: string, status: "FOUND" | "PARTLY_FOUND" | "NOT_FOUND", unverified = false, evidence = [] as ReturnType<typeof ev>[], key?: string) =>
  ({ key, text, status, unverified, evidence });
const check = {
  requirements: [
    req("Has a login page", "FOUND", false, [ev("The login page lets users sign in.")], "k1"),
    req("Has a report page", "PARTLY_FOUND", false, [], "k2"),
    req("Stores data in a database", "NOT_FOUND", false, [], "k3"),
    req("Explains the design", "FOUND", true, [], "k4"),
  ],
  nothingFound: false, generatedAt: "2026-11-09T00:00:00Z", outdated: false,
} as unknown as AiBriefCheck;

describe("BriefCoverageCard", () => {
  it("counts met, partly met, not found and needs your check, and shows the proof on tap", async () => {
    const { total, slices } = coverageSlices(check, []);
    expect(total).toBe(4);
    expect(slices.map((s) => [s.label, s.value])).toEqual([["Met", 1], ["Partly met", 1], ["Not found", 1], ["Needs your check", 1]]);
    render(<BriefCoverageCard check={check} marks={[]} />);
    expect(screen.getByRole("img", { name: "Instructions check: Met 1, Partly met 1, Not found 1, Needs your check 1" })).toBeTruthy();
    const user = userEvent.setup();
    await user.click(screen.getByText("Show each requirement and its proof"));
    await user.click(screen.getByText(/Has a login page/));
    expect(screen.getByText("The login page lets users sign in.")).toBeTruthy();
  });

  it("an instructor-confirmed mark counts as met, like the report's own summary", () => {
    const mark = { requirementKey: "k3", role: "INSTRUCTOR", status: "INSTRUCTOR_CONFIRMED", stale: false } as never;
    expect(coverageSlices(check, [mark]).slices.map((s) => s.value)).toEqual([2, 1, 0, 1]);
  });

  it("says why there is nothing to draw", () => {
    const { rerender } = render(<BriefCoverageCard check={undefined} marks={[]} />);
    expect(screen.getByTestId("chart-empty").textContent).toMatch(/Fills in after you generate the AI review/);
    rerender(<BriefCoverageCard check={{ ...check, requirements: [], nothingFound: true }} marks={[]} />);
    expect(screen.getByTestId("chart-empty").textContent).toMatch(/No requirements/);
  });
});
