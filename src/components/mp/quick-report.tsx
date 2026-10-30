import type { Mindprint } from "@/lib/mindprint/types";
import type { Cited } from "@/lib/mindprint/dossier";
import { quickReportContent } from "@/lib/mindprint/reports";

function Quotes({ title, items }: { title: string; items: Cited[] }) {
  if (!items.length) return <div className="text-xs text-fg-dim">{title}: none saved.</div>;
  return <div><div className="eyebrow mb-1">{title}</div><ul className="space-y-1">{items.map((q, i) => (
    <li key={i} className="break-words text-sm">“{q.text}” {q.sourceUrl && <a href={q.sourceUrl} target="_blank" rel="noreferrer" className="break-all font-mono text-[11px] text-amber underline">{q.sourceUrl}</a>}</li>
  ))}</ul></div>;
}

/** Quick Report body: saved dossier inferences and mindset only. No generation. */
export function QuickReportBody({ mp }: { mp: Mindprint }) {
  const { inferences, mindset } = quickReportContent(mp.dossier);
  return <>
    <section className="ms-report-section">
      <div className="ms-report-heading mb-4 mt-2 border-b border-line-strong pb-2">
        <h2 className="font-display text-2xl font-light">Triangulated conclusions · Calibrated probabilities</h2>
        <div className="text-sm text-fg-muted">Filling in the missing pieces with evidence expanded</div>
      </div>
      <p className="mb-4 text-xs text-fg-dim">Percentages are model-estimated likelihoods saved at scan time, not statistically calibrated measurements. Hypotheses only; not a diagnosis.</p>
      {inferences.length === 0 ? <p className="text-sm text-fg-muted">No triangulated conclusions were saved for this scan.</p> : <div className="space-y-4">{inferences.map((f, i) => (
        <article key={i} className="ms-surface break-inside-avoid-page space-y-2 border border-line p-4">
          <div className="flex flex-wrap items-baseline gap-2 font-mono text-[11px] text-fg-dim">
            {f.category && <span className="text-amber">{f.category}</span>}{f.basis && <span>· {f.basis}</span>}
            <span>· {f.probability === null ? "probability not saved" : `${f.probability}% model-estimated`}</span>
          </div>
          <p className="break-words font-medium">{f.claim}</p>
          {f.reasoning && <p className="break-words text-sm text-fg-muted"><span className="eyebrow mr-1">Reasoning</span>{f.reasoning}</p>}
          {f.chain.length > 0 && <ol className="list-decimal space-y-0.5 pl-5 text-sm">{f.chain.map((c, j) => <li key={j} className="break-words">{c}</li>)}</ol>}
          <Quotes title="Supporting" items={f.supporting} />
          <Quotes title="Contradicting" items={f.contradicting} />
          {f.wouldChangeIf && <p className="break-words text-sm"><span className="eyebrow mr-1">Would change if</span>{f.wouldChangeIf}</p>}
        </article>
      ))}</div>}
    </section>
    <section className="ms-report-section">
      <div className="ms-report-heading mb-4 mt-2 border-b border-line-strong pb-2">
        <h2 className="font-display text-2xl font-light">Portable mindset profile</h2>
        <div className="text-sm text-fg-muted">How they appear to think</div>
      </div>
      {mindset.length === 0 ? <p className="text-sm text-fg-muted">No mindset profile was saved for this scan.</p> : <div className="grid gap-4 md:grid-cols-2">{mindset.map((s) => (
        <div key={s.key} className="break-inside-avoid-page border border-line p-4"><div className="eyebrow mb-2 text-amber">{s.label}</div>
          <ul className="space-y-1 text-sm">{s.items.map((x, j) => <li key={j} className="break-words">· {x}</li>)}</ul></div>
      ))}</div>}
    </section>
  </>;
}
