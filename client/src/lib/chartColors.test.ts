import { describe, it, expect } from "vitest";
import { contrastRatio } from "./contrast";
import {
  ACCOUNT_STATUS, BRIEF, CALENDAR_LEVELS, COMMIT_TYPE, MEMBER_TONES, QUALITY, SOURCE_PANEL, STATUS, TASK_STATUS, TRACK,
  WHITE, allTones, edgeFor, memberToneMap, type Tone,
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
function hsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = rgb(hex).map((x) => x / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}

const BLUES = [COMMIT_TYPE.structural, COMMIT_TYPE.functional, COMMIT_TYPE.cosmetic, COMMIT_TYPE.trivial];
const STATUS_TONES = [STATUS.complete, STATUS.partial, STATUS.look, STATUS.nothing];
const fills = (t: readonly Tone[]) => t.map((x) => x.fill);

describe("chart colours", () => {
  it("has no red and no strong orange anywhere", () => {
    for (const t of allTones()) {
      for (const hex of [t.fill, t.edge]) {
        const { h, s } = hsl(hex);
        const red = (h <= 12 || h >= 348) && s >= 0.5;
        const orange = h > 12 && h <= 40 && s >= 0.6 && hsl(hex).l > 0.3 && hsl(hex).l < 0.7;
        expect(red || orange, `${hex} is red or strong orange`).toBe(false);
      }
    }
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

  it("member tones are not the hue of a blue step or a status colour", () => {
    const others = [...fills(BLUES), ...fills(STATUS_TONES), TRACK.fill];
    for (const m of MEMBER_TONES) {
      for (const o of others) expect(dist(m.fill, o, "normal"), `${m.fill} vs ${o}`).toBeGreaterThanOrEqual(18);
    }
  });

  it("member tones stay apart: the first 5 clearly, all 8 still", () => {
    const first5 = fills(MEMBER_TONES.slice(0, 5));
    for (const v of VISIONS) {
      expect(minPair(first5, v), `first 5, ${v}`).toBeGreaterThanOrEqual(v === "normal" ? 20 : 13);
      expect(minPair(fills(MEMBER_TONES), v), `all 8, ${v}`).toBeGreaterThanOrEqual(7);
    }
  });

  it("member tones are muted, never green, and keep out of the status hue bands", () => {
    const MUTED_MAX_SAT = 0.23; // at or below this a tone is nearly gray (clay, khaki, slate)
    MEMBER_TONES.forEach((t, i) => {
      const { h, s, l } = hsl(t.fill);
      const name = `member ${i + 1} ${t.fill}`;
      expect(s, `${name} saturation`).toBeGreaterThanOrEqual(0.12);
      expect(s, `${name} saturation`).toBeLessThanOrEqual(0.34);
      expect(l, `${name} lightness`).toBeGreaterThanOrEqual(0.46);
      expect(l, `${name} lightness`).toBeLessThanOrEqual(0.74);
      expect(h >= 66 && h <= 214, `${name} hue ${Math.round(h)} is green or teal`).toBe(false);
      // Chromatic tones stay out of the bands around gold (3-83), blue (178-263) and violet (209-289).
      if (s > MUTED_MAX_SAT) expect(h < 3 || h > 289, `${name} hue ${Math.round(h)} sits in a status band`).toBe(true);
    });
  });

  it("the first five member tones come from five different families, one of them a cool gray", () => {
    const hues = MEMBER_TONES.slice(0, 5).map((t) => hsl(t.fill).h);
    expect(hues[4]).toBeGreaterThanOrEqual(200); // slate
    expect(hues[4]).toBeLessThanOrEqual(260);
    for (const b of BLUES) expect(dist(MEMBER_TONES[4].fill, b.fill, "normal")).toBeGreaterThanOrEqual(18);
  });

  it("status colours and the blue steps stay apart in every vision", () => {
    for (const v of VISIONS) {
      expect(minPair(fills(STATUS_TONES), v), `status ${v}`).toBeGreaterThanOrEqual(15);
      expect(minPair(fills(BLUES), v), `blue ${v}`).toBeGreaterThanOrEqual(12);
      expect(minPair(fills(CALENDAR_LEVELS), v), `calendar ${v}`).toBeGreaterThanOrEqual(8);
    }
  });

  it("a member's colour follows the user id, not the order or the group size", () => {
    const base = memberToneMap([40, 12, 77]);
    expect(memberToneMap([77, 40, 12]).get(40)).toBe(base.get(40));
    const grown = memberToneMap([12, 40, 77, 90]);
    for (const id of [12, 40, 77]) expect(grown.get(id)).toBe(base.get(id));
    expect(grown.get(90)).toBe(MEMBER_TONES[3]);
  });
});
