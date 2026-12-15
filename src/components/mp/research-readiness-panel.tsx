import type { Mindprint } from "@/lib/mindprint/types";
import { reportResearchReadiness } from "@/lib/mindprint/report-research-readiness";

export function ResearchReadinessPanel({ mp, compact = false }: { mp: Mindprint; compact?: boolean }) {
  const quality = reportResearchReadiness(mp);
  return (
    <section aria-label="Research source quality" className="mb-4 border border-[#875b35] p-3 font-mono text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-[11px] uppercase tracking-widest text-[#deb180]">Research coverage · {quality.label}</strong>
        <span className="text-fg-dim">{quality.traceableEvidence} cited signals · {quality.categories} evidence categories</span>
      </div>
      <p className="mt-2 text-fg-muted">
        {quality.substantiveSources} distinct full-text sources / {quality.totalSources} saved records · {quality.sourceDomains} full-text publisher domains · {quality.independentDomains} independently retrieved publisher domains
      </p>
      {quality.searchPreviews > 0 && <p className="mt-1 text-[#deb180]">
        {quality.searchPreviews} search preview(s) are identity references only, not retrieved pages or behavioral evidence.
      </p>}
      {quality.grade !== "ready" && <p className="mt-1 text-[#deb180]">
        {quality.grade === "limited" ? "Limited-source report: do not treat unsupported conclusions as established." :
          "Research is developing; professional claims must remain tied to the underlying text."}
      </p>}
      {!compact && <p className="mt-2 text-fg-dim">
        Career entries: {quality.careerEntries} · Education entries: {quality.educationEntries} · Untraceable citations: {quality.untraceableEvidence}. These are evidence-availability counts, not behavioral accuracy scores.
      </p>}
      {!!quality.issues.length && <details className="mt-2">
        <summary className="cursor-pointer text-[#deb180]">Review {quality.issues.length} evidence gap{quality.issues.length === 1 ? "" : "s"} and recovery steps</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-fg-muted">
          {quality.issues.map(issue => <li key={issue}>{issue}</li>)}
        </ul>
        <p className="mt-2 font-medium text-fg-muted">Next research steps</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-fg-muted">
          {quality.nextSteps.map(step => <li key={step}>{step}</li>)}
        </ul>
      </details>}
    </section>
  );
}
