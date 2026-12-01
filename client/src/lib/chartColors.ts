// The ONE place for the colours of the "View charts" panel. Display only; nothing here is read by scoring.
//
// One colour = one meaning inside the panel:
//   blue, dark to light  = ordered things (commit types, activity calendar, "in progress")
//   teal                 = complete ("Done", "Met")
//   gold                 = partial ("Partly met")
//   violet               = needs a human look ("In review", "Needs your check")
//   gray                 = nothing yet ("To do", "Not found", no data, empty tracks)
//   warm/soft member tones = who (identity only; the name is always written beside the colour)
// No red and no strong orange anywhere here. Change a colour in this file only.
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
export const WHITE = "#FFFFFF";

/** Darker copy of a colour, for the outline. */
function darken(hex: string, factor = 0.58): string {
  const part = (i: number) => Math.round(parseInt(hex.slice(i, i + 2), 16) * factor).toString(16).padStart(2, "0");
  return `#${part(1)}${part(3)}${part(5)}`.toUpperCase();
}
function tone(fill: string, text: string): Tone {
  return { fill, edge: darken(fill), text };
}

// ── Ordered things: blue steps, darkest first ────────────────────────────────────────────────────────
const BLUE = [tone("#23408E", WHITE), tone("#3A68BE", WHITE), tone("#8FB0E8", INK), tone("#CBD8F0", INK)] as const;

export const COMMIT_TYPE = {
  structural: BLUE[0],
  functional: BLUE[1],
  cosmetic: BLUE[2],
  trivial: BLUE[3],
} as const;

/** Activity calendar, level 0 (no activity) to 4 (busiest). Level 0 is a light neutral, not a status colour. */
export const CALENDAR_LEVELS: readonly Tone[] = [tone("#EEF2F8", "#334155"), BLUE[3], BLUE[2], BLUE[1], BLUE[0]];

// ── Status ───────────────────────────────────────────────────────────────────────────────────────────
export const STATUS = {
  complete: tone("#17766A", WHITE),
  partial: tone("#E0B341", INK),
  look: tone("#6A5BB5", WHITE),
  nothing: tone("#9AA3AF", INK),
} as const;

/** Empty ring or bar behind the coloured part. */
export const TRACK = tone("#D5DAE1", INK);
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
  IN_PROGRESS: BLUE[1],
  IN_REVIEW: STATUS.look,
  DONE: STATUS.complete,
} as const;

/** Quality signals: two steps of one blue family, plus the teal progress bars. */
export const QUALITY = {
  substantial: BLUE[0],
  small: BLUE[3],
  progress: STATUS.complete,
  track: TRACK,
} as const;

/** Where a share came from, inside one member's own card. Warm neutrals, so they are never read as a status. */
export const SOURCE_PANEL = {
  github: tone("#7A6A58", WHITE),
  docs: tone("#C9B79C", INK),
} as const;

// ── Members: identity only ───────────────────────────────────────────────────────────────────────────
// Eight muted tones (saturation 12 to 34%, lightness 46 to 74%), picked so none is green and none is the hue of a
// status colour or a blue step (checked in chartColors.test.ts, also with colour-blind simulation).
// The first five come from five different families (rose, clay-brown, khaki, orchid, slate) and are the most
// different from each other; plum, mauve and dusty pink follow as 6 to 8. Chromatic tones stay in the plum-rose
// hue range; muted neutrals (clay, khaki, slate) may sit elsewhere because they are nearly gray.
export const MEMBER_TONES: readonly Tone[] = [
  tone("#B67288", INK), // dusty rose
  tone("#9C7C63", INK), // clay-brown
  tone("#C4C6A9", INK), // khaki
  tone("#CEA1CB", INK), // orchid
  tone("#7C83AB", INK), // slate
  tone("#B98DB6", INK), // plum
  tone("#9F7F9F", INK), // mauve
  tone("#B98385", INK), // dusty pink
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
  active: MEMBER_TONES[5],
  pending: MEMBER_TONES[2],
  rejected: MEMBER_TONES[3],
  deactivated: STATUS.nothing,
} as const;
export const ROLE_TONE = { students: MEMBER_TONES[0], instructors: MEMBER_TONES[1], admins: MEMBER_TONES[4] } as const;

// ── Outline lookup, so legends and slices can outline any fill that came from this file ─────────────
const EDGE_OF = new Map<string, string>();
for (const t of [
  ...BLUE, ...CALENDAR_LEVELS, ...Object.values(STATUS), TRACK, ...MEMBER_TONES, SOURCE_PANEL.github, SOURCE_PANEL.docs,
]) EDGE_OF.set(t.fill.toUpperCase(), t.edge);

/** The outline colour for a fill; a colour not from this file gets a darker copy of itself. */
export function edgeFor(fill: string): string {
  return EDGE_OF.get(fill.toUpperCase()) ?? darken(fill.length === 7 ? fill : "#64748B");
}

/** Every tone, for tests. */
export function allTones(): Tone[] {
  return [...BLUE, ...CALENDAR_LEVELS, ...Object.values(STATUS), TRACK, ...MEMBER_TONES, SOURCE_PANEL.github, SOURCE_PANEL.docs];
}
