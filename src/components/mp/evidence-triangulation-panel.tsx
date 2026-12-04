import type { Mindprint } from "../../lib/mindprint/types";
import { triangulateDecisionTraits } from "../../lib/mindprint/decision-triangulation";
import { evidenceOnlyDossier } from "../../lib/mindprint/dossier";
import { isResearchSearchPreview } from "../../lib/mindprint/research-source-provenance";
import { readableReportEvidence } from "../../lib/mindprint/report-evidence-display";

/** Never promote text or citations missing from the saved source record.
 * The working hypotheses below use source-backed signal descriptions only;
 * the number represents evidence support, not probability of hidden behavior.
 */
export function evidenceVerifiedDecisionTraits(mp: Mindprint) {
  const docs = new Map(mp.sources.filter(s => !isResearchSearchPreview(s)).map(s => [s.id, s]));
  const normalized = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const valid = mp.evidence.filter(e => {
    if (e.observationType === "inferred" || !e.rawExcerpt?.trim()) return false;
    const source = docs.get(e.sourceId);
    if (!source || source.observationType === "inferred") return false;
    const phrase = normalized(e.rawExcerpt);
    return phrase.length >= 12 && normalized(source.text || "").includes(phrase);
  });
  return triangulateDecisionTraits(valid, mp.dossier ? evidenceOnlyDossier(mp.dossier, mp.sources) : undefined);
}
const hostname = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./,""); }
  catch { return "source"; }
};

export function EvidenceTriangulationPanel({ mp }: { mp: Mindprint }) {
  const estimates = evidenceVerifiedDecisionTraits(mp);
  const supported = estimates.filter(item => item.claim.evidence.length || item.dossierCitations.length);
  if (!supported.length) return null;
  return <section className="ms-report-section border border-[#865436] bg-[#140f0c] p-4 sm:p-6" aria-label="Triangulated conclusions and missing evidence">
    <div className="font-mono text-[10px] uppercase tracking-[.2em] text-[#dba773]">Triangulated conclusions · Calibrated probabilities</div>
    <h2 className="mt-2 font-display text-2xl font-light text-white">Filling in the missing pieces with evidence expanded</h2>
    <p className="mt-2 max-w-3xl text-sm leading-relaxed text-white/70">
      These are working hypotheses inferred from documented professional statements, not measured behavioral probabilities.
      Support scores are bounded by evidence quantity and agreement. Only supported conclusions are displayed; contradictory evidence remains visible.
    </p>
    <div className="mt-4 grid gap-3 md:grid-cols-2">
      {supported.map(item => {
        const hasEvidence = item.claim.evidence.length > 0 || item.dossierCitations.length > 0;
        return <article key={item.label} className="min-w-0 border border-[#674a38] bg-black/20 p-3 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0"><div className="font-mono text-[10px] uppercase tracking-wider text-[#dba773]">{item.label}</div>
              <p className="mt-1 text-sm font-medium text-white">{item.value}</p></div>
            <div className="shrink-0 text-right"><div className="font-mono text-xl text-[#e8b382]">{item.supportScore}</div>
              <div className="font-mono text-[9px] uppercase text-white/55">Evidence support / 100</div></div>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-white/65">{item.rationale}</p>
          <div className="mt-3 flex flex-wrap gap-2 font-mono text-[10px] text-white/60">
            <span>{item.independentSources} distinct saved source{item.independentSources === 1 ? "" : "s"}</span>
            <span>· {item.claim.evidence.length} supporting passage{item.claim.evidence.length === 1 ? "" : "s"}</span>
            {item.claim.contradicting.length > 0 && <span className="text-[#e8a182]">· {item.claim.contradicting.length} conflicting passage(s)</span>}
          </div>
          {hasEvidence ? <details className="mt-3 border-t border-[#674a38] pt-2">
            <summary className="cursor-pointer text-xs font-medium text-[#e8b382]">View evidence, contradictions & what to verify</summary>
            <div className="mt-3 space-y-3">
              {!!item.claim.evidence.length && <div><div className="mb-1 font-mono text-[10px] uppercase text-white/70">Supporting source text</div>
                <ul className="space-y-2">{item.claim.evidence.map(e => <li key={e.id} className="border-l-2 border-[#b57b49] pl-2 text-xs leading-relaxed text-white/75">
                  <span>“{readableReportEvidence(e.rawExcerpt)}”</span>
                  {e.sourceUrl && <a href={e.sourceUrl} target="_blank" rel="noreferrer noopener" className="mt-1 block break-all font-mono text-[10px] text-[#dfad7e] underline">Source: {hostname(e.sourceUrl)}</a>}
                </li>)}</ul></div>}
              {!!item.dossierCitations.length && <div><div className="mb-1 font-mono text-[10px] uppercase text-white/70">Previously cited scan interpretation — verify independently</div>
                <ul className="space-y-2">{item.dossierCitations.map((cite,i) => <li key={i} className="border-l-2 border-[#796551] pl-2 text-xs text-white/65">
                  “{readableReportEvidence(cite.text)}” <a href={cite.sourceUrl} target="_blank" rel="noreferrer noopener" className="break-all font-mono text-[10px] text-[#dfad7e] underline">({hostname(cite.sourceUrl)})</a>
                </li>)}</ul></div>}
              {!!item.claim.contradicting.length && <div><div className="mb-1 font-mono text-[10px] uppercase text-[#e8a182]">Contradicting or alternative signals</div>
                <ul className="space-y-2">{item.claim.contradicting.map(e => <li key={e.id} className="border-l-2 border-[#b56c58] pl-2 text-xs text-white/75">
                  “{readableReportEvidence(e.rawExcerpt)}”
                  {e.sourceUrl && <a href={e.sourceUrl} target="_blank" rel="noreferrer noopener" className="ml-1 break-all text-[10px] text-[#dfad7e] underline">{hostname(e.sourceUrl)}</a>}
                </li>)}</ul></div>}
            </div>
          </details> : <p className="mt-3 text-xs text-white/60">Not observed in the saved evidence; do not fill this field with a guess.</p>}
          <p className="mt-3 border-t border-[#674a38] pt-2 text-xs text-[#dfad7e]"><span className="font-semibold">Validate:</span> {item.validationQuestion}</p>
        </article>;
      })}
    </div>
    <p className="mt-4 text-xs text-white/60">
      {supported.length} supported professional conclusions.
      A high support score is not an empirically calibrated percentage of someone's intentions, personality, or future actions.
    </p>
  </section>;
}
