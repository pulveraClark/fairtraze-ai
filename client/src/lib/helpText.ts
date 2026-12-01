import { DATA_CONFIDENCE_DAYS } from "@shared/dataConfidence";
import { MIN_ACTIVE_DAY_RETAINED_CHARS } from "@shared/documentScoring";
import { IMAGE_CREDIT_CHARS } from "@shared/imageCredit";
// All short (?) tooltip texts and the Help page anchors, in one place. Display only: nothing here
// reads or changes a score. Every tip is one or two plain sentences (helpText.test.ts enforces it).
// Numbers that the scoring code owns are never typed here; they are passed in by the caller.

/** How the equal share is counted. One wording for the (?) tips and the Help page. */
export const ROSTER_COUNTS = "Everyone on the roster counts, including members with no recorded activity.";

/** Anchors on the /help page. HelpPage renders an element with each of these ids. */
export const HELP_ANCHORS = [
  "what", "shares", "shares-github", "shares-docs", "combined", "settings",
  "flags", "gini", "ai", "tasks", "github-link", "roles", "leader", "notes", "privacy", "faq",
] as const;
export type HelpAnchor = (typeof HELP_ANCHORS)[number];

/** `/help#shares` etc. */
export function helpLink(anchor: HelpAnchor): string {
  return `/help#${anchor}`;
}

const pct = (x: number) => `${+x.toFixed(1)}%`;

/** Shown to students (and to instructors where the same screen is shared). No Gini wording. */
export const TIPS = {
  roles: "Roles are labels for context. They never change anyone's score.",
  adminLastActive: "Last active is the most recent sign-in or session refresh. Accounts that have not signed in since this was added show as Never.",
  rolesLeader: "Roles are labels for context and never change anyone's score. Set them in Manage Group.",
  leaderBadge: "The leader is the group's contact. It gives no extra credit; everyone is scored on their own activity.",
  repoLink: "FairTraze reads commit activity from this repository. Make it public so the link can be checked.",
  githubUsername: "Your username is how FairTraze matches commits to you. Add it once in Settings.",
  tasksPlanning: "Tasks are for planning. They are never counted in anyone's score.",
  shortcuts: "Press ? on the board to see every keyboard shortcut. Shortcuts pause while you type.",
  evidenceReport: "One printed page with every member's recorded share and flags, for your instructor. It is evidence, not a grade, and it never shows the team's health rating.",
  leaderTeam: "This view helps your group share the work. Shares come from recorded activity, are not grades, and your instructor makes the final assessment.",
  earlyData: `Early data shows before the project deadline when the most active member has fewer than ${DATA_CONFIDENCE_DAYS.high} active days (fewer than ${DATA_CONFIDENCE_DAYS.low} reads 'too early to tell'), or when the Docs numbers may be approximate. Scores and flags never change because of it.`,
  evenness: "Compares everyone's recorded activity to show how evenly work is spread. It describes the team, not you.",
  flagBasisDeadline: "The last third is counted from the group's first recorded activity up to the assignment deadline.",
  flagBasisSpan: "No deadline was set, so the last third is counted across the group's first-to-last recorded activity.",
  scoreBlend: "Your combined share is your GitHub share and your Docs share blended with these weights. Your instructor sets them.",
  myShareChart: "Your own share of the group's recorded work after each analysis; with too little history it shows only your current share. It shows recorded activity, not quality or effort, and it is not a grade.",
  myWorkChart: "Where your share came from, and what kind of commits you made. It shows recorded activity, not quality, and it is not a grade.",
  narrative: "A formula works out every number and flag. The AI only describes them in words, writes short AI findings that may be wrong, and never changes a number or gives a grade.",
  aiReviewClass: "When on, Generate also writes short AI findings for this class's groups. Turning it off stops AI calls and hides the AI findings from everyone.",
  briefCheck: "The AI reads the project instructions and the group's work and says whether each requirement is covered. It can be wrong, so check the proof.",
  workSummary: "Written by AI from this member's commits and their own part of the Docs. It can be wrong, so check the evidence.",
  authorship: "Colors show who typed each part of the document. Turn it off to read without colors.",
  equalShareMember: (equalPct: number, members: number) =>
    `The marker is an equal split of the work (${pct(equalPct)} each for ${members} members), a reference point and not a target. ${ROSTER_COUNTS}`,
  equalShareList: (equalPct: number) =>
    `The marker on each bar is an equal split of the work (${pct(equalPct)} each), so you can see who is above or below it. ${ROSTER_COUNTS}`,
} as const;

/** Scoring settings (instructors only). */
export const SETTINGS_TIPS = {
  weights: "How much commits, lines and active days each count toward a member's share. They must add up to 1.",
  blend: "How much GitHub and Docs each count when a project uses both. They must add up to 1.",
  commits: "Number of commits, with diminishing returns so many tiny commits don't win.",
  lines: "Lines added: code counts in full, comments and imports count less and blank lines nothing, then by file type and commit size. Deleting your own lines lowers it a little.",
  activeDays: "Days (Philippine time) with at least one commit.",
  docsWeights: "How much a member's kept text, writing sessions and active days each count in their Docs share. They must add up to 1.",
  docsRetainedText: "How much of the member's writing is still in the final document.",
  docsSessions: "How many separate times the member sat down to write.",
  docsActiveDays: `On how many days the member kept at least ${MIN_ACTIVE_DAY_RETAINED_CHARS} characters.`,
  docsImages: `Each image counts like about ${IMAGE_CREDIT_CHARS} characters of writing. Duplicate and very small images never count.`,
  provenance: "Default weights come from an expert survey of instructors (AHP). Image credit follows the same survey.",
  githubWeight: "How much a member's GitHub share counts in the combined share.",
  docsWeight: "How much a member's Docs share counts in the combined share.",
  freeRider: "Flag a member as Low contribution when their share is below this fraction of an equal split.",
  overload: "Flag a member whose share is above this multiple of an equal split.",
  deadlineDriven: "Flag a member with more than this share of activity in the last third of the time.",
} as const;
