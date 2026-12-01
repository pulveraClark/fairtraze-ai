import { describe, it, expect } from "vitest";
import { studentFlagLabel, studentFlagLabels, studentHealthLabel, AI_CARD_NOTE } from "./studentDisplay";

describe("studentDisplay (20, 21)", () => {
  it("shows free-rider and inactive as Low contribution, other flags unchanged", () => {
    expect(studentFlagLabel("free-rider")).toBe("Low contribution");
    expect(studentFlagLabel("inactive")).toBe("Low contribution");
    expect(studentFlagLabel("overload")).toBe("overload");
    expect(studentFlagLabel("deadline-driven")).toBe("deadline-driven");
  });

  it("does not repeat a label when two flags map to it", () => {
    expect(studentFlagLabels(["inactive", "free-rider", "overload"])).toEqual(["Low contribution", "overload"]);
  });

  it("uses plain words for the team health label and leaves unknown values alone", () => {
    expect(studentHealthLabel("even")).toBe("Work is evenly shared");
    expect(studentHealthLabel("a-bit-uneven")).toBe("Work is a bit uneven");
    expect(studentHealthLabel("very-uneven")).toBe("Work is very uneven");
    expect(studentHealthLabel("Something else")).toBe("Something else");
  });
});

describe("AI_CARD_NOTE", () => {
  it("is the one short note under the leader's AI parts and says nothing about generating", () => {
    expect(AI_CARD_NOTE).toBe("AI findings can be wrong and are not a grade.");
    expect(AI_CARD_NOTE).not.toMatch(/generate|gini|band|health/i);
  });
});

import { studentBalanceReason, STUDENT_BALANCE_FOOTER } from "./studentDisplay";

describe("studentBalanceReason", () => {
  it("with numbers (leader's team view): biggest, smallest and equal share, then the footer", () => {
    const r = studentBalanceReason("very-uneven", [0.538, 0.3, 0.1, 0.062, 0], 5);
    expect(r.label).toBe("Work is very uneven");
    expect(r.detail).toBe("The biggest share is 53.8% and the smallest is 0%. An equal share is 20%.");
    expect(r.footer).toBe(STUDENT_BALANCE_FOOTER);
    expect(studentBalanceReason("very-uneven", [0.538, 0.2, 0.2, 0.062, 0], 5).detail).toContain("53.8%");
  });
  it("without numbers: one plain sentence per label, no digits", () => {
    expect(studentBalanceReason("very-uneven", null, 4).detail).toBe("A few members have much larger shares than the rest.");
    expect(studentBalanceReason("a-bit-uneven", null, 4).detail).toBe("Some members have larger shares than others.");
    expect(studentBalanceReason("even", null, 4).detail).toBe("Shares are close to equal.");
    expect(studentBalanceReason("even", [], 4).detail).toBe("Shares are close to equal."); // missing shares
  });
  it("no activity: label and footer only; an unknown word has no sentence", () => {
    expect(studentBalanceReason("even", [0.5, 0.5], 2, true).detail).toBeNull();
    expect(studentBalanceReason("weird", null, 2).detail).toBeNull();
  });
});
