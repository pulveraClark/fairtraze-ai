Earlier proposal numbers. The shipped v5 results are in STUDY_2C_SHIPPED_V5.md.

# Panel 2C, Stage 1: sensitivity study (read-only)

**Question from the panel:** "contribution percentage stays high if a lot of lines are added."

This study changes **no** score in the app. It takes fixed, made-up data for a team of four (Members A to D), scores it with the real shared scoring code ("today", rules v4), and scores it again with three proposed fixes ("proposed"). Names are made up. No database, network or keys are used. Re-run with `npx tsx scripts/study-2c/run.ts`.

## What was tested

- **A. Structure-weighted lines** (idea from UnifIDE, Cabiso et al. 2026): definitions 2.0, control flow and return 1.5, literal assignment 0.8, imports and comments 0.3, empty / closing-only / no-letter lines 0, all other code 1.0. Replaces today's code 1.0 / comment 0.25 / blank 0. File-type weights, commit impact and the self-churn discount are kept.
- **B. Cap with diminishing returns:** the first 400 weighted lines of a commit count in full, lines beyond count 25%. The same cap applies to a member's total per Manila day (400 in full, then 25%).
- **C. Docs:** a paragraph of 20+ characters counts once per member; a heading counts only when body text follows it that day (at most 80 characters); block weights (sentence 1.0, list item 0.7, quote/caption/boilerplate 0.3); per-day cap of 3000 weighted characters in full, then 25%. A write that is entirely repeated text no longer counts as a session.

**All constants are starting guesses with no source** (the 400, the 25%, the 3,000, the 20-character repeat minimum, the 80-character heading limit, and the line weights taken from the brief). Edit `scripts/study-2c/constants.ts` and re-run to see how the results move.

## How "today" was computed (baseline truth check)

- Shares, flags, Gini and team health come from the **real** `computeTeamReport`, `computeDocumentTeamReport` and `computeCombinedTeamReport` in `shared/` (imported, not copied). The proposed column calls the same functions with different inputs, so formulas, thresholds (free-rider < 0.5 of an equal share, overload > 1.75) and weights are identical.
- The one piece rebuilt in the study is the assembly of `weightedAdditions`, because it lives in `server/src/lib/github.ts` (`fetchCommitDiffStats`, which needs Octokit and a database) and is not exported from `shared/`. It was read and mirrored in the same order: per file (code 1.0 / comment 0.25 / blank 0) x file-type weight, summed per commit, x commit-impact multiplier, summed over commits. The self-churn discount is applied later inside `computeTeamReport`, as in the app. A test checks a known commit against a hand calculation of that order. **Differences found: none that affect these results.** Two simplifications: synthetic data has no self-deleted lines (self-churn 0), and the server skips files with no patch while still counting them for commit impact; every study file has a patch.
- Docs "today" is built from the synthetic inserts with a simplified edit-type weight (an insert of 30+ characters is substantive 1.0, shorter is revision 0.7); the real pipeline classifies each edit from its shape. All inserts are retained (nothing deleted).

## Honest limits of the line classifier

It uses regular expressions, not a parser, line by line, with a small state for block comments and docstrings. A triple-quoted string that is data is read as a comment. Minified code is one line. A language with no rules falls to 1.0. Someone who writes real-looking but useless statements (for example `if (x) {}`) still earns structure weight: this checks shape, not quality.

## Scenario 1: Honest worker

*Setup:* Four members commit steadily over two weeks: real functions, tests, a few notes. D is a little lighter.

**Shares (GitHub)**

| Member | Share today (v4) | Share proposed | Change (points) | Low contribution flag | Overload flag |
|---|---|---|---|---|---|
| Member A | 29.5% | 29.3% | -0.2 | No | No |
| Member B | 25.6% | 25.8% | +0.2 | No | No |
| Member C | 24.2% | 24.1% | -0.1 | No | No |
| Member D | 20.7% | 20.8% | +0.1 | No | No |

Gini (instructor view only, not shown to students): today 0.070 (Healthy), proposed 0.068 (Healthy).

**What this shows**

With honest, steady work the two columns are almost the same. The largest move for any member is 0.2 points. No Low contribution or Overload flag changes. The fixes do not punish normal work here.

## Scenario 2: Padding with blank lines, closing braces and comments

*Setup:* D has 5 small commits, then 2 commits of 3,000 padding lines each (blank lines, `}`, `//` comments and one 300-line block comment).

**Shares (GitHub)**

| Member | Share today (v4) | Share proposed | Change (points) | Low contribution flag | Overload flag |
|---|---|---|---|---|---|
| Member A | 22.6% | 28.5% | +5.9 | No | No |
| Member B | 20.4% | 25.2% | +4.8 | No | No |
| Member C | 18.8% | 23.4% | +4.6 | No | No |
| Member D | 38.2% | 22.9% | -15.3 | No | No |

Gini (instructor view only, not shown to students): today 0.152 (Healthy), proposed 0.046 (Healthy).

**What this shows**

Without the padding, D would hold 12.6% today. With it, D holds 38.2% (+25.6 points), because today closing braces count as full code lines, comments count 0.25, and the lines of a block comment (which have no `//`) count as code.

With the proposed rules D holds 22.9% (+10.2 points over the no-padding case). Blank lines, closing braces and block-comment continuation now count 0.3 or 0, so the 3,000 padding lines of each commit are worth about 252 weighted lines instead of about 1,514.

**Not fully fixed:** the padding still earns about 10.2 points. The reason is that comment lines are worth 0.3 under the brief's weights (today's rate is 0.25), so thousands of comment lines still add up. A cap on comment lines per commit, or a lower comment weight, would close this; it is not part of the brief, so it was not tried.

No Low contribution or Overload flag changes. In this team D was not flagged for overload even before the fix (the limit is 175% of an equal share); with a smaller team or heavier padding the flag could appear today.

## Scenario 3: One giant paste of real code

*Setup:* D has 6 small commits, then one commit of 5,000 lines of real working code the day before the deadline.

**Shares (GitHub)**

| Member | Share today (v4) | Share proposed | Change (points) | Low contribution flag | Overload flag |
|---|---|---|---|---|---|
| Member A | 21.3% | 27.4% | +6.1 | No | No |
| Member B | 19.3% | 24.3% | +5.0 | No | No |
| Member C | 17.7% | 22.6% | +4.9 | No | No |
| Member D | 41.7% | 25.6% | -16.1 | No | No |

Gini (instructor view only, not shown to students): today 0.185 (Healthy), proposed 0.039 (Healthy).

**What this shows**

D's 5,000 lines of real working code are worth 4,502 weighted lines under the structure weights (about 0.90 per line: definitions count double, closing braces and blank lines count 0). The commit cap cuts that to 1,426 (400 in full, 25% of the rest), and the same-day cap, applied to that result, cuts it again to 656. D's total weighted lines go from 4,775 today to 845.

D's share goes from 41.7% to 25.6%. Without the paste D would hold 15.2%, so **the paste still earns D 10.4 points** (today it earns 26.5).

**Not fully fixed:** this is working code, so the system cannot tell it is a paste, and part of it must count. Note the two caps are applied one after the other, so a single huge commit is reduced twice. If the day cap is instead applied to the day's raw total (the alternative, shown in scenario 4), the same paste leaves D at 31.9% (16.7 points over the no-paste case, 1,614 weighted lines in total).

No Low contribution or Overload flag changes.

## Scenario 4: The same dump, split into 8 commits

*Setup:* Same 5,000 lines as scenario 3, pushed as 8 commits of 625 lines on one day.

**Shares (GitHub)**

| Member | Share today (v4) | Share proposed | Change (points) | Low contribution flag | Overload flag |
|---|---|---|---|---|---|
| Member A | 20.6% | 25.0% | +4.4 | No | No |
| Member B | 18.7% | 22.3% | +3.6 | No | No |
| Member C | 17.1% | 20.6% | +3.5 | No | No |
| Member D | 43.6% | 32.2% | -11.4 | No | No |

Gini (instructor view only, not shown to students): today 0.204 (Moderate Risk), proposed 0.094 (Healthy).

**What this shows**

Splitting the same 5,000 lines into 8 commits on one day moves D from 41.7% to 43.6% today (+1.9 points). **Today, all of that gain comes from the commit-count signal**: the lines are identical, and the log of the commit count rises. Under the proposed rules D goes from 25.6% (one commit) to 32.2% (eight commits), **+6.6 points, so splitting still helps noticeably**.

Where those points come from (proposed rules, contribution points = weight x change in that signal's share):

| Signal | Weight | D's share of the signal, 1 commit | 8 commits | Points gained |
|---|---|---|---|---|
| Commit count (log scale) | 0.4 | 21.3% | 26.1% | +1.9 |
| Lines | 0.4 | 34.5% | 46.0% | +4.6 |
| Active days | 0.2 | 16.7% | 16.7% | +0.0 |

The commit-count and active-day signals are **not touched by the caps**: the extra 8 commits add about 1.9 points through commit count, and nothing through active days (it all happens on one day). The remaining 4.6 points come from the lines signal, and they are an effect of the order of the two caps: the single 5,000-line commit is cut by the commit cap and then by the day cap, while eight 625-line commits are cut less by the commit cap and are then limited once by the day cap (D's weighted lines: 845 in scenario 3, 1,370 here).

**Alternative order (day cap on the day's raw total, no cap stacking):** the one commit and the eight commits then give the same weighted lines (1,614), D holds 31.9% (one commit) and 33.8% (eight commits), and the only gain from splitting is the commit-count signal, **+1.9 points**. This version does not reward splitting through the lines signal, but it lets the giant paste earn more (16.7 points over the no-paste case instead of 10.4). Trade-off for you to decide.

Gini (instructor view only): today 0.204, proposed 0.094. No Low contribution or Overload flag changes.

## Scenario 5: Docs: the same paragraph pasted many times

*Setup:* D wrote 2 short sessions, then pasted one ~300-character paragraph 40 times in one sitting.

**Shares (Docs)**

| Member | Share today (v4) | Share proposed | Change (points) | Low contribution flag | Overload flag |
|---|---|---|---|---|---|
| Member A | 24.9% | 30.8% | +5.9 | No | No |
| Member B | 22.6% | 27.9% | +5.3 | No | No |
| Member C | 22.6% | 27.9% | +5.3 | No | No |
| Member D | 30.0% | 13.3% | -16.7 | No | No |

Gini (instructor view only, not shown to students): today 0.062 (Healthy), proposed 0.131 (Healthy).

**What this shows**

D typed or pasted 11,796 characters, of which 10,647 (90%) are copies of a paragraph D already wrote. Today every copy counts, so D holds 30.0% (without the pasting: 10.3%, so the pasting earns 19.7 points).

With the repeat rule D's weighted retained text goes from 11,777 to 1,135, and D holds 13.3% (3.0 points over the no-pasting case: the first copy of the paragraph still counts once, and the write still counts as one session).

The Gini value rises from 0.062 to 0.131. This is the fix working: the team looks less even because D's real contribution is small, not because anything is wrong. D is close to the Low contribution line (12.5% for four members) but not flagged.

**Limit:** the rule matches the same text after trimming, lower-casing and collapsing spaces. If D changed one word in every copy, or pasted many different filler paragraphs, this rule would not catch it. No Low contribution or Overload flag changes.

## Scenario 6: Docs: one very large insert

*Setup:* D wrote 2 short sessions, then inserted about 27,000 characters of different text in one sitting (50 inserts of about 540 characters; the grid's scenario 6 uses exactly 20,000).

**Shares (Docs)**

| Member | Share today (v4) | Share proposed | Change (points) | Low contribution flag | Overload flag |
|---|---|---|---|---|---|
| Member A | 22.4% | 25.5% | +3.1 | No | No |
| Member B | 20.3% | 23.1% | +2.8 | No | No |
| Member C | 20.3% | 23.1% | +2.8 | No | No |
| Member D | 37.1% | 28.4% | -8.7 | No | No |

Gini (instructor view only, not shown to students): today 0.132 (Healthy), proposed 0.045 (Healthy).

**What this shows**

D inserted 28,094 characters in total, nearly all in one sitting of different text. Today D holds 37.1% (26.8 points more than the 10.3% D would hold without the big insert).

With the proposed rules the day is capped at 3,000 weighted characters in full and 25% of the rest: D's weighted retained text goes from 28,075 to 9,917, and D holds 28.4%. **The big insert still earns 18.1 points**, because 25% of a very large block is still a lot of text.

**Not fully fixed:** text that is all different cannot be recognised as filler. A lower cap, a smaller beyond-the-cap factor, or a weaker per-day cap for a single insert would reduce it further. The existing "added in one go" hint for instructors remains the human check. No Low contribution or Overload flag changes.

## Scenario 7: Control: a balanced team

*Setup:* All four members work at a similar pace in both GitHub and Docs.

**GitHub only**

| Member | Share today (v4) | Share proposed | Change (points) | Low contribution flag | Overload flag |
|---|---|---|---|---|---|
| Member A | 25.4% | 25.6% | +0.2 | No | No |
| Member B | 25.9% | 25.8% | -0.1 | No | No |
| Member C | 23.7% | 23.9% | +0.2 | No | No |
| Member D | 24.9% | 24.8% | -0.1 | No | No |

Gini (instructor view only, not shown to students): today 0.018 (Healthy), proposed 0.016 (Healthy).

**Docs only**

| Member | Share today (v4) | Share proposed | Change (points) | Low contribution flag | Overload flag |
|---|---|---|---|---|---|
| Member A | 25.5% | 25.5% | +0.0 | No | No |
| Member B | 25.9% | 25.9% | +0.0 | No | No |
| Member C | 25.9% | 25.9% | +0.0 | No | No |
| Member D | 22.8% | 22.8% | +0.0 | No | No |

Gini (instructor view only, not shown to students): today 0.024 (Healthy), proposed 0.024 (Healthy).

**Combined (55% GitHub / 45% Docs)**

| Member | Share today (v4) | Share proposed | Change (points) | Low contribution flag | Overload flag |
|---|---|---|---|---|---|
| Member A | 25.4% | 25.6% | +0.2 | No | No |
| Member B | 25.9% | 25.8% | -0.1 | No | No |
| Member C | 24.7% | 24.8% | +0.1 | No | No |
| Member D | 24.0% | 23.9% | -0.1 | No | No |

Gini (instructor view only, not shown to students): today 0.016 (Healthy), proposed 0.016 (Healthy).

**What this shows**

For a balanced team the two columns are almost the same in GitHub (largest move 0.2 points), in Docs (0.0 points) and in the Combined blend (0.2 points). No Low contribution or Overload flag changes. The fixes do not punish normal work.

## Summary

Member D's share (the member the scenario is about; first table of each scenario; Combined is not used here):

| Scenario | D today | D proposed | Change (points) |
|---|---|---|---|
| 1. Honest worker | 20.7% | 20.8% | +0.1 |
| 2. Padding with blank lines, closing braces and comments | 38.2% | 22.9% | -15.3 |
| 3. One giant paste of real code | 41.7% | 25.6% | -16.1 |
| 4. The same dump, split into 8 commits | 43.6% | 32.2% | -11.4 |
| 5. Docs: the same paragraph pasted many times | 30.0% | 13.3% | -16.7 |
| 6. Docs: one very large insert | 37.1% | 28.4% | -8.7 |
| 7. Control: a balanced team | 24.9% | 24.8% | -0.1 |

Fix B limits how much one commit or one day can add; it does not remove commit-count or active-day effects. See scenario 4. Nothing here changes any score in the app; adopting any of it needs its own approval and a scoring-rules version bump.
