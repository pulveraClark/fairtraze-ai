import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "../router";
import { useAuth } from "../context/AuthContext";
import { roleHome } from "../lib/roleHome";
import { CARD, FOCUS_LIGHT } from "../components/ui";
import { AppFooter } from "../components/AppFooter";
import { studentHealthLabel } from "../lib/studentDisplay";
import { LOW_CONTRIBUTION_LABEL } from "../lib/flagLabel";
import {
  DEFAULT_WEIGHTS, FREE_RIDER_THRESHOLD, OVERLOAD_THRESHOLD, DEADLINE_DRIVEN_THRESHOLD,
  HEALTHY_GINI_THRESHOLD, MODERATE_RISK_GINI_THRESHOLD,
} from "@shared/scoring";
import { DOCUMENT_DEFAULT_WEIGHTS, TYPICAL_SESSION_CHARS_DEFAULT, MIN_ACTIVE_DAY_RETAINED_CHARS } from "@shared/documentScoring";
import { LINE_STRUCTURE_WEIGHTS, COMMENT_IMPORT_SHARE_CAP, GITHUB_DAY_CAP_LINES, GITHUB_OVER_CAP_FACTOR } from "@shared/lineStructure";
import { DEFAULT_BLEND_WEIGHTS } from "@shared/combinedScoring";
import { FILE_WEIGHTS } from "@shared/fileWeights";
import {
  COMMIT_IMPACT, STRUCTURAL_NEW_FILES_THRESHOLD, STRUCTURAL_FILES_TOUCHED_THRESHOLD,
} from "@shared/commitClassifier";
import {
  EDIT_TYPE_WEIGHT, SUBSTANTIVE_MIN_CHARS, TRIVIAL_MAX_CHARS,
} from "@shared/editClassifier";
import { HELP_ANCHORS, ROSTER_COUNTS } from "../lib/helpText";
import { HELP_FAQ } from "../lib/helpFaq";
import { findRanges, highlightTerms, matches, queryWords } from "../lib/helpSearch";

type View = "student" | "instructor";

const pct = (x: number) => `${Math.round(x * 100)}%`;
const x1 = (x: number) => `${x.toFixed(1)}×`;

/** Every anchor id the app links to must exist here; HelpPage.test.tsx checks it. */
export const HELP_PAGE_ANCHORS = HELP_ANCHORS;

/** Section ids hidden by the current search; empty when the box is empty. */
const HiddenSections = createContext<ReadonlySet<string>>(new Set());

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const hidden = useContext(HiddenSections).has(id);
  return (
    <section aria-labelledby={id} hidden={hidden} data-help-section={id} className={`${CARD} scroll-mt-4 p-4`}>
      <h2 id={id} className="scroll-mt-4 text-lg font-semibold text-slate-900">{title}</h2>
      <div className="mt-2 space-y-3 text-sm leading-normal text-slate-800 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

function Rows({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="divide-y divide-slate-200 rounded-lg border border-slate-200">
      {rows.map(([term, desc], i) => (
        <div key={i} className="grid gap-1 px-3 py-2 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
          <dt className="font-semibold text-slate-900">{term}</dt>
          <dd className="text-slate-800">{desc}</dd>
        </div>
      ))}
    </dl>
  );
}

const LINK = `font-medium text-indigo-700 underline underline-offset-2 rounded ${FOCUS_LIGHT}`;

export function HelpPage() {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const home = roleHome(user?.systemRole);
  // Only instructors and admins can open the instructor view. Students, leaders and logged-out
  // visitors always get the student view, so nothing instructor-only is rendered for them at all
  // (a #hash link cannot reach what is not on the page).
  const canSeeInstructorView = user?.systemRole === "INSTRUCTOR" || user?.systemRole === "ADMIN";
  const [view, setView] = useState<View>(canSeeInstructorView ? "instructor" : "student");
  const student = !canSeeInstructorView || view === "student";

  // The page loads after React mounts, so the browser cannot jump to #section by itself.
  useEffect(() => {
    const jump = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id) document.getElementById(id)?.scrollIntoView();
    };
    jump();
    window.addEventListener("hashchange", jump);
    return () => window.removeEventListener("hashchange", jump);
  }, []);

  const [query, setQuery] = useState("");
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(new Set());
  const [sectionCount, setSectionCount] = useState(0);
  const mainRef = useRef<HTMLElement>(null);
  const words = useMemo(() => queryWords(query), [query]);
  const terms = useMemo(() => highlightTerms(query), [query]);
  const faqShown = useMemo(() => HELP_FAQ.filter((f) => matches(`${f.q} ${f.a}`, query)), [query]);

  // A section matches when it contains every typed word (JSX bodies are searched through the DOM,
  // so the text is read once from what is actually rendered; hidden sections keep their ids).
  useLayoutEffect(() => {
    const next = new Set<string>();
    const all = mainRef.current?.querySelectorAll<HTMLElement>("[data-help-section]") ?? [];
    setSectionCount(all.length);
    if (words.length > 0) {
      all.forEach((el) => {
        if (!matches(el.textContent ?? "", query)) next.add(el.dataset.helpSection!);
      });
    }
    setHiddenIds((prev) => (prev.size === next.size && [...next].every((id) => prev.has(id)) ? prev : next));
  }, [query, view, words.length, faqShown]);

  // Highlight the typed words with the CSS Custom Highlight API: no DOM changes, so React is untouched.
  useEffect(() => {
    const registry = typeof CSS !== "undefined" ? (CSS as unknown as { highlights?: Map<string, unknown> }).highlights : undefined;
    const HighlightCtor = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    const root = mainRef.current;
    if (!registry || !HighlightCtor || !root) return;
    const ranges: Range[] = [];
    if (words.length > 0) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if ((n.parentElement as HTMLElement | null)?.closest("[hidden]")) continue;
        for (const [a, b] of findRanges(n.nodeValue ?? "", terms)) {
          const r = document.createRange();
          r.setStart(n, a);
          r.setEnd(n, b);
          ranges.push(r);
        }
      }
    }
    if (ranges.length > 0) registry.set("ft-help-match", new HighlightCtor(...ranges));
    else registry.delete("ft-help-match");
    return () => { registry.delete("ft-help-match"); };
  }, [words, terms, hiddenIds, view, faqShown]);

  const searching = words.length > 0;
  const visibleSections = Math.max(0, sectionCount - hiddenIds.size);
  const noResults = searching && sectionCount > 0 && visibleSections === 0;
  const resultsText = !searching ? "" : noResults ? "No results. Try 'flags' or 'tasks'."
    : `${visibleSections} ${visibleSections === 1 ? "section" : "sections"} and ${faqShown.length} ${faqShown.length === 1 ? "question" : "questions"} match.`;

  // Signed in: Help lives inside the app shell (sidebar, footer), so it drops its own page chrome.
  const embedded = !!user;

  function goBack() {
    if (window.history.length > 1) window.history.back();
    else navigate(user ? home.route : "/");
  }

  const gh = DEFAULT_WEIGHTS;
  const docs = DOCUMENT_DEFAULT_WEIGHTS;
  const blend = DEFAULT_BLEND_WEIGHTS;

  return (
    <div className={`${embedded ? "" : "min-h-screen "}bg-slate-50 flex flex-col`}>
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 sm:px-8 py-4">
          {!embedded && (
            <button
              type="button"
              onClick={goBack}
              className={`inline-flex items-center gap-1 min-h-9 text-sm text-slate-700 hover:text-slate-900 mb-1 rounded ${FOCUS_LIGHT}`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
              Back
            </button>
          )}
          <h1 className="text-xl font-semibold text-slate-900">How FairTraze works</h1>
          {canSeeInstructorView && (
          <div role="group" aria-label="Show help for" className="mt-3 inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5">
            {(["student", "instructor"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={`min-h-9 rounded-md px-3 text-sm font-semibold ${FOCUS_LIGHT} ${
                  view === v ? "bg-indigo-700 text-white" : "text-slate-800 hover:bg-slate-200"
                }`}
              >
                {v === "student" ? "For students" : "For instructors"}
              </button>
            ))}
          </div>
          )}
          <div className="mt-3">
            <label htmlFor="help-search" className="sr-only">Search help</label>
            <input
              id="help-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape" && query) { e.preventDefault(); setQuery(""); } }}
              placeholder="Search help…"
              autoComplete="off"
              className={`min-h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-600 ${FOCUS_LIGHT}`}
            />
            <p role="status" aria-live="polite" className={searching ? "mt-1.5 text-xs text-slate-700" : "sr-only"}>{resultsText}</p>
          </div>
        </div>
      </div>

      <main ref={mainRef} className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-8 py-6 space-y-4 break-words">
        <HiddenSections.Provider value={hiddenIds}>
        <nav aria-label="On this page" hidden={noResults} className={`${CARD} p-4`}>
          <p className="text-sm font-semibold text-slate-900">On this page</p>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {[
              ["what", "What it does"], ["shares", "How shares are calculated"],
              ...(student ? [] : [["report", "Reading a report"]]),
              ["flags", "What flags mean"],
              ...(student ? [] : [["settings-howto", "Scoring settings"], ["updates", "When reports update"], ["ai-use", "AI explanation and findings"], ["verify", "Verify report"]]),
              ["ai", "The AI"], ["tasks", "Tasks"], ["github-link", "Linking GitHub"], ["roles", "Roles and leaders"], ["notes", "Your notes"],
              ["privacy", "Privacy"], ["faq", "Questions"],
            ].filter(([id]) => !hiddenIds.has(id)).map(([id, label]) => (
              <li key={id}><a className={LINK} href={`#${id}`}>{label}</a></li>
            ))}
          </ul>
        </nav>

        <Section id="what" title="What FairTraze does">
          <p>
            FairTraze helps instructors see who contributed what in a group project. It reads two kinds of recorded
            activity: commits on GitHub and writing in the group's FairTraze Docs document. It turns them into a fair,
            explained report.
          </p>
          <p>The report is evidence for the instructor. It is never a grade.</p>
        </Section>

        <Section id="shares" title="How shares are calculated">
          <p>
            Your <strong>share</strong> is your part of the group's total recorded work, as a percentage. Everyone's
            shares add up to 100%. In a group of 4 the <strong>equal share</strong> is 25% each, and the marker on each
            bar shows it. {ROSTER_COUNTS} Being above or below the marker is not good or bad on its own.
          </p>

          <h3 id="shares-github" className="scroll-mt-4 font-semibold text-slate-900">GitHub</h3>
          <p>Three things are measured. Each becomes your fraction of the group's total, and then they are blended.</p>
          <Rows rows={[
            ["Commits", <>How many commits you made, on a log scale, so 100 tiny commits are worth far less than 100 times one commit. Default weight {pct(gh.commits)}.</>],
            ["Lines", <>Lines you added. Code lines count in full, comment and import lines count less, very large days count less and blank lines count nothing; each is then worth more or less depending on the file type and on the commit it was in (see below). If you later delete lines that you added yourself, this drops by up to half, never to zero. Default weight {pct(gh.lines)}.</>],
            ["Active days", <>How many different days (in Philippine time) you made at least one commit. Default weight {pct(gh.activeDays)}.</>],
          ]} />
          <p>
            Your share = {pct(gh.commits)} × commits share + {pct(gh.lines)} × lines share + {pct(gh.activeDays)} × active-days share.
            Your instructor can change the weights.
          </p>
          <ul>
            <li>Merge commits are not counted, so merging a teammate's branch does not credit the merger with that work.</li>
            <li>Lines are measured from your newest 100 commits. The commit count and active days are not limited to 100.</li>
            <li>Only GitHub usernames in the group's member list are scored. Any other contributor is listed as unmatched.</li>
            <li>Work that leaves no trace (meetings, planning, working together on one computer, reviews done in person) cannot be seen.</li>
          </ul>

          <h3 id="shares-docs" className="scroll-mt-4 font-semibold text-slate-900">FairTraze Docs</h3>
          <p>The same idea, with three signals:</p>
          <Rows rows={[
            ["Kept text", <>Text you wrote that is still in the document. Text you typed and then deleted does not count, and writing then deleting your own text lowers this by up to half. Default weight {pct(docs.retainedText)}.</>],
            ["Editing sessions", <>A session is a stretch of writing that ends after 30 minutes without typing. Deleting text or adding an image on its own does not start one. Counted on a log scale, like commits. Default weight {pct(docs.sessions)}.</>],
            ["Active days", <>How many different days (in Philippine time) you wrote at least {MIN_ACTIVE_DAY_RETAINED_CHARS} characters that are still in the document. Default weight {pct(docs.activeDays)}.</>],
          ]} />
          <ul>
            <li>The colors in the document show who typed each part. Only the logged-in person is credited for typing. If a teammate removes your text and exactly the same text is put back soon after (for example with undo), it stays credited to you.</li>
            <li>Formatting alone (bold, a heading style, a table's borders, page layout) adds no text, so it earns no share.</li>
            <li>Images count a little toward your kept text, up to a limit your instructor sets. Copies of the same image and very small images do not count, and images never add editing sessions or active days. Images added before this update are shown but not counted.</li>
            <li>Text imported from a .docx counts as kept text. It earns some session credit in proportion to its size, but counts as one active day only (the day of upload), and the report says so.</li>
            <li>The system cannot tell typed text from pasted text. The instructor judges that.</li>
            <li>History, under the document, shows one saved version per analysis. Images are not shown in old versions. It is read-only.</li>
          </ul>

          <h3 id="combined" className="scroll-mt-4 font-semibold text-slate-900">Combined (GitHub and Docs)</h3>
          <p>
            When a project uses both, each source is scored on its own first. Then the combined share is the GitHub
            weight × your GitHub share + the Docs weight × your Docs share. The default is {pct(blend.wGitHub)} and{" "}
            {pct(blend.wDocs)}. If you did nothing in one source, that part is 0 and the other part still counts.
            Flags and team health come from the combined share, with commit times and editing times on one timeline.
          </p>

          <h3 id="settings" className="scroll-mt-4 font-semibold text-slate-900">Who can change the numbers</h3>
          <p>
            The weights, the blend and the three flag thresholds are settings on the project, and they apply to every
            group in it. Only the instructor who owns the class can change them. A saved report keeps the settings it
            was scored with. {student
              ? "Your instructor can adjust them to fit the course."
              : "Defaults are starting points. Adjust them to fit your course."}
          </p>

          {!student && (
            <details className="rounded-lg border border-slate-300 p-3">
              <summary className={`cursor-pointer py-1.5 font-semibold text-slate-900 rounded ${FOCUS_LIGHT}`}>Show the exact numbers</summary>
              <ul className="mt-2">
                <li>GitHub weights: commits {gh.commits}, lines {gh.lines}, active days {gh.activeDays}. Docs weights: kept text {docs.retainedText}, sessions {docs.sessions}, active days {docs.activeDays}. Blend: GitHub {blend.wGitHub}, Docs {blend.wDocs}.</li>
                <li>Log scale = ln(count + 1). Self-churn discount = 1 − 0.5 × ratio, so at most half.</li>
                <li>
                  File-type weight per added line: {Object.entries(FILE_WEIGHTS).map(([k, v]) => `${k} ${v}`).join(", ")}.
                  Line weight per added line: definition {LINE_STRUCTURE_WEIGHTS.definition}, control flow and return {LINE_STRUCTURE_WEIGHTS.control}, literal assignment {LINE_STRUCTURE_WEIGHTS.literalAssign}, import or comment {LINE_STRUCTURE_WEIGHTS.importOrComment}, other code {LINE_STRUCTURE_WEIGHTS.other}, blank {LINE_STRUCTURE_WEIGHTS.empty}. Imports and comments count in full up to {Math.round(COMMENT_IMPORT_SHARE_CAP * 100)}% of a commit, and a member's first {GITHUB_DAY_CAP_LINES} lines in a day count in full; the excess of both counts {GITHUB_OVER_CAP_FACTOR}. A line is worth its line weight × file-type weight × commit impact.
                </li>
                <li>
                  Commit impact multiplier: structural {x1(COMMIT_IMPACT.structural)} (creates {STRUCTURAL_NEW_FILES_THRESHOLD}+ new files or touches {STRUCTURAL_FILES_TOUCHED_THRESHOLD}+ files),
                  functional {x1(COMMIT_IMPACT.functional)}, cosmetic {x1(COMMIT_IMPACT.cosmetic)}, trivial {x1(COMMIT_IMPACT.trivial)}.
                  The member details panel explains each class.
                </li>
                <li>
                  Edit-type weight per kept character: substantive {x1(EDIT_TYPE_WEIGHT.substantive)} (new text of {SUBSTANTIVE_MIN_CHARS}+ characters), revision {x1(EDIT_TYPE_WEIGHT.revision)},
                  formatting {x1(EDIT_TYPE_WEIGHT.formatting)}, trivial {x1(EDIT_TYPE_WEIGHT.trivial)} (edits of {TRIVIAL_MAX_CHARS} characters or fewer).
                </li>
                <li>Imported .docx text becomes session credit at 1 session per {TYPICAL_SESSION_CHARS_DEFAULT} weighted characters.</li>
              </ul>
            </details>
          )}
        </Section>

        {!student && (
          <Section id="report" title="Reading a group's report">
            <ul>
              <li>Open a group from its class to see its report. A bar at the top shows the team health label, the Gini value and how many members are flagged. Press the (i) next to the Gini value to see how it is read and the three bands.</li>
              <li>A small "Early data" tag appears while a group has little recorded activity. It means the results may change as work continues. It goes away after the due date.</li>
              <li>Each member has a bar with a marker for the equal share. Select a member to open their details window. "How this was counted" there lists, for GitHub and Docs, what counts fully, what counts less and what does not count.</li>
              <li>Under each flag a short line gives the reason, for example that the share is below half of an equal share.</li>
              <li>A line under the report says when it was last analyzed.</li>
            </ul>
          </Section>
        )}

        <Section id="flags" title="What flags mean">
          {student ? (
            <>
              <p>
                You may see a pill on your report. It describes a pattern in recorded activity. It is not a judgment of you.
              </p>
              <Rows rows={[
                ["Low contribution", <>Either nothing was recorded for you in the period, or your share is under about half of an equal split.</>],
                ["Overload", <>Your share is well above an equal split ({OVERLOAD_THRESHOLD}× or more by default). Your group may be leaning on you.</>],
                ["Deadline-driven", <>Most of your recorded activity ({pct(DEADLINE_DRIVEN_THRESHOLD)} or more by default) came in the last third of the time before the deadline. With no deadline, it is the last third of the group's activity.</>],
              ]} />
              <p id="gini" className="scroll-mt-4">
                How evenly work is shared in your group is shown in words: <strong>{studentHealthLabel("even")}</strong>,{" "}
                <strong>{studentHealthLabel("a-bit-uneven")}</strong> or <strong>{studentHealthLabel("very-uneven")}</strong>.
                If nobody in the group has recorded activity yet, it says "Not enough activity yet".
              </p>
              <p>
                Your instructor and you can see your flags. If a flag misses context (work done offline, a different
                tool, helping others in person), add a note. See "Your notes" below.
              </p>
            </>
          ) : (
            <>
              <Rows rows={[
                [LOW_CONTRIBUTION_LABEL, <>Either no recorded commits (GitHub), no editing sessions (Docs), or neither (Combined), shown with the reason "No recorded activity"; or contribution share below {FREE_RIDER_THRESHOLD}× the equal share, shown with the reason "Below half of an equal share" and the numbers for this group.</>],
                ["Overload", <>Contribution share above {OVERLOAD_THRESHOLD}× the equal share.</>],
                ["Deadline-driven", <>With recorded activity, and more than {pct(DEADLINE_DRIVEN_THRESHOLD)} of the member's recorded activity falls in the last third of the window. The window runs from the group's first recorded activity to the assignment deadline when one is set (activity after the deadline still counts), otherwise to the group's last recorded activity. The report states which basis was used.</>],
              ]} />
              <p id="gini" className="scroll-mt-4">
                Team health comes from the Gini coefficient of the members' shares (0 is perfectly equal, 1 is one
                person holding everything): <strong>Healthy</strong> below {HEALTHY_GINI_THRESHOLD}, <strong>Moderate risk</strong> from{" "}
                {HEALTHY_GINI_THRESHOLD} to below {MODERATE_RISK_GINI_THRESHOLD}, <strong>High risk</strong> at {MODERATE_RISK_GINI_THRESHOLD} or above.
                Students see plain words instead of the Gini value. When nobody has recorded activity the report says
                "Not enough activity yet" instead of a health label.
              </p>
              <p>
                The thresholds above are the defaults and can be changed per project (see "Who can change the numbers").
                Flags are set only by the formula; the AI never adds or removes one.
              </p>
            </>
          )}
        </Section>

        {!student && (
          <>
            <Section id="settings-howto" title="Changing the scoring settings">
              <ul>
                <li>Open Scoring settings from a project page or from a group's report.</li>
                <li>You can change the GitHub weights, the Docs weights, the GitHub and Docs blend, the three flag thresholds and, for Docs projects, how many images count for each member (3, 5, 10 or no limit). Each set of weights must add up to 1.00 before you can save.</li>
                <li>The settings apply to every group in the project. Only the instructor who owns the class can change them.</li>
                <li>Saving marks every group's report as outdated. They update on their own at the next automatic run (about an hour), or at once when you press Re-analyze. A saved report keeps the settings it was scored with.</li>
              </ul>
            </Section>

            <Section id="updates" title="When reports update">
              <ul>
                <li>About once an hour, FairTraze analyzes each group in an active project, but only if something changed since its last report: new commits, new document edits, or a change to the members, the repository or the settings.</li>
                <li>A project is active from the day the assignment is created until 7 days after its due date. After that the report is final and does not update.</li>
                <li>Opening a report can also start an update when the report is more than an hour old.</li>
                <li>Re-analyze, on a group card or a report, runs an analysis right away.</li>
                <li>Automatic updates do not write a new AI explanation. If the results changed, the report says so and you can generate a new one.</li>
                <li>When the scoring rules are updated, older reports say so and are re-analyzed.</li>
              </ul>
            </Section>

            <Section id="ai-use" title="AI explanation and findings">
              <ul>
                <li>On a report, Generate writes a plain-language explanation of the numbers that were already computed. The AI does not change a share, a flag or the team health label.</li>
                <li>When AI findings are on for the class, Generate also writes a short description of what each member worked on, and checks the project instructions: each requirement is shown as covered or still needing a look, with its evidence.</li>
                <li>For a requirement that needs a look, you can choose Mark as covered. The AI never writes that mark.</li>
                <li>You can turn AI findings on or off for a class on the class page.</li>
              </ul>
            </Section>

            <Section id="verify" title="Verify report">
              <ul>
                <li>The group leader can print a Contribution Evidence Report. It lists every member's recorded share and flags and has a Report ID. The decision box on it is empty. It does not suggest a grade.</li>
                <li>To check a printout, choose Verify report in the left menu and type the Report ID. You see the group, the project, the date it was analyzed and the numbers on the printout, and whether it is the latest report or an older one.</li>
                <li>Only the instructor who owns the class can verify a Report ID for that class.</li>
                <li>On a group's report, Export / Print makes a detailed printable report for you.</li>
              </ul>
            </Section>
          </>
        )}

        <Section id="ai" title="The math scores. The AI explains. The instructor decides.">
          <ul>
            <li><strong>The math scores.</strong> Every share, flag{student ? "" : ", Gini value"} and health label is worked out by a fixed formula. The same activity always gives the same result.</li>
            <li>
              <strong>The AI explains.</strong> When the instructor asks for it, an AI (Google Gemini) writes a short
              plain-language description of numbers the formula already produced. It is told not to recompute anything, add
              or remove a flag, state thresholds, or judge the quality of anyone's work. Names are replaced by "Member A,
              B…" before anything is sent.
            </li>
            <li>
              <strong>AI findings and the project instructions check.</strong> When the instructor has this switched on for the class,
              the AI also writes short, neutral AI findings on what each member worked on, and the instructor and group
              leader can see a project instructions check: which requirements of the project instructions are covered in the group's code or document.
              Each comes with its evidence, can be wrong, and never changes a share or flag{student ? ". You see your own AI findings." : "."}
            </li>
            <li><strong>The AI never grades.</strong> The scores are worked out before the AI is asked, and they do not depend on it.</li>
            <li><strong>The instructor decides.</strong> Reports are evidence. Nothing here is a grade or a final assessment.</li>
          </ul>
          {student && <p>The AI findings are part of the instructor's report. The student view shows your own numbers and flags.</p>}
        </Section>

        <Section id="tasks" title="Tasks are planning only">
          <p>
            The Tasks board (Board, List and Calendar) helps your group plan who does what. Tasks, task counts, due
            dates, comments, files and linked commits never change any share, flag{student ? "" : ", Gini value"} or health label. A member
            with many tasks is not scored higher.
          </p>
          <p>
            Putting a task's key, such as FT-12, in a commit message links that commit to the task. Only the message is
            read, never the code.
          </p>
        </Section>

        <Section id="github-link" title="Linking your GitHub repository">
          <p>
            You can create a group first and link GitHub afterwards. The "Set up your group" card on the group page
            walks through it: create a repository, paste its link, and make sure every member has added their GitHub
            username in Settings.
          </p>
          <p>
            Any member can add the first link. After that only the leader can change it. Every change is logged and the
            group is told. FairTraze checks that the repository exists and can be read, so it must be public or shared
            with your instructor. A group cannot be analyzed until a repository is linked.
          </p>
          {!student && <p>If a group changes its repository after a report, that report is marked outdated until you re-analyze.</p>}
        </Section>

        <Section id="roles" title="Roles and the group leader">
          <p id="leader" className="scroll-mt-4">
            The person who creates the group is the <strong>leader</strong>. The leader links the repository, gives each
            member a label (Developer and/or Documentation) and is the instructor's contact. Leadership gives no extra
            credit and no protection from a flag. The leader is scored on their own activity like everyone else.
          </p>
          <p>
            Role labels are context only. They never change a share or a flag. A Developer with no commits, or a
            Documentation member with no editing sessions, gets a soft note on the report so the instructor can ask
            about it. Members can suggest a label for themselves, and the leader accepts or declines.
          </p>
          <p>
            Leaders can also see each member's share and open and done task counts, so the group can rebalance. Other
            members see only their own report on screen.
          </p>
          <p>
            The group leader can print one <strong>Contribution Evidence Report</strong> for the group from the group page
            ("Print evidence report"). It is one page with every member's recorded share and flags and a Report ID your
            instructor can use to check it. Other members do not see this button. It never shows the team's health rating. It is evidence, not a grade, and your
            instructor decides.
          </p>
        </Section>

        <Section id="notes" title="Your notes: raising a concern about your report">
          {student ? (
            <>
              <p>
                If a flag or a number misses context, tell your instructor. On your group's Report tab, under a flag,
                choose <strong>Add a note</strong> and write what the system cannot see (for example, "I worked offline
                and pushed later"). Your instructor is notified, reads it and can reply, and you get a notification when
                they do.
              </p>
              <p>
                <strong>Your notes</strong> (in the left menu once you have sent one) lists every note with its status
                and reply: open, reviewed – accepted, or reviewed – upheld. You can have one open note per group at a time.
                A note is context for the instructor. It does not change your numbers.
              </p>
            </>
          ) : (
            <p>
              Students can add a note to a flag. Notes appear under Disputes with the flag, the student's text and a
              reply box. Marking one accepted or upheld records your decision and your reply, and notifies the
              student. It does not recompute the report.
            </p>
          )}
        </Section>

        <Section id="privacy" title="Privacy">
          <p>
            FairTraze uses your GitHub commit activity and your edits in the group document only to build your group's
            report. Your instructor sees it. Group members see their own report, and a leader also sees the team's
            shares. You can download your data or ask for deletion in Settings.
          </p>
          <p><a className={LINK} href="/privacy" onClick={(e) => { e.preventDefault(); navigate("/privacy"); }}>Read the full Privacy Notice</a></p>
        </Section>

        <Section id="faq" title="Questions students ask">
          <dl className="space-y-3">
            {faqShown.map(({ id, q, a }) => (
              <div key={id}>
                <dt className="font-semibold text-slate-900">{q}</dt>
                <dd className="mt-0.5 text-slate-800">{a}</dd>
              </div>
            ))}
          </dl>
        </Section>
        </HiddenSections.Provider>
      </main>

      {embedded ? (
        <AppFooter hideHelpLink />
      ) : (
        <footer className="border-t border-slate-200 bg-white">
          <div className="px-4 sm:px-8 py-3 text-xs text-slate-700 text-center">
            Outputs are evidence to support instructor judgment. They do not constitute grades or final assessments.
          </div>
        </footer>
      )}
    </div>
  );
}
