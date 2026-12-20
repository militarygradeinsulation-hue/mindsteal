import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { Claim } from "@/lib/mindprint/model";
import { buildModel } from "@/lib/mindprint/model";
import type { EvidenceRecord, Mindprint, ObservationType } from "@/lib/mindprint/types";
import { confidenceLabel } from "@/lib/mindprint/scoring";
import { useStore } from "@/lib/mindprint/store";
import { HelpCircle } from "lucide-react";
import { readableReportEvidence } from "@/lib/mindprint/report-evidence-display";
import { withRecoveredEvidence } from "@/lib/mindprint/extract";
import { factsOnlyMindprint } from "@/lib/mindprint/facts-only";
import { withRecoveredProfessionalFacts } from "@/lib/mindprint/dossier-recovery";

export function Panel({ title, eyebrow, action, children, className, id }: { title?: ReactNode; eyebrow?: string; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cn("ms-surface", className)}>
      {(title || eyebrow || action) && (
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
          <div>
            {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
            {title && <h2 className="text-[15px] font-medium tracking-tight">{title}</h2>}
          </div>
          {action}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mp-heading mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl">
        {eyebrow && <div className="eyebrow mb-2 text-amber/80">{eyebrow}</div>}
        <h1 className="ms-stencil-heading text-3xl md:text-4xl">{title}</h1>
        {description && <p className="mt-2 text-sm text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 no-print">{actions}</div>}
    </div>
  );
}

const LABEL_TONE: Record<string, string> = {
  Emerging: "text-fg-muted border-line-strong",
  Moderate: "text-gold-2 border-gold/40",
  Strong: "text-signal-ok border-signal-ok/50",
  "Very Strong": "text-primary-foreground bg-signal-ok border-signal-ok",
};

export function ConfidenceBadge({ score, compact }: { score: number; compact?: boolean }) {
  const label = confidenceLabel(score);
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wider whitespace-nowrap", LABEL_TONE[label])} title="Model confidence — not a scientific measurement">
      {label}{!compact && <span className="opacity-70">{score}</span>}
    </span>
  );
}

export function ObsBadge({ t }: { t: ObservationType }) {
  const map = { observed: ["Observed", "text-signal-ok border-signal-ok/40"], user_provided: ["User-provided", "text-gold-2 border-gold/40"], inferred: ["Inferred", "text-fg-muted border-line-strong"] } as const;
  const [l, c] = map[t];
  return <span className={cn("rounded-sm border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider", c)}>{l}</span>;
}

export function DemoBadge() {
  return <span className="whitespace-nowrap rounded-sm border border-amber/40 bg-amber/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber">Demo · Synthetic</span>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="ms-surface mp-metric px-5 py-4">
      <div className="eyebrow">{label}</div>
      <div className="mt-2 font-display text-3xl">{value}</div>
      {hint && <div className="mt-1 text-xs text-fg-dim">{hint}</div>}
    </div>
  );
}

export function SignalBar({ label, value, claim, note }: { label: string; value: number; claim?: Claim; note?: string }) {
  return (
    <div className="group">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
        <span>{label}</span>
        <span className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-fg-dim">{value}</span>
          {claim && <WhyButton claim={claim} />}
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-panel-3">
        <div className="mp-meter h-full rounded-full bg-[color:var(--accent-burnt)]" style={{ width: `${Math.max(2, value)}%` }} />
      </div>
      {note && <div className="mt-1 text-xs text-fg-dim">{note}</div>}
    </div>
  );
}

export function Spectrum({ left, right, position, claim }: { left: string; right: string; position: number; claim: Claim }) {
  if (!claim.evidence.length) return null;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className={cn(position < 45 ? "text-fg" : "text-fg-dim")}>{left}</span>
        <span className="flex items-center gap-2"><ConfidenceBadge score={claim.confidence.score} /><WhyButton claim={claim} /></span>
        <span className={cn(position > 55 ? "text-fg" : "text-fg-dim")}>{right}</span>
      </div>
      <div className="relative h-2 rounded-full bg-panel-3">
        <div className="absolute left-1/2 top-[-3px] h-[14px] w-px bg-line-strong" />
        <div className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 border-2 border-[color:var(--accent-burnt)] bg-background shadow-none" style={{ left: `${position}%` }} />
      </div>
      <p className="mt-2 text-xs text-fg-muted">{claim.statement}</p>
    </div>
  );
}

// ---------- Explain drawer (global) ----------
const ExplainCtx = createContext<(c: Claim) => void>(() => {});
const IntelReportCtx = createContext(false);
export const useExplain = () => useContext(ExplainCtx);

export function ExplainProvider({ children, expanded = false }: { children: ReactNode; expanded?: boolean }) {
  const [claim, setClaim] = useState<Claim | null>(null);
  return (
    <IntelReportCtx.Provider value={expanded}>
    <ExplainCtx.Provider value={c => { if (c.evidence.length) setClaim(c); }}>
      {children}
      <Sheet open={!!claim} onOpenChange={(o) => !o && setClaim(null)}>
        <SheetContent className="w-full overflow-y-auto border-line bg-panel sm:max-w-xl">
          {claim && (
            <>
              <SheetHeader>
                <div className="eyebrow text-amber">Explain this conclusion</div>
                <SheetTitle className="font-display text-2xl font-light">{claim.label}</SheetTitle>
                <SheetDescription>{claim.statement}</SheetDescription>
              </SheetHeader>
              <div className="space-y-5 px-4 pb-8">
                <div className="grid grid-cols-3 gap-2 text-center">
                  {[["Confidence", claim.confidence.score], ["Evidence", claim.confidence.evidenceCount], ["Source types", claim.confidence.sourceBreadth], ["Repetition ×", claim.confidence.repetition], ["Cross-source ×", claim.confidence.crossSource], ["Contradiction −", claim.confidence.contradictionPenalty]].map(([l, v]) => (
                    <div key={l as string} className="rounded-sm border border-line bg-panel-2 p-2"><div className="eyebrow">{l}</div><div className="mt-1 font-mono text-lg">{v}</div></div>
                  ))}
                </div>
                <p className="text-xs text-fg-dim">Confidence reflects how much observable evidence supports this hypothesis — breadth, repetition, cross-source agreement and recency, minus contradictions. It is not a measurement of the person.</p>
                <div>
                  <div className="eyebrow mb-2">Supporting evidence ({claim.evidence.length})</div>
                  <div className="space-y-2">{claim.evidence.slice(0, 12).map((e) => <EvidenceCard key={e.id} e={e} />)}</div>
                  {!claim.evidence.length && <p className="text-sm text-fg-muted">No supporting evidence. This conclusion should not be relied on.</p>}
                </div>
                {claim.contradicting.length > 0 && (
                  <div>
                    <div className="eyebrow mb-2 text-danger">Contradicting evidence ({claim.contradicting.length})</div>
                    <div className="space-y-2">{claim.contradicting.slice(0, 6).map((e) => <EvidenceCard key={e.id} e={e} />)}</div>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </ExplainCtx.Provider>
    </IntelReportCtx.Provider>
  );
}

export function WhyButton({ claim, label = "Why?" }: { claim: Claim; label?: string }) {
  const open = useExplain();
  const intel = useContext(IntelReportCtx);
  if (!claim.evidence.length) return null;
  // Inline-only markup is deliberate: WhyButton appears inside <span> controls,
  // table cells and chart captions. A block <details> would break SSR hydration.
  if (intel) return <span className="ms-intel-why my-2 min-w-0 max-w-full rounded-sm border border-amber/30 p-3 text-xs">
    <span className="block font-mono uppercase text-amber">{label} · {claim.label}</span>
    <span className="mt-2 block leading-5 text-fg-muted">{claim.statement}</span>
    <span className="mt-2 block font-mono text-[11px] text-fg-dim">Evidence support: {claim.confidence.score}/100 · {claim.evidence.length} supporting records · {claim.contradicting.length} contradicting records · {claim.confidence.sourceBreadth} source types. Not a calibrated behavioral probability.</span>
    {claim.evidence.length ? claim.evidence.map((e, i) => <span key={e.id + ":" + i} className="mt-2 block border-l-2 border-amber/40 pl-2 leading-5">
      <span className="block whitespace-pre-wrap break-words">“{readableReportEvidence(e.rawExcerpt)}”</span>
      <span className="block text-fg-dim">{e.sourceUrl ? <a href={e.sourceUrl} target="_blank" rel="noreferrer" className="break-all text-amber underline">{e.sourceName}</a> : e.sourceName} · {e.observationType}</span>
    </span>) : <span className="mt-2 block text-fg-muted">No direct observed evidence supports this interpretation.</span>}
    {claim.contradicting.length > 0 && <span className="mt-3 block"><span className="font-semibold text-danger">Contradicting evidence</span>{claim.contradicting.map((e, i) => <span key={e.id + ":" + i} className="mt-1 block border-l-2 border-danger/40 pl-2">“{readableReportEvidence(e.rawExcerpt)}” · {e.sourceName}</span>)}</span>}
  </span>;
  return (
    <button type="button" onClick={() => open(claim)} className="inline-flex items-center gap-1 rounded-sm px-1 font-mono text-[10.5px] uppercase tracking-wider text-amber/80 hover:bg-amber/10 hover:text-amber">
      <HelpCircle className="h-3 w-3" />{label}
    </button>
  );
}

export function EvidenceCard({ e, subject }: { e: EvidenceRecord; subject?: string }) {
  const readable = readableReportEvidence(e.rawExcerpt);
  return (
    <div className="ms-report-evidence-card min-w-0 max-w-full rounded-sm border border-line bg-panel-2/60 p-3">
      <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px]">
        <ObsBadge t={e.observationType} />
        <span className="font-mono uppercase tracking-wider text-fg-dim">{e.category}</span>
        {e.newSinceMeeting && <span className="rounded-sm border border-amber/40 px-1 font-mono text-[10px] uppercase text-amber">New · post-meeting</span>}
        <span className="ml-auto font-mono text-fg-dim">{e.date.slice(0, 10)}</span>
      </div>
      <blockquote className="ms-report-evidence-text min-w-0 max-w-full border-l-2 border-amber/60 pl-3 text-sm leading-relaxed">“{readable}”</blockquote>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-fg-muted">
        <span>{e.normalizedSignal}</span>
        <span className="min-w-0 max-w-full break-words font-mono text-fg-dim">
          {subject && `${subject} · `}
          {e.sourceUrl ? <a className="underline decoration-dotted hover:text-amber" href={e.sourceUrl} target="_blank" rel="noreferrer">{e.sourceName}</a> : e.sourceName}
          {" · "}w{e.weight} · rel {e.sourceReliability} · rec {e.recencyWeight}
        </span>
      </div>
    </div>
  );
}

export function useMindprint(id: string) {
  const saved = useStore((s) => s.mindprints.find((m) => m.id === id));
  const mp = useMemo(() => saved ? factsOnlyMindprint(withRecoveredEvidence(withRecoveredProfessionalFacts(saved))) : undefined, [saved]);
  const model = useMemo(() => (mp ? buildModel(mp) : null), [mp]);
  return { mp, model };
}

const libraryModels = new WeakMap<Mindprint, ReturnType<typeof buildModel>>();
export function useAllModels() {
  const mps = useStore((s) => s.mindprints);
  return useMemo(() => mps.map((mp) => {
    let m = libraryModels.get(mp);
    if (!m) { m = buildModel(mp); libraryModels.set(mp,m); }
    return { mp, m };
  }), [mps]);
}

export function PersonLink({ mp }: { mp: Mindprint }) {
  return (
    <Link to="/mindprints/$id" params={{ id: mp.id }} className="font-medium hover:text-amber">{mp.subject.name}</Link>
  );
}

export function Initials({ name, className }: { name: string; className?: string }) {
  const i = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  return <span className={cn("inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-amber/40 bg-amber/5 font-mono text-xs text-amber", className)}>{i}</span>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-md border border-dashed border-line-strong p-10 text-center">
      <div className="ms-stencil-heading text-xl">{title}</div>
      {children && <div className="mt-2 text-sm text-fg-muted">{children}</div>}
    </div>
  );
}

export const btn = "ms-action px-3.5 py-2 transition-colors disabled:opacity-50 disabled:pointer-events-none";
export const btnPrimary = cn(btn, "ms-action-primary");
export const btnGhost = cn(btn, "hover:border-amber/60");
export const inputCls = "ms-field w-full px-3 py-2 text-sm placeholder:text-fg-dim focus:border-amber focus:outline-none";
