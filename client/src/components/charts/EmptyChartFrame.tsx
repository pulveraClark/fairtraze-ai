import type { ReactNode } from "react";
import { STATUS, TRACK } from "../../lib/chartColors";

// The one empty-state frame for every chart. A chart with nothing to draw still shows its frame: grid lines,
// axes and legend slots in the normal places, plus a faded, clearly sample shape in the "nothing yet" gray.
// The drawing is decoration only: aria-hidden, no numbers, no title, no tooltip, and it ignores the pointer.
// The real accessible text is the one plain sentence under it (what fills the chart).
// Colours come only from chartColors.ts. Never rendered in the printed report (the charts panel is never printed).

export type SampleKind = "area" | "bars" | "donut" | "heatmap" | "line" | "split";

export const SAMPLE_LABEL = "Sample shape, no data yet";

const W = 600;
const H = 200;
const GRAY = STATUS.nothing.fill;
const GRID = TRACK.fill;
const FADE = 0.55;

function Frame({ children, grid = true }: { children: ReactNode; grid?: boolean }) {
  return (
    <>
      {grid && [40, 80, 120, 160].map((y) => <line key={y} x1="40" x2={W - 10} y1={y} y2={y} stroke={GRID} strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
      {grid && <line x1="40" x2="40" y1="10" y2="180" stroke={GRAY} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
      {grid && <line x1="40" x2={W - 10} y1="180" y2="180" stroke={GRAY} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
      <g opacity={FADE}>{children}</g>
      {/* Legend slots in the usual place: small swatch + a short bar for the name. */}
      {grid && [0, 1, 2].map((i) => (
        <g key={i} opacity="0.5">
          <rect x={44 + i * 90} y="188" width="8" height="8" rx="2" fill={GRAY} />
          <rect x={56 + i * 90} y="190" width="56" height="4" rx="2" fill={GRID} />
        </g>
      ))}
    </>
  );
}

function Shape({ kind }: { kind: SampleKind }) {
  switch (kind) {
    case "area":
      return (
        <Frame>
          <polygon points="40,180 160,150 280,120 400,110 590,90 590,180" fill={GRAY} opacity="0.9" />
          <polygon points="40,180 160,165 280,150 400,145 590,135 590,180" fill={GRID} />
        </Frame>
      );
    case "line":
      return (
        <Frame>
          <polyline points="40,150 160,120 280,130 400,90 590,70" fill="none" stroke={GRAY} strokeWidth="4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </Frame>
      );
    case "bars":
      return (
        <Frame>
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <rect x="44" y={24 + i * 50} width={200 + i * 40} height="28" rx="4" fill={GRAY} />
              <rect x={244 + i * 40} y={24 + i * 50} width={120 - i * 20} height="28" rx="4" fill={GRID} />
            </g>
          ))}
        </Frame>
      );
    case "split":
      return (
        <Frame>
          {[0, 1].map((i) => (
            <g key={i}>
              <rect x="44" y={36 + i * 60} width="520" height="22" rx="11" fill={GRID} />
              <rect x="44" y={36 + i * 60} width={330 - i * 120} height="22" rx="11" fill={GRAY} />
            </g>
          ))}
        </Frame>
      );
    case "heatmap":
      return (
        <Frame grid={false}>
          {Array.from({ length: 7 * 18 }, (_, k) => {
            const col = Math.floor(k / 7);
            const row = k % 7;
            return <rect key={k} x={44 + col * 30} y={12 + row * 24} width="24" height="18" rx="3" fill={(col * 3 + row * 5) % 4 === 0 ? GRAY : GRID} />;
          })}
        </Frame>
      );
    case "donut":
      return (
        <Frame grid={false}>
          <circle cx={W / 2} cy={H / 2} r="64" fill="none" stroke={GRID} strokeWidth="26" />
          <circle cx={W / 2} cy={H / 2} r="64" fill="none" stroke={GRAY} strokeWidth="26" strokeDasharray="190 402" transform={`rotate(-90 ${W / 2} ${H / 2})`} />
        </Frame>
      );
  }
}

export function EmptyChartFrame({ kind, message }: { kind: SampleKind; message: string }) {
  return (
    <div data-testid="chart-empty-frame" data-sample={kind} className="flex min-h-40 flex-1 flex-col justify-center gap-1 rounded-lg bg-slate-50 px-3 py-4">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" className="pointer-events-none h-36 w-full select-none" data-testid="chart-sample">
        <Shape kind={kind} />
      </svg>
      <p className="text-center text-xs font-medium text-slate-700" data-testid="chart-sample-label">{SAMPLE_LABEL}</p>
      <p className="mx-auto max-w-xs text-center text-sm leading-relaxed text-slate-800" data-testid="chart-empty">{message}</p>
    </div>
  );
}
