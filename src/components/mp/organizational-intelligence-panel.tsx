import { useMemo } from "react";
import type { Mindprint } from "@/lib/mindprint/types";
import { useStore } from "@/lib/mindprint/store";
import { buildOrganizationalIntelligence } from "@/lib/mindprint/organizational-intelligence";

export function OrganizationalIntelligencePanel({ mp }: { mp: Mindprint }) {
  const workspaces = useStore(s => s.companyWorkspaces);
  const workspace = workspaces.find(w => !w.deletedAt && (w.members.some(m => m.mindprintId === mp.id && m.consentStatus === "authorized") ||
    (mp.subject.company && w.name.toLowerCase() === mp.subject.company.toLowerCase())));
  const map = useMemo(() => buildOrganizationalIntelligence(mp, workspace), [mp, workspace]);
  return <section className="mt-6 space-y-4 border border-line p-4" aria-label="Organizational intelligence">
    <header><h2 className="text-lg font-semibold">Organizational intelligence</h2>
      <p className="text-sm text-fg-muted">Four source-bound lenses for understanding identity, operating flow, governance and knowledge. Findings are hypotheses until validated against operational records.</p>
    </header>
    <div className="grid gap-3 md:grid-cols-2">
      {map.findings.map(f => <article key={f.id} className="rounded border border-line p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">{f.label}</h3>
          <span className="text-xs text-amber">{f.status.replace(/_/g," ")}</span></div>
        <p className="mt-1 text-sm">{f.statement}</p>
        <p className="mt-2 text-xs text-fg-muted">{f.sourceCount} independent source(s) · Evidence coverage index {f.coverage}/100 (not a behavioral probability)</p>
        <details className="mt-2"><summary className="cursor-pointer text-xs text-amber">Evidence and next steps</summary>
          {f.evidence.length ? f.evidence.map(e=><p key={e.id} className="mt-2 border-l-2 border-line pl-2 text-xs">{e.excerpt} <span className="text-fg-muted">({e.source})</span></p>) : <p className="text-xs text-fg-muted">No attributable evidence available.</p>}
          <p className="mt-2 text-xs"><strong>Validate:</strong> {f.nextValidation}</p>
          <p className="mt-1 text-xs"><strong>Possible intervention:</strong> {f.intervention}</p>
        </details>
      </article>)}
    </div>
    <h3 className="font-medium">Workflow dependency review</h3>
    {map.bottlenecks.map((b,i)=><p key={i} className="text-sm"><strong>{b.label}:</strong> {b.rationale}</p>)}
    <details><summary className="cursor-pointer text-xs text-amber">Interpretation limits</summary>
      <ul className="list-disc pl-5 text-xs text-fg-muted">{map.limitations.map((v,i)=><li key={i}>{v}</li>)}</ul></details>
  </section>;
}
