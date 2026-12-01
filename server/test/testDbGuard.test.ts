import { describe, expect, it } from "vitest";
import { checkTestDatabase } from "./testDbGuard.js";

const MARKER_MSG = "refusing to run: TEST_DB_HOST_MARKER is not set";
const NOT_TEST_MSG = "refusing to run: not the test database";

const TEST_URL = "postgresql://u:p@ep-quiet-testbranch-123.example.net/db";
const DEV_URL = "postgresql://u:p@ep-loud-devmain-456.example.net/db";

function message(fn: () => void): string {
  try {
    fn();
  } catch (e) {
    return (e as Error).message;
  }
  return "";
}

describe("checkTestDatabase", () => {
  it("passes when the host contains the marker", () => {
    expect(() => checkTestDatabase({ testUrls: [TEST_URL], marker: "testbranch", devUrl: DEV_URL })).not.toThrow();
  });

  it("refuses when the host does not contain the marker", () => {
    expect(message(() => checkTestDatabase({ testUrls: [DEV_URL], marker: "testbranch" }))).toBe(NOT_TEST_MSG);
  });

  it("refuses when the marker is missing or blank", () => {
    expect(message(() => checkTestDatabase({ testUrls: [TEST_URL], marker: undefined }))).toBe(MARKER_MSG);
    expect(message(() => checkTestDatabase({ testUrls: [TEST_URL], marker: "   " }))).toBe(MARKER_MSG);
  });

  it("refuses a marker shorter than 6 characters with the same message", () => {
    expect(message(() => checkTestDatabase({ testUrls: [TEST_URL], marker: "test" }))).toBe(MARKER_MSG);
    expect(() => checkTestDatabase({ testUrls: [TEST_URL], marker: "testbr" })).not.toThrow();
  });

  it("refuses when the test host equals the dev host, including the pooled form", () => {
    expect(message(() => checkTestDatabase({ testUrls: [DEV_URL], marker: "devmain", devUrl: DEV_URL }))).toBe(NOT_TEST_MSG);
    const pooled = "postgresql://u:p@ep-loud-devmain-456-pooler.example.net/db";
    expect(message(() => checkTestDatabase({ testUrls: [pooled], marker: "devmain", devUrl: DEV_URL }))).toBe(NOT_TEST_MSG);
  });

  it("refuses a missing or unparseable URL", () => {
    expect(message(() => checkTestDatabase({ testUrls: [], marker: "testbranch" }))).toBe(NOT_TEST_MSG);
    expect(message(() => checkTestDatabase({ testUrls: ["not a url"], marker: "testbranch" }))).toBe(NOT_TEST_MSG);
  });

  it("checks every URL given, not just the first", () => {
    expect(message(() => checkTestDatabase({ testUrls: [TEST_URL, DEV_URL], marker: "testbranch" }))).toBe(NOT_TEST_MSG);
  });

  it("never puts the host, URL or marker in a message", () => {
    const cases = [
      { testUrls: [DEV_URL], marker: "testbranch", devUrl: undefined },
      { testUrls: [DEV_URL], marker: "devmain", devUrl: DEV_URL },
      { testUrls: [TEST_URL], marker: "tb", devUrl: undefined },
    ];
    for (const c of cases) {
      const msg = message(() => checkTestDatabase(c));
      expect(msg).not.toBe("");
      for (const secret of ["ep-loud", "ep-quiet", "example.net", "postgresql", "testbranch", "devmain"]) {
        expect(msg).not.toContain(secret);
      }
    }
  });
});
