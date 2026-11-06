import { useMemo } from "react";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { useStore } from "@/lib/mindprint/store";
import { buildExecutiveDecisionIntelligence } from "@/lib/mindprint/executive-decision-intelligence";

export function ExecutiveDecisionIntelligencePanel({ mp, model }: { mp: Mindprint; model: Model }) {
  const state = useStore(s => s);
  const report = useMemo(() => buildExecutiveDecisionIntelligence(mp, model, state), [mp, model, state]);
  return <section className="mt-6 space-y-4 border border-line p-4" aria-label="Executive decision intelligence">
    <header><h2 className="text-lg font-semibold">Executive Decision Intelligence</h2>
      <p className="text-sm text-fg-muted">12 evidence-linked dimensions across human, organizational, commercial and relationship intelligence. These are preparation hypotheses, not a psychological diagnosis or proof of buying intent.</p>
    </header>
    <div className="grid gap-3 md:grid-cols-2">
      {report.dimensions.map(d=><article key={d.id} className="rounded border border-line p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">{d.title}</h3>
          <span className="text-xs text-amber">{d.grade.replace(/_/g," ")}</span></div>
        <p className="mt-1 text-sm">{d.interpretation}</p>
        <p className="mt-1 text-xs text-fg-muted">{d.evidenceCount} excerpt(s) from {d.independentSources} recorded source(s)</p>
        <details className="mt-2"><summary className="cursor-pointer text-xs text-amber">Evidence and application</summary>
          {d.evidence.length ? d.evidence.map(e=><p key={e.id} className="mt-2 border-l-2 border-line pl-2 text-xs">{e.quote} <span className="text-fg-muted">({e.source})</span></p>) : <p className="text-xs text-fg-muted">No supporting evidence.</p>}
          <p className="mt-2 text-xs"><strong>Verify:</strong> {d.verify}</p>
          <p className="mt-1 text-xs"><strong>Apply:</strong> {d.application}</p>
        </details>
      </article>)}
    </div>
    <h3 className="font-semibold">Executive qualification</h3>
    <div className="space-y-2">{report.qualification.map(q=><article key={q.category} className="rounded border border-line p-3">
      <p className="font-medium">{q.category} <span className="text-xs text-amber">({q.grade.replace(/_/g," ")})</span></p>
      <p className="text-sm">{q.finding}</p><p className="text-xs text-fg-muted">Validate: {q.verify}</p>
    </article>)}</div>
    <h3 className="font-semibold">Enterprise value hierarchy</h3>
    <div className="space-y-2 text-sm"><p><strong>Potential:</strong> {report.economicValue.potential}</p>
      <p><strong>Attributable:</strong> {report.economicValue.attributable}</p>
      <p><strong>Realizable:</strong> {report.economicValue.realizable}</p></div>
    <h3 className="font-semibold">Authority offer and risk transfer</h3>
    <div className="space-y-2 text-sm"><p><strong>Opening:</strong> {report.engagement.opening}</p>
      <p><strong>Bounded offer:</strong> {report.engagement.offer}</p>
      <p><strong>Risk transfer:</strong> {report.engagement.riskTransfer}</p>
      <p><strong>Proposal review:</strong> {report.engagement.liveReview}</p></div>
    <details><summary className="cursor-pointer text-sm text-amber">Evidence and ethical boundaries</summary>
      <ul className="list-disc pl-5 text-xs text-fg-muted">{[...report.engagement.boundaries,...report.constraints].map((x,i)=><li key={i}>{x}</li>)}</ul></details>
  </section>;
}
