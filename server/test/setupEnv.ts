import { afterAll, afterEach, vi } from "vitest";
import { assertTestDatabase } from "./testDbGuard.js";

// First thing in every test file: refuse before anything can touch or truncate a database.
assertTestDatabase();

// Never hit Gemini, GitHub, or Resend from a test run — these are external
// services with cost/flakiness/non-determinism, unlike the real Postgres
// test branch which we do want to exercise for real.
vi.mock("../src/lib/gemini.js", () => ({
  generateFairnessNarrative: vi.fn().mockResolvedValue("Mocked fairness narrative for testing."),
  // Varies with the inputs like the real hash, so "nothing changed" only holds when they really match.
  narrativeInputHash: vi.fn((name: string, report: unknown, brief?: string | null) => JSON.stringify([name, report, brief ?? null])),
}));

vi.mock("../src/lib/github.js", () => ({
  fetchRepoStats: vi.fn().mockResolvedValue([]),
}));

// Task commit linking reads commit messages from GitHub; tests inject their own fetcher instead.
vi.mock("../src/lib/githubCommitMessages.js", () => ({
  COMMIT_MESSAGE_MAX_PAGES: 10,
  fetchRepoCommitMessages: vi.fn().mockResolvedValue([]),
}));

// Repo link checks ask GitHub whether a repository exists; tests set the answer per case.
vi.mock("../src/lib/githubRepoCheck.js", () => ({
  checkRepoReachable: vi.fn().mockResolvedValue({ status: "ok" }),
}));

// Email features are on in tests no matter what server/.env says (a developer .env may set
// EMAIL_ENABLED=false). The sender below is mocked, so no real email is ever sent. A test that needs
// the switch off sets or deletes it itself (see emailEnabled.test.ts).
process.env.EMAIL_ENABLED = "true";

vi.mock("../src/lib/email.js", () => ({
  sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
  sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
}));

afterEach(async () => {
  if (!process.env.DATABASE_URL) return;
  assertTestDatabase(); // again, right before the truncate
  const { prisma } = await import("../src/lib/prisma.js");
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename != '_prisma_migrations'
  `;
  if (tables.length === 0) return;
  const names = tables.map((t) => `"${t.tablename}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`);
});

afterAll(async () => {
  if (!process.env.DATABASE_URL) return;
  const { prisma } = await import("../src/lib/prisma.js");
  await prisma.$disconnect();
});
