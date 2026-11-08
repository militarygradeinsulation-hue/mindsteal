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
      : "A section-specific diagram based on its actual text. Layout does not imply measured relationships or probabilities."}</p>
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
    {chart.kind === "mindmap" && <div className="space-y-4">
      <div className="mx-auto max-w-sm rounded-full border-2 border-amber/60 bg-amber/10 px-5 py-4 text-center text-sm font-bold text-amber">{analysis.title}</div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{chart.points.map((item,i) => <div key={i} className="rounded-2xl border border-amber/30 bg-black/20 p-4 text-center">
        <span className="font-mono text-xs text-amber">PATTERN {i+1}</span><p className="mt-3 text-sm leading-6 text-white/85">{item.label}</p>
      </div>)}</div>
    </div>}
    {chart.kind === "decision" && <div className="space-y-3">
      <div className="mx-auto max-w-xs rounded-lg border border-amber bg-amber/10 p-3 text-center text-sm font-bold text-amber">DECISION / EVIDENCE</div>
      <div className="grid gap-3 md:grid-cols-2">{chart.points.map((item,i) => <div key={i} className="rounded-lg border-l-4 border-amber/70 bg-black/20 p-4">
        <p className="font-mono text-xs text-amber">CONSIDERATION {i+1}</p><p className="mt-2 text-sm leading-6 text-white/85">{item.label}</p>
      </div>)}</div>
    </div>}
    {chart.kind === "signals" && <div className="grid gap-3 md:grid-cols-2">
      {chart.points.map((item,i) => <blockquote key={i} className="rounded-xl border border-amber/25 bg-black/20 p-5">
        <p className="mb-3 font-mono text-xs uppercase tracking-wider text-amber">Language signal {i+1}</p>
        <p className="text-sm leading-7 text-white/85">{item.label}</p>
      </blockquote>)}
    </div>}
    {chart.kind === "proof" && <div className="space-y-3">
      {chart.points.map((item,i) => <div key={i} className="flex gap-3 rounded-lg border border-line bg-black/20 p-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-amber/50 font-mono text-xs text-amber">{i+1}</span>
        <div><p className="mb-1 font-mono text-[10px] uppercase text-amber">Statement to verify</p><p className="text-sm leading-6 text-white/85">{item.label}</p></div>
      </div>)}
    </div>}
    {chart.kind === "risks" && <div className="grid gap-3 md:grid-cols-2">
      {chart.points.map((item,i) => <div key={i} className="rounded-lg border border-[#bc775e]/50 bg-[#633527]/10 p-4">
        <p className="mb-2 font-mono text-xs uppercase tracking-wider text-[#e6ad86]">Potential friction {i+1}</p>
        <p className="text-sm leading-6 text-white/85">{item.label}</p>
      </div>)}
    </div>}
    {chart.kind === "priorities" && <div className="space-y-2">
      {chart.points.map((item,i) => <div key={i} className="flex items-start gap-3 rounded-lg border border-line bg-black/20 p-4">
        <span className="font-mono text-lg text-amber">{String(i+1).padStart(2,"0")}</span><p className="text-sm leading-6 text-white/85">{item.label}</p>
      </div>)}
      <p className="text-xs text-fg-muted">Numbers indicate reading order, not validated importance or ranking.</p>
    </div>}
    {chart.kind === "network" && <div className="rounded-2xl border border-line p-4">
      <div className="mx-auto mb-4 max-w-xs rounded-xl border border-amber bg-amber/10 p-3 text-center text-sm font-semibold text-amber">Leadership & collaboration</div>
      <div className="grid gap-3 md:grid-cols-2">{chart.points.map((item,i) => <div key={i} className="rounded-lg border border-line bg-black/20 p-4">
        <span className="font-mono text-xs text-amber">RELATIONSHIP SIGNAL {i+1}</span><p className="mt-2 text-sm leading-6 text-white/85">{item.label}</p>
      </div>)}</div>
    </div>}
    {chart.kind === "claims" && <div className="grid gap-3 sm:grid-cols-2">
      {chart.points.map((item,i) => <div key={i} className="rounded-lg border border-line bg-black/20 p-4">
        <span className="font-mono text-xs text-amber">IDEA {i+1}</span>
        <p className="mt-2 text-sm leading-6 text-white/85">{item.label}</p>
      </div>)}
    </div>}
  </div>;
}
