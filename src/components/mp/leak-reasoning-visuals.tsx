import { useMemo } from "react";
import { ArrowRight, FileText, Link2, ShieldAlert, Network } from "lucide-react";
import type { LeakReasoningItem } from "@/lib/mindprint/leak-reasoning";

const PANEL = "min-w-0 border border-line bg-panel-2 p-4";
const LABEL = "font-mono text-[10px] uppercase tracking-wider text-fg-muted";
const short = (s: string, n = 110) => s.length > n ? s.slice(0, n - 1) + "…" : s;

export function leakChartPoints(items: LeakReasoningItem[]) {
  return items.map(i => ({
    id: i.id, name: i.issue, overlaps: i.evidence.length, gaps: i.blindSpots.length,
    quotes: i.reportEvidence.length, assessment: i.assessment,
    ...(i.estimatedLow !== undefined && Number.isFinite(i.estimatedLow) ? { estimatedLow: i.estimatedLow } : {}),
    ...(i.estimatedHigh !== undefined && Number.isFinite(i.estimatedHigh) ? { estimatedHigh: i.estimatedHigh } : {}),
  }));
}

export function LeakReasoningVisuals({ items, selectedId, onSelect }: {
  items: LeakReasoningItem[]; selectedId: string | null; onSelect: (id: string) => void;
}) {
  const selected = items.find(i => i.id === selectedId) ?? items[0] ?? null;
  const counts = useMemo(() => ({
    matched: items.filter(i => i.assessment === "documented_overlap").length,
    unconfirmed: items.filter(i => i.assessment === "unconfirmed").length,
    sources: items.reduce((sum, i) => sum + i.evidence.length, 0),
  }), [items]);
  if (!items.length) return <p className={PANEL + " text-sm text-fg-muted"} role="status">No findings match this filter. Select All issues to inspect the report.</p>;

  return <section className="space-y-3" aria-label="Connected person and company evidence">
    <div className="flex flex-wrap items-center gap-2">
      <Network className="h-5 w-5 text-amber" aria-hidden="true" />
      <h4 className="text-lg font-semibold">Person + Company · Evidence Connections</h4>
      <span className="text-xs text-fg-muted">Select a finding to trace its sources</span>
    </div>
    <div className="grid gap-3 md:grid-cols-3">
      <div className={PANEL}><p className={LABEL}>Company report issues</p><p className="mt-2 font-mono text-3xl tabular-nums">{items.length}</p><p className="mt-2 text-xs text-fg-muted">Findings in the current view</p></div>
      <div className={PANEL}><p className={LABEL}>Text overlap candidates</p><p className="mt-2 font-mono text-3xl tabular-nums text-amber">{counts.matched}</p><p className="mt-2 text-xs text-fg-muted">{counts.sources} linked person-source excerpts; similarity does not establish cause</p></div>
      <div className={PANEL}><p className={LABEL}>Unconfirmed connections</p><p className="mt-2 font-mono text-3xl tabular-nums">{counts.unconfirmed}</p><p className="mt-2 text-xs text-fg-muted">No attributable source overlap found</p></div>
    </div>
    <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
      <div className={PANEL}>
        <p className={LABEL}>Explore report findings</p>
        <div className="mt-3 max-h-[380px] space-y-2 overflow-y-auto">
          {items.map((item, index) => <button key={item.id} type="button" aria-pressed={selected?.id === item.id}
            onClick={() => onSelect(item.id)}
            className={"flex w-full items-start gap-3 border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber " + (selected?.id === item.id ? "border-amber bg-amber/10" : "border-line hover:border-amber/60")}>
            <span className="shrink-0 font-mono text-xs text-amber">{String(index + 1).padStart(2, "0")}</span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-medium leading-snug">{short(item.issue)}</span>
              <span className="mt-1 block text-xs text-fg-muted">{item.evidence.length} person sources · {item.blindSpots.length} verification steps</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-amber" aria-hidden="true" />
          </button>)}
        </div>
      </div>
      <div className={PANEL} aria-live="polite">
        <p className={LABEL}>Evidence pathway · selected finding</p>
        {selected && <div className="mt-3 space-y-3">
          <div className="border-l-2 border-amber bg-black/20 p-3">
            <div className="flex items-center gap-2 text-xs text-amber"><FileText className="h-4 w-4" /> COMPANY · GOLDEN REPORT</div>
            <p className="mt-2 text-sm font-semibold">{selected.issue}</p>
            <p className="mt-1 text-xs text-fg-muted">{selected.company} · {selected.reportName}</p>
            <p className="mt-2 text-sm text-fg-muted">{short(selected.documentedFinding || "No detailed finding supplied.", 230)}</p>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs text-fg-muted"><ArrowRight className="h-4 w-4 text-amber" /> {selected.evidence.length ? "Specific text overlap · causation unproven" : "No specific person-source connection established"}</div>
          <div className="border-l-2 border-amber/60 bg-black/20 p-3">
            <div className="flex items-center gap-2 text-xs text-amber"><Link2 className="h-4 w-4" /> PERSON · MINDPRINT EVIDENCE</div>
            {selected.evidence.length ? <div className="mt-2 space-y-2">{selected.evidence.slice(0, 3).map(e =>
              <div key={e.id} className="border-b border-line pb-2"><p className="text-sm font-medium">{e.source}</p><p className="mt-1 text-xs text-fg-muted">{short(e.excerpt, 170)}</p></div>)}
              {selected.evidence.length > 3 && <p className="text-xs text-fg-muted">+ {selected.evidence.length - 3} more sources in the detailed evidence panel below</p>}</div>
              : <p className="mt-2 text-sm text-fg-muted">No attributable person-specific evidence found for this issue.</p>}
          </div>
          <div className="flex items-center justify-center gap-2 text-xs text-fg-muted"><ArrowRight className="h-4 w-4 text-amber" /> Verification required</div>
          <div className="border-l-2 border-line bg-black/20 p-3">
            <div className="flex items-center gap-2 text-xs text-amber"><ShieldAlert className="h-4 w-4" /> {selected.investigationFocus.toUpperCase()} · OPEN QUESTIONS</div>
            {selected.blindSpots.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-fg-muted">{selected.blindSpots.slice(0, 3).map((v, i) => <li key={i}>{v}</li>)}</ul>
              : <p className="mt-2 text-sm text-fg-muted">No additional verification prompts supplied.</p>}
          </div>
        </div>}
      </div>
    </div>
    <p className="text-xs leading-relaxed text-fg-muted">This connects company findings with sourced professional evidence. Text similarity is a research lead, not proof of individual responsibility, business causation, or financial loss.</p>
  </section>;
}
