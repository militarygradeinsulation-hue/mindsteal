import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Copy, Download, Printer, Search, X, ChartNoAxesCombined, AlignLeft, Network } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader, Initials, inputCls } from "@/components/mp/kit";
import { CollaborationDetail } from "@/components/mp/collaboration-detail";
import { WorkspaceNetwork } from "@/components/mp/workspace-network";
import { VisualIntelligence } from "@/components/mp/visual-intelligence";
import { useStore } from "@/lib/mindprint/store";
import { authorizedCompanyScans, collaborationBrief, pairMatrix, selectedScans, SCENARIOS, type Scenario } from "@/lib/mindprint/collaboration";

export const Route = createFileRoute("/_app/compare")({
  validateSearch: (s: Record<string, unknown>): { ids?: string; company?: string; panel?: "visuals" | "network" } => ({ ids: typeof s.ids === "string" ? s.ids : undefined, company: typeof s.company === "string" ? s.company : undefined, panel: s.panel === "visuals" || s.panel === "network" ? s.panel : undefined }),
  head: () => ({ meta: [
    { title: "Visual & Collaboration Intelligence — MINDPRINT by Aetheris" },
    { name: "description", content: "Visualize saved Mindprint evidence, communication patterns, explicitly recorded connections, and human-chosen decision paths." },
    { property: "og:title", content: "Visual Intelligence — MINDPRINT" },
    { property: "og:description", content: "Evidence-grounded charts and practical collaboration plans with explicit unknowns." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Compare,
});
function Compare() {
  const { ids, company, panel } = Route.useSearch();
  const navigate = Route.useNavigate();
  const mps = useStore(s => s.mindprints);
  const companies = useStore(s => s.companyWorkspaces);
  const relationships = useStore(s => s.relationships);
  const w = companies.find(c => c.id === company && !c.deletedAt);
  const available = useMemo(() => company !== undefined ? authorizedCompanyScans(w, mps) : mps.filter(p => !p.demo), [company, w, mps]);
  const items = selectedScans(ids, available);
  const selectionKey = items.map(p => p.id).join(',');
  const pairs = useMemo(() => pairMatrix(items), [selectionKey, mps]);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState('');
  const [filter, setFilter] = useState('all');
  const [scenario, setScenario] = useState<Scenario>('strategy');
  const [view, setView] = useState<'network' | 'visuals' | 'detail'>(company !== undefined || ids !== undefined || panel === 'visuals' ? 'visuals' : 'network');
  useEffect(() => { if (company !== undefined || panel === 'visuals' || ids !== undefined) setView('visuals'); else setView('network'); }, [company, panel, ids]);
  const visible = pairs.filter(p => filter === 'all' || (filter === 'shared' ? p.shared.length : filter === 'complementary' ? p.complementary.length : p.contrasts.length));
  const pair = visible.find(p => p.id === chosen) ?? visible[0];
  const matches = available.filter(p => !items.some(s => s.id === p.id) && `${p.subject.name} ${p.subject.role} ${p.subject.company}`.toLowerCase().includes(query.toLowerCase()));
  const change = (next: string[]) => void navigate({ search: (prev) => ({ ...prev, ids: next.join(',') }) });
  async function copy() { if (!pair) return; try { await navigator.clipboard.writeText(collaborationBrief(pair, scenario)); toast.success('Collaboration brief copied.'); } catch { toast.error('Copy unavailable; download the brief instead.'); } }
  function download() { if (!pair) return; const url = URL.createObjectURL(new Blob([collaborationBrief(pair, scenario)], { type: 'text/markdown' })); const a = document.createElement('a'); a.href = url; a.download = 'mindprint-collaboration.md'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  return <div className="min-w-0">
    <PageHeader eyebrow="MINDPRINT / People, patterns & decisions" title="Visual Intelligence" description="Explore one profile or compare up to four. See recorded evidence, communication patterns and connections without inventing compatibility scores." />
    {company !== undefined && <div className="mb-5 border-l-2 border-line pl-4 text-sm">{w ? `${w.name} / Authorized team scope` : 'Company unavailable or deleted. No profiles included.'}<p className="mt-2 text-xs text-fg-dim">Source excerpts are private in company comparison. Authorization to include a report does not grant permission to disclose its private source material.</p></div>}
    {view !== "network" && <section className="mb-6 space-y-4 border-y border-line py-5 no-print" aria-label="People selection">
      <div className="flex flex-wrap gap-3">{items.map(p => <div key={p.id} className="flex min-w-0 max-w-full items-center gap-2 border border-line bg-panel-2 p-2"><Initials name={p.subject.name} /><span className="min-w-0 break-words text-xs">{p.subject.name}</span><Button variant="ghost" size="icon-sm" aria-label={`Remove ${p.subject.name}`} title={`Remove ${p.subject.name}`} onClick={() => change(items.filter(x => x.id !== p.id).map(x => x.id))}><X /></Button></div>)}</div>
      <div className="grid gap-3 md:grid-cols-2"><label className="min-w-0 text-xs"><span className="mb-2 flex items-center gap-2"><Search className="h-3 w-3" />Search saved Mindprints · {items.length}/4 selected</span><input aria-label="Search comparison people" className={inputCls} placeholder="Name, role or company" value={query} onChange={e => setQuery(e.target.value)} /></label><label className="min-w-0 text-xs">Add person<select aria-label="Add comparison person" className={`${inputCls} mt-2`} value="" disabled={items.length >= 4} onChange={e => { if (e.target.value && items.length < 4) change([...items.map(p => p.id), e.target.value]); }}><option value="">{items.length >= 4 ? 'Four people selected' : `Choose from ${matches.length} matching profiles`}</option>{matches.map(p => <option key={p.id} value={p.id}>{p.subject.name} · {p.subject.role}</option>)}</select></label></div>
    </section>}
    <div className="mb-6 flex flex-wrap gap-2 no-print" aria-label="Comparison presentation">
      {company === undefined && <Button variant={view === "network" ? "default" : "outline"} aria-pressed={view === "network"} onClick={() => setView("network")}><Network className="size-4" />Intelligence network</Button>}
      <Button variant={view === 'visuals' ? 'default' : 'outline'} aria-pressed={view === 'visuals'} onClick={() => setView('visuals')}><ChartNoAxesCombined className="size-4" />Visual workspace</Button>
      <Button variant={view === 'detail' ? 'default' : 'outline'} aria-pressed={view === 'detail'} onClick={() => setView('detail')}><AlignLeft className="size-4" />Detailed comparison</Button>
    </div>
    {view === 'network' && company === undefined ? <WorkspaceNetwork onNavigate={href => {if (href.startsWith('/compare')) setView('visuals');}} /> : view !== 'detail' ? <VisualIntelligence key={`${company ?? 'personal'}:${selectionKey}`} people={items} relationships={relationships} workspace={w} companyScoped={company !== undefined} scenario={scenario} onScenario={setScenario} onInspectPair={id => { setChosen(id); setFilter('all'); setView('detail'); }} /> : items.length < 2 ? <p className="py-10 text-sm text-fg-muted">Select at least two saved Mindprints for a written comparison, or use the visual workspace for one person. Missing evidence will remain unknown.</p> : <>
      <section className="mb-8"><div className="flex flex-col justify-between gap-4 sm:flex-row"><div><h2 className="text-xl">Pairwise comparison map</h2><p className="mt-2 text-xs text-fg-dim">{pairs.length} unique comparisons · edges are comparison-only, never acquaintance</p></div><label className="min-w-0 text-xs no-print">View<select aria-label="Pair filter" value={filter} onChange={e => setFilter(e.target.value)} className={`${inputCls} mt-2`}><option value="all">All pairs</option><option value="shared">Shared themes</option><option value="complementary">Complementary working patterns</option><option value="contrast">Possible communication mismatches</option></select></label></div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{visible.map(p => <Button key={p.id} variant="ghost" aria-pressed={pair?.id === p.id} onClick={() => setChosen(p.id)} className={`h-auto min-h-36 min-w-0 flex-col items-stretch justify-start whitespace-normal border p-4 text-left normal-case tracking-normal ${pair?.id === p.id ? 'border-amber bg-amber/10' : 'border-line bg-panel-2'}`}><span className="flex items-center justify-between gap-2"><Initials name={p.a.mp.subject.name} /><span className="flex-1 border-t border-dashed border-line-strong" aria-hidden="true" /><Initials name={p.b.mp.subject.name} /></span><span className="mt-2 break-words text-sm">{p.a.mp.subject.name} × {p.b.mp.subject.name}</span><span className="text-xs font-normal text-fg-muted">{p.shared.length} evidenced common signals · {p.contrasts.length} sampled contrasts</span><span className="text-xs font-normal text-fg-dim">Coverage: {Object.values(p.a.groups).filter(g => g.length).length}/6 & {Object.values(p.b.groups).filter(g => g.length).length}/6 areas · unknowns retained</span></Button>)}</div>{!visible.length && <p className="mt-5 text-sm text-fg-dim">No evidenced pairs match this filter. Absence is unknown, not alignment.</p>}
      </section>
      {pair && <><div className="mb-6 flex flex-col justify-between gap-4 border-y border-line py-4 sm:flex-row no-print"><label className="min-w-0 text-xs">What are they working on?<select aria-label="Collaboration scenario" value={scenario} className={`${inputCls} mt-2`} onChange={e => { if (e.target.value in SCENARIOS) setScenario(e.target.value as Scenario); }}>{Object.entries(SCENARIOS).map(([id, s]) => <option key={id} value={id}>{s.label}</option>)}</select></label><div className="flex flex-wrap items-end gap-2"><Button size="sm" onClick={copy}><Copy />Copy brief</Button><Button size="sm" variant="ghost" onClick={download}><Download />Export</Button><Button size="sm" variant="ghost" onClick={() => window.print()}><Printer />Print</Button></div></div><p className="mb-6 text-xs text-fg-dim">Share only with permission. Copy/export omit source excerpts; printing reflects the visible private view. No AI or search calls are used.</p><CollaborationDetail pair={pair} scenario={scenario} privateEvidence={company !== undefined} /></>}
    </>}
  </div>;
}
