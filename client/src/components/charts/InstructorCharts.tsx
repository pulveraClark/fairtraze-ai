import type { ReactNode } from "react";
import { ChartPanel, type ChartCardDef, type ChartNav } from "./ChartPanel";
import { ChartCard } from "./ChartCard";
import { ActivityCalendarCard } from "./ActivityCalendarCard";
import { ShareOverTimeCard } from "./ShareOverTimeCard";
import { OUTDATED_CHART_NOTE } from "./ChartMeta";
import { StackedBars } from "./StackedBars";
import { BriefCoverageCard } from "./BriefCoverageCard";
import { useAuth } from "../../context/AuthContext";
import { useRequirementMarks } from "../../hooks/useRequirementMarks";
import type { AiBriefCheck } from "../../lib/aiReview";
import { useChartDataQuery, useQualityDataQuery } from "../../hooks/useChartData";
import { QualitySignalsCard } from "./QualitySignalsCard";
import { useTaskBoardQuery } from "../../hooks/useGroupQueries";
import { commitMixRows, COMMIT_CLASSES, countTasksByMember } from "../../lib/chartData";
import { COMMIT_TYPE, TASK_STATUS } from "../../lib/chartColors";
import type { AnyScoredMember } from "@shared/types";
import { TASK_STATUSES, TASK_STATUS_LABELS } from "@shared/taskTypes";

// The instructor's charts for one group, as a grid of equal cards (Enlarge shows one on its own). Display only: every number is one
// the report or the board already shows. Loaded only when the panel opens.

interface Props extends ChartNav {
  open: boolean;
  onClose: () => void;
  restoreFocusTo?: HTMLElement | null;
  projectId: number;
  analyzedAt: string;
  outdated: boolean;
  /** The members of the stored report (their commit classes are already in it). */
  members: AnyScoredMember[];
  /** null for a legacy group: treated as GitHub. */
  sourceType: string | null;
  /** The stored instructions check (from the report's AI review), if one exists. */
  briefCheck?: AiBriefCheck;
}

export default function InstructorChartsPanel({ open, onClose, restoreFocusTo, projectId, analyzedAt, outdated, members, sourceType, briefCheck, chartId, onEnlarge, onBack }: Props) {
  const chart = useChartDataQuery(projectId, open);
  const quality = useQualityDataQuery(projectId, open);
  const { token } = useAuth();
  const marks = useRequirementMarks(projectId, token, "instructor");
  const board = useTaskBoardQuery(projectId);
  const taskRows = board.data ? countTasksByMember(board.data.tasks, board.data.members) : [];
  const taskSeries = TASK_STATUSES.map((st) => ({ key: st, label: TASK_STATUS_LABELS[st], color: TASK_STATUS[st].fill, text: TASK_STATUS[st].text }));
  const taskEmpty = board.isError ? "Could not load the tasks. Close and try again." : (board.data?.tasks.length ?? 0) === 0 && !board.isLoading ? "Fills in after the first task is added." : null;
  const mixRows = commitMixRows(members as never);
  const mixSeries = COMMIT_CLASSES.map((k) => ({ key: k, label: k[0].toUpperCase() + k.slice(1), color: COMMIT_TYPE[k].fill, text: COMMIT_TYPE[k].text }));
  const mixCard: ChartCardDef[] = sourceType === "EDITOR" ? [] : [{
    id: "commit-mix",
    title: "Commit type mix",
    node: (
      <ChartCard
        title="Commit type mix"
        help="Each commit is sorted by size and kind: structural (new files or many files), functional (an ordinary source change), cosmetic (formatting or tiny edits) or trivial. Only the newest 100 commits per member are sorted. It shows what kind of change was recorded, not whether it was good."
        empty={mixRows.length === 0 ? "Fills in after the first commit." : null}
        sample="bars"
        table={{
          caption: "Commits by type per member",
          columns: ["Member", ...mixSeries.map((s) => s.label)],
          rows: mixRows.map((r) => [r.label, ...COMMIT_CLASSES.map((k) => r.values[k])]),
        }}
      >
        <StackedBars rows={mixRows} series={mixSeries} ariaLabel="Commits by type per member" />
      </ChartCard>
    ),
  }];
  const failed = chart.isError ? "Could not load the charts. Close and try again." : null;
  const pending = (title: string, help: string): ReactNode => (
    <ChartCard title={title} help={help} loading={!chart.isError} empty={failed}><span /></ChartCard>
  );

  const cards: ChartCardDef[] = [
    {
      id: "share-over-time",
      title: "Share over time",
      node: chart.data ? (
        <ShareOverTimeCard
          data={chart.data}
          title="Share over time"
          help="How each member's share of the group's recorded work changed from one analysis to the next; the right-hand end is the share in the current report. Only analyses made with the current scoring rules are used. With fewer than two days of history it shows each member's current share instead. It shows recorded activity, not quality, and it is not a grade."
        />
      ) : pending("Share over time", "Each member's share across analyses. Recorded activity, not quality."),
    },
    ...mixCard,
    { id: "brief-coverage", title: "Brief check coverage", node: <BriefCoverageCard check={briefCheck} marks={marks.marks} /> },
    {
      id: "activity-calendar",
      title: "Activity calendar",
      node: chart.data ? (
        <ActivityCalendarCard
          data={chart.data}
          title="Activity calendar"
          help="Each square is a day (Philippine time) with commits or editing sessions, and the number says how many. Use the menu to look at one member. It shows recorded activity, not quality or effort."
        />
      ) : pending("Activity calendar", "Days with commits or editing sessions. Recorded activity, not quality."),
    },
    {
      id: "tasks-per-member",
      title: "Tasks per member",
      node: (
        <ChartCard
          title="Tasks per member"
          help="How many tasks each member has to do, in progress, in review or done. Tasks are planning notes. They are not part of any contribution share, flag or team-health result."
          loading={board.isLoading}
          empty={taskEmpty}
          sample={board.isError ? undefined : "bars"}
          table={{
            caption: "Tasks per member by status",
            columns: ["Member", ...taskSeries.map((s) => s.label)],
            rows: taskRows.map((r) => [r.label, ...TASK_STATUSES.map((st) => r.values[st])]),
          }}
        >
          <StackedBars rows={taskRows} series={taskSeries} ariaLabel="Tasks per member by status" />
        </ChartCard>
      ),
    },
    { id: "quality-signals", title: "Quality signals", node: <QualitySignalsCard data={quality.data} isLoading={quality.isLoading} isError={quality.isError} briefCheck={briefCheck} marks={marks.marks} /> },
  ];

  return (
    <ChartPanel
      open={open}
      onClose={onClose}
      restoreFocusTo={restoreFocusTo}
      title="Group charts"
      meta={{ analyzedAt, outdatedNote: outdated ? OUTDATED_CHART_NOTE : null }}
      cards={cards}
      chartId={chartId}
      onEnlarge={onEnlarge}
      onBack={onBack}
    />
  );
}
