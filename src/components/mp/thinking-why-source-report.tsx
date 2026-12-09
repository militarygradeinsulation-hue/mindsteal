import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { thinkingStyleFindings } from "@/lib/mindprint/thinking-style-evidence";
import { eligibleEvidence } from "@/lib/mindprint/facts-only";
import { extractEvidence } from "@/lib/mindprint/extract";
import { readableReportIndicator } from "@/lib/mindprint/report-evidence-display";

/**
 * The default report readout: name the observed style, show the exact passage
 * behind it, link the original source. No ungrounded filler or diagnostic counts.
 * Existing full analysis remains available separately when requested.
 */
export function ThinkingWhySourceReport({ mp, model, compact = false }: {
  mp: Mindprint; model: Model; compact?: boolean;
}) {
  const findings = thinkingStyleFindings(mp, model, compact ? 5 : 10);
  const facts = eligibleEvidence(mp, extractEvidence(mp.sources)).filter(e => e.signals.includes("fact.professional")).slice(0, compact ? 5 : 12);
  if (!findings.length && !facts.length) return null;
  return <section id="mp-report-style" className="ms-report-section" aria-label="Thinking style, why and source">
    <header className="mb-5 border-b border-line-strong pb-3">
      <p className="eyebrow text-amber">Mindprint / Professional patterns</p>
      <h2 className="mt-2 font-display text-2xl font-semibold">Professional work and stated practices</h2>
    </header>
    {!!facts.length && <div className="mb-5 grid gap-3">{facts.map(f => <article key={f.id} className="break-inside-avoid-page border border-line bg-panel-2/30 p-4">
      <h3 className="text-lg font-semibold">{f.normalizedSignal}</h3>
      <p className="mt-2 break-words text-sm leading-6">“{readableReportIndicator(f.rawExcerpt, 600)}”</p>
      <p className="mt-2 text-xs text-fg-muted">Profile description · {f.sourceUrl ? <a className="text-amber underline" href={f.sourceUrl} target="_blank" rel="noopener noreferrer">{f.sourceName}</a> : f.sourceName}</p>
    </article>)}</div>}
    {findings.length ? <div className="grid gap-3">
      {findings.map((finding, i) => <article key={finding.id + ":" + i}
        className="break-inside-avoid-page min-w-0 border border-line bg-panel-2/30 p-4">
        <div className="mb-3 flex items-baseline gap-3">
          <span className="font-mono text-xs text-amber">{String(i + 1).padStart(2, "0")}</span>
          <div className="min-w-0">
            <p className="eyebrow">{finding.group === "Thinking" ? "Thinking style" : finding.group + " style"}</p>
            <h3 className="mt-1 text-lg font-semibold text-fg">{finding.style}</h3>
          </div>
        </div>
        <div className="space-y-2 pl-0 sm:pl-7">
          <p className="text-sm leading-6">
            <strong className="mr-2 text-amber">Why</strong>
            <span className="whitespace-pre-wrap break-words text-fg-muted">“{readableReportIndicator(finding.why, 260)}”</span>
          </p>
          <p className="text-xs leading-5">
            <strong className="mr-2 text-amber">Source</strong>
            {finding.sourceUrl
              ? <a href={finding.sourceUrl} target="_blank" rel="noopener noreferrer" className="break-words text-fg underline decoration-amber/70 underline-offset-2">
                {finding.source}
              </a>
              : <span className="text-fg">{finding.source} (saved source text)</span>}
            {finding.sourceDate && <span className="ml-2 text-fg-dim">{finding.sourceDate}</span>}
            {finding.provenance === "user_provided" && <span className="ml-2 text-fg-dim">User-provided</span>}
          </p>
        </div>
      </article>)}
    </div> : null}
    <p className="mt-3 text-xs text-fg-dim">
      These are observations from published or supplied professional language, not measurements of private thoughts.
    </p>
  </section>;
}
