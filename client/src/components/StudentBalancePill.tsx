import { HoverPopover } from "./ui/HoverPopover";
import { NoActivityPill } from "./NoActivityPill";
import { studentBalanceReason } from "../lib/studentDisplay";

/**
 * The student/leader team balance pill as a button: hover, focus or tap explains it. Same label and styling as before
 * (`pillClass`). The text comes from `studentBalanceReason`: never a Gini value, band, risk word or member name.
 * `shares` (0-1, everyone's overall share) is passed only where the page already shows them (the leader's team view).
 */
export function StudentBalancePill({ evenness, noActivity = false, pillClass, shares = null, memberCount }: {
  evenness: string; noActivity?: boolean; pillClass: string; shares?: readonly number[] | null; memberCount: number;
}) {
  const r = studentBalanceReason(evenness, shares, memberCount, noActivity);
  return (
    <HoverPopover
      label={`${r.label}. Show why.`}
      content={
        <div data-testid="balance-popover">
          <p className="font-semibold text-slate-900">{r.label}</p>
          {r.detail && <p className="mt-1">{r.detail}</p>}
          <p className="mt-2 text-slate-700">{r.footer}</p>
        </div>
      }
    >
      {noActivity ? <NoActivityPill /> : <span className={pillClass}>{r.label}</span>}
    </HoverPopover>
  );
}
