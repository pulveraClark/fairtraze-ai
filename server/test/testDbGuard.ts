import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Guard so server tests (which TRUNCATE every table) can never run on a non-test database.
// Messages are fixed strings: they never contain the host, the URL or the marker.

export const MARKER_MIN_LENGTH = 6;
const MSG_MARKER = "refusing to run: TEST_DB_HOST_MARKER is not set";
const MSG_NOT_TEST = "refusing to run: not the test database";

function hostOf(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h || null;
  } catch {
    return null;
  }
}

// Neon's pooled host is the direct host with "-pooler" on the first label; treat them as one host.
function normalizeHost(host: string): string {
  const [first, ...rest] = host.split(".");
  return [first.replace(/-pooler$/, ""), ...rest].join(".");
}

export function checkTestDatabase(input: {
  testUrls: Array<string | undefined>;
  marker: string | undefined;
  devUrl?: string | undefined;
}): void {
  const marker = (input.marker ?? "").trim().toLowerCase();
  if (marker.length < MARKER_MIN_LENGTH) throw new Error(MSG_MARKER);

  const devHost = hostOf(input.devUrl);
  const devNormalized = devHost ? normalizeHost(devHost) : null;

  const urls = input.testUrls.filter((u): u is string => typeof u === "string" && u !== "");
  if (urls.length === 0) throw new Error(MSG_NOT_TEST);

  for (const url of urls) {
    const host = hostOf(url);
    if (!host) throw new Error(MSG_NOT_TEST);
    if (!host.includes(marker)) throw new Error(MSG_NOT_TEST);
    if (devNormalized && normalizeHost(host) === devNormalized) throw new Error(MSG_NOT_TEST);
  }
}

function readDevUrl(): string | undefined {
  try {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const file = path.resolve(dir, "../.env");
    if (!fs.existsSync(file)) return undefined; // CI: no server/.env, dev layer skipped
    return dotenv.parse(fs.readFileSync(file)).DATABASE_URL || undefined;
  } catch {
    return undefined;
  }
}

/** Checks the URLs the tests will use (DATABASE_URL and TEST_DATABASE_URL, whichever are set). */
export function assertTestDatabase(env: NodeJS.ProcessEnv = process.env): void {
  checkTestDatabase({
    testUrls: [env.DATABASE_URL, env.TEST_DATABASE_URL].filter((u) => !!u),
    marker: env.TEST_DB_HOST_MARKER,
    devUrl: readDevUrl(),
  });
}
