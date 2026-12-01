import { useMemo, useRef, useState, type ReactNode } from "react";
import { Modal } from "../ui/Modal";
import { FOCUS_LIGHT } from "../ui/styles";
import { LastAnalyzed } from "../LastAnalyzed";
import { ChartMetaProvider, type ChartMeta } from "./ChartMeta";

export const CHARTS_BUTTON_LABEL = "View charts";

export interface ChartGroupDef {
  id: string;
  title: string;
  children: ReactNode;
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** The "View charts" button that opened the panel; focus returns to it. */
  restoreFocusTo?: HTMLElement | null;
  title?: string;
  meta: ChartMeta;
  groups: ChartGroupDef[];
}

/**
 * Full-screen charts panel, the same for every role: header (title, last analyzed, outdated note),
 * short group headings (the first open, the others collapsible) and, with more than one group, a jump menu.
 * Built on Modal: focus trap, Esc, scroll lock, focus return, role=dialog, never printed.
 */
export function ChartPanel({ open, onClose, restoreFocusTo, title = "Charts", meta, groups }: Props) {
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(groups[0] ? [groups[0].id] : []));
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const many = groups.length > 1;
  const metaValue = useMemo(() => meta, [meta]);

  const toggle = (id: string) =>
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const jump = (id: string) => {
    setOpenIds((prev) => new Set(prev).add(id));
    // After the group has expanded, bring it into view and move focus to its heading button.
    requestAnimationFrame(() => {
      const el = refs.current[id];
      el?.scrollIntoView?.({ block: "start" });
      el?.querySelector<HTMLElement>("button[aria-expanded]")?.focus();
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      restoreFocusTo={restoreFocusTo}
      heading={
        <div>
          <h2 className="text-lg font-semibold leading-snug text-slate-900">{title}</h2>
          {meta.analyzedAt && <LastAnalyzed analyzedAt={meta.analyzedAt} variant="student" />}
          {meta.outdatedNote && <p className="text-xs font-medium text-amber-900" role="note">{meta.outdatedNote}</p>}
        </div>
      }
    >
      <ChartMetaProvider value={metaValue}>
        {many && (
          <nav aria-label="Chart groups" className="mb-4 flex flex-wrap gap-2">
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => jump(g.id)}
                className={`min-h-9 rounded-full border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-50 ${FOCUS_LIGHT}`}
              >
                {g.title}
              </button>
            ))}
          </nav>
        )}
        <div className="space-y-4">
          {groups.map((g) => {
            const expanded = openIds.has(g.id);
            const regionId = `chart-group-${g.id}`;
            return (
              <section key={g.id} ref={(el) => { refs.current[g.id] = el; }} aria-label={g.title}>
                {many ? (
                  <h3 className="mb-2">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={regionId}
                      onClick={() => toggle(g.id)}
                      className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-1 text-left text-base font-semibold text-slate-900 hover:bg-slate-50 ${FOCUS_LIGHT}`}
                    >
                      <span>{g.title}</span>
                      <span aria-hidden="true" className="text-slate-700">{expanded ? "−" : "+"}</span>
                    </button>
                  </h3>
                ) : (
                  <h3 className="mb-2 text-base font-semibold text-slate-900">{g.title}</h3>
                )}
                <div id={regionId} hidden={many && !expanded} className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2">
                  {g.children}
                </div>
              </section>
            );
          })}
        </div>
      </ChartMetaProvider>
    </Modal>
  );
}
