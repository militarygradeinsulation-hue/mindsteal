import { useMemo } from "react";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { useStore } from "@/lib/mindprint/store";
import { buildExecutiveDecisionIntelligence } from "@/lib/mindprint/executive-decision-intelligence";

export function ExecutiveDecisionIntelligencePanel({ mp, model }: { mp: Mindprint; model: Model }) {
  const state = useStore(s => s);
  const report = useMemo(() => buildExecutiveDecisionIntelligence(mp, model, state), [mp, model, state]);
  const dimensions = report.dimensions.filter(d => d.evidenceCount > 0 && d.grade !== "not_assessed");
  if (!dimensions.length) return null;
  return <section className="mt-6 space-y-4 border border-line p-4" aria-label="Executive decision intelligence">
    <header><h2 className="text-lg font-semibold">Executive Decision Intelligence</h2>
      <p className="text-sm text-fg-muted">Source-linked professional statements and work examples.</p>
    </header>
    <div className="grid gap-3 md:grid-cols-2">
      {dimensions.map(d=><article key={d.id} className="rounded border border-line p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">{d.title}</h3>
          <span className="text-xs text-amber">{d.grade.replace(/_/g," ")}</span></div>
        <p className="mt-1 text-sm">“{d.evidence[0]?.quote}”</p><p className="text-xs text-fg-muted">{d.evidence[0]?.source}</p>
        <p className="mt-1 text-xs text-fg-muted">{d.evidenceCount} excerpt(s) from {d.independentSources} recorded source(s)</p>
        <details className="mt-2"><summary className="cursor-pointer text-xs text-amber">Evidence and application</summary>
          {d.evidence.length ? d.evidence.map(e=><p key={e.id} className="mt-2 border-l-2 border-line pl-2 text-xs">{e.quote} <span className="text-fg-muted">({e.source})</span></p>) : <p className="text-xs text-fg-muted">No supporting evidence.</p>}
          <p className="mt-2 text-xs"><strong>Verify:</strong> {d.verify}</p>
          <p className="mt-1 text-xs"><strong>Apply:</strong> {d.application}</p>
        </details>
      </article>)}
    </div>
  </section>;
}
