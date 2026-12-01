// The ONE place for the colours of the "View charts" panel. Display only; nothing here is read by scoring.
//
// One colour = one meaning inside one card:
//   blue / cyan / orange / gray = commit types (four clearly different colours, not a ramp)
//   green  = complete ("Done", "Met");  amber = partial ("Partly met")
//   violet = needs a human look ("In review", "Needs your check")
//   blue   = in progress;  gray = nothing yet ("To do", "Not found", no data, empty tracks)
//   bright member tones = who (identity only; the name is always written beside the colour)
// A hue may repeat in DIFFERENT cards (blue is a member and also Structural): names and labels always sit beside
// the colour, so that is accepted. No red and no red-orange anywhere here. Change a colour in this file only.
//
// Every fill also has an `edge` (the same colour, darker) used as a 1px outline, so a light fill still shows
// against a white card (3:1). Text on a fill is `text`, chosen for at least 4.5:1.

export interface Tone {
  fill: string;
  edge: string;
  /** Text drawn ON the fill: ink on light fills, white on dark fills. */
  text: string;
}

export const INK = "#0F172A";
/** Darker ink, for the one mid blue where INK falls just under 4.5:1. */
export const INK_DEEP = "#020617";
export const WHITE = "#FFFFFF";

/** Darker copy of a colour, for the outline. */
function darken(hex: string, factor = 0.58): string {
  const part = (i: number) => Math.round(parseInt(hex.slice(i, i + 2), 16) * factor).toString(16).padStart(2, "0");
  return `#${part(1)}${part(3)}${part(5)}`.toUpperCase();
}
function tone(fill: string, text: string): Tone {
  return { fill, edge: darken(fill), text };
}

// ── Commit types: four different colours ─────────────────────────────────────────────────────────────
export const COMMIT_TYPE = {
  structural: tone("#1757AC", WHITE),
  functional: tone("#22B8CF", INK),
  cosmetic: tone("#F47230", INK),
  trivial: tone("#B7BEC9", INK),
} as const;

/** The plain mid blue: "in progress", Quality signals bars, calendar level 3. */
const BLUE_PLAIN = tone("#2370CD", WHITE);

/** Activity calendar, level 0 (no activity) to 4 (busiest). A light-to-dark blue scale. */
export const CALENDAR_LEVELS: readonly Tone[] = [
  tone("#EEF4FC", "#334155"), tone("#CCE3FD", INK), tone("#6AABF1", INK), BLUE_PLAIN, tone("#0E3D7E", WHITE),
];

// ── Status ───────────────────────────────────────────────────────────────────────────────────────────
export const STATUS = {
  complete: tone("#0AAC23", INK),
  partial: tone("#FBB315", INK),
  look: tone("#6A4CE2", WHITE),
  nothing: tone("#B7BEC9", INK),
} as const;

/** Empty ring or bar behind the coloured part. */
export const TRACK = tone("#E5E9EF", INK);
/** Light card background of a chart's drawing area. */
export const CHART_SURFACE = "#F8FAFC";
/** The dashed "equal split" line. */
export const EQUAL_LINE = INK;

export const BRIEF = {
  met: STATUS.complete,
  partly: STATUS.partial,
  notFound: STATUS.nothing,
  check: STATUS.look,
} as const;

export const TASK_STATUS = {
  TODO: STATUS.nothing,
  IN_PROGRESS: BLUE_PLAIN,
  IN_REVIEW: STATUS.look,
  DONE: STATUS.complete,
} as const;

/** Quality signals: the plain blue and a lighter tint of it (not the commit-type colours), plus the progress bars. */
export const QUALITY = {
  substantial: BLUE_PLAIN,
  small: CALENDAR_LEVELS[2],
  progress: BLUE_PLAIN,
  track: TRACK,
} as const;

/** Where a share came from, inside one member's own card. */
export const SOURCE_PANEL = {
  github: COMMIT_TYPE.structural,
  docs: tone("#00A98A", INK),
} as const;

// ── Members: identity only ───────────────────────────────────────────────────────────────────────────
// Eight bright tones. The first five are the most different from each other (blue, orange, aqua, yellow, pink);
// lime, sky and indigo follow as 6 to 8. None is red or red-orange (checked in chartColors.test.ts, which also
// simulates colour blindness).
export const MEMBER_TONES: readonly Tone[] = [
  tone("#257DE0", INK_DEEP), // blue
  tone("#F47230", INK), // orange
  tone("#00A98A", INK), // aqua
  tone("#F2A600", INK), // yellow
  tone("#EE7FAC", INK), // pink
  tone("#74B24C", INK), // lime
  tone("#26A9F1", INK), // sky
  tone("#3C53CD", WHITE), // indigo
];

/**
 * Tone for a member's colour slot. The server numbers the slot (0, 1, 2...) by the order members joined the group
 * (join time, then membership id), so a new member takes the next slot and nobody else changes colour; the chart's
 * own ordering (by share, by name) never matters. If an earlier member leaves, later members may move up one slot.
 * Beyond eight members the tones repeat; the name is always written beside the colour.
 */
export function toneForSlot(slot: number): Tone {
  const n = MEMBER_TONES.length;
  return MEMBER_TONES[((Math.trunc(slot) % n) + n) % n];
}

/** Account categories in the admin charts: identity tones with labels; "Deactivated" is gray. */
export const ACCOUNT_STATUS = {
  active: MEMBER_TONES[2],
  pending: MEMBER_TONES[3],
  rejected: MEMBER_TONES[4],
  deactivated: STATUS.nothing,
} as const;
export const ROLE_TONE = { students: MEMBER_TONES[0], instructors: MEMBER_TONES[1], admins: MEMBER_TONES[7] } as const;

// ── Outline lookup, so legends and slices can outline any fill that came from this file ─────────────
const EDGE_OF = new Map<string, string>();
for (const t of [
  ...Object.values(COMMIT_TYPE), ...CALENDAR_LEVELS, ...Object.values(STATUS), TRACK, ...MEMBER_TONES, SOURCE_PANEL.github, SOURCE_PANEL.docs,
]) EDGE_OF.set(t.fill.toUpperCase(), t.edge);

/** The outline colour for a fill; a colour not from this file gets a darker copy of itself. */
export function edgeFor(fill: string): string {
  return EDGE_OF.get(fill.toUpperCase()) ?? darken(fill.length === 7 ? fill : "#64748B");
}

/** Every tone, for tests. */
export function allTones(): Tone[] {
  return [...Object.values(COMMIT_TYPE), ...CALENDAR_LEVELS, ...Object.values(STATUS), TRACK, ...MEMBER_TONES, SOURCE_PANEL.github, SOURCE_PANEL.docs];
}
