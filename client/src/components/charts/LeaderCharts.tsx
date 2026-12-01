import type { ReactNode } from "react";
import { ChartPanel, type ChartCardDef, type ChartNav } from "./ChartPanel";
import { ChartCard } from "./ChartCard";
import { Donut } from "./Donut";
import { OUTDATED_CHART_NOTE } from "./ChartMeta";
import { ActivityCalendarCard } from "./ActivityCalendarCard";
import { ShareOverTimeCard } from "./ShareOverTimeCard";
import { useGroupTasksQuery } from "../../hooks/useGroupQueries";
import { useChartDataQuery } from "../../hooks/useChartData";
import { countTasksByStatus } from "../../lib/chartData";
import { TASK_STATUS } from "../../lib/chartColors";

// The group leader's charts. Team view only: names and percentages the leader can already see, never Gini,
// bands, a team index, a team-health label or AI hints. Loaded only when the panel opens.

interface Props extends ChartNav {
  open: boolean;
  onClose: () => void;
  restoreFocusTo?: HTMLElement | null;
  projectId: number;
  analyzedAt: string;
  outdated: boolean;
}

export default function LeaderChartsPanel({ open, onClose, restoreFocusTo, projectId, analyzedAt, outdated, chartId, onEnlarge, onBack }: Props) {
  const tasks = useGroupTasksQuery(projectId);
  const chart = useChartDataQuery(projectId, open);
  const counts = countTasksByStatus(tasks.data ?? []);
  const total = counts.reduce((s, c) => s + c.count, 0);
  const slices = counts.map((c) => ({ label: c.label, value: c.count, color: TASK_STATUS[c.status].fill }));
  const empty = tasks.isError ? "Could not load the tasks. Close and try again." : !tasks.isLoading && total === 0 ? "Fills in after the first task is added." : null;
  const failed = chart.isError ? "Could not load the charts. Close and try again." : null;
  const pending = (title: string, help: string): ReactNode => <ChartCard title={title} help={help} loading={!chart.isError} empty={failed}><span /></ChartCard>;

  const cards: ChartCardDef[] = [
    {
      id: "team-share",
      title: "Team share over time",
      node: chart.data ? (
        <ShareOverTimeCard
          data={chart.data}
          title="Team share over time"
          help="How each member's share of the team's recorded work changed from one analysis to the next (with too little history, their current share). It shows recorded activity, not quality or effort, and it is not a grade."
        />
      ) : pending("Team share over time", "Each member's share across analyses. Recorded activity, not quality."),
    },
    {
      id: "active-days",
      title: "Active days",
      node: chart.data ? (
        <ActivityCalendarCard
          data={chart.data}
          title="Active days"
          help="Each square is a day (Philippine time) with commits or editing sessions, and the number says how many. It shows recorded activity, not quality or effort."
        />
      ) : pending("Active days", "Days with commits or editing sessions. Recorded activity, not quality."),
    },
    {
      id: "task-progress",
      title: "Task progress",
      node: (
        <ChartCard
          title="Task progress"
          help="How many of the group's tasks are to do, in progress, in review or done. Tasks are planning notes; they are not part of anyone's contribution share."
          loading={tasks.isLoading}
          empty={empty}
          sample={tasks.isError ? undefined : "donut"}
          table={{ caption: "Tasks by status", columns: ["Status", "Tasks"], rows: counts.map((c) => [c.label, c.count]) }}
        >
          <Donut
            slices={slices}
            centerLabel={`${counts.find((c) => c.status === "DONE")?.count ?? 0}/${total}`}
            ariaLabel={`Task progress: ${slices.map((s) => `${s.label} ${s.value}`).join(", ")}`}
          />
        </ChartCard>
      ),
    },
  ];

  return (
    <ChartPanel
      open={open}
      onClose={onClose}
      restoreFocusTo={restoreFocusTo}
      title="Team charts"
      meta={{ analyzedAt, outdatedNote: outdated ? OUTDATED_CHART_NOTE : null }}
      cards={cards}
      chartId={chartId}
      onEnlarge={onEnlarge}
      onBack={onBack}
    />
  );
}
