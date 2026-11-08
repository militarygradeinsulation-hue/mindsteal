"use client";

import { Link } from "@tanstack/react-router";
import { Activity, ArrowRight, BarChart3, Database, Layers, SearchCheck, ShieldCheck, Target } from "lucide-react";
import { EVIDENCE_CATEGORIES, type Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";

type Entry = { mp: Mindprint; m: Model };
const TOP_CATEGORIES = ["communication", "decision", "trust", "leadership", "priorities", "strategic thinking"] as const;

function percent(value: number, total: number) {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}
function Bar({ value, max, tone = "bg-amber" }: { value: number; max: number; tone?: string }) {
  return <div className="h-2 w-full overflow-hidden rounded-full bg-white/10" aria-label={`${value} out of ${max}`}>
    <div className={`h-full rounded-full ${tone}`} style={{ width: `${percent(value, max)}%` }} />
  </div>;
}
function Card({ title, subtitle, children, className = "" }: { title: string; subtitle: string; children: React.ReactNode; className?: string }) {
  return <section className={`min-w-0 rounded-xl border border-line bg-panel-2 p-4 sm:p-5 ${className}`}>
    <div className="mb-5"><h3 className="font-semibold text-foreground">{title}</h3><p className="mt-1 text-xs leading-relaxed text-fg-muted">{subtitle}</p></div>
    {children}
  </section>;
}
export function IntelligenceWorkspace({ models }: { models: Entry[] }) {
  // Each aggregate is derived from the currently loaded saved Mindprints.
  // Demo records are explicitly labelled and never passed off as live research.
  const real = models.filter(x => !x.mp.demo);
  const evidence = models.reduce((n, x) => n + x.m.evidenceCount, 0);
  const sourceDocuments = models.reduce((n, x) => n + x.mp.sources.length, 0);
  const sources = new Set(models.flatMap(x => x.m.sourceTypes));
  const categories = EVIDENCE_CATEGORIES.map(category => ({
    category,
    count: models.reduce((n, x) => n + x.mp.evidence.filter(e => e.category === category).length, 0),
    people: models.filter(x => x.mp.evidence.some(e => e.category === category)).length,
  })).sort((a, b) => b.count - a.count);
  const top = categories.slice(0, 8);
  const maxCategory = Math.max(1, ...top.map(x => x.count));
  const covered = categories.filter(x => x.count > 0).length;
  const goals = [...new Set(models.map(x => x.mp.goal))].map(goal => ({
    goal, count: models.filter(x => x.mp.goal === goal).length,
  })).sort((a, b) => b.count - a.count);
  const bands = [
    { label: "Strong · 75–100", count: models.filter(x => x.m.overall.score >= 75).length, tone: "bg-amber" },
    { label: "Moderate · 50–74", count: models.filter(x => x.m.overall.score >= 50 && x.m.overall.score < 75).length, tone: "bg-yellow-600" },
    { label: "Emerging · 0–49", count: models.filter(x => x.m.overall.score < 50).length, tone: "bg-slate-500" },
  ];
  const priority = [...models].filter(x => !x.mp.demo).sort((a, b) => {
    const aGap = (100 - a.m.overall.score) + (a.m.evidenceCount === 0 ? 40 : 0);
    const bGap = (100 - b.m.overall.score) + (b.m.evidenceCount === 0 ? 40 : 0);
    return bGap - aGap;
  }).slice(0, 5);
  const bestEvidence = [...models].filter(x => x.m.evidenceCount > 0)
    .sort((a, b) => b.m.evidenceCount - a.m.evidenceCount).slice(0, 5);

  return <section className="mt-7 space-y-4" aria-label="Mindprint intelligence overview">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><div className="eyebrow mb-1 text-amber">Workspace intelligence</div><h2 className="font-display text-2xl">Evidence, coverage & next actions</h2></div>
      <div className="rounded-md border border-line px-3 py-2 text-xs text-fg-muted">{real.length} researched · {models.length - real.length} demo · {sourceDocuments} source documents</div>
    </div>

    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[
        { icon: <Database size={16}/>, label: "Source types", value: sources.size, note: `${sourceDocuments} saved documents` },
        { icon: <Activity size={16}/>, label: "Evidence records", value: evidence, note: `${models.length ? (evidence / models.length).toFixed(1) : "0"} per Mindprint` },
        { icon: <Layers size={16}/>, label: "Evidence categories", value: `${covered}/${EVIDENCE_CATEGORIES.length}`, note: "Observed categories in library" },
        { icon: <ShieldCheck size={16}/>, label: "Strong-confidence", value: bands[0].count, note: `${percent(bands[0].count, models.length)}% of saved profiles` },
      ].map(item => <div key={item.label} className="min-w-0 rounded-xl border border-line bg-panel-2 p-4">
        <div className="flex items-center gap-2 text-xs text-fg-muted"><span className="text-amber">{item.icon}</span>{item.label}</div>
        <div className="mt-3 font-display text-3xl font-semibold text-foreground">{item.value}</div><div className="mt-1 text-xs text-fg-muted">{item.note}</div>
      </div>)}
    </div>

    <div className="grid items-stretch gap-4 lg:grid-cols-12">
      <Card className="lg:col-span-7" title="What the research actually covers" subtitle="Evidence counts by category, from saved records. A missing category means unobserved, not a zero trait score.">
        <div className="space-y-3.5">{top.map(row => <div key={row.category} className="grid grid-cols-[minmax(100px,1fr)_minmax(90px,2fr)_44px] items-center gap-3 text-xs">
          <span className="truncate capitalize text-fg-muted" title={row.category}>{row.category}</span><Bar value={row.count} max={maxCategory}/>
          <span className="text-right font-mono text-foreground">{row.count}</span>
        </div>)}</div>
        <div className="mt-5 flex flex-wrap gap-2">{TOP_CATEGORIES.map(category => {
          const row = categories.find(x => x.category === category);
          return <span key={category} className={`rounded-md border px-2.5 py-1.5 text-xs capitalize ${row?.count ? "border-amber/30 text-foreground" : "border-line text-fg-dim"}`}>{category}: {row?.people ?? 0} profiles</span>;
        })}</div>
        {!evidence && <Link to="/scan" className="mt-5 inline-flex items-center gap-2 text-sm text-amber">Run a scan to collect evidence <ArrowRight size={14}/></Link>}
      </Card>
      <Card className="lg:col-span-5" title="Confidence distribution" subtitle="Confidence reflects strength of supporting evidence, not guaranteed behavioral accuracy.">
        <div className="space-y-5">{bands.map(b => <div key={b.label}>
          <div className="mb-2 flex justify-between text-xs"><span>{b.label}</span><strong className="font-mono">{b.count} <span className="font-normal text-fg-muted">({percent(b.count, models.length)}%)</span></strong></div>
          <Bar value={b.count} max={Math.max(1, models.length)} tone={b.tone}/>
        </div>)}</div>
        <div className="mt-6 rounded-lg border border-line bg-black/20 p-3 text-sm">
          <div className="flex items-center gap-2 font-medium"><SearchCheck size={16} className="text-amber"/> Research completeness</div>
          <p className="mt-2 text-xs leading-relaxed text-fg-muted">{covered} of {EVIDENCE_CATEGORIES.length} possible evidence categories have observations across your saved profiles. Use profile evidence views to verify each conclusion.</p>
          <Link to="/evidence" className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-amber">Inspect evidence <ArrowRight size={13}/></Link>
        </div>
      </Card>
    </div>

    <div className="grid items-stretch gap-4 lg:grid-cols-12">
      <Card className="lg:col-span-4" title="Research objectives" subtitle="Distribution of the goals selected for saved Mindprints.">
        <div className="space-y-3">{goals.length ? goals.map(g => <div key={g.goal}>
          <div className="mb-1.5 flex justify-between gap-2 text-xs"><span className="truncate">{g.goal}</span><span className="font-mono">{g.count} · {percent(g.count, models.length)}%</span></div>
          <Bar value={g.count} max={Math.max(1, models.length)}/>
        </div>) : <p className="text-sm text-fg-muted">No objectives recorded yet.</p>}</div>
        <Link to="/scan" className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-amber">Start new research <ArrowRight size={13}/></Link>
      </Card>
      <Card className="lg:col-span-4" title="Research gaps to close" subtitle="Real profiles with the weakest current supporting evidence. Prioritized for verification.">
        <div className="space-y-2">{priority.length ? priority.map(({mp, m}) => <Link key={mp.id} to="/mindprints/$id" params={{id: mp.id}} className="flex items-center justify-between gap-3 rounded-lg border border-line p-3 hover:border-amber/40">
          <div className="min-w-0"><div className="truncate text-sm font-medium">{mp.subject.name}</div><div className="truncate text-xs text-fg-muted">{m.evidenceCount} signals · {mp.sources.length} sources</div></div>
          <div className="shrink-0 text-right"><div className="font-mono text-sm text-amber">{m.overall.score}/100</div><div className="text-[10px] text-fg-muted">confidence</div></div>
        </Link>) : <p className="text-sm leading-relaxed text-fg-muted">No live research profiles need review here. Demo profiles are excluded from the action queue.</p>}</div>
      </Card>
      <Card className="lg:col-span-4" title="Most substantiated profiles" subtitle="Profiles with the most recorded evidence, not the highest ability or value.">
        <div className="space-y-2">{bestEvidence.length ? bestEvidence.map(({mp, m}) => <Link key={mp.id} to="/mindprints/$id" params={{id: mp.id}} className="flex items-center justify-between gap-3 rounded-lg border border-line p-3 hover:border-amber/40">
          <div className="min-w-0"><div className="truncate text-sm font-medium">{mp.subject.name} {mp.demo && <span className="text-[10px] text-fg-muted">(demo)</span>}</div><div className="truncate text-xs text-fg-muted">{mp.subject.company || "No company recorded"}</div></div>
          <span className="shrink-0 font-mono text-sm text-amber">{m.evidenceCount} <span className="text-xs text-fg-muted">signals</span></span>
        </Link>) : <p className="text-sm text-fg-muted">Once a scan has source-backed evidence, its profile appears here.</p>}</div>
      </Card>
    </div>
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber/20 bg-amber/5 px-4 py-3 text-xs text-fg-muted">
      <Target size={17} className="shrink-0 text-amber"/><span className="flex-1">All metrics reflect saved records only. Demo profiles are counted and identified; inferred characteristics are not treated as verified facts.</span>
      <Link to="/mindprints" className="inline-flex items-center gap-1 font-semibold text-amber">Open library <ArrowRight size={13}/></Link>
    </div>
  </section>;
}
