import { ChartPanel } from "./ChartPanel";
import { ChartCard } from "./ChartCard";
import { Donut } from "./Donut";
import { OUTDATED_CHART_NOTE } from "./ChartMeta";
import { ActivityCalendarCard } from "./ActivityCalendarCard";
import { ShareOverTimeCard } from "./ShareOverTimeCard";
import { useGroupTasksQuery } from "../../hooks/useGroupQueries";
import { useChartDataQuery } from "../../hooks/useChartData";
import { countTasksByStatus, TASK_STATUS_COLOR } from "../../lib/chartData";

// The group leader's charts. Team view only: names and percentages the leader can already see, never Gini,
// bands, a team index, a team-health label or AI hints. Loaded only when the panel opens.

interface Props {
  open: boolean;
  onClose: () => void;
  restoreFocusTo?: HTMLElement | null;
  projectId: number;
  analyzedAt: string;
  outdated: boolean;
}

export default function LeaderChartsPanel({ open, onClose, restoreFocusTo, projectId, analyzedAt, outdated }: Props) {
  const tasks = useGroupTasksQuery(projectId);
  const chart = useChartDataQuery(projectId, open);
  const counts = countTasksByStatus(tasks.data ?? []);
  const total = counts.reduce((s, c) => s + c.count, 0);
  const slices = counts.map((c) => ({ label: c.label, value: c.count, color: TASK_STATUS_COLOR[c.status] }));
  const empty = tasks.isError ? "Could not load the tasks. Close and try again." : tasks.isLoading ? "Loading…" : total === 0 ? "No tasks yet." : null;

  return (
    <ChartPanel
      open={open}
      onClose={onClose}
      restoreFocusTo={restoreFocusTo}
      title="Team charts"
      meta={{ analyzedAt, outdatedNote: outdated ? OUTDATED_CHART_NOTE : null }}
      groups={[
        {
          id: "team",
          title: "Your team",
          children: (
            <>
            {chart.data ? (
              <ShareOverTimeCard
                data={chart.data}
                title="Team share over time"
                help="How each member's share of the team's recorded work changed from one analysis to the next. It shows recorded activity, not quality or effort, and it is not a grade."
              />
            ) : (
              <ChartCard title="Team share over time" help="Each member's share across analyses. Recorded activity, not quality." empty={chart.isError ? "Could not load the charts. Close and try again." : "Loading…"}><span /></ChartCard>
            )}
            {chart.data ? (
              <ActivityCalendarCard
                data={chart.data}
                title="Active days"
                help="Each square is a day (Philippine time) with commits or editing sessions, and the number says how many. It shows recorded activity, not quality or effort."
              />
            ) : (
              <ChartCard title="Active days" help="Days with commits or editing sessions. Recorded activity, not quality." empty={chart.isError ? "Could not load the charts. Close and try again." : "Loading…"}><span /></ChartCard>
            )}
            <ChartCard
              title="Task progress"
              help="How many of the group's tasks are to do, in progress, in review or done. Tasks are planning notes; they are not part of anyone's contribution share."
              empty={empty}
              table={{ caption: "Tasks by status", columns: ["Status", "Tasks"], rows: counts.map((c) => [c.label, c.count]) }}
            >
              <Donut
                slices={slices}
                centerLabel={`${counts.find((c) => c.status === "DONE")?.count ?? 0}/${total}`}
                ariaLabel={`Task progress: ${slices.map((s) => `${s.label} ${s.value}`).join(", ")}`}
              />
            </ChartCard>
            </>
          ),
        },
      ]}
    />
  );
}
