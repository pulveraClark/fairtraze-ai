import { FOCUS_LIGHT } from "../ui/styles";

export type TimeUnit = "week" | "day";

/** What to say when the chosen unit has too little history; the toggle stays on screen so the user can switch back. */
export function unitEmptyText(unit: TimeUnit): string {
  return unit === "week"
    ? "Not enough weekly history yet. Switch to Day to see the trend."
    : "Not enough daily history yet. Switch to Week to see the trend.";
}

/** The Day/Week choice. Always rendered by the card (outside the empty-state swap), so it can never disappear. */
export function UnitToggle({ unit, onChange }: { unit: TimeUnit; onChange: (u: TimeUnit) => void }) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2 text-sm text-slate-800" role="group" aria-label="Group the chart by">
      <span className="font-medium">By</span>
      {(["week", "day"] as const).map((u) => (
        <button
          key={u}
          type="button"
          aria-pressed={unit === u}
          onClick={() => onChange(u)}
          className={`min-h-9 rounded-lg border px-3 text-sm font-medium ${FOCUS_LIGHT} ${unit === u ? "border-indigo-700 bg-indigo-700 text-white" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"}`}
        >
          {u === "week" ? "Week" : "Day"}
        </button>
      ))}
    </div>
  );
}
