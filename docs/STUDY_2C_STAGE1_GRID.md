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

## Part 2. Cost to honest work

### S8: honest heavy day (GitHub)

Member D writes about 900 weighted lines of real code on one Manila day over 5 normal commits (functions, control flow, two with tests), after 4 light commits on earlier days. A, B and C work steadily. Nothing odd happens, so any drop is a cost to honest work. Cost = D's share today minus proposed, in points; marked when it is more than 3.

D's heavy day: 925 weighted lines (structure weights x file weights, before commit impact).

| Variant | D today -> proposed | Cost to honest work (points) | Flags (any member, proposed) | Gini today -> proposed (instructor only) |
|---|---|---|---|---|
| V0 | 27.2% -> 22.9% | 4.3 **(loses more than 3)** | none | 0.047 -> 0.047 |
| V1 | 27.2% -> 22.9% | 4.3 **(loses more than 3)** | none | 0.047 -> 0.047 |
| V1c | 27.2% -> 22.9% | 4.3 **(loses more than 3)** | none | 0.047 -> 0.047 |
| V2 | 27.2% -> 21.8% | 5.4 **(loses more than 3)** | none | 0.047 -> 0.057 |
| V2c | 27.2% -> 21.8% | 5.4 **(loses more than 3)** | none | 0.047 -> 0.057 |
| V3 | 27.2% -> 21.8% | 5.4 **(loses more than 3)** | none | 0.047 -> 0.058 |
| V3c | 27.2% -> 21.8% | 5.4 **(loses more than 3)** | none | 0.047 -> 0.058 |
| V4 | 27.2% -> 20.5% | 6.7 **(loses more than 3)** | none | 0.047 -> 0.071 |
| V4c | 27.2% -> 20.5% | 6.7 **(loses more than 3)** | none | 0.047 -> 0.071 |

Flags today: none. **Cost to honest work per variant:** V0 4.3 (over 3), V1 4.3 (over 3), V1c 4.3 (over 3), V2 5.4 (over 3), V2c 5.4 (over 3), V3 5.4 (over 3), V3c 5.4 (over 3), V4 6.7 (over 3), V4c 6.7 (over 3).

Variants where honest heavy work loses more than 3 points: **V0, V1, V1c, V2, V2c, V3, V3c, V4, V4c**.

### Docs: the insert rule (one insert counts in full up to T characters, the rest at factor F; size only, no paste flag)

Scenarios (member D, team of four): **S5** the same ~300-character paragraph pasted 40 times; **S6** one single insert of 20,000 characters; **S6b** the same 20,000 characters as 50 inserts of 400; **S9** D honestly types 6,000 characters in one day as 24 bursts of 250; **S7** balanced Docs team (control). Cells are D's share, today -> proposed. For S9 the cost is D's share today minus proposed, in points.

The honest-long-write limit is 300 characters per insert event (S9 uses 250).

#### Without the per-day cap (repeat rule, block weights and the insert rule only)

| Variant | S5 repeated | S6 one 20,000 insert | S6b same text, 50 inserts | S9 honest 6,000 | S9 cost (points) | S7 balanced: largest move (points) | S7 within 1 point? |
|---|---|---|---|---|---|---|---|
| **I0** no insert rule | 30.0% -> 13.3% | 34.9% -> 34.9% | 34.9% -> 34.9% | 26.7% -> 26.6% | 0.1 | 0.0 | **Yes** |
| **I1** T=1000, F=0.25 | 30.0% -> 13.3% | 34.9% -> 24.6% | 34.9% -> 34.9% | 26.7% -> 26.6% | 0.1 | 0.0 | **Yes** |
| **I2** T=1500, F=0.25 | 30.0% -> 13.3% | 34.9% -> 25.1% | 34.9% -> 34.9% | 26.7% -> 26.6% | 0.1 | 0.0 | **Yes** |
| **I3** T=3000, F=0.25 | 30.0% -> 13.3% | 34.9% -> 26.5% | 34.9% -> 34.9% | 26.7% -> 26.6% | 0.1 | 0.0 | **Yes** |
| **I4** T=1500, F=0.1 | 30.0% -> 13.3% | 34.9% -> 20.8% | 34.9% -> 34.9% | 26.7% -> 26.6% | 0.1 | 0.0 | **Yes** |

**Cost to honest work (S9) per variant:** I0 0.1, I1 0.1, I2 0.1, I3 0.1, I4 0.1. No variant makes honest long writing lose more than 3 points.

#### With the per-day cap (3,000 characters in full, then 25%: the Stage 1 Docs proposal)

| Variant | S5 repeated | S6 one 20,000 insert | S6b same text, 50 inserts | S9 honest 6,000 | S9 cost (points) | S7 balanced: largest move (points) | S7 within 1 point? |
|---|---|---|---|---|---|---|---|
| **I0** no insert rule | 30.0% -> 13.3% | 34.9% -> 26.5% | 34.9% -> 26.5% | 26.7% -> 23.2% | 3.5 **(loses more than 3)** | 0.0 | **Yes** |
| **I1** T=1000, F=0.25 | 30.0% -> 13.3% | 34.9% -> 21.4% | 34.9% -> 26.5% | 26.7% -> 23.2% | 3.5 **(loses more than 3)** | 0.0 | **Yes** |
| **I2** T=1500, F=0.25 | 30.0% -> 13.3% | 34.9% -> 21.6% | 34.9% -> 26.5% | 26.7% -> 23.2% | 3.5 **(loses more than 3)** | 0.0 | **Yes** |
| **I3** T=3000, F=0.25 | 30.0% -> 13.3% | 34.9% -> 22.1% | 34.9% -> 26.5% | 26.7% -> 23.2% | 3.5 **(loses more than 3)** | 0.0 | **Yes** |
| **I4** T=1500, F=0.1 | 30.0% -> 13.3% | 34.9% -> 20.3% | 34.9% -> 26.5% | 26.7% -> 23.2% | 3.5 **(loses more than 3)** | 0.0 | **Yes** |

**Cost to honest work (S9) per variant:** I0 3.5, I1 3.5, I2 3.5, I3 3.5, I4 3.5. Honest work loses more than 3 points under: **I0, I1, I2, I3, I4**.

**What a size-only rule cannot stop.** The insert rule looks at one insert event at a time, so text pasted in pieces under T slips through (S6b under I2 without the day cap: D at 34.9% against 25.1% for the same text pasted at once, and 34.9% with no rule); the only rule here that limits the pieces is the per-day cap (S6b with the day cap alone: 26.5%), but the day cap also trims an honest long day (S9 with the day cap alone: D 26.7% -> 23.2%, a cost of 3.5 points). So the day cap does the stopping and the insert rule only helps against one big paste (S6: 34.9% with no rule, 25.1% under I2).

Note on Stage 1 scenario 6: its text says about 20,000 characters, but its data is about 27,000 characters (50 inserts of about 540). The Stage 1 numbers are right for that data; the Stage 1 setup line is corrected, and scenario 6 here uses exactly 20,000.

Nothing here changes any score in the app. Adopting any rule needs its own approval and a scoring-rules version bump.

## Final tuning of the day caps

All values are starting guesses, no source. "Earns" = points over the same member without the odd behaviour. Honest-work cost is marked when more than 3 points.

### GitHub: day cap 400 / 600 / 800 (V3c / V5c / V6c), factor 0.1, comment/import cap on

| Variant | S2 padding | S3 giant paste | S4 split in 8 | Split gain (S4 - S3, points) | S7 largest move (points) | S8 honest heavy day | S8 cost (points) | Padding earns | Paste earns |
|---|---|---|---|---|---|---|---|---|---|
| **V3c** (400) | 38.2% -> 18.1% | 41.7% -> 27.2% | 43.6% -> 29.1% | +1.9 | 0.2 | 27.2% -> 21.8% | 5.4 **(loses more than 3)** | 5.4 | 12.0 |
| **V5c** (600) | 38.2% -> 18.1% | 41.7% -> 28.8% | 43.6% -> 30.7% | +1.9 | 0.2 | 27.2% -> 24.1% | 3.1 **(loses more than 3)** | 5.4 | 13.6 |
| **V6c** (800) | 38.2% -> 18.1% | 41.7% -> 30.2% | 43.6% -> 32.1% | +1.9 | 0.2 | 27.2% -> 26.1% | 1.1 | 5.4 | 15.0 |

Flag changes (Low contribution / Overload, any member) in S2, S3, S4, S7: V3c none; V5c none; V6c none. Today, padding earns 25.6 and the paste 26.5 points.

**Reading:** among rows that keep honest-work cost at or under 3 points (and the balanced team within 1 point), the lowest padding plus paste earnings is **V6c**: honest cost 1.1 points, padding plus paste earnings 20.4 points in total. Rows over the limit: V3c (5.4), V5c (3.1).

### Docs: insert rule I2 (T=1500, F=0.25), per-day cap 3000 / 6000 / 10000 characters (D3 / D6 / D10)

| Variant | S5 repeated | S6 one 20,000 insert | S6b same text, 50 inserts | S9 honest 6,000 | S9 cost (points) | S7 largest move (points) | Earns S5 / S6 / S6b (points) |
|---|---|---|---|---|---|---|---|
| **D3** (3,000) | 30.0% -> 13.3% | 34.9% -> 21.6% | 34.9% -> 26.5% | 26.7% -> 23.2% | 3.5 **(loses more than 3)** | 0.0 | 3.0 / 11.3 / 16.2 |
| **D6** (6,000) | 30.0% -> 13.3% | 34.9% -> 25.0% | 34.9% -> 28.8% | 26.7% -> 26.6% | 0.1 | 0.0 | 3.0 / 14.7 / 18.5 |
| **D10** (10,000) | 30.0% -> 13.3% | 34.9% -> 25.1% | 34.9% -> 31.1% | 26.7% -> 26.6% | 0.1 | 0.0 | 3.0 / 14.8 / 20.8 |
| **off** (no day cap, reference) | 30.0% -> 13.3% | 34.9% -> 25.1% | 34.9% -> 34.9% | 26.7% -> 26.6% | 0.1 | 0.0 | 3.0 / 14.8 / 24.6 |

Flag changes (Low contribution / Overload, any member) in S5, S6, S6b, S9, S7: D3 none; D6 none; D10 none.

**Reading:** among rows that keep honest-work cost at or under 3 points (and the balanced team within 1 point), the lowest S5 + S6 + S6b earnings is **D6**: honest cost 0.1 points, S5 + S6 + S6b earnings 36.2 points in total. Rows over the limit: D3 (3.5).

Nothing here changes any score in the app. Adopting any rule needs its own approval and a scoring-rules version bump.
