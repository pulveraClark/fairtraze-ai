import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ChartDataDto } from "@shared/chartData";
import { ChartCard } from "./ChartCard";
import { CALENDAR_MAX_WEEKS, calendarWeeks, dayTotals } from "../../lib/chartData";
import { FOCUS_LIGHT } from "../ui/styles";

// Calendar heatmap of active days (Asia/Manila days). Each active day shows its count as a number, so the
// shade is never the only signal. Recorded activity (commits and editing sessions), not quality.

const LEVEL_STYLE: Record<number, string> = {
  0: "bg-white text-slate-500 border-slate-200",
  1: "bg-indigo-100 text-indigo-950 border-indigo-200",
  2: "bg-indigo-300 text-indigo-950 border-indigo-400",
  3: "bg-indigo-600 text-white border-indigo-700",
  4: "bg-indigo-900 text-white border-indigo-950",
};
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function ActivityCalendarCard({ data, title, help }: { data: Pick<ChartDataDto, "activity" | "members">; title: string; help: string }) {
  const [who, setWho] = useState<string>("all");
  const selectId = useId();
  const totals = useMemo(() => dayTotals(data.activity, who === "all" ? null : Number(who)), [data.activity, who]);
  const weeks = useMemo(() => calendarWeeks(totals), [totals]);
  // One source for the number and the squares: only the days that are drawn are counted. Older days (beyond the
  // last 26 weeks) are left out of both, and the label says so only when that happened.
  const cells = useMemo(() => weeks.flatMap((w) => w.cells).filter((c): c is NonNullable<typeof c> => c !== null), [weeks]);
  const activeCells = cells.filter((c) => c.count > 0);
  const activeDays = activeCells.length;
  const droppedOlder = [...totals.keys()].some((d) => cells.length > 0 && d < cells[0].day);
  const rows = activeCells.map((c) => [shortDay(c.day), c.count] as [string, number]);
  // Open on the most recent week, so the latest active days show without sideways scrolling.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [weeks]);
  const hasAny = Object.keys(data.activity).length > 0;
  const empty = !hasAny
    ? "No daily activity is stored for this analysis yet. It appears after the next analysis."
    : weeks.length === 0 ? "This member has no recorded activity yet." : null;

  return (
    <ChartCard
      title={title}
      help={help}
      empty={empty}
      table={{ caption: `${title}: activity per day`, columns: ["Day", "Commits and sessions"], rows }}
    >
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-800">
        <label htmlFor={selectId} className="font-medium">Show</label>
        <select
          id={selectId}
          value={who}
          onChange={(e) => setWho(e.target.value)}
          className={`min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm ${FOCUS_LIGHT}`}
        >
          <option value="all">Whole group</option>
          {data.members.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
        </select>
        <span className="tabular-nums text-slate-700" aria-live="polite">
          {activeDays} active {activeDays === 1 ? "day" : "days"}{droppedOlder ? ` in the last ${CALENDAR_MAX_WEEKS} weeks` : ""}
        </span>
      </div>
      <div ref={scroller} className="ft-chart-fade overflow-x-auto pb-1" role="group" aria-label={`${title}: ${activeDays} active days${droppedOlder ? ` in the last ${CALENDAR_MAX_WEEKS} weeks` : ""}`}>
        <div className="flex gap-1">
          <div className="flex flex-col gap-1 pr-1 text-xs text-slate-700" aria-hidden="true">
            {WEEKDAYS.map((d) => <span key={d} className="flex h-7 items-center">{d}</span>)}
          </div>
          {weeks.map((w, i) => (
            <div key={i} className="flex flex-col gap-1">
              {w.cells.map((c, j) => c ? (
                <span
                  key={c.day}
                  title={`${shortDay(c.day)}: ${c.count}`}
                  aria-label={`${shortDay(c.day)}: ${c.count} ${c.count === 1 ? "record" : "records"}`}
                  role="img"
                  className={`flex h-7 w-7 items-center justify-center rounded border text-xs tabular-nums ${LEVEL_STYLE[c.level]}`}
                >
                  {c.count > 0 ? c.count : ""}
                </span>
              ) : <span key={j} className="h-7 w-7" aria-hidden="true" />)}
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-700">
          {weeks.length > 0 && `${shortDay(weeks[0].cells.find(Boolean)!.day)} to ${shortDay([...weeks[weeks.length - 1].cells].reverse().find(Boolean)!.day)}. `}
          Number = commits plus editing sessions that day. Darker = more.
        </p>
      </div>
    </ChartCard>
  );
}
