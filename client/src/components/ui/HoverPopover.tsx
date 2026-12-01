import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { placeTip, type TipPlacement } from "./InfoTip";
import { FOCUS_LIGHT } from "./styles";

// One shared popover for a pill/badge that is also a button: opens on hover (short delay, stays open while the
// mouse is over it), keyboard focus and tap/click; Esc closes; a Close button appears once it was opened by
// tap/click (touch screens). Drawn in a portal, placed inside the viewport. The trigger and the popover stop
// click and key events from reaching a clickable card around them (a React portal still bubbles to React parents),
// so Enter/Space/tap opens the popover and never navigates. Display only.

const OPEN_DELAY_MS = 120;
const CLOSE_DELAY_MS = 150;
const MARGIN = 8;
const WIDTH = 304;

interface Props {
  /** Accessible name for the trigger button, e.g. "Team health: High risk. Show why." */
  label: string;
  /** Popover body. */
  content: ReactNode;
  /** The visible pill (text plus icon); it is non-interactive inside the button. */
  children: ReactNode;
  className?: string;
}

export function HoverPopover({ label, content, children, className = "" }: Props) {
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
  // Returning focus to the trigger after closing must not count as keyboard focus (that would reopen it at once).
  const returnFocus = () => { pointerDown.current = true; triggerRef.current?.focus(); };
  const clearTimer = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  const enter = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    clearTimer();
    timer.current = setTimeout(() => setHover(true), OPEN_DELAY_MS);
  };
  const leave = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    clearTimer();
    timer.current = setTimeout(() => setHover(false), CLOSE_DELAY_MS);
  };
  // Moving from the badge into the popover must not close it: entering the popover cancels the pending close at once.
  const enterPopover = (e: React.PointerEvent) => { if (e.pointerType === "touch") return; clearTimer(); setHover(true); };
  useEffect(() => clearTimer, []);

  const place = useCallback(() => {
    const t = triggerRef.current, p = popRef.current;
    if (!t || !p) return;
    setPos(placeTip(t.getBoundingClientRect(), { width: p.offsetWidth, height: p.offsetHeight }, { width: document.documentElement.clientWidth, height: window.innerHeight }));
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
      e.stopPropagation();
      closeAll();
      returnFocus();
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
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
        onFocus={() => { if (!pointerDown.current) setFocus(true); }}
        onBlur={() => { pointerDown.current = false; setFocus(false); }}
        // Enter and Space activate a button through a click; none of it may reach a clickable card around the pill.
        onKeyDown={(e) => { if (e.key !== "Escape" && e.key !== "Tab") e.stopPropagation(); }}
        onKeyUp={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); pointerDown.current = false; setPinned((v) => !v); }}
        className={`inline-flex min-h-6 items-center rounded-full ${FOCUS_LIGHT} ${className}`}
      >
        {children}
      </button>
      {open && createPortal(
        <div
          id={id}
          ref={popRef}
          role="tooltip"
          onPointerEnter={enterPopover}
          onPointerLeave={leave}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => { if (e.key !== "Escape") e.stopPropagation(); }}
          style={{ position: "fixed", top: pos?.top ?? 0, left: pos?.left ?? 0, width: `min(${WIDTH}px, calc(100vw - ${MARGIN * 2}px))`, visibility: pos ? "visible" : "hidden" }}
          className="z-[70] rounded-lg border border-slate-300 bg-white p-3 text-xs font-normal leading-normal text-slate-800 shadow-lg"
        >
          {content}
          {pinned && (
            <button
              type="button"
              onClick={() => { closeAll(); returnFocus(); }}
              className={`mt-2 min-h-8 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 ${FOCUS_LIGHT}`}
            >
              Close
            </button>
          )}
        </div>,
        document.body,
      )}
    </span>
  );
}
