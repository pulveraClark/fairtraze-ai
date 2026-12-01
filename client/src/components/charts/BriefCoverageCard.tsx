import { useMemo } from "react";
import { ChartCard } from "./ChartCard";
import { Donut } from "./Donut";
import type { AiBriefCheck } from "../../lib/aiReview";
import type { RequirementMark } from "../../lib/requirementMarks";
import { instructionsSummary, LOOK_GROUP_TITLE } from "../../lib/aiSummary";
import { kindOf } from "../../lib/instructionsCheck";
import { BRIEF } from "../../lib/chartColors";

// Donut of the project instructions check: met, partly met, not found, needs your check. The same counts as
// the report's "Needs a look" box (instructionsSummary), so the two always agree; an instructor-confirmed mark
// counts as met. AI review: presence of what the instructions ask for, never quality, never a grade.

type Check = AiBriefCheck;
type Req = Check["requirements"][number];

const COLORS = { met: BRIEF.met.fill, partly: BRIEF.partly.fill, notFound: BRIEF.notFound.fill, check: BRIEF.check.fill } as const;

/** Slices from the same summary the report uses. Zero-count slices stay in the legend. */
export function coverageSlices(check: Check, marks: RequirementMark[]) {
  const s = instructionsSummary(check.requirements, marks);
  const count = (kind: "PARTLY" | "NOT_COVERED" | "CHECK") => s.look.filter((i) => i.kind === kind).length;
  return {
    total: s.total,
    slices: [
      { label: "Met", value: s.found, color: COLORS.met },
      { label: "Partly met", value: count("PARTLY"), color: COLORS.partly },
      { label: "Not found", value: count("NOT_COVERED"), color: COLORS.notFound },
      { label: LOOK_GROUP_TITLE.CHECK, value: count("CHECK"), color: COLORS.check },
    ],
  };
}

/** The proof of one requirement: the verified quotes the AI gave. Section headings or file names, with the quote text. */
function Proof({ r }: { r: Req }) {
  const shown = r.evidence.filter((e) => !e.quoteHidden && e.quote);
  if (shown.length === 0) return <p className="mt-1 text-xs text-slate-700">No quote to show.</p>;
  return (
    <ul className="mt-1 space-y-1.5 text-xs text-slate-800">
      {shown.map((e, i) => (
        <li key={i}>
          <span className="font-medium">{e.ref}</span>
          <q className="mt-0.5 block border-l-2 border-slate-300 pl-2 italic [overflow-wrap:anywhere]">{e.quote}</q>
        </li>
      ))}
    </ul>
  );
}

export function BriefCoverageCard({ check, marks, title = "Brief check coverage" }: { check: Check | undefined; marks: RequirementMark[]; title?: string }) {
  const model = useMemo(() => (check && !check.nothingRead && check.requirements.length > 0 ? coverageSlices(check, marks) : null), [check, marks]);
  const empty = !check
    ? "There is no instructions check yet. Generate the AI review from the report first."
    : check.nothingRead ? "The instructions could not be read, so nothing was checked."
    : !model ? "No requirements were found in the instructions." : null;

  return (
    <ChartCard
      title={title}
      help="How many things the project instructions ask for were found in the group's work. AI review: it checks that something is present, not whether it is good, and it can be wrong. Open a requirement to see the quote it was matched to."
      empty={empty}
      table={{
        caption: "Instructions check coverage",
        columns: ["Result", "Requirements"],
        rows: (model?.slices ?? []).map((s) => [s.label, s.value]),
      }}
    >
      {model && check && (
        <>
          <Donut
            slices={model.slices}
            centerLabel={`${model.slices[0].value}/${model.total}`}
            ariaLabel={`Instructions check: ${model.slices.map((s) => `${s.label} ${s.value}`).join(", ")}`}
          />
          <details className="mt-3 rounded-lg border border-slate-200 px-3 py-2 text-sm">
            <summary className="min-h-8 cursor-pointer font-medium text-slate-900">Show each requirement and its proof</summary>
            <ul className="mt-2 space-y-2">
              {check.requirements.map((r, i) => (
                <li key={r.key ?? i}>
                  <details>
                    <summary className="cursor-pointer text-slate-900">
                      <span className="font-medium">{kindOf(r) === "COVERED" ? "Met" : kindOf(r) === "PARTLY" ? "Partly met" : kindOf(r) === "NOT_COVERED" ? "Not found" : "Needs your check"}</span>: {r.text}
                    </summary>
                    <Proof r={r} />
                  </details>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </ChartCard>
  );
}
