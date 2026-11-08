import type { SectionAnalysis } from "@/lib/mindprint/report-section-analysis";

export function SectionCustomVisual({ analysis }: { analysis: SectionAnalysis }) {
  const chart = analysis.chart;
  const max = Math.max(1, ...chart.points.map(item => item.value));
  return <div className="space-y-4">
    <h3 className="text-lg font-semibold text-white">{chart.title}</h3>
    <p className="text-xs leading-5 text-fg-muted">{chart.kind === "money" ? "Dollar figures quoted in this section. Not verified losses."
      : chart.kind === "percent" ? "Percentages quoted in this section. Some are model estimates, not measured outcomes."
      : chart.kind === "stages" ? "A reading-order process diagram based on the steps discussed here."
      : chart.kind === "sources" ? "Source links found in this section."
      : "This section has no defensible numerical series. Its main ideas are mapped instead of inventing statistics."}</p>
    {!chart.points.length && <p className="border border-line p-4 text-sm text-fg-muted">This section has insufficient source material for a useful visual.</p>}
    {(chart.kind === "money" || chart.kind === "percent") && <div className="space-y-3">
      {chart.points.map((item,i) => <div key={i} className="rounded-lg border border-line bg-black/20 p-4">
        <div className="mb-2 flex items-start justify-between gap-3 text-sm">
          <span className="min-w-0 font-semibold text-white">{item.label}</span>
          <span className="shrink-0 font-mono font-semibold text-amber">{item.display}</span>
        </div>
        <div className="h-4 overflow-hidden rounded-full bg-white/10" role="img" aria-label={item.label + ": " + item.display}>
          <div className="h-full rounded-full bg-amber" style={{width: String(Math.max(0, Math.min(100, chart.kind === "percent" ? item.value : item.value / max * 100))) + "%"}}/>
        </div>
        <p className="mt-2 text-xs leading-5 text-white/60">{item.context}</p>
      </div>)}
    </div>}
    {chart.kind === "stages" && <ol className="ml-4 border-l-2 border-amber/40 pl-7">
      {chart.points.map((item,i) => <li key={i} className="relative mb-4 last:mb-0">
        <span className="absolute -left-[42px] flex h-7 w-7 items-center justify-center rounded-full border border-amber bg-panel font-mono text-xs font-bold text-amber">{i+1}</span>
        <p className="rounded-lg border border-line bg-black/20 p-4 text-sm leading-6 text-white/85">{item.label}</p>
      </li>)}
    </ol>}
    {chart.kind === "sources" && <div className="grid gap-3 sm:grid-cols-2">
      {chart.points.map((item,i) => <a key={i} href={item.context} rel="noopener noreferrer" target="_blank" className="min-w-0 break-all rounded-lg border border-amber/40 bg-black/20 p-4 text-xs text-amber underline">
        <span className="mb-2 block font-mono text-white/60">SOURCE {i+1}</span>{item.label}
      </a>)}
    </div>}
    {chart.kind === "claims" && <div className="grid gap-3 sm:grid-cols-2">
      {chart.points.map((item,i) => <div key={i} className="rounded-lg border border-line bg-black/20 p-4">
        <span className="font-mono text-xs text-amber">IDEA {i+1}</span>
        <p className="mt-2 text-sm leading-6 text-white/85">{item.label}</p>
      </div>)}
    </div>}
  </div>;
}
