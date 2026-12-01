// Fixed synthetic data for the seven scenarios. No randomness: the same run always gives the same numbers.
import type { BlockType, DocInsert } from "./docsRules.js";
import type { DocsMember, GithubMember, StudyCommit, StudyFile } from "./engine.js";
import { analysisDayOf } from "../../shared/src/analysisDay.js";

export const DAY0 = Date.parse("2026-11-02T00:00:00Z");
export const DEADLINE = Date.parse("2026-11-16T15:59:59Z"); // end of Nov 16 in Manila
/** UTC hour 1..10 is 9:00..18:00 Manila, so a timestamp never crosses a Manila day boundary. */
export function stamp(dayOffset: number, hour = 2, minute = 0): string {
  return new Date(DAY0 + dayOffset * 86400000 + hour * 3600000 + minute * 60000).toISOString();
}

const NAMES = ["Member A", "Member B", "Member C", "Member D"];
const USERNAMES = ["member-a", "member-b", "member-c", "member-d"];

// ---------- code generators ----------
/** `n` lines of ordinary working TypeScript: definitions, control flow, assignments, closings and blank lines. */
export function realCode(n: number, seed: number): string[] {
  const out: string[] = [];
  let k = seed;
  while (out.length < n) {
    out.push(
      `export function handleThing${k}(input: Thing${k}): Result {`,
      `  const items = input.items.filter((x) => x.active);`,
      `  if (items.length === 0) {`,
      `    return { ok: false, reason: "empty" };`,
      `  }`,
      `  let total = 0;`,
      `  for (const item of items) {`,
      `    total += item.value * factor${k};`,
      `  }`,
      `  return { ok: true, total };`,
      `}`,
      ``,
    );
    k++;
  }
  return out.slice(0, n);
}

function testCode(n: number, seed: number): string[] {
  const out: string[] = [];
  let k = seed;
  while (out.length < n) {
    out.push(`it("handles case ${k}", () => {`, `  const result = handleThing${k}(sample${k});`, `  expect(result.ok).toBe(true);`, `});`);
    k++;
  }
  return out.slice(0, n);
}

function proseLines(n: number, seed: number): string[] {
  return Array.from({ length: n }, (_, i) => `Section ${seed + i} explains how the module behaves and why the design was chosen.`);
}

function steadyCommit(i: number, linesEach: number, seed: number, dayStart: number, daySpan: number, n: number): StudyCommit {
  const day = dayStart + Math.floor((i * daySpan) / n);
  const files: StudyFile[] = [{ filename: `src/mod${(i + seed) % 6}.ts`, status: "modified", lines: realCode(linesEach, seed * 100 + i) }];
  if (i % 3 === 2) files.push({ filename: `src/mod${(i + seed) % 6}.test.ts`, status: "modified", lines: testCode(12, seed * 100 + i) });
  if (i % 5 === 4) files.push({ filename: "docs/notes.md", status: "modified", lines: proseLines(6, seed * 10 + i) });
  return { iso: stamp(day, 1 + (i % 8)), files };
}

export function steadyGithub(idx: number, n: number, linesEach: number, dayStart = 0, daySpan = 13): GithubMember {
  return {
    name: NAMES[idx], username: USERNAMES[idx],
    commits: Array.from({ length: n }, (_, i) => steadyCommit(i, linesEach, idx + 1, dayStart, daySpan, n)),
  };
}

/** Padding: blank lines, closing braces, comment lines, and one long block comment. */
export function paddingLines(n: number): string[] {
  const out: string[] = ["/*"];
  for (let i = 0; i < 298; i++) out.push(` * filler text line ${i} that says nothing new`);
  out.push(" */");
  let i = 0;
  while (out.length < n) {
    const r = i % 10;
    out.push(r <= 3 ? "" : r <= 6 ? "}" : r <= 8 ? `// note ${i}` : "  }");
    i++;
  }
  return out.slice(0, n);
}

// ---------- docs generators ----------
const SUBJECTS = ["The planning team", "Our prototype", "The data model", "The review process", "A typical user", "The testing plan"];
const VERBS = ["describes", "records", "improves", "explains", "documents", "supports"];
const OBJECTS = ["the weekly milestone", "each requirement", "the shared deadline", "every open question", "the final deliverable", "the handoff steps"];

export function uniqueSentence(i: number): string {
  return `${SUBJECTS[i % 6]} ${VERBS[(i * 7) % 6]} ${OBJECTS[(i * 5) % 6]} in detail (note ${i}).`;
}

export function paragraph(startIdx: number, sentences: number): string {
  return Array.from({ length: sentences }, (_, j) => uniqueSentence(startIdx + j)).join(" ");
}

function ins(day: number, hour: number, block: BlockType, text: string): DocInsert {
  const iso = stamp(day, hour);
  return { day: analysisDayOf(iso) ?? "", iso, block, text };
}

export function steadyDocs(idx: number, sessions: number, paragraphsPerSession: number): DocsMember {
  const inserts: DocInsert[] = [];
  let s = idx * 1000;
  for (let i = 0; i < sessions; i++) {
    const day = Math.floor((i * 13) / sessions);
    inserts.push(ins(day, 2 + (i % 6), "heading", `Part ${idx + 1}.${i + 1}`));
    for (let p = 0; p < paragraphsPerSession; p++) { inserts.push(ins(day, 2 + (i % 6), "sentence", paragraph(s, 3))); s += 3; }
    inserts.push(ins(day, 2 + (i % 6), "listItem", `Check item ${s} is done`)); s++;
  }
  return { name: NAMES[idx], userId: idx + 1, inserts };
}

// ---------- scenarios ----------
export interface Scenario {
  id: number;
  title: string;
  setup: string;
  github?: GithubMember[];
  docs?: DocsMember[];
  /** member index the scenario is about, if any */
  subject?: number;
  /** keep only the first N commits (GitHub) or inserts (Docs) of the subject: what that member earns WITHOUT the odd behaviour */
  stripFrom?: number;
}

const base = () => [steadyGithub(0, 14, 45), steadyGithub(1, 12, 40), steadyGithub(2, 10, 50)];
const baseDocs = () => [steadyDocs(0, 8, 2), steadyDocs(1, 7, 2), steadyDocs(2, 7, 2)];

export function buildScenarios(): Scenario[] {
  const dWeak = steadyGithub(3, 5, 20);
  const bigCode = realCode(5000, 900);

  const s2D: GithubMember = {
    ...dWeak,
    commits: [
      ...dWeak.commits,
      { iso: stamp(11, 3), files: [{ filename: "src/padding.ts", status: "modified", lines: paddingLines(3000) }] },
      { iso: stamp(12, 3), files: [{ filename: "src/padding2.ts", status: "modified", lines: paddingLines(3000) }] },
    ],
  };
  const s3D: GithubMember = {
    ...steadyGithub(3, 6, 30),
    commits: [...steadyGithub(3, 6, 30).commits, { iso: stamp(13, 3), files: [{ filename: "src/imported.ts", status: "modified", lines: bigCode }] }],
  };
  const s4D: GithubMember = {
    ...steadyGithub(3, 6, 30),
    commits: [
      ...steadyGithub(3, 6, 30).commits,
      ...Array.from({ length: 8 }, (_, j): StudyCommit => ({
        iso: stamp(13, 2 + j, 5 * j),
        files: [{ filename: `src/part${j}.ts`, status: "modified", lines: bigCode.slice(j * 625, (j + 1) * 625) }],
      })),
    ],
  };

  const docWeakD = steadyDocs(3, 2, 2);
  const para = paragraph(5000, 4); // one ~300 character paragraph, pasted again and again
  const s5D: DocsMember = {
    ...docWeakD,
    inserts: [...docWeakD.inserts, ...Array.from({ length: 40 }, () => ins(12, 3, "sentence", para))],
  };
  const bigBlock = Array.from({ length: 50 }, (_, j) => ins(13, 3, "sentence", paragraph(8000 + j * 8, 8))); // about 20,000 characters, all different
  const s6D: DocsMember = { ...docWeakD, inserts: [...docWeakD.inserts, ...bigBlock] };

  return [
    { id: 1, title: "Honest worker", setup: "Four members commit steadily over two weeks: real functions, tests, a few notes. D is a little lighter.", github: [...base(), steadyGithub(3, 9, 40)], subject: 3 },
    { id: 2, title: "Padding with blank lines, closing braces and comments", setup: "D has 5 small commits, then 2 commits of 3,000 padding lines each (blank lines, `}`, `//` comments and one 300-line block comment).", github: [...base(), s2D], subject: 3, stripFrom: 5 },
    { id: 3, title: "One giant paste of real code", setup: "D has 6 small commits, then one commit of 5,000 lines of real working code the day before the deadline.", github: [...base(), s3D], subject: 3, stripFrom: 6 },
    { id: 4, title: "The same dump, split into 8 commits", setup: "Same 5,000 lines as scenario 3, pushed as 8 commits of 625 lines on one day.", github: [...base(), s4D], subject: 3, stripFrom: 6 },
    { id: 5, title: "Docs: the same paragraph pasted many times", setup: "D wrote 2 short sessions, then pasted one ~300-character paragraph 40 times in one sitting.", docs: [...baseDocs(), s5D], subject: 3, stripFrom: docWeakD.inserts.length },
    { id: 6, title: "Docs: one very large insert", setup: "D wrote 2 short sessions, then inserted about 20,000 characters of different text at once (one sitting).", docs: [...baseDocs(), s6D], subject: 3, stripFrom: docWeakD.inserts.length },
    {
      id: 7, title: "Control: a balanced team",
      setup: "All four members work at a similar pace in both GitHub and Docs.",
      github: [steadyGithub(0, 12, 40), steadyGithub(1, 12, 42), steadyGithub(2, 11, 40), steadyGithub(3, 12, 38)],
      docs: [steadyDocs(0, 7, 2), steadyDocs(1, 7, 2), steadyDocs(2, 7, 2), steadyDocs(3, 6, 2)],
    },
  ];
}
