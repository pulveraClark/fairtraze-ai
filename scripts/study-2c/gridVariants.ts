// The variant table for the grid. Edit a row to change the grid. All values are starting values, no source.
import type { Variant } from "./engine.js";
import { COMMIT_CAP_LINES, OVER_CAP_FACTOR, TUNING_GITHUB_DAY_CAPS, TUNING_GITHUB_FACTOR, TUNING_DOCS_DAY_CAPS } from "./constants.js";

export interface NamedVariant extends Variant { id: string; label: string }

const day = (id: string, cap: number, factor: number, commentCap: boolean): NamedVariant => ({
  id, rule: "dayOnly", cap, factor, commentCap,
  label: `day cap only, ${cap} / ${factor}${commentCap ? ", + comment/import cap" : ""}`,
});

export const VARIANTS: NamedVariant[] = [
  { id: "V0", rule: "commitThenDay", cap: COMMIT_CAP_LINES, factor: OVER_CAP_FACTOR, commentCap: false, label: "current study rule (per-commit cap, then day cap)" },
  day("V1", 400, 0.25, false), day("V1c", 400, 0.25, true),
  day("V2", 300, 0.25, false), day("V2c", 300, 0.25, true),
  day("V3", 400, 0.1, false), day("V3c", 400, 0.1, true),
  day("V4", 300, 0.1, false), day("V4c", 300, 0.1, true),
];

/** Final tuning (GitHub): V3c, V5c, V6c = day cap 400 / 600 / 800, factor 0.10, comment cap on. */
export const TUNING_VARIANTS: NamedVariant[] = TUNING_GITHUB_DAY_CAPS.map((cap, i) =>
  day(["V3c", "V5c", "V6c"][i], cap, TUNING_GITHUB_FACTOR, true));

/** Final tuning (Docs): D3, D6, D10 = per-day cap in characters, with insert rule I2 (T=1500, F=0.25). */
export const TUNING_DOCS_VARIANTS = TUNING_DOCS_DAY_CAPS.map((cap, i) => ({ id: ["D3", "D6", "D10"][i], dayCapChars: cap }));

/** Scenario 7 must keep every member within this many points of today's share. */
export const BALANCED_MAX_MOVE_POINTS = 1;
