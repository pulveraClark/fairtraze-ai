import type { QualityDataDto } from "@shared/chartData";
import { KIND_LABELS, QUALITY_HELP } from "@shared/qualitySignals";
import { ChartCard, ChartTable, type ChartTableData } from "./ChartCard";
import { useChartCell } from "./ChartMeta";
import { instructionsSummary } from "../../lib/aiSummary";
import type { AiBriefCheck } from "../../lib/aiReview";
import type { RequirementMark } from "../../lib/requirementMarks";

// Instructor-only "Quality signals". Signals describe the KIND of work; they are not scores and change no result.
// Neutral colours only. Compact table on the grid, all details when enlarged.

interface Props {
  data?: QualityDataDto;
  isLoading: boolean;
  isError: boolean;
  /** The stored instructions check, if any: only its counts are used (no new AI call). */
  briefCheck?: AiBriefCheck;
  marks?: RequirementMark[];
}

/** One pointer line to the existing "Brief check coverage" card; null when there is no check or it listed nothing. */
export function briefLine(check: AiBriefCheck | undefined, marks: RequirementMark[] = []): string | null {
  if (!check) return null;
  const s = instructionsSummary(check.requirements, marks);
  if (s.total === 0) return null;
  return `Instructions check: ${s.found} of ${s.total} requirements covered. See "Brief check coverage".`;
}

export const QUALITY_BADGE = "Signals, not scores";
export const HIGH_TASKS_COLUMN = "High-priority tasks done (marked by the team)";
export const NO_TESTS_LINE = "No test files in this repository.";

/** The team-level documents line. null = nothing to say (e.g. a GitHub-only group). */
export function docsLine(data: QualityDataDto): string | null {
  if (data.sourceType === "GITHUB") return null;
  const d = data.docs;
  if (!d) return "No document sections yet.";
  if (d.missing.length === 0) return `All ${d.total} sections have text.`;
  const shown = d.missing.slice(0, 5).join(", ");
  const more = d.missing.length > 5 ? ` and ${d.missing.length - 5} more` : "";
  return `${d.withText} of ${d.total} sections have text. Missing: ${shown}${more}.`;
}

export function qualityTable(data: QualityDataDto, detailed: boolean): ChartTableData {
  const showTests = !data.noTestFiles;
  const columns = ["Member", ...(showTests ? ["Tests"] : []), "Kind of work", HIGH_TASKS_COLUMN, ...(detailed ? ["Structural", "Functional", "Cosmetic", "Trivial"] : [])];
  const rows = data.members.map((m) => [
    m.name,
    ...(showTests ? [m.testLineSharePct === null ? "No data" : `${m.testLineSharePct}% of lines`] : []),
    KIND_LABELS[m.kind],
    !data.highTasksSetUp ? "Not set up" : m.highTasks.total === 0 ? "None assigned" : `${m.highTasks.done} of ${m.highTasks.total}`,
    ...(detailed ? [m.impactMix?.structural ?? "-", m.impactMix?.functional ?? "-", m.impactMix?.cosmetic ?? "-", m.impactMix?.trivial ?? "-"] : []),
  ]);
  return { caption: "Quality signals per member", columns, rows };
}

function Body({ data, brief }: { data: QualityDataDto; brief: string | null }) {
  const { enlarged } = useChartCell();
  const docs = docsLine(data);
  return (
    <div className="space-y-3">
      {data.members.length > 0 && data.noTestFiles && <p className="text-sm text-slate-800">{NO_TESTS_LINE}</p>}
      {data.members.length > 0 && <ChartTable data={qualityTable(data, enlarged)} />}
      {docs && <p className="text-sm text-slate-800" data-testid="quality-docs">{docs}</p>}
      {brief && <p className="text-sm text-slate-800" data-testid="quality-brief">{brief}</p>}
    </div>
  );
}

export function QualitySignalsCard({ data, isLoading, isError, briefCheck, marks }: Props) {
  const brief = briefLine(briefCheck, marks);
  const empty = isError
    ? "Could not load the quality signals. Close and try again."
    : data && data.members.length === 0 && !docsLine(data)
      ? "Not enough data yet."
      : null;
  return (
    <ChartCard
      title="Quality signals"
      badge={QUALITY_BADGE}
      help={QUALITY_HELP}
      loading={isLoading && !isError}
      empty={empty}
      table={data ? qualityTable(data, true) : undefined}
    >
      {data ? <Body data={data} brief={brief} /> : <span />}
    </ChartCard>
  );
}
