# Panel 2C: results under the shipped rules (rules v5)

Same synthetic team of four (Members A to D) and the same "today" (rules v4, real `shared/` scoring) as `STUDY_2C_STAGE1.md`. Every number is Member D's share. "Stage 1 proposal" is the earlier study rule set; "Shipped v5" is what the app uses now. Read-only: nothing here changes any score in the app.

**Rules v6:** v6 differs from v5 only for large newly added files that GitHub does not show; Table 69 is unchanged.

Reproduce with `npx tsx scripts/study-2c/shippedStudy.ts` (prints this table; writes no file, no database, no network).

| Scenario (member D) | Today (v4) | Stage 1 proposal | Shipped v5 | Difference (points) | Flags under shipped v5 |
|---|---|---|---|---|---|
| S1 Honest worker | 20.7% | 20.8% | 20.8% | +0.0 | none |
| S2 Padding with blank lines, closing braces and comments | 38.2% | 22.9% | 18.1% | -4.8 | none |
| S3 One giant paste of real code | 41.7% | 25.6% | 28.8% | +3.2 | none |
| S4 The same dump, split into 8 commits | 43.6% | 32.2% | 30.7% | -1.5 | D: deadline-driven |
| S5 Docs: the same paragraph pasted many times | 30.0% | 13.3% | 13.3% | +0.0 | none |
| S6 Docs: one very large insert | 37.1% | 28.4% | 30.2% | +1.8 | none |
| S7 Control: a balanced team (GitHub) | 24.9% | 24.8% | 24.8% | +0.0 | none |
| S7 Control: a balanced team (Docs) | 22.8% | 22.8% | 22.8% | +0.0 | none |
| S8 Honest heavy day (GitHub) | 27.2% | 22.9% | 24.1% | +1.2 | none |
| S5 repeated paragraph, grid version (Docs) | 30.0% | 13.3% | 13.3% | +0.0 | none |
| S6 one 20,000-character insert (Docs) | 34.9% | 26.5% | 25.0% | -1.5 | none |
| S6b same text in 50 inserts (Docs) | 34.9% | 26.5% | 28.8% | +2.3 | none |
| S9 honest 6,000 characters (Docs) | 26.7% | 23.2% | 26.6% | +3.4 | D: deadline-driven |
| S7 balanced team, grid version (Docs) | 22.8% | 22.8% | 22.8% | +0.0 | none |

Low contribution / Overload flag changes (today, Stage 1 proposal and shipped v5 compared): none

**Flags:** no Low contribution or Overload flag changes in any scenario, under the Stage 1 proposal or under the shipped rules. `deadline-driven` on Member D in S4 and S9 is the same in all three columns, so it is not a change.

## Notes

**(a) Which values each column used.** `STUDY_2C_STAGE1.md` holds the earlier proposal numbers: GitHub caps 400 and 300 (a per-commit cap, then a day cap), over-cap factor 0.25, no comment/import cap; Docs day cap 3,000 and no insert limit. The shipped values are: GitHub day cap 600, over-cap factor 0.10, comment/import cap 30%; Docs insert limit 1,500 at 0.25 and Docs day cap 6,000 at 0.25. The grid in `STUDY_2C_STAGE1_GRID.md` already has the shipped-equivalent rows (GitHub `V5c`, Docs `D6`).

**(b) Honest heavy day.** The honest heavy day (S8) loses 3.1 points against today (27.2% to 24.1% under `V5c`, the shipped 600 cap). That is 0.1 over the grid's own 3-point limit. The limit is our own, not an outside standard. The grid's own reading preferred `V6c` (800: cost 1.1 points); the shipped value is 600.

**(c) Known differences between the live app and the reference function.** The study and the tests use `adjustDocsInserts`; the app uses `docsBlocks.ts` and `docsCredit.ts`. `server/test/docsLiveMatchesReference.test.ts` shows equal results for repeated text, the 1,500 insert limit, the 6,000 day cap, headings, paragraphs, list items, block quotes and table cells, and pins these differences (the live app is the intended behaviour):
- A heading counts live when the same member wrote body text earlier the same day. The reference needs the body after the heading.
- Repeated body text does not unlock a heading live. In the reference it does.
- Captions and boilerplate are not detected live. Only block quotes get the 0.3 weight; the reference also counts captions and boilerplate at 0.3.

All constants are starting values with no outside source. Structure weights are adopted from UnifIDE (Cabiso, Taboada and Valdehuesa, 2026); caps and limits are our own design.
