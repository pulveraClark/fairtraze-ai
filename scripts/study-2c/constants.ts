// Panel 2C, Stage 1 study constants. READ-ONLY STUDY: nothing in the app imports this folder.
// Every number below is a STARTING GUESS with no source unless a comment says otherwise.
// Change them here and re-run `npx tsx scripts/study-2c/run.ts`.

// ---- Grid, part 2 (run-grid.ts): honest heavy day (S8), Docs insert rule, honest long write (S9) ----
// All of these are STARTING GUESSES, NO SOURCE.
/** Docs insert rule: ONE insert event counts in full up to T characters, the rest at factor F. Uses only the insert's size. */
export const DOCS_INSERT_T_OPTIONS = [1000, 1500, 3000] as const;
export const DOCS_INSERT_F_DEFAULT = 0.25;
export const DOCS_INSERT_F_LOW = 0.1;
/** S8: about this many weighted lines of real code written honestly in one Manila day over HEAVY_DAY_COMMITS normal commits. */
export const HEAVY_DAY_TARGET_WEIGHTED_LINES = 900;
export const HEAVY_DAY_COMMITS = 5;
/** S9: one member honestly types this many characters in one day, in insert events of at most HONEST_BURST_MAX_CHARS. */
export const HONEST_LONG_WRITE_CHARS = 6000;
export const HONEST_BURST_MAX_CHARS = 300;
/** S6 / S6b size of the large paste (characters). */
export const LARGE_INSERT_CHARS = 20000;
/** "Normal work" must move no more than this many points. Honest work losing more than the cost limit is marked. */
export const GRID_BALANCED_MAX_MOVE_POINTS = 1;
export const HONEST_COST_MARK_POINTS = 3;

// ---- Grid, final tuning of the day caps. STARTING GUESSES, NO SOURCE. ----
/** GitHub: day cap on the day's raw total only, with the comment/import cap on. V3c, V5c, V6c. */
export const TUNING_GITHUB_DAY_CAPS = [400, 600, 800] as const;
export const TUNING_GITHUB_FACTOR = 0.1;
/** Docs: insert rule I2 fixed (T=1500, F=0.25), per-day cap (characters in full) varied. D3, D6, D10. */
export const TUNING_DOCS_DAY_CAPS = [3000, 6000, 10000] as const;
export const TUNING_DOCS_INSERT_T = 1500;
export const TUNING_DOCS_INSERT_F = 0.25;

/** Rule A. Weights by line structure (UnifIDE, Cabiso et al. 2026). Now defined in shared (rules version 5). */
export { LINE_STRUCTURE_WEIGHTS, COMMENT_IMPORT_SHARE_CAP } from "../../shared/src/lineStructure.js";

/** Rule B. Starting guess, no source. */
export const COMMIT_CAP_LINES = 400; // weighted lines of one commit counted in full
export const OVER_CAP_FACTOR = 0.25; // share of the weighted lines beyond the cap that still counts
export const DAY_CAP_LINES = 400;    // same cap per member per Manila day (sum of that day's commits)

/** Rule C (Docs). Starting guess, no source. */
export const DOCS_DAY_CAP_CHARS = 3000;   // weighted characters per member per Manila day counted in full
export const DOCS_OVER_CAP_FACTOR = 0.25; // beyond the day cap
export const DOCS_REPEAT_MIN_CHARS = 20;  // a paragraph shorter than this is never treated as "repeated"
export const DOCS_HEADING_MAX_CHARS = 80; // a heading counts only up to this many characters
export const DOCS_BLOCK_WEIGHTS = {
  heading: 1.0, // only counts when body text follows it the same day, and is capped by DOCS_HEADING_MAX_CHARS
  sentence: 1.0,
  listItem: 0.7,
  quoteCaptionBoilerplate: 0.3,
  emptyRepeatedFormatOnly: 0,
} as const;
