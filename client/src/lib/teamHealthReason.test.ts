import { describe, it, expect } from "vitest";
import { teamHealthReason, TEAM_HEALTH_FOOTER, NOT_RATED_HEADLINE } from "./teamHealthReason";

const five = [
  { name: "Ana", share: 0.538 }, { name: "Ben", share: 0.1 }, { name: "Cy", share: 0.2 }, { name: "Di", share: 0.1 }, { name: "Eve", share: 0.062 },
];

describe("teamHealthReason", () => {
  it("High risk: headline, gini line with the shared threshold, largest, smallest, equal", () => {
    const r = teamHealthReason({ teamHealth: "High Risk", gini: 0.449, shares: five, memberCount: 5 });
    expect(r.rated).toBe(true);
    expect(r.headline).toBe("High risk: contributions are very uneven.");
    expect(r.giniLine).toBe("Gini 0.449 (0.4 or above).");
    expect(r.rows).toEqual([
      { label: "Largest share", value: "Ana, 53.8%" },
      { label: "Smallest share", value: "Eve, 6.2%" },
      { label: "Equal share", value: "20%" },
    ]);
    expect(r.footer).toBe(TEAM_HEALTH_FOOTER);
    expect(r.scale!.segments.map((s) => s.label)).toEqual(["Healthy", "Moderate", "High risk"]);
    expect(r.scale!.marker).toBeCloseTo(0.449 / 0.6, 5);
  });

  it("Moderate and Healthy wording; the state follows the label, so exactly 0.2 and 0.4 use the scorer's band", () => {
    expect(teamHealthReason({ teamHealth: "Moderate Risk", gini: 0.2, shares: five, memberCount: 5 }).headline).toBe("Moderate: some members contribute more than others.");
    expect(teamHealthReason({ teamHealth: "Moderate Risk", gini: 0.2, shares: five, memberCount: 5 }).giniLine).toBe("Gini 0.200 (0.2 to below 0.4).");
    expect(teamHealthReason({ teamHealth: "High Risk", gini: 0.4, shares: five, memberCount: 5 }).giniLine).toBe("Gini 0.400 (0.4 or above).");
    const h = teamHealthReason({ teamHealth: "Healthy", gini: 0.12, shares: five, memberCount: 5 });
    expect(h.headline).toBe("Healthy: contributions are fairly even.");
    expect(h.giniLine).toBe("Gini 0.120 (below 0.2).");
  });

  it("ties: first by name order plus 'and N more'", () => {
    const r = teamHealthReason({ teamHealth: "Moderate Risk", gini: 0.3, shares: [{ name: "Zed", share: 0.1 }, { name: "Amy", share: 0.1 }, { name: "Max", share: 0.1 }, { name: "Top", share: 0.7 }], memberCount: 4 });
    expect(r.rows.find((x) => x.label === "Smallest share")!.value).toBe("Amy and 2 more, 10%");
    expect(r.rows.find((x) => x.label === "Equal share")!.value).toBe("25%");
  });

  it("2-member teams use the same layout", () => {
    const r = teamHealthReason({ teamHealth: "High Risk", gini: 0.41, shares: [{ name: "Ana", share: 0.9 }, { name: "Ben", share: 0.1 }], memberCount: 2 });
    expect(r.rows.map((x) => x.label)).toEqual(["Largest share", "Smallest share", "Equal share"]);
    expect(r.rows[2].value).toBe("50%");
  });

  it("not rated: no gini, no activity or no label gives the plain sentence, no scale, no numbers", () => {
    for (const input of [
      { teamHealth: null, gini: null, shares: [], memberCount: 3 },
      { teamHealth: "Healthy" as const, gini: null, shares: five, memberCount: 5 },
      { teamHealth: "High Risk" as const, gini: 0.5, noActivity: true, shares: five, memberCount: 5 },
    ]) {
      const r = teamHealthReason(input);
      expect(r.rated).toBe(false);
      expect(r.headline).toBe(NOT_RATED_HEADLINE);
      expect(r.giniLine).toBe("The rating appears after an analysis with enough activity.");
      expect(r.scale).toBeNull();
      expect(r.rows).toEqual([]);
      expect(r.footer).toBe(TEAM_HEALTH_FOOTER);
    }
  });

  it("missing shares: only the equal share row", () => {
    expect(teamHealthReason({ teamHealth: "Healthy", gini: 0.1, shares: [], memberCount: 4 }).rows).toEqual([{ label: "Equal share", value: "25%" }]);
  });
});
