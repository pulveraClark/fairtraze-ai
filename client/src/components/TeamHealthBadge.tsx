import type { TeamHealth } from "@shared/types";
import { StatusPill } from "./ui/StatusPill";
import { HEALTH_LABEL } from "./ui/StatusPill";
import { NoActivityPill } from "./NoActivityPill";
import { HoverPopover } from "./ui/HoverPopover";
import { teamHealthReason, type ShareInput } from "../lib/teamHealthReason";

const SEGMENT_CLS: Record<TeamHealth, string> = { Healthy: "bg-emerald-300", "Moderate Risk": "bg-amber-300", "High Risk": "bg-red-300" };

/**
 * Instructor-only Team health badge as a button: hover, focus or tap shows why (the shared wording function, so the group
 * card and the report header always agree). Same pill, text and icon as before; scores and labels are untouched.
 */
export function TeamHealthBadge({ teamHealth, gini, noActivity = false, muted = false, shares, memberCount, className = "" }: {
  teamHealth: TeamHealth | null; gini: number | null; noActivity?: boolean; muted?: boolean; shares: readonly ShareInput[]; memberCount: number; className?: string;
}) {
  const r = teamHealthReason({ teamHealth, gini, noActivity, shares, memberCount });
  const name = r.rated && teamHealth ? HEALTH_LABEL[teamHealth] : "Not rated";
  return (
    <HoverPopover
      label={`Team health: ${name}. Show why.`}
      className={className}
      content={
        <div data-testid="team-health-popover">
          <p className="font-semibold text-slate-900">{r.headline}</p>
          {r.giniLine && <p className="mt-1">{r.giniLine}</p>}
          {r.scale && (
            <div className="mt-2" data-testid="health-scale">
              <div className="relative h-2 w-full overflow-hidden rounded-full" aria-hidden="true">
                <div className="flex h-full w-full">{r.scale.segments.map((s) => <span key={s.health} className={`h-full flex-1 ${SEGMENT_CLS[s.health]}`} />)}</div>
                <span className="absolute top-0 h-2 w-0.5 -translate-x-1/2 bg-slate-900" style={{ left: `${r.scale.marker! * 100}%` }} />
              </div>
              <div className="mt-1 flex justify-between text-xs text-slate-700" aria-hidden="true">
                {r.scale.segments.map((s) => <span key={s.health}>{s.label}</span>)}
              </div>
            </div>
          )}
          {r.rows.length > 0 && (
            <dl className="mt-2 space-y-0.5">
              {r.rows.map((row) => (
                <div key={row.label} className="flex justify-between gap-3"><dt>{row.label}</dt><dd className="text-right font-semibold tabular-nums">{row.value}</dd></div>
              ))}
            </dl>
          )}
          <p className="mt-2 text-slate-700">{r.footer}</p>
        </div>
      }
    >
      {noActivity || !teamHealth ? <NoActivityPill /> : <StatusPill kind="health" value={teamHealth} muted={muted} />}
    </HoverPopover>
  );
}
