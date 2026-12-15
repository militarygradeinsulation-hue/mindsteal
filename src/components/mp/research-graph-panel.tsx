import type { ResearchGraphResult } from "@/lib/mindprint/scrapegraph-evidence";

export function ResearchGraphPanel({ graph, expanded = false }: { graph?: ResearchGraphResult; expanded?: boolean }) {
  if (!graph?.facts.length) return null;
  return <section className="mt-5 overflow-hidden rounded-xl border border-[#d39266]/30 bg-panel p-4 sm:p-5" aria-label="Source-verified research graph">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-wider text-amber">Additive extraction · Original source linked</p>
        <h2 className="mt-2 text-lg font-semibold">Verified Research Graph</h2>
        <p className="mt-1 text-xs leading-5 text-fg-muted">Literal excerpts from public source pages. These observations supplement the Mindprint and do not establish private psychological traits or business outcomes.</p>
      </div>
      <span className="shrink-0 rounded border border-line px-3 py-2 font-mono text-[11px] text-fg-muted">
        {graph.facts.length} observations · {graph.engine === "scrapegraphai" ? "ScrapeGraphAI" : "Local source graph"}
      </span>
    </div>
    {graph.facts.length ? <details className="mt-4" open={expanded || undefined}>
      <summary className="cursor-pointer py-2 text-sm font-semibold text-amber">Inspect cited facts ({graph.facts.length})</summary>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {(expanded ? graph.facts : graph.facts.slice(0, 20)).map((fact, index) => <article key={fact.sourceUrl + ":" + index} className="min-w-0 rounded-lg border border-line bg-black/20 p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-amber">{fact.kind} · Source quote</p>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{fact.quote}</p>
          <a href={fact.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-3 block break-all text-xs text-amber underline underline-offset-2">{fact.sourceTitle}</a>
        </article>)}
      </div>
    </details> : <p className="mt-3 text-xs text-fg-muted">No extracted facts met the source-verification standard. Existing research and reports remain unchanged.</p>}
  </section>;
}
