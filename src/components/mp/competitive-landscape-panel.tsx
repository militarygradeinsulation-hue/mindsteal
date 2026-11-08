import { ArrowUpRight, Target } from "lucide-react";
import type { CompetitiveLandscape } from "@/lib/mindprint/types";

const unavailable = "No reliable competitor matches were established. Confirm the employer or run a new public research scan. We will not invent names to fill three slots.";

/** Display only source-backed company comparisons; never behavioral assumptions. */
export function CompetitiveLandscapePanel({
  company, landscape, compact = false,
}: {
  company: string;
  landscape?: CompetitiveLandscape;
  compact?: boolean;
}) {
  const matches = landscape?.competitors ?? [];
  const employer = landscape?.company || company;
  return <section className={compact
    ? "space-y-3"
    : "mt-6 space-y-4 border border-line bg-panel p-4 sm:p-6"} aria-label="Competitive intelligence">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-amber"><Target size={15} /> Competitive intelligence</p>
        <h2 className="mt-2 font-display text-xl leading-snug text-white sm:text-2xl">Most companies think they know their competition.</h2>
        <p className="mt-2 text-sm leading-6 text-fg-muted">Few have mapped it. We start with {employer || "the person's confirmed employer"}, then identify up to three competing businesses from attributable public comparisons.</p>
      </div>
      <span className="shrink-0 rounded-sm border border-line px-2 py-1 font-mono text-[10px] uppercase text-fg-muted">
        {matches.length}/3 supported
      </span>
    </div>
    {matches.length ? <div className="grid gap-3 md:grid-cols-3">
      {matches.map((match, index) => <article key={match.evidenceUrl + match.name}
        className="min-w-0 border border-line-strong bg-black/20 p-4">
        <p className="font-mono text-[10px] uppercase tracking-wider text-amber">Research match {String(index + 1).padStart(2, "0")}</p>
        <h3 className="mt-2 break-words text-lg font-semibold">{match.name}</h3>
        <p className="mt-2 text-xs leading-6 text-fg-muted">{match.rationale}</p>
        <a className="mt-3 inline-flex items-start gap-1 break-all text-xs text-amber underline underline-offset-4"
          href={match.evidenceUrl} target="_blank" rel="noopener noreferrer">
          Source: {match.evidenceTitle || "Public comparison"} <ArrowUpRight size={13} className="shrink-0" aria-hidden="true" />
        </a>
      </article>)}
    </div> : <p className="border-l-2 border-line-strong pl-4 text-sm leading-6 text-fg-muted" role="status">{landscape?.note || unavailable}</p>}
    {matches.length > 0 && matches.length < 3 && <p className="text-xs leading-5 text-fg-muted">
      The remaining {3 - matches.length} {matches.length === 2 ? "match" : "matches"} could not be supported from the current evidence. Nothing was filled in by guesswork.
    </p>}
    {matches.length > 0 && <p className="text-xs leading-5 text-fg-muted">{landscape?.note}</p>}
    <p className="border-t border-line pt-3 text-xs leading-5 text-fg-dim">
      Competitors are company-level research candidates, not claims about the scanned person. Sources can become outdated. This is not a verified ranking by revenue or market share.
    </p>
  </section>;
}
