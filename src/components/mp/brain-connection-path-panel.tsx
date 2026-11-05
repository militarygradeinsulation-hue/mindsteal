import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Activity, Brain, Network, Pause, Play, RotateCcw, ShieldCheck } from "lucide-react";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { buildNeuralPathData, BRAIN_CATEGORIES } from "@/lib/mindprint/brain-network/from-thinking-graph";
import type { CategoryType } from "@/lib/mindprint/brain-network/types";
import { readableReportEvidence } from "@/lib/mindprint/report-evidence-display";
import { ThinkingGraphPanel } from "./thinking-graph-panel";
import { Panel, btnGhost } from "./kit";

const BrainCanvas = lazy(() => import("./brain-network/BrainCanvas").then(module => ({ default: module.BrainCanvas })));

export function BrainConnectionPathPanel({ mp, model }: { mp: Mindprint; model: Model }) {
  const neural = useMemo(() => buildNeuralPathData(mp, model), [mp, model]);
  const rootId = "core:" + mp.id;
  const [selectedId, setSelectedId] = useState(rootId);
  const [category, setCategory] = useState<CategoryType>("All patterns");
  const [rotate, setRotate] = useState(true);
  const [heatmap, setHeatmap] = useState(false);
  const [cameraTick, setCameraTick] = useState(0);
  const [threeReady, setThreeReady] = useState<boolean | null>(null);
  const [visualStyle, setVisualStyle] = useState<"bw-stencil" | "adobe-glow" | "light-stencil">("bw-stencil");

  // The scene is browser-only. A true 2D Thinking Graph remains available
  // for devices without WebGL2 or reduced graphics support.
  useEffect(() => {
    let available = false;
    try {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("webgl2");
      available = !!ctx;
      ctx?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch { available = false; }
    setThreeReady(available);
  }, []);

  useEffect(() => {
    setSelectedId(rootId);
    setCategory("All patterns");
  }, [rootId]);

  const selected = neural.profile.nodes.find(n => n.id === selectedId) ?? neural.profile.nodes[0];
  const detail = neural.evidence.details[selected.id] ?? neural.evidence.details[rootId];
  const links = neural.linked[selected.id] ?? [];
  const categories = BRAIN_CATEGORIES.filter(({ category: name }) => neural.profile.nodes.some(n => n.category === name));
  const patterns = Math.max(0, neural.profile.nodes.length - 1);

  return (
    <Panel eyebrow="Brain / Mindprint integration" title="3D Connection Paths">
      <p className="mb-4 max-w-3xl text-sm leading-6 text-fg-muted">
        Interactive neural-style view of <strong className="text-fg">{mp.subject.name}</strong>&apos;s observed professional patterns.
        Select a node to inspect the original evidence; paths between pattern nodes require a shared cited excerpt.
      </p>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1 border border-line px-3 py-1.5"><Brain className="size-3.5 text-amber" />{patterns} evidence-backed patterns</span>
        <span className="inline-flex items-center gap-1 border border-line px-3 py-1.5"><Network className="size-3.5 text-amber" />{neural.countedLinks} shared-evidence paths</span>
        <span className="inline-flex items-center gap-1 border border-line px-3 py-1.5"><ShieldCheck className="size-3.5 text-amber" />Citation-grounded</span>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2" aria-label="Connection path category filters">
        <button type="button" aria-pressed={category === "All patterns"} onClick={() => setCategory("All patterns")}
          className={"border px-3 py-1.5 text-xs " + (category === "All patterns" ? "border-amber text-amber" : "border-line text-fg-muted")}>All patterns</button>
        {categories.map(({ category: name }) => (
          <button type="button" key={name} aria-pressed={category === name} onClick={() => setCategory(name)}
            className={"border px-3 py-1.5 text-xs " + (category === name ? "border-amber text-amber" : "border-line text-fg-muted")}>{name}</button>
        ))}
      </div>
      <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,1fr)]">
        <section className="min-w-0 overflow-hidden border border-white/20 bg-black text-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 px-3 py-2 text-[11px] font-mono uppercase tracking-wider text-zinc-300">
            <span>3D anatomical stencil / evidence network</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setRotate(s => !s)} className="inline-flex items-center gap-1 border border-white/20 px-2 py-1 hover:border-white/60" aria-pressed={!rotate}>
                {rotate ? <Pause className="size-3" /> : <Play className="size-3" />}{rotate ? "Pause" : "Rotate"}
              </button>
              <button type="button" onClick={() => setHeatmap(s => !s)} className="inline-flex items-center gap-1 border border-white/20 px-2 py-1 hover:border-white/60" aria-pressed={heatmap}><Activity className="size-3" />{heatmap ? "Heat on" : "Heat off"}</button>
              <button type="button" onClick={() => { setSelectedId(rootId); setCameraTick(s => s + 1); }} className="inline-flex items-center gap-1 border border-white/20 px-2 py-1 hover:border-white/60"><RotateCcw className="size-3" />Reset</button>
            </div>
          </div>
          <div className="relative h-[450px] min-w-0 sm:h-[540px]" aria-label={"3D thinking connection paths for " + mp.subject.name}>
            {threeReady === null ? <p className="p-5 text-sm text-zinc-400">Preparing the brain visualization…</p> :
              threeReady ? (
                <Suspense fallback={<p className="p-5 text-sm text-zinc-400">Loading interactive brain…</p>}>
                  <BrainCanvas profile={neural.profile} selectedNode={selected} onSelectNode={node => setSelectedId(node?.id ?? rootId)}
                    activeCategory={category} autoRotate={rotate} heatmapMode={heatmap} onToggleHeatmap={() => setHeatmap(s => !s)}
                    visualStyle={visualStyle} resetCameraTrigger={cameraTick} />
                </Suspense>
              ) : <div className="h-full overflow-y-auto p-4 text-zinc-300">
                <p className="mb-3 text-sm">3D rendering is unavailable on this device. The source-backed pattern list remains interactive below.</p>
                {neural.profile.nodes.filter(n => n.id !== rootId).map(n =>
                  <button className="mb-2 block w-full border border-white/20 px-3 py-2 text-left text-sm hover:border-amber" key={n.id}
                    onClick={() => setSelectedId(n.id)}>{n.fullTitle}</button>)}
              </div>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 px-3 py-2 text-[11px] text-zinc-400">
            <span>Drag to rotate · scroll/pinch to zoom · tap a node</span>
            <select value={visualStyle} onChange={e => setVisualStyle(e.target.value as typeof visualStyle)}
              aria-label="3D brain appearance" className="border border-white/20 bg-black p-1 text-zinc-200">
              <option value="bw-stencil">White stencil</option>
              <option value="adobe-glow">Glow</option>
              <option value="light-stencil">Light stencil</option>
            </select>
          </div>
        </section>

        <section className="min-w-0 space-y-4 border border-line bg-panel p-4" aria-live="polite" aria-label="Selected connection path evidence">
          <div className="font-mono text-[10px] uppercase tracking-wider text-amber">
            {detail.layer === "root" ? "Thinking core overview" : selected.category + " / evidence node"}
          </div>
          <h3 className="text-lg font-semibold">{detail.label}</h3>
          <p className="whitespace-pre-wrap break-words text-sm leading-6 text-fg-muted">{detail.interpretation}</p>
          {detail.layer !== "root" && <p className="text-xs text-fg-dim">
            {detail.evidenceCount} distinct cited excerpts · {detail.sourceCount} sources
            {detail.confidence !== null ? " · Evidence confidence " + detail.confidence + "/100" : ""}
          </p>}
          {detail.citations.length > 0 && <div>
            <h4 className="mb-2 font-mono text-[10px] uppercase text-amber">Why this node exists</h4>
            <div className="max-h-64 space-y-3 overflow-auto pr-1">
              {detail.citations.map(c => <div key={c.key} className="border-l-2 border-amber/50 pl-3 text-xs leading-5">
                <p className="break-words text-fg-muted">“{readableReportEvidence(c.excerpt)}”</p>
                {c.url?.startsWith("https://") ? <a href={c.url} target="_blank" rel="noreferrer noopener" className="mt-1 block break-all text-amber underline">{c.source}</a> :
                  <p className="mt-1 text-fg-dim">{c.source}</p>}
              </div>)}
            </div>
          </div>}
          {links.length > 0 && <div>
            <h4 className="mb-2 font-mono text-[10px] uppercase text-amber">Follow shared-evidence paths ({links.length})</h4>
            <div className="space-y-2">
              {links.map(link => <button key={link.edgeId} type="button" onClick={() => setSelectedId(link.id)}
                className="block w-full border border-line px-3 py-2 text-left text-xs hover:border-amber/70">
                <strong className="block text-fg">{neural.evidence.details[link.id]?.label || "Connected pattern"}</strong>
                <span className="mt-1 block text-fg-muted">Shared cited passage: “{readableReportEvidence(link.shared[0] || "").slice(0, 150)}”</span>
              </button>)}
            </div>
          </div>}
          {detail.layer !== "root" && links.length === 0 && <p className="border border-line p-3 text-xs text-fg-dim">No exact shared-citation connection to another observed pattern yet.</p>}
          {detail.whatWouldChange && <p className="text-xs text-fg-muted">What would change this interpretation: {detail.whatWouldChange}</p>}
          {detail.layer === "root" && neural.evidence.unknowns.length > 0 && <div>
            <h4 className="mb-2 font-mono text-[10px] uppercase text-amber">Questions to validate</h4>
            <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-fg-muted">{neural.evidence.unknowns.map(question => <li key={question}>{question}</li>)}</ul>
          </div>}
          {!patterns && <div className="border border-amber/40 p-3 text-xs">
            No attributable evidence has been mapped yet. The brain is a placeholder, not a completed psychological model.
            <Link to="/scan" search={{ existing: mp.id }} className="mt-2 block text-amber underline">Add authorized professional sources</Link>
          </div>}
          <button type="button" className={btnGhost} onClick={() => { setSelectedId(rootId); setCategory("All patterns"); }}>Return to core</button>
        </section>
      </div>
      <p className="mt-3 text-xs leading-5 text-fg-dim">
        Derived from the existing Mindprint Thinking Graph. The 3D brain, heat and spatial positions are an illustrative map—not measured brain activity, clinical anatomy, or a claim to read anyone&apos;s mind.
        A line between patterns means the same cited text supports both; it does not prove one pattern causes the other.
        Actual relationships between different people remain in the <Link to="/map" className="text-amber underline">Relationship Map</Link>.
      </p>
      <details className="mt-3 border-t border-line pt-3 text-sm">
        <summary className="cursor-pointer text-amber">Open the complete 2D evidence connection graph</summary>
        <div className="mt-3"><ThinkingGraphPanel mp={mp} model={model} /></div>
      </details>
    </Panel>
  );
}
