import { describe, it, expect } from "vitest";
import { contrastRatio } from "./contrast";
import {
  ACCOUNT_STATUS, BRIEF, CALENDAR_LEVELS, COMMIT_TYPE, MEMBER_TONES, QUALITY, ROLE_TONE, SOURCE_PANEL, STATUS, TASK_STATUS,
  TRACK, WHITE, allTones, edgeFor, toneForSlot, type Tone,
} from "./chartColors";

// Colour maths: WCAG contrast, CIE Lab dE76 and Machado 2009 colour-blind simulation (same method as collabColors.test.ts).
type RGB = [number, number, number];
const rgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const MATRIX = {
  deuteranopia: [[0.367322, 0.860646, -0.228368], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
} as const;
type Vision = "normal" | keyof typeof MATRIX;
const VISIONS: Vision[] = ["normal", "deuteranopia", "protanopia", "tritanopia"];
function simulate(hex: string, v: Vision): RGB {
  const c = rgb(hex).map(lin) as RGB;
  if (v === "normal") return c.map((x) => gam(x)) as RGB;
  return MATRIX[v].map((r) => gam(Math.min(1, Math.max(0, r[0] * c[0] + r[1] * c[1] + r[2] * c[2])))) as RGB;
}
function lab(c: RGB): number[] {
  const [r, g, b] = c.map(lin) as RGB;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const dist = (a: string, b: string, v: Vision) => {
  const p = lab(simulate(a, v));
  const q = lab(simulate(b, v));
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};
/** Smallest distance between any two of the colours, for one kind of vision. */
function minPair(colors: string[], v: Vision): number {
  let m = Infinity;
  for (let i = 0; i < colors.length; i++) for (let j = i + 1; j < colors.length; j++) m = Math.min(m, dist(colors[i], colors[j], v));
  return m;
}
/** OKLCH (Björn Ottosson): lightness 0-1, chroma, hue in degrees. */
function oklch(hex: string): { L: number; C: number; H: number } {
  const [r, g, b] = rgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), H: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}
/**
 * "Red" = a clearly chromatic colour whose OKLCH hue is 10 to 35 degrees. Measured: the real reds #ec4647 (24.8) and
 * #dc3c3d (25.2) are inside; orange #f47230 (44.3) and pink #ee7fac (355.6) are outside.
 */
const RED_HUE = { from: 10, to: 35, minChroma: 0.1 };
function isRed(hex: string): boolean {
  const { C, H } = oklch(hex);
  return C >= RED_HUE.minChroma && H >= RED_HUE.from && H <= RED_HUE.to;
}

const COMMITS = Object.values(COMMIT_TYPE);
const STATUS_TONES = [STATUS.complete, STATUS.partial, STATUS.look, STATUS.nothing, TASK_STATUS.IN_PROGRESS];
const fills = (t: readonly Tone[]) => t.map((x) => x.fill);
const MEMBERS = fills(MEMBER_TONES);
// Each group is one card (or one chart): inside it no two colours may be the same.
const CARDS: Record<string, Tone[]> = {
  "commit types": COMMITS,
  status: STATUS_TONES,
  "brief check": Object.values(BRIEF),
  tasks: Object.values(TASK_STATUS),
  "quality stack": [QUALITY.substantial, QUALITY.small],
  "source panel": Object.values(SOURCE_PANEL),
  members: [...MEMBER_TONES],
  "account status": Object.values(ACCOUNT_STATUS),
  roles: Object.values(ROLE_TONE),
  calendar: [...CALENDAR_LEVELS],
};
// Status colours (amber, gray) and the track are exempt from the lightness cap, gray and the calendar/track from the
// chroma floor: their meaning is fixed by Arc and they always carry an outline >= 5.0:1 (amber 4.99) and a label.
const LIGHTNESS_EXEMPT = new Set([STATUS.partial.fill, STATUS.nothing.fill, TRACK.fill, ...CALENDAR_LEVELS.map((t) => t.fill)]);
const NEUTRAL = new Set([STATUS.nothing.fill, TRACK.fill, CALENDAR_LEVELS[0].fill, CALENDAR_LEVELS[1].fill]);

describe("chart colours", () => {
  it("has no red or red-orange anywhere (measured in OKLCH hue)", () => {
    for (const t of allTones()) for (const hex of [t.fill, t.edge]) expect(isRed(hex), `${hex} is red`).toBe(false);
  });

  it("the red band rejects real reds and accepts orange and pink", () => {
    expect(isRed("#ec4647")).toBe(true);
    expect(isRed("#dc3c3d")).toBe(true);
    expect(isRed("#f47230")).toBe(false);
    expect(isRed("#ee7fac")).toBe(false);
  });

  it("every text on fill pair is at least 4.5:1", () => {
    const pairs: Array<[string, Tone]> = [
      ...Object.entries(COMMIT_TYPE), ...Object.entries(STATUS), ...Object.entries(QUALITY).filter(([k]) => k !== "track"),
      ...Object.entries(BRIEF), ...Object.entries(TASK_STATUS), ...Object.entries(ACCOUNT_STATUS),
      ...Object.entries(SOURCE_PANEL), ["track", TRACK],
      ...CALENDAR_LEVELS.map((t, i) => [`calendar ${i}`, t] as [string, Tone]),
      ...MEMBER_TONES.map((t, i) => [`member ${i + 1}`, t] as [string, Tone]),
    ];
    for (const [name, t] of pairs) {
      expect(contrastRatio(t.text, t.fill), `${name}: ${t.text} on ${t.fill}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("every fill meets 3:1 against a white card, or has an outline that does", () => {
    for (const t of allTones()) {
      const ok = contrastRatio(t.fill, WHITE) >= 3 || contrastRatio(t.edge, WHITE) >= 3;
      expect(ok, `${t.fill} (edge ${t.edge})`).toBe(true);
      expect(edgeFor(t.fill)).toBe(t.edge);
    }
  });

  it("chromatic fills use the standard chart range: OKLCH lightness 0.43-0.78, chroma >= 0.10", () => {
    for (const t of allTones()) {
      const { L, C } = oklch(t.fill);
      if (!LIGHTNESS_EXEMPT.has(t.fill)) expect(L, `${t.fill} lightness`).toBeGreaterThanOrEqual(0.43);
      if (!LIGHTNESS_EXEMPT.has(t.fill)) expect(L, `${t.fill} lightness`).toBeLessThanOrEqual(0.78);
      if (!NEUTRAL.has(t.fill)) expect(C, `${t.fill} chroma`).toBeGreaterThanOrEqual(0.1);
    }
    // The exempt status colours still carry a strong outline.
    for (const t of [STATUS.partial, STATUS.nothing]) expect(contrastRatio(t.edge, WHITE)).toBeGreaterThanOrEqual(4.9);
  });

  it("no two colours in one card are the same", () => {
    for (const [card, tones] of Object.entries(CARDS)) {
      const f = tones.map((t) => t.fill.toUpperCase());
      // Account status / roles may reuse a tone of the same family only if distinct; Deactivated gray is its own.
      expect(new Set(f).size, `${card} repeats a colour`).toBe(f.length);
    }
  });

  it("colours inside one card stay apart in every vision (normal >= 15, colour-blind >= 8)", () => {
    // Note: the same hue may repeat in DIFFERENT cards (blue as a member and as Structural; orange as member 2 and as
    // Cosmetic). Arc accepted this because names and labels always sit beside the colour, so it is not tested.
    const cards = { "commit types": COMMITS, status: STATUS_TONES, "quality stack": [QUALITY.substantial, QUALITY.small], "source panel": Object.values(SOURCE_PANEL) };
    for (const [card, tones] of Object.entries(cards)) {
      for (const v of VISIONS) expect(minPair(fills(tones), v), `${card}, ${v}`).toBeGreaterThanOrEqual(v === "normal" ? 15 : 8);
    }
    for (const v of VISIONS) expect(minPair(fills(CALENDAR_LEVELS), v), `calendar ${v}`).toBeGreaterThanOrEqual(8);
  });

  it("member tones: the first 5 clearly apart, all 8 still", () => {
    for (const v of VISIONS) {
      expect(minPair(MEMBERS.slice(0, 5), v), `first 5, ${v}`).toBeGreaterThanOrEqual(v === "normal" ? 15 : 8);
      expect(minPair(MEMBERS, v), `all 8, ${v}`).toBeGreaterThanOrEqual(v === "normal" ? 15 : 7);
    }
  });

  it("a colour slot maps to one tone, and slots past eight repeat", () => {
    MEMBER_TONES.forEach((tone, i) => expect(toneForSlot(i)).toBe(tone));
    expect(toneForSlot(8)).toBe(MEMBER_TONES[0]);
    expect(toneForSlot(-1)).toBe(MEMBER_TONES[7]);
  });
});
