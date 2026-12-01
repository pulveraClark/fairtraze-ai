import type { QualityDataDto } from "@shared/chartData";
import { KIND_LABELS, QUALITY_HELP } from "@shared/qualitySignals";
import { ChartCard, ChartTable, type ChartTableData } from "./ChartCard";
import { useChartCell } from "./ChartMeta";

// Instructor-only "Quality signals". Signals describe the KIND of work; they are not scores and change no result.
// Neutral colours only. Compact table on the grid, all details when enlarged.

interface Props {
  data?: QualityDataDto;
  isLoading: boolean;
  isError: boolean;
}

export const QUALITY_BADGE = "Signals, not scores";
export const HIGH_TASKS_COLUMN = "High-priority tasks done (marked by the team)";
export const NO_TESTS_LINE = "No test files in this repository.";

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

function Body({ data }: { data: QualityDataDto }) {
  const { enlarged } = useChartCell();
  return (
    <div className="space-y-3">
      {data.noTestFiles && <p className="text-sm text-slate-800">{NO_TESTS_LINE}</p>}
      <ChartTable data={qualityTable(data, enlarged)} />
    </div>
  );
}

export function QualitySignalsCard({ data, isLoading, isError }: Props) {
  const empty = isError
    ? "Could not load the quality signals. Close and try again."
    : data && data.sourceType === "EDITOR"
      ? "This group works in documents only, so there is no code to describe."
      : data && data.members.length === 0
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
      {data ? <Body data={data} /> : <span />}
    </ChartCard>
  );
}
