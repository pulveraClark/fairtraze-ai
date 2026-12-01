import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePopover } from "../../hooks/usePopover";
import { FOCUS_LIGHT } from "./styles";

interface Props {
  /** Accessible name of the (i) button, e.g. "About the Gini coefficient". */
  label: string;
  children: ReactNode;
  /** Optional deep link into the Help page (e.g. "/help#shares"). Adds a small "More in Help" link. */
  helpHref?: string;
  /** A 40px button instead of the compact 24px one (for a header with room to spare). */
  large?: boolean;
  /**
   * Draw the popover in a portal on document.body, above any dialog and clear of every card or scroll box, placed
   * against the viewport (flips above, shifts inside). Opens on hover, keyboard focus and tap. The charts panel uses it.
   */
  portal?: boolean;
}

/** Small (i) button that opens a popover; closes on outside click or Esc. Click-toggled, or hover/focus/tap with `portal`. */
export function InfoTip(props: Props) {
  return props.portal ? <PortalInfoTip {...props} /> : <PlainInfoTip {...props} />;
}

const TIP_MARGIN = 8;
const TIP_GAP = 6;
const TIP_WIDTH = 256; // 16rem

export interface TipPlacement { top: number; left: number; placement: "below" | "above" }

/**
 * Where a popover of `size` goes for a trigger `rect` in a `viewport`: below it by default, above it when there
 * is not enough room below and more room above, shifted so it never leaves the viewport. Pure, for tests.
 */
export function placeTip(
  rect: { top: number; bottom: number; left: number },
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  margin = TIP_MARGIN,
  gap = TIP_GAP,
): TipPlacement {
  const roomBelow = viewport.height - rect.bottom - gap - margin;
  const roomAbove = rect.top - gap - margin;
  const above = size.height > roomBelow && roomAbove > roomBelow;
  const top = above ? Math.max(margin, rect.top - gap - size.height) : rect.bottom + gap;
  const maxLeft = Math.max(margin, viewport.width - size.width - margin);
  const left = Math.min(Math.max(margin, rect.left), maxLeft);
  return { top, left, placement: above ? "above" : "below" };
}

const CLOSE_DELAY_MS = 150;

function PortalInfoTip({ label, children, helpHref, large = false }: Props) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const pointerDown = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<TipPlacement | null>(null);
  const open = hover || focus || pinned;

  const closeAll = useCallback(() => { setHover(false); setFocus(false); setPinned(false); }, []);
  const clearTimer = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  const enter = (e: React.PointerEvent) => { if (e.pointerType === "touch") return; clearTimer(); setHover(true); };
  const leave = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    clearTimer();
    timer.current = setTimeout(() => setHover(false), CLOSE_DELAY_MS);
  };
  useEffect(() => clearTimer, []);

  const place = useCallback(() => {
    const t = triggerRef.current, p = popRef.current;
    if (!t || !p) return;
    const r = t.getBoundingClientRect();
    setPos(placeTip(r, { width: p.offsetWidth, height: p.offsetHeight }, { width: document.documentElement.clientWidth, height: window.innerHeight }));
  }, []);

  useLayoutEffect(() => { if (open) place(); else setPos(null); }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const el = e.target as Node;
      if (triggerRef.current?.contains(el) || popRef.current?.contains(el)) return;
      closeAll();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Close only this tip: the dialog around it must not also see this Esc.
      e.stopPropagation();
      closeAll();
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true); // also the dialog body's own scrolling
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, closeAll, place]);

  return (
    <span className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onPointerEnter={enter}
        onPointerLeave={leave}
        onPointerDown={() => { pointerDown.current = true; }}
        // Keyboard focus opens it; a tap or click also focuses the button, and must not open then toggle shut.
        onFocus={() => { if (!pointerDown.current) setFocus(true); }}
        onBlur={() => { pointerDown.current = false; setFocus(false); }}
        onClick={() => { pointerDown.current = false; setPinned((v) => !v); }}
        className={`inline-flex ${large ? "h-10 w-10" : "h-8 w-8"} items-center justify-center rounded-full text-slate-700 hover:bg-slate-900/10 ${FOCUS_LIGHT}`}
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" d="M12 11v5M12 8h.01" />
        </svg>
      </button>
      {open && createPortal(
        <div
          id={id}
          ref={popRef}
          role="tooltip"
          data-placement={pos?.placement}
          onPointerEnter={enter}
          onPointerLeave={leave}
          style={{ position: "fixed", top: pos?.top ?? 0, left: pos?.left ?? 0, width: `min(${TIP_WIDTH}px, calc(100vw - ${TIP_MARGIN * 2}px))`, visibility: pos ? "visible" : "hidden" }}
          className="z-[70] rounded-lg border border-slate-300 bg-white p-3 text-xs font-normal leading-normal text-slate-800 shadow-lg"
        >
          {children}
          {helpHref && (
            <a href={helpHref} target="_blank" rel="noopener noreferrer" className={`mt-2 block w-fit rounded font-semibold text-indigo-700 underline ${FOCUS_LIGHT}`}>
              More in Help
            </a>
          )}
        </div>,
        document.body,
      )}
    </span>
  );
}

function PlainInfoTip({ label, children, helpHref, large = false }: Props) {
  const { open, setOpen, ref, triggerRef } = usePopover();
  const id = useId();
  const popRef = useRef<HTMLDivElement>(null);
  // Keep the popover inside the screen: it opens under the button, so near the right edge of a narrow
  // screen it is slid left (or right, near the left edge) by exactly the overflow.
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    if (!open || !popRef.current) { setShift(0); return; }
    const r = popRef.current.getBoundingClientRect();
    const margin = 24; // also clears the padding of a dialog that clips its content
    const left = r.left - shift;
    const right = r.right - shift;
    const vw = document.documentElement.clientWidth;
    setShift(right > vw - margin ? vw - margin - right : left < margin ? margin - left : 0);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span ref={ref} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
        className={`inline-flex ${large ? "h-10 w-10" : "h-6 w-6"} items-center justify-center rounded-full text-slate-700 hover:bg-slate-900/10 ${FOCUS_LIGHT}`}
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" d="M12 11v5M12 8h.01" />
        </svg>
      </button>
      {open && (
        <span
          id={id}
          ref={popRef}
          onClick={(e) => { if ((e.target as HTMLElement).closest("button")) { setOpen(false); triggerRef.current?.focus(); } }} // an action inside the tip closes it
          style={shift ? { transform: `translateX(${shift}px)` } : undefined}
          role={helpHref ? "group" : "tooltip"}
          aria-label={helpHref ? label : undefined}
          className="absolute left-0 block top-full z-30 mt-1 w-64 max-w-[calc(100vw-1rem)] rounded-lg border border-slate-300 bg-white p-3 text-xs font-normal leading-normal text-slate-800 shadow-lg"
        >
          {children}
          {helpHref && (
            // New tab, so help never replaces a form or dialog the reader is in the middle of (e.g. Scoring settings).
            <a
              href={helpHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`mt-2 block w-fit rounded font-semibold text-indigo-700 underline ${FOCUS_LIGHT}`}
            >
              More in Help
            </a>
          )}
        </span>
      )}
    </span>
  );
}
