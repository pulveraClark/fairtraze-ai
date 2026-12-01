import { ChartPanel } from "./ChartPanel";
import { ChartCard } from "./ChartCard";
import { ActivityCalendarCard } from "./ActivityCalendarCard";
import { ShareOverTimeCard } from "./ShareOverTimeCard";
import { OUTDATED_CHART_NOTE } from "./ChartMeta";
import { StackedBars } from "./StackedBars";
import { BriefCoverageCard } from "./BriefCoverageCard";
import { useAuth } from "../../context/AuthContext";
import { useRequirementMarks } from "../../hooks/useRequirementMarks";
import type { AiBriefCheck } from "../../lib/aiReview";
import { useChartDataQuery } from "../../hooks/useChartData";
import { useTaskBoardQuery } from "../../hooks/useGroupQueries";
import { commitMixRows, COMMIT_CLASSES, countTasksByMember, TASK_STATUS_COLOR } from "../../lib/chartData";
import { CHART_COLORS } from "./Donut";
import type { AnyScoredMember } from "@shared/types";
import { TASK_STATUSES, TASK_STATUS_LABELS } from "@shared/taskTypes";

// The instructor's charts for one group, in short groups with a jump menu. Display only: every number is one
// the report or the board already shows. Loaded only when the panel opens.

interface Props {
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

export default function InstructorChartsPanel({ open, onClose, restoreFocusTo, projectId, analyzedAt, outdated, members, sourceType, briefCheck }: Props) {
  const chart = useChartDataQuery(projectId, open);
  const { token } = useAuth();
  const marks = useRequirementMarks(projectId, token, "instructor");
  const board = useTaskBoardQuery(projectId);
  const taskRows = board.data ? countTasksByMember(board.data.tasks, board.data.members) : [];
  const taskSeries = TASK_STATUSES.map((st) => ({ key: st, label: TASK_STATUS_LABELS[st], color: TASK_STATUS_COLOR[st] }));
  const taskEmpty = board.isError ? "Could not load the tasks. Close and try again." : board.isLoading ? "Loading…" : (board.data?.tasks.length ?? 0) === 0 ? "No tasks yet." : null;
  const mixRows = commitMixRows(members as never);
  const mixSeries = COMMIT_CLASSES.map((k, i) => ({ key: k, label: k[0].toUpperCase() + k.slice(1), color: [CHART_COLORS[0], CHART_COLORS[1], CHART_COLORS[2], CHART_COLORS[7]][i] }));
  const mixGroup = sourceType === "EDITOR" ? [] : [{
    id: "type",
    title: "Type of work",
    children: (
      <ChartCard
        title="Commit type mix"
        help="Each commit is sorted by size and kind: structural (new files or many files), functional (an ordinary source change), cosmetic (formatting or tiny edits) or trivial. Only the newest 100 commits per member are sorted. It shows what kind of change was recorded, not whether it was good."
        empty={mixRows.length === 0 ? "No commits have been sorted yet." : null}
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
  const wait = chart.isError ? "Could not load the charts. Close and try again." : "Loading…";

  return (
    <ChartPanel
      open={open}
      onClose={onClose}
      restoreFocusTo={restoreFocusTo}
      title="Group charts"
      meta={{ analyzedAt, outdatedNote: outdated ? OUTDATED_CHART_NOTE : null }}
      groups={[
        {
          id: "time",
          title: "Work over time",
          children: chart.data ? (
            <>
            <ShareOverTimeCard
              data={chart.data}
              title="Share over time"
              help="How each member's share of the group's recorded work changed from one analysis to the next; the right-hand end is the share in the current report. Only analyses made with the current scoring rules are used. It shows recorded activity, not quality, and it is not a grade."
            />
            <ActivityCalendarCard
              data={chart.data}
              title="Activity calendar"
              help="Each square is a day (Philippine time) with commits or editing sessions, and the number says how many. Use the menu to look at one member. It shows recorded activity, not quality or effort."
            />
            </>
          ) : (
            <ChartCard title="Activity calendar" help="Days with commits or editing sessions. Recorded activity, not quality." empty={wait}><span /></ChartCard>
          ),
        },
        ...mixGroup,
        {
          id: "ai",
          title: "AI review",
          children: <BriefCoverageCard check={briefCheck} marks={marks.marks} />,
        },
        {
          id: "tasks",
          title: "Tasks",
          children: (
            <ChartCard
              title="Tasks per member"
              help="How many tasks each member has to do, in progress, in review or done. Tasks are planning notes. They are not part of any contribution share, flag or team-health result."
              empty={taskEmpty}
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
      ]}
    />
  );
}
