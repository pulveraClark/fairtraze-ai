import { ChartPanel } from "./ChartPanel";
import { ChartCard } from "./ChartCard";
import { ActivityCalendarCard } from "./ActivityCalendarCard";
import { OUTDATED_CHART_NOTE } from "./ChartMeta";
import { useChartDataQuery } from "../../hooks/useChartData";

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
      ]}
    />
  );
}
