import { ChartPanel, type ChartCardDef, type ChartNav } from "./ChartPanel";
import { ChartCard } from "./ChartCard";
import { OwnShareCard } from "./OwnShareCard";
import { StackedBars, type BarSeries } from "./StackedBars";
import { OUTDATED_CHART_NOTE } from "./ChartMeta";
import { useMyChartDataQuery } from "../../hooks/useChartData";
import { COMMIT_TYPE, SOURCE_PANEL } from "../../lib/chartColors";
import { splitCombinedParts, splitPartsText } from "../../lib/evidenceChart";
import { TIPS } from "../../lib/helpText";
import type { MemberChartDataDto } from "@shared/chartData";

// The "My charts" panel of a plain group member. Only the member's OWN numbers (the server sends nothing
// else): never teammates' names or shares, Gini, bands, a team index, a team-health label, flags or AI hints.
// Loaded only when the panel opens. Display only.

interface Props extends ChartNav {
  open: boolean;
  onClose: () => void;
  restoreFocusTo?: HTMLElement | null;
  projectId: number;
  analyzedAt: string;
  outdated: boolean;
}

const SPLIT_SERIES: BarSeries[] = [
  { key: "github", label: "GitHub", color: SOURCE_PANEL.github.fill, text: SOURCE_PANEL.github.text },
  { key: "docs", label: "Documents", color: SOURCE_PANEL.docs.fill, text: SOURCE_PANEL.docs.text },
];
const MIX_SERIES: BarSeries[] = [
  { key: "structural", label: "Structural", color: COMMIT_TYPE.structural.fill, text: COMMIT_TYPE.structural.text },
  { key: "functional", label: "Functional", color: COMMIT_TYPE.functional.fill, text: COMMIT_TYPE.functional.text },
  { key: "cosmetic", label: "Cosmetic", color: COMMIT_TYPE.cosmetic.fill, text: COMMIT_TYPE.cosmetic.text },
  { key: "trivial", label: "Trivial", color: COMMIT_TYPE.trivial.fill, text: COMMIT_TYPE.trivial.text },
];

export const COMMIT_MIX_NOTE = "Covers the newest 100 sampled commits.";

/** The own-work numbers as plain text and table rows; one place so the card, its label and its table agree. */
export function ownWorkParts(data: MemberChartDataDto) {
  const split = data.split ? splitCombinedParts(data.split.combinedPct, data.split.githubPct, data.split.weightGithubPct) : null;
  const mix = data.commitMix;
  return { split, splitText: split ? splitPartsText(split) : null, mix, mixTotal: mix ? mix.structural + mix.functional + mix.cosmetic + mix.trivial : 0 };
}

export function OwnWorkCard({ data, title, help }: { data: MemberChartDataDto; title: string; help: string }) {
  const { split, splitText, mix, mixTotal } = ownWorkParts(data);
  const showSplit = data.sourceType === "COMBINED";
  const nothing = !split && (!mix || mixTotal === 0);
  const table = {
    caption: `${title}: your numbers`,
    columns: ["Measure", "Value"],
    rows: [
      ...(split ? [["Your share", splitText as string]] : []),
      ...(mix ? [["Structural commits", mix.structural], ["Functional commits", mix.functional], ["Cosmetic commits", mix.cosmetic], ["Trivial commits", mix.trivial]] : []),
    ] as Array<Array<string | number>>,
  };
  return (
    <ChartCard title={title} help={help} empty={nothing ? "Fills in after your first recorded work." : null} sample="split" table={table}>
      <div className="space-y-5">
        {showSplit && (
          <div>
            <h4 className="mb-1 text-sm font-semibold text-slate-900">Where your share came from</h4>
            {split ? (
              <>
                <StackedBars
                  rows={[{ label: "Your share (points of the group's work)", values: { github: split.github, docs: split.docs } }]}
                  series={SPLIT_SERIES}
                  ariaLabel={`Where your share came from: ${splitText}`}
                />
                <p className="mt-1 text-sm tabular-nums text-slate-800">{splitText}</p>
              </>
            ) : (
              <p className="text-sm text-slate-700">Not available for this analysis yet.</p>
            )}
          </div>
        )}
        {data.sourceType !== "EDITOR" && (
          <div>
            <h4 className="mb-1 text-sm font-semibold text-slate-900">Your commits by type</h4>
            {mix && mixTotal > 0 ? (
              <>
                <StackedBars
                  rows={[{ label: "Your commits", values: { structural: mix.structural, functional: mix.functional, cosmetic: mix.cosmetic, trivial: mix.trivial } }]}
                  series={MIX_SERIES}
                  ariaLabel={`Your commits by type: structural ${mix.structural}, functional ${mix.functional}, cosmetic ${mix.cosmetic}, trivial ${mix.trivial}`}
                />
                <p className="mt-1 text-xs text-slate-700">{COMMIT_MIX_NOTE}</p>
              </>
            ) : (
              <p className="text-sm text-slate-700">No commit types recorded yet.</p>
            )}
          </div>
        )}
      </div>
    </ChartCard>
  );
}

export default function MemberChartsPanel({ open, onClose, restoreFocusTo, projectId, analyzedAt, outdated, chartId, onEnlarge, onBack }: Props) {
  const chart = useMyChartDataQuery(projectId, open);
  const failed = chart.isError ? "Could not load the charts. Close and try again." : null;
  const pending = (title: string, help: string) => <ChartCard title={title} help={help} loading={!chart.isError} empty={failed}><span /></ChartCard>;

  const cards: ChartCardDef[] = [
    {
      id: "my-share",
      title: "My share over time",
      node: chart.data
        ? <OwnShareCard data={chart.data} title="My share over time" help={TIPS.myShareChart} />
        : pending("My share over time", TIPS.myShareChart),
    },
    {
      id: "my-work",
      title: "My kind of work",
      node: chart.data
        ? <OwnWorkCard data={chart.data} title="My kind of work" help={TIPS.myWorkChart} />
        : pending("My kind of work", TIPS.myWorkChart),
    },
  ];

  return (
    <ChartPanel
      open={open}
      onClose={onClose}
      restoreFocusTo={restoreFocusTo}
      title="My charts"
      meta={{ analyzedAt, outdatedNote: outdated ? OUTDATED_CHART_NOTE : null }}
      cards={cards}
      chartId={chartId}
      onEnlarge={onEnlarge}
      onBack={onBack}
    />
  );
}
