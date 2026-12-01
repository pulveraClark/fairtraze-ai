import { forwardRef } from "react";
import { BUTTON_SECONDARY } from "../ui/styles";
import { CHARTS_BUTTON_LABEL } from "./ChartPanel";

/** The one "View charts" button: same name and look for every role. */
export const ChartsButton = forwardRef<HTMLButtonElement, { onClick: () => void; expanded?: boolean }>(function ChartsButton(
  { onClick, expanded = false },
  ref,
) {
  return (
    <button ref={ref} type="button" onClick={onClick} aria-haspopup="dialog" aria-expanded={expanded} className={`${BUTTON_SECONDARY} w-full sm:w-auto`}>
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 20V10M10 20V4M16 20v-8M22 20H2" />
      </svg>
      {CHARTS_BUTTON_LABEL}
    </button>
  );
});
