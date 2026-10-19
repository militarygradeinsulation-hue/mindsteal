"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Activity, ArrowRight, Database, Grip, Layers, ShieldCheck } from "lucide-react";
import { GOALS, type Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import DraggableWidgetGrid, { type WidgetItem } from "@/components/ui/draggable-widget-grid";
import DitherDonutChart, { type Plan } from "@/components/ui/dither-donut-chart";
import { AnimatedBeam } from "@/components/ui/animated-beam-integration";
import { MINDPRINT_CHART_COLORS } from "@/lib/mindprint/design";

type Entry = { mp: Mindprint; m: Model };
const DEFAULT: WidgetItem[] = [
  { id: "goals", label: "Goal distribution", size: "lg" },
  { id: "flow", label: "Evidence lineage", size: "wide" },
  { id: "quality", label: "Confidence landscape", size: "wide" },
  { id: "coverage", label: "Source coverage", size: "sm" },
];
const STORAGE = "mindprint-intelligence-widgets-v1";

export function IntelligenceWorkspace({ models }: { models: Entry[] }) {
  const [widgets, setWidgets] = useState<WidgetItem[]>(DEFAULT);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(STORAGE) || "null");
      if (Array.isArray(saved)) {
        const byId = new Map(DEFAULT.map(w => [w.id, w]));
        const chosen = saved.filter((s): s is { id: string } => !!s && typeof s === "object" && typeof s.id === "string")
          .map(s => byId.get(s.id)).filter((s): s is WidgetItem => !!s);
        setWidgets([...chosen, ...DEFAULT.filter(w => !chosen.some(s => s.id === w.id))]);
      }
    } catch { /* Storage is optional in private browsing. */ }
    setLoaded(true);
  }, []);
  const change = (next: WidgetItem[]) => {
    setWidgets(next);
    try { localStorage.setItem(STORAGE, JSON.stringify(next.map(w => ({ id: w.id })))); } catch {}
  };
  const goals = useMemo<Plan[]>(() => GOALS.map((g, i) => ({
    name: g,
    color: MINDPRINT_CHART_COLORS[i % MINDPRINT_CHART_COLORS.length],
    base: models.filter(x => x.mp.goal === g).length
  })).filter(x => x.base > 0), [models]);
  const evidence = models.reduce((sum, x) => sum + x.m.evidenceCount, 0);
  const sources = new Set(models.flatMap(x => x.m.sourceTypes));
  const bands = [
    { label: "Strong (75+)", count: models.filter(x => x.m.overall.score >= 75).length, color: "var(--amber)" },
    { label: "Moderate (50–74)", count: models.filter(x => x.m.overall.score >= 50 && x.m.overall.score < 75).length, color: "var(--gold)" },
    { label: "Emerging (<50)", count: models.filter(x => x.m.overall.score < 50).length, color: "var(--fg-muted)" },
  ];
  const renderItem = (item: WidgetItem) => {
    switch (item.id) {
      case "goals":
        return <div className="ms-workspace-widget p-2 sm:p-3">
          {goals.length ? <DitherDonutChart data={goals} title="Mindprints by objective" description="Actual number of profiles for each saved goal" /> :
            <EmptyMetric title="Goal distribution" detail="Create a Mindprint to populate this view." />}
        </div>;
      case "flow":
        return <div className="ms-workspace-widget flex flex-col p-4">
          <MetricHeading icon={<Layers size={16}/>} title="Evidence lineage" />
          <div className="min-h-32 flex-1"><EvidenceFlow sources={sources.size} evidence={evidence} profiles={models.length}/></div>
          <p className="text-xs text-fg-muted">Recorded sources → extracted signals → evidence-backed models.</p>
        </div>;
      case "quality":
        return <div className="ms-workspace-widget p-4">
          <MetricHeading icon={<ShieldCheck size={16}/>} title="Confidence landscape" />
          <p className="mt-2 text-xs text-fg-muted">Strength of evidence, not personality accuracy.</p>
          <div className="mt-4 space-y-4">{bands.map(b => <div key={b.label}>
            <div className="flex items-center justify-between gap-3 text-xs"><span>{b.label}</span><strong className="font-mono">{b.count}</strong></div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-panel-3"><div className="h-full rounded-full" style={{width: `${models.length ? b.count / models.length * 100 : 0}%`, backgroundColor: b.color}} /></div>
          </div>)}</div>
        </div>;
      case "coverage":
        return <div className="ms-workspace-widget p-4">
          <MetricHeading icon={<Database size={16}/>} title="Coverage" />
          <div className="mt-4 font-display text-4xl text-amber">{sources.size}</div>
          <p className="mt-1 text-xs text-fg-muted">Distinct source types</p>
          <div className="my-4 h-px bg-line-strong"/>
          <div className="font-display text-3xl">{evidence}</div>
          <p className="mt-1 text-xs text-fg-muted">Extracted evidence signals</p>
        </div>;
      default: return null;
    }
  };
  return <section className="mt-7">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <div><div className="eyebrow mb-1 text-amber">Workspace evidence</div><h2 className="font-display text-2xl">The intelligence surface</h2></div>
      <div className="flex items-center gap-2 text-xs text-fg-muted"><Grip size={14} className="text-amber"/> Drag to rearrange · Alt + arrow keys</div>
    </div>
    <DraggableWidgetGrid key={loaded ? "loaded" : "initial"} items={widgets} onChange={change} renderItem={renderItem}
      maxColumns={4} cellSize={240} gap={12} radius={0} className="ms-intelligence-grid" />
  </section>;
}

function EmptyMetric({ title, detail }: { title: string; detail: string }) {
  return <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center"><Activity size={28} className="text-amber" /><strong>{title}</strong><p className="text-xs text-fg-muted">{detail}</p></div>;
}
function MetricHeading({ icon, title }: { icon: ReactNode; title: string }) {
  return <div className="ms-workspace-caption flex items-center gap-2"><span className="text-amber">{icon}</span>{title}</div>;
}
function EvidenceFlow({ sources, evidence, profiles }: { sources: number; evidence: number; profiles: number }) {
  const container = useRef<HTMLDivElement>(null);
  const a = useRef<HTMLDivElement>(null), b = useRef<HTMLDivElement>(null), c = useRef<HTMLDivElement>(null);
  return <div ref={container} className="relative flex h-full min-h-32 items-center justify-between gap-1">
    <div ref={a} className="relative z-10 w-[30%] rounded-md border border-line-strong bg-panel-2 p-2 text-center"><Database size={18} className="mx-auto text-amber"/><div className="mt-1 font-mono text-lg">{sources}</div><div className="text-[10px] text-fg-muted">Source types</div></div>
    <ArrowRight size={12} className="shrink-0 text-fg-dim"/>
    <div ref={b} className="relative z-10 w-[30%] rounded-md border border-line-strong bg-panel-2 p-2 text-center"><Activity size={18} className="mx-auto text-amber"/><div className="mt-1 font-mono text-lg">{evidence}</div><div className="text-[10px] text-fg-muted">Evidence</div></div>
    <ArrowRight size={12} className="shrink-0 text-amber/40"/>
    <div ref={c} className="relative z-10 w-[30%] rounded-md border border-line-strong bg-panel-2 p-2 text-center"><Layers size={18} className="mx-auto text-amber"/><div className="mt-1 font-mono text-lg">{profiles}</div><div className="text-[10px] text-fg-muted">Models</div></div>
    <AnimatedBeam containerRef={container} fromRef={a} toRef={b} gradientStartColor="#a65730" gradientStopColor="#e4a36f" pathColor="var(--accent-border)" pathOpacity={0.25} duration={2.8} />
    <AnimatedBeam containerRef={container} fromRef={b} toRef={c} gradientStartColor="#a65730" gradientStopColor="#e4a36f" pathColor="var(--accent-border)" pathOpacity={0.25} duration={2.8} delay={0.5}/>
  </div>;
}
