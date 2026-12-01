import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ChartDataDto } from "@shared/chartData";
import { ChartCard } from "./ChartCard";
import { calendarWeeks, dayTotals } from "../../lib/chartData";
import { FOCUS_LIGHT } from "../ui/styles";
import { CALENDAR_LEVELS } from "../../lib/chartColors";

// Calendar heatmap of active days (Asia/Manila days). Each active day shows its count as a number, so the
// shade is never the only signal. Recorded activity (commits and editing sessions), not quality.

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function ActivityCalendarCard({ data, title, help }: { data: Pick<ChartDataDto, "activity" | "members">; title: string; help: string }) {
  const [who, setWho] = useState<string>("all");
  const selectId = useId();
  const totals = useMemo(() => dayTotals(data.activity, who === "all" ? null : Number(who)), [data.activity, who]);
  const weeks = useMemo(() => calendarWeeks(totals), [totals]);
  // One source for the number and the squares: only in-range days are counted. Days outside the drawn weeks (older than
  // 26 weeks) are left out of both. W is always the number of weeks drawn.
  const cells = useMemo(() => weeks.flatMap((w) => w.cells).filter((c) => c.inRange), [weeks]);
  const activeCells = cells.filter((c) => c.count > 0);
  const activeDays = activeCells.length;
  const weekCount = weeks.length;
  const summary = `${activeDays} active ${activeDays === 1 ? "day" : "days"} in the last ${weekCount} ${weekCount === 1 ? "week" : "weeks"}`;
  const rows = activeCells.map((c) => [shortDay(c.day), c.count] as [string, number]);
  // Open on the most recent week, so the latest active days show without sideways scrolling.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [weeks]);
  const hasAny = Object.keys(data.activity).length > 0;
  const empty = !hasAny
    ? "Fills in after the next analysis."
    : weeks.length === 0 ? "Fills in after the first commit or editing session." : null;

  return (
    <ChartCard
      title={title}
      help={help}
      empty={empty}
      sample="heatmap"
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
          {summary}
        </span>
      </div>
      <div ref={scroller} className="ft-chart-fade overflow-x-auto pb-1" role="group" aria-label={`${title}: ${summary}`}>
        <div className="flex gap-1">
          <div className="sticky left-0 z-10 flex flex-col gap-1 bg-white pl-0 pr-2 text-xs text-slate-700" aria-hidden="true">
            {WEEKDAYS.map((d) => <span key={d} className="flex h-7 items-center">{d}</span>)}
          </div>
          {weeks.map((w, i) => (
            <div key={i} className="flex flex-col gap-1">
              {w.cells.map((c) => c.inRange ? (
                <span
                  key={c.day}
                  title={`${shortDay(c.day)}: ${c.count}`}
                  aria-label={`${shortDay(c.day)}: ${c.count} ${c.count === 1 ? "record" : "records"}`}
                  role="img"
                  className="flex h-7 w-7 items-center justify-center rounded border text-xs tabular-nums"
                  style={{ background: CALENDAR_LEVELS[c.level].fill, borderColor: CALENDAR_LEVELS[c.level].edge, color: CALENDAR_LEVELS[c.level].text }}
                >
                  {c.count > 0 ? c.count : ""}
                </span>
              ) : (
                // Before the first drawn day or after today: same size so every row is as long as the others.
                <span key={c.day} data-outside="true" aria-hidden="true" className="h-7 w-7 rounded border border-dashed border-slate-300 opacity-60" />
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-700">
          {cells.length > 0 && `${shortDay(cells[0].day)} to ${shortDay(cells[cells.length - 1].day)}. `}
        Number = commits plus editing sessions that day. Darker = more.
      </p>
    </ChartCard>
  );
}
