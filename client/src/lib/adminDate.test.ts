import { describe, it, expect } from "vitest";
import { formatShortDate, formatFullDate } from "./adminDate";

const now = new Date(2026, 10, 23, 12, 0, 0); // Nov 23, 2026 (local)

describe("formatShortDate", () => {
  it("omits the year in the current year", () => {
    expect(formatShortDate(new Date(2026, 7, 2, 12).toISOString(), now)).toBe("Aug 2");
  });
  it("shows the year when it is not the current year", () => {
    expect(formatShortDate(new Date(2025, 10, 23, 12).toISOString(), now)).toBe("Nov 23, 2025");
  });
  it("handles the year boundary (Dec 31 last year vs Jan 1 this year)", () => {
    expect(formatShortDate(new Date(2025, 11, 31, 12).toISOString(), now)).toBe("Dec 31, 2025");
    expect(formatShortDate(new Date(2026, 0, 1, 12).toISOString(), now)).toBe("Jan 1");
  });
  it("reads Never for no date or an unreadable one", () => {
    expect(formatShortDate(null, now)).toBe("Never");
    expect(formatShortDate(undefined, now)).toBe("Never");
    expect(formatShortDate("not a date", now)).toBe("Never");
  });
});

describe("formatFullDate", () => {
  it("always carries the year", () => {
    expect(formatFullDate(new Date(2026, 10, 23, 12).toISOString())).toBe("Nov 23, 2026");
    expect(formatFullDate(null)).toBe("Never");
  });
});
