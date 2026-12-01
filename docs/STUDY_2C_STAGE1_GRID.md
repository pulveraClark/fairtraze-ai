All constants are starting values, no source; this grid is the sensitivity result.

# Panel 2C, Stage 1: variant grid (read-only)

Same synthetic team of four (Members A to D) and the same "today" (rules v4, real `shared/` scoring) as `STUDY_2C_STAGE1.md`. Only the proposed rule changes. Nothing in the app changes. Re-run with `npx tsx scripts/study-2c/run-grid.ts`; edit the variant rows in `scripts/study-2c/gridVariants.ts` and `COMMENT_IMPORT_SHARE_CAP` in `constants.ts`.

Scenarios: 1 honest worker, 2 padding (blank lines, closing braces, comments), 3 one 5,000-line paste, 4 the same dump in 8 commits on one day, 7 balanced team. GitHub side only. Every number is Member D's share unless said otherwise.

## Variants

| Id | Rule | Cap | Over-cap factor | Comment/import cap |
|---|---|---|---|---|
| V0 | per-commit cap, then day cap on the capped sum | 400 | 0.25 | off |
| V1 | day cap on the day's raw total only | 400 | 0.25 | off |
| V1c | day cap on the day's raw total only | 400 | 0.25 | on (30% of the commit's weighted lines, comments included) |
| V2 | day cap on the day's raw total only | 300 | 0.25 | off |
| V2c | day cap on the day's raw total only | 300 | 0.25 | on (30% of the commit's weighted lines, comments included) |
| V3 | day cap on the day's raw total only | 400 | 0.1 | off |
| V3c | day cap on the day's raw total only | 400 | 0.1 | on (30% of the commit's weighted lines, comments included) |
| V4 | day cap on the day's raw total only | 300 | 0.1 | off |
| V4c | day cap on the day's raw total only | 300 | 0.1 | on (30% of the commit's weighted lines, comments included) |

## Main table: D's share, today -> proposed

| Variant | S1 honest | S2 padding | S3 giant paste | S4 split in 8 | Split gain (S4 - S3, points) | S7 balanced: largest member move (points) | S7 within 1 point? |
|---|---|---|---|---|---|---|---|
| **V0** | 20.7% -> 20.8% | 38.2% -> 22.9% | 41.7% -> 25.6% | 43.6% -> 32.2% | +6.6 | 0.2 | **Yes** |
| **V1** | 20.7% -> 20.8% | 38.2% -> 22.9% | 41.7% -> 31.9% | 43.6% -> 33.8% | +1.9 | 0.2 | **Yes** |
| **V1c** | 20.7% -> 20.8% | 38.2% -> 19.0% | 41.7% -> 31.9% | 43.6% -> 33.8% | +1.9 | 0.2 | **Yes** |
| **V2** | 20.7% -> 20.8% | 38.2% -> 22.9% | 41.7% -> 31.4% | 43.6% -> 33.3% | +1.9 | 0.2 | **Yes** |
| **V2c** | 20.7% -> 20.8% | 38.2% -> 19.0% | 41.7% -> 31.4% | 43.6% -> 33.3% | +1.9 | 0.2 | **Yes** |
| **V3** | 20.7% -> 20.8% | 38.2% -> 22.9% | 41.7% -> 27.2% | 43.6% -> 29.1% | +1.9 | 0.2 | **Yes** |
| **V3c** | 20.7% -> 20.8% | 38.2% -> 18.1% | 41.7% -> 27.2% | 43.6% -> 29.1% | +1.9 | 0.2 | **Yes** |
| **V4** | 20.7% -> 20.8% | 38.2% -> 22.9% | 41.7% -> 26.3% | 43.6% -> 28.2% | +1.9 | 0.2 | **Yes** |
| **V4c** | 20.7% -> 20.8% | 38.2% -> 18.1% | 41.7% -> 26.3% | 43.6% -> 28.2% | +1.9 | 0.2 | **Yes** |

Split gain today (no fix): +1.9 points (the commit-count signal only). S7 "today" is the same in every row, so its move is how far the proposed rule shifts a balanced team.

## How much the odd behaviour still earns (points over the no-odd-behaviour case)

| Variant | S2 padding earns | S3 paste earns | S4 split earns |
|---|---|---|---|
| Today (no fix) | 25.6 | 26.5 | 28.4 |
| V0 | 10.2 | 10.4 | 17.0 |
| V1 | 10.2 | 16.7 | 18.6 |
| V1c | 6.3 | 16.7 | 18.6 |
| V2 | 10.2 | 16.2 | 18.1 |
| V2c | 6.3 | 16.2 | 18.1 |
| V3 | 10.2 | 12.0 | 13.9 |
| V3c | 5.4 | 12.0 | 13.9 |
| V4 | 10.2 | 11.1 | 13.0 |
| V4c | 5.4 | 11.1 | 13.0 |

## Flags and Gini (Gini is instructor view only, never shown to students)

Flags are any member's Low contribution or Overload, proposed rule (today's flags in the first row). Gini today -> proposed.

| Variant | S1 | S2 | S3 | S4 | S7 |
|---|---|---|---|---|---|
| Today flags | none | none | none | none | none |
| V0 | none; 0.070 -> 0.068 | none; 0.152 -> 0.046 | none; 0.185 -> 0.039 | none; 0.204 -> 0.094 | none; 0.018 -> 0.016 |
| V1 | none; 0.070 -> 0.068 | none; 0.152 -> 0.046 | none; 0.185 -> 0.091 | none; 0.204 -> 0.109 | none; 0.018 -> 0.016 |
| V1c | none; 0.070 -> 0.068 | none; 0.152 -> 0.086 | none; 0.185 -> 0.091 | none; 0.204 -> 0.109 | none; 0.018 -> 0.016 |
| V2 | none; 0.070 -> 0.068 | none; 0.152 -> 0.046 | none; 0.185 -> 0.086 | none; 0.204 -> 0.105 | none; 0.018 -> 0.016 |
| V2c | none; 0.070 -> 0.068 | none; 0.152 -> 0.086 | none; 0.185 -> 0.086 | none; 0.204 -> 0.105 | none; 0.018 -> 0.016 |
| V3 | none; 0.070 -> 0.068 | none; 0.152 -> 0.046 | none; 0.185 -> 0.045 | none; 0.204 -> 0.064 | none; 0.018 -> 0.016 |
| V3c | none; 0.070 -> 0.068 | none; 0.152 -> 0.096 | none; 0.185 -> 0.045 | none; 0.204 -> 0.064 | none; 0.018 -> 0.016 |
| V4 | none; 0.070 -> 0.068 | none; 0.152 -> 0.046 | none; 0.185 -> 0.041 | none; 0.204 -> 0.056 | none; 0.018 -> 0.016 |
| V4c | none; 0.070 -> 0.068 | none; 0.152 -> 0.096 | none; 0.185 -> 0.041 | none; 0.204 -> 0.056 | none; 0.018 -> 0.016 |

## Picking a variant

Variants that keep the balanced team (S7) within 1 point: **V0, V1, V1c, V2, V2c, V3, V3c, V4, V4c**.

| Variant | S7 within 1 point | Split gain (points) | Paste still earns | Padding still earns |
|---|---|---|---|---|
| V0 | Yes | +6.6 | 10.4 | 10.2 |
| V1 | Yes | +1.9 | 16.7 | 10.2 |
| V1c | Yes | +1.9 | 16.7 | 6.3 |
| V2 | Yes | +1.9 | 16.2 | 10.2 |
| V2c | Yes | +1.9 | 16.2 | 6.3 |
| V3 | Yes | +1.9 | 12.0 | 10.2 |
| V3c | Yes | +1.9 | 12.0 | 5.4 |
| V4 | Yes | +1.9 | 11.1 | 10.2 |
| V4c | Yes | +1.9 | 11.1 | 5.4 |

**Reading:**

- Splitting: V0 still rewards splitting beyond today's +1.9 points (the cap order stacks two cuts on one big commit). The 8 split-neutral variants (V1, V1c, V2, V2c, V3, V3c, V4, V4c) give exactly the commit-count gain that exists today and nothing more: no cap touches commit count or active days.
- Among split-neutral variants that pass S7, the giant paste earns least under **V4**: 11.1 points (today 26.5). It never reaches zero, because the code is real and part of it must count. V0 shows a lower paste number (10.4) only because its two caps cut a single commit twice, and that same stacking is why it rewards splitting.
- Padding earns least under **V3c**: 5.4 points (today 25.6). Compare each V#c row with its V# row: the comment/import cap removes 3.9 points at factor 0.25. The rest of what padding earns comes from the extra commits and the comment lines still allowed.
- Check the S1 column too: an honest team should stay close to today. A smaller cap or smaller factor lowers how much a big commit can add, but also trims honest large commits.

Nothing here changes any score in the app. Adopting a variant needs its own approval and a scoring-rules version bump.
