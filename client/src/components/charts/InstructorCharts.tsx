import { ChartPanel } from "./ChartPanel";
import { ChartCard } from "./ChartCard";
import { ActivityCalendarCard } from "./ActivityCalendarCard";
import { OUTDATED_CHART_NOTE } from "./ChartMeta";
import { StackedBars } from "./StackedBars";
import { useChartDataQuery } from "../../hooks/useChartData";
import { useTaskBoardQuery } from "../../hooks/useGroupQueries";
import { countTasksByMember, TASK_STATUS_COLOR } from "../../lib/chartData";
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
}

export default function InstructorChartsPanel({ open, onClose, restoreFocusTo, projectId, analyzedAt, outdated }: Props) {
  const chart = useChartDataQuery(projectId, open);
  const board = useTaskBoardQuery(projectId);
  const taskRows = board.data ? countTasksByMember(board.data.tasks, board.data.members) : [];
  const taskSeries = TASK_STATUSES.map((st) => ({ key: st, label: TASK_STATUS_LABELS[st], color: TASK_STATUS_COLOR[st] }));
  const taskEmpty = board.isError ? "Could not load the tasks. Close and try again." : board.isLoading ? "Loading…" : (board.data?.tasks.length ?? 0) === 0 ? "No tasks yet." : null;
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
            <ActivityCalendarCard
              data={chart.data}
              title="Activity calendar"
              help="Each square is a day (Philippine time) with commits or editing sessions, and the number says how many. Use the menu to look at one member. It shows recorded activity, not quality or effort."
            />
          ) : (
            <ChartCard title="Activity calendar" help="Days with commits or editing sessions. Recorded activity, not quality." empty={wait}><span /></ChartCard>
          ),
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
