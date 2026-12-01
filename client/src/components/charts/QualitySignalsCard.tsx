import type { ReactNode } from "react";
import type { QualityDataDto, QualityMemberSignals } from "@shared/chartData";
import { KIND_LABELS, QUALITY_HELP } from "@shared/qualitySignals";
import { ChartCard, ChartTable, type ChartTableData } from "./ChartCard";
import { useChartCell } from "./ChartMeta";
import { QUALITY, type Tone } from "../../lib/chartColors";
import { instructionsSummary } from "../../lib/aiSummary";
import type { AiBriefCheck } from "../../lib/aiReview";
import type { RequirementMark } from "../../lib/requirementMarks";

// Instructor-only "Quality signals". Signals describe the KIND of work; they are not scores and change no result.
// Colours come from lib/chartColors. Every bar writes its numbers; a table repeats them as the accessible fallback.

interface Props {
  data?: QualityDataDto;
  isLoading: boolean;
  isError: boolean;
  /** The stored instructions check, if any: only its counts are used (no new AI call). */
  briefCheck?: AiBriefCheck;
  marks?: RequirementMark[];
}

/** One pointer line to the existing "Brief check coverage" card; null when there is no check or it listed nothing. */
export function briefLine(check: AiBriefCheck | undefined, marks: RequirementMark[] = []): string | null {
  if (!check) return null;
  const s = instructionsSummary(check.requirements, marks);
  if (s.total === 0) return null;
  return `${s.found} of ${s.total} requirements covered. See "Brief check coverage".`;
}

export function briefProgress(check: AiBriefCheck | undefined, marks: RequirementMark[] = []): { found: number; total: number } | null {
  if (!check) return null;
  const s = instructionsSummary(check.requirements, marks);
  return s.total === 0 ? null : { found: s.found, total: s.total };
}

export const QUALITY_BADGE = "Signals, not scores";
export const HIGH_TASKS_COLUMN = "High-priority tasks done (marked by the team)";
export const NO_TESTS_LINE = "No test files in this repository.";

/** The team-level documents line. null = nothing to say (e.g. a GitHub-only group). */
export function docsLine(data: QualityDataDto): string | null {
  if (data.sourceType === "GITHUB") return null;
  const d = data.docs;
  if (!d) return "No document sections yet.";
  if (d.missing.length === 0) return `All ${d.total} sections have text.`;
  const shown = d.missing.slice(0, 5).join(", ");
  const more = d.missing.length > 5 ? ` and ${d.missing.length - 5} more` : "";
  return `${d.withText} of ${d.total} sections have text. Missing: ${shown}${more}.`;
}

export function qualityTable(data: QualityDataDto, detailed: boolean): ChartTableData {
  const showTests = !data.noTestFiles;
  const columns = ["Member", ...(showTests ? ["Tests"] : []), "Kind of work", HIGH_TASKS_COLUMN, ...(detailed ? ["Structural", "Functional", "Cosmetic", "Trivial"] : [])];
  const rows = data.members.map((m) => [
    m.name,
    ...(showTests ? [m.testLineSharePct === null ? "No data" : `${m.testLineSharePct}% of lines`] : []),
    KIND_LABELS[m.kind],
    !data.highTasksSetUp ? "Not set up" : m.highTasks.total === 0 ? "None assigned" : `${m.highTasks.done} of ${m.highTasks.total}`,
    ...(detailed ? [m.impactMix?.structural ?? "-", m.impactMix?.functional ?? "-", m.impactMix?.cosmetic ?? "-", m.impactMix?.trivial ?? "-"] : []),
  ]);
  return { caption: "Quality signals per member", columns, rows };
}

const SUBSTANTIAL_TONE = QUALITY.substantial;
const SMALL_TONE = QUALITY.small;

/** One horizontal bar made of labelled parts. Every part writes its own number, so colour is never the only cue. */
function SplitBar({ label, parts }: { label: string; parts: Array<{ text: string; pct: number; tone: Tone }> }) {
  return (
    <div role="img" aria-label={label} className="flex h-6 w-full overflow-hidden rounded" style={{ background: QUALITY.track.fill, border: `1px solid ${QUALITY.track.edge}` }}>
      {parts.filter((p) => p.pct > 0).map((p) => (
        <div key={p.text} className="ft-chart-fade flex min-w-0 items-center justify-center text-xs font-medium tabular-nums" style={{ width: `${p.pct}%`, background: p.tone.fill, color: p.tone.text, boxShadow: `inset 0 0 0 1px ${p.tone.edge}` }}>
          <span className="truncate px-1">{p.text}</span>
        </div>
      ))}
    </div>
  );
}

/** A single filled bar (done of total); its words are written next to it by the caller. */
function ProgressBar({ label, done, total }: { label: string; done: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div role="img" aria-label={label} className="flex h-3 w-full overflow-hidden rounded" style={{ background: QUALITY.track.fill, border: `1px solid ${QUALITY.track.edge}` }}>
      <div className="ft-bar-grow" style={{ width: `${pct}%`, background: QUALITY.progress.fill }} />
    </div>
  );
}

function mixSplit(m: QualityMemberSignals) {
  const x = m.impactMix;
  if (!x || m.kind === "not-enough") return null;
  const big = x.structural + x.functional;
  const total = big + x.cosmetic + x.trivial;
  if (total <= 0) return null;
  const bigPct = Math.round((big / total) * 100);
  return { bigPct, smallPct: 100 - bigPct };
}

function Legend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-800">
      <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ background: QUALITY.substantial.fill, border: `1px solid ${QUALITY.substantial.edge}` }} />Substantial changes</span>
      <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ background: QUALITY.small.fill, border: `1px solid ${QUALITY.small.edge}` }} />Small edits</span>
    </p>
  );
}

function Row({ name, note, children }: { name: string; note?: string; children?: ReactNode }) {
  return (
    <li className="space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm text-slate-800">
        <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{name}</span>
        {note && <span className="text-xs text-slate-700">{note}</span>}
      </div>
      {children}
    </li>
  );
}

function Body({ data, brief, progress }: { data: QualityDataDto; brief: string | null; progress: { found: number; total: number } | null }) {
  const { enlarged } = useChartCell();
  const docs = docsLine(data);
  const withData = data.members.filter((m) => mixSplit(m));
  const without = data.members.filter((m) => !mixSplit(m));
  const hasMembers = data.members.length > 0;
  return (
    <div className="space-y-4">
      {hasMembers && (
        <section aria-label="Kind of work" className="space-y-2">
          <h4 className="text-sm font-semibold text-slate-900">Kind of work</h4>
          {withData.length === 0 ? (
            <p className="text-sm text-slate-800" data-testid="quality-kind-empty">Not enough data yet. Kind of work needs at least 5 sampled commits per member.</p>
          ) : (
            <>
              <ul className="space-y-2">
                {withData.map((m) => {
                  const t = mixSplit(m)!;
                  return (
                    <Row key={m.userId} name={m.name} note={enlarged ? KIND_LABELS[m.kind] : undefined}>
                      <SplitBar
                        label={`${m.name}: ${t.bigPct} percent substantial changes, ${t.smallPct} percent small edits`}
                        parts={[{ text: `${t.bigPct}%`, pct: t.bigPct, tone: SUBSTANTIAL_TONE }, { text: `${t.smallPct}%`, pct: t.smallPct, tone: SMALL_TONE }]}
                      />
                    </Row>
                  );
                })}
              </ul>
              <Legend />
              {without.length > 0 && <p className="text-sm text-slate-800" data-testid="quality-kind-missing">Not enough data yet: {without.map((m) => m.name).join(", ")}.</p>}
            </>
          )}
        </section>
      )}

      {docs && (
        <section aria-label="Document sections" className="space-y-1">
          <h4 className="text-sm font-semibold text-slate-900">Document sections</h4>
          {data.docs && <ProgressBar label={`${data.docs.withText} of ${data.docs.total} sections have text`} done={data.docs.withText} total={data.docs.total} />}
          <p className="text-sm text-slate-800" data-testid="quality-docs">{docs}</p>
        </section>
      )}

      {brief && progress && (
        <section aria-label="Instructions check" className="space-y-1">
          <h4 className="text-sm font-semibold text-slate-900">Instructions check (AI review)</h4>
          <ProgressBar label={`${progress.found} of ${progress.total} requirements covered`} done={progress.found} total={progress.total} />
          <p className="text-sm text-slate-800" data-testid="quality-brief">{brief}</p>
        </section>
      )}

      {enlarged && hasMembers && (
        <>
          <section aria-label="Test files" className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900">Test lines</h4>
            {data.noTestFiles ? (
              <p className="text-sm text-slate-800">{NO_TESTS_LINE}</p>
            ) : (
              <>
                <ul className="space-y-2">
                  {data.members.map((m) => (
                    <Row key={m.userId} name={m.name} note={m.testLineSharePct === null ? "No data" : `${m.testLineSharePct}% of lines`}>
                      <ProgressBar label={`${m.name}: ${m.testLineSharePct ?? 0} percent of counted lines are in test files`} done={m.testLineSharePct ?? 0} total={100} />
                    </Row>
                  ))}
                </ul>
                <p className="text-xs text-slate-700">Many projects do not need tests. This is not a fault.</p>
              </>
            )}
          </section>

          <section aria-label="High-priority tasks" className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900">High-priority tasks done (marked by the team)</h4>
            {!data.highTasksSetUp ? (
              <p className="text-sm text-slate-800">High-priority tasks: not set up</p>
            ) : (
              <ul className="space-y-2">
                {data.members.map((m) => (
                  <Row key={m.userId} name={m.name} note={m.highTasks.total === 0 ? "None assigned" : `${m.highTasks.done} of ${m.highTasks.total}`}>
                    {m.highTasks.total > 0 && <ProgressBar label={`${m.name}: ${m.highTasks.done} of ${m.highTasks.total} high-priority tasks done`} done={m.highTasks.done} total={m.highTasks.total} />}
                  </Row>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {/* All numbers again, as the accessible fallback. */}
      {enlarged && hasMembers && <ChartTable data={qualityTable(data, true)} />}
    </div>
  );
}

export function QualitySignalsCard({ data, isLoading, isError, briefCheck, marks }: Props) {
  const brief = briefLine(briefCheck, marks);
  const progress = briefProgress(briefCheck, marks);
  const empty = isError
    ? "Could not load the quality signals. Close and try again."
    : data && data.members.length === 0 && !docsLine(data) && !brief
      ? "Fills in after the first analysis."
      : null;
  return (
    <ChartCard
      title="Quality signals"
      badge={QUALITY_BADGE}
      help={QUALITY_HELP}
      loading={isLoading && !isError}
      empty={empty}
      sample={isError ? undefined : "split"}
      table={data ? qualityTable(data, true) : undefined}
    >
      {data ? <Body data={data} brief={brief} progress={progress} /> : <span />}
    </ChartCard>
  );
}
