import { Component, lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Activity, Brain, Network, Pause, Play, RotateCcw, ShieldCheck, Search, BookOpen, Link2, Maximize2, Minimize2 } from "lucide-react";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { buildNeuralPathData, BRAIN_CATEGORIES } from "@/lib/mindprint/brain-network/from-thinking-graph";
import type { CategoryType } from "@/lib/mindprint/brain-network/types";
import { readableReportEvidence } from "@/lib/mindprint/report-evidence-display";
import { Panel, btnGhost } from "./kit";
import { EvidenceBrain, type VisualNode, type VisualEdge } from "./evidence-brain";

const BrainCanvas = lazy(() => import("./brain-network/BrainCanvas").then(module => ({ default: module.BrainCanvas })));

class BrainGraphicsBoundary extends Component<{children:ReactNode;onFailure:()=>void},{failed:boolean}> {
  override state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  override componentDidCatch(){this.props.onFailure();}
  override render(){return this.state.failed?<p role="status" className="p-4 text-sm text-zinc-400">Opening the evidence map…</p>:this.props.children;}
}

export function BrainConnectionPathPanel({ mp, model }: { mp: Mindprint; model: Model }) {
  const neural = useMemo(() => buildNeuralPathData(mp, model), [mp, model]);
  const rootId = "core:" + mp.id;
  const [selectedId, setSelectedId] = useState(rootId);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [category, setCategory] = useState<CategoryType>("All patterns");
  const [rotate, setRotate] = useState(false);
  const [heatmap, setHeatmap] = useState(false);
  const [renderer,setRenderer]=useState<"evidence"|"webgl">("webgl");
  const [includeContext, setIncludeContext] = useState(true);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [cameraTick, setCameraTick] = useState(0);
  const [threeReady, setThreeReady] = useState<boolean | null>(null);
  const [visualStyle, setVisualStyle] = useState<"bw-stencil" | "adobe-glow" | "light-stencil">("bw-stencil");
  useEffect(() => {
    if (!expanded) return;
    const onEscape = (e: KeyboardEvent) => { if (e.key === "Escape") setExpanded(false); };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [expanded]);

  // Restore the original anatomical WebGL brain by default. Keep the same
  // evidence graph available as a fallback on devices without WebGL2.
  useEffect(() => {
    let available = false;
    try {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("webgl2");
      available = !!ctx;
      ctx?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch { available = false; }
    setThreeReady(available);
    if(!available)setRenderer("evidence");
  }, []);

  useEffect(() => {
    setSelectedId(rootId);
    setCategory("All patterns");
    setQuery("");
  }, [rootId]);

  const selected = neural.profile.nodes.find(n => n.id === selectedId) ?? neural.profile.nodes[0];
  const detail = neural.evidence.details[selected.id] ?? neural.evidence.details[rootId];
  const links = (neural.linked[selected.id] ?? []).filter(link =>
    includeContext || link.kind === "same_excerpt");
  const selectedPath = links.find(link => link.edgeId === activePath);
  const categories = BRAIN_CATEGORIES.map(({ category: name }) => ({
    name, count: neural.profile.nodes.filter(n => n.category === name).length,
  })).filter(x => x.count > 0);
  const patterns = Math.max(0, neural.profile.nodes.length - 1);
  const displayProfile = useMemo(() => includeContext ? neural.profile : ({
    ...neural.profile,
    nodes: neural.profile.nodes.map(n => ({
      ...n,
      connections: n.connections.filter(id => n.connectionKinds?.[id] !== "same_source"),
    })),
  }), [neural, includeContext]);
  const visiblePatterns = neural.profile.nodes.filter(n =>
    n.id !== rootId && (category === "All patterns" || n.category === category) &&
    (!query.trim() || (n.label + " " + n.fullTitle + " " + n.description + " " + n.category)
      .toLowerCase().includes(query.toLowerCase().trim())));
  const visualNodes=useMemo<VisualNode[]>(()=>{
    const groupColors=["#36dcff","#4be3a0","#b9a2ff","#ffb300","#ff95b1","#91bfff","#b8dc7d"];
    return displayProfile.nodes.filter(n=>n.id===rootId||n.id===selectedId||category==="All patterns"||n.category===category).map(n=>({
      id:n.id,title:n.label,category:n.category,color:n.id===rootId?"#ffb300":groupColors[Math.max(0,BRAIN_CATEGORIES.findIndex(g=>g.category===n.category))%groupColors.length],
      weight:neural.evidence.details[n.id]?.evidenceCount??0,point:{x:n.x,y:n.y,z:n.z},core:n.id===rootId,
    }));
  },[displayProfile,neural,rootId,selectedId,category]);
  const visualEdges=useMemo<VisualEdge[]>(()=>{
    const map=new Map<string,VisualEdge>();
    for(const n of displayProfile.nodes)for(const id of n.connections){if(id===n.id)continue;const key=[n.id,id].sort().join("|");if(map.has(key))continue;const kind=n.connectionKinds?.[id];map.set(key,{a:n.id,b:id,kind:kind==="same_excerpt"?"Shared passage":kind==="same_source"?"Shared source":"Evidence grouping",dashed:kind!=="same_excerpt"});}
    return [...map.values()];
  },[displayProfile]);
  const sourceIndex = useMemo(() => {
    const unique = new Map<string, { url: string; source: string; appearances: number }>();
    for (const n of neural.profile.nodes) {
      for (const citation of neural.evidence.details[n.id]?.citations ?? []) {
        if (!citation.url?.startsWith("https://")) continue;
        const existing = unique.get(citation.url);
        if (existing) existing.appearances++;
        else unique.set(citation.url, { url: citation.url, source: citation.source, appearances: 1 });
      }
    }
    return [...unique.values()].sort((a, b) => b.appearances - a.appearances).slice(0, 40);
  }, [neural]);
  const openPattern = (id: string) => { setSelectedId(id); setActivePath(null); setCategory("All patterns"); };

  return (
    <Panel eyebrow="Mindprint / Expanded evidence network" title="Brain Intelligence & Connection Paths">
      {expanded && <button type="button" onClick={() => setExpanded(false)}
        className="fixed left-3 z-[200] inline-flex min-h-12 items-center gap-2 border-2 border-amber bg-zinc-950 px-4 py-3 font-mono text-sm font-semibold text-amber shadow-2xl hover:bg-zinc-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:left-5"
        style={{ top: "max(12px, env(safe-area-inset-top, 0px))" }}
        aria-label="Exit expanded Brain and return to normal Mindprint view">
        <Minimize2 className="h-5 w-5" aria-hidden="true" />
        Back to Mindprint
      </button>}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-fg-muted">
          {mp.subject.name} · {patterns} patterns · {neural.countedLinks + neural.contextualLinks} connections · {neural.sourceCount} sources
        </span>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-2 text-fg-muted">
            <input type="checkbox" checked={includeContext} onChange={e => setIncludeContext(e.target.checked)} />
            Show contextual paths
          </label>
          <select value={category} onChange={e => setCategory(e.target.value as CategoryType)}
            className="min-h-9 border border-line bg-panel-2 px-2 text-fg" aria-label="Filter Brain patterns">
            <option value="All patterns">All patterns</option>
            {categories.map(({name, count}) => <option key={name} value={name}>{name} ({count})</option>)}
          </select>
        </div>
      </div>
      <div className="grid min-w-0 gap-4">
        <section className={expanded
          ? "fixed inset-0 z-[100] flex h-[100dvh] w-screen flex-col overflow-hidden border border-white/20 bg-black pt-16 text-white sm:pt-14"
          : "min-w-0 overflow-hidden border border-white/20 bg-black text-white"}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 px-3 py-2 text-[11px] font-mono uppercase tracking-wider text-zinc-300">
            <span>3D Brain · Select a dot to explore its evidence</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setExpanded(value => !value)}
                className="inline-flex items-center gap-1 border border-amber/60 px-2 py-1 text-amber hover:border-amber"
                aria-expanded={expanded} aria-label={expanded ? "Exit full-screen Brain" : "Expand Brain to full screen"}>
                {expanded ? <Minimize2 className="size-3" /> : <Maximize2 className="size-3" />}
                {expanded ? "Exit expanded view" : "Expand Brain"}
              </button>
              <button type="button" onClick={() => setRotate(s => !s)} className="inline-flex items-center gap-1 border border-white/20 px-2 py-1 hover:border-white/60" aria-pressed={rotate}>
                {rotate ? <Pause className="size-3" /> : <Play className="size-3" />}{rotate ? "Pause" : "Rotate"}
              </button>
              <button type="button" onClick={() => setHeatmap(s => !s)} className="inline-flex items-center gap-1 border border-white/20 px-2 py-1 hover:border-white/60" aria-pressed={heatmap}><Activity className="size-3" />{heatmap ? "Heat on" : "Heat off"}</button>
              <button type="button" onClick={() => { setSelectedId(rootId); setCameraTick(s => s + 1); }} className="inline-flex items-center gap-1 border border-white/20 px-2 py-1 hover:border-white/60"><RotateCcw className="size-3" />Reset</button>
            </div>
          </div>
          {threeReady===false&&<p role="status" className="border-b border-white/15 px-3 py-2 text-xs text-zinc-300">The original anatomical brain requires WebGL2. The evidence map below contains the same records and connections.</p>}
          <div className={expanded ? "relative min-h-0 min-w-0 flex-1 md:mr-[min(38vw,480px)]" : "relative h-[min(74vh,840px)] min-h-[520px] min-w-0 sm:min-h-[620px]"} aria-label={"3D thinking connection paths for " + mp.subject.name}>
            {renderer==="evidence" ? <EvidenceBrain nodes={visualNodes} edges={visualEdges} selectedId={selected.id} onSelect={id=>{setSelectedId(id);setActivePath(null);setRotate(false)}} rotate={rotate} onStop={()=>setRotate(false)} reset={cameraTick} density={heatmap} style={visualStyle==="bw-stencil"?"white":visualStyle==="light-stencil"?"light":"cyan"}/> : threeReady === null ? <p className="p-5 text-sm text-zinc-400">Preparing the brain visualization…</p> :
              threeReady ? (
                <BrainGraphicsBoundary onFailure={()=>{setThreeReady(false);setRenderer("evidence");setRotate(false)}}><Suspense fallback={<p className="p-5 text-sm text-zinc-400">Loading interactive brain…</p>}>
                  <BrainCanvas profile={displayProfile} selectedNode={selected} onSelectNode={node => {setSelectedId(node?.id ?? rootId);setActivePath(null);setRotate(false)}}
                    activeCategory={category} autoRotate={rotate} heatmapMode={heatmap} onToggleHeatmap={() => setHeatmap(s => !s)}
                    visualStyle={visualStyle} resetCameraTrigger={cameraTick} fitViewport />
                </Suspense></BrainGraphicsBoundary>
              ) : <div className="h-full overflow-y-auto p-4 text-zinc-300">
                <p className="mb-3 text-sm">3D rendering is unavailable on this device. The source-backed pattern list remains interactive below.</p>
                {visiblePatterns.map(n =>
                  <button className="mb-2 block w-full border border-white/20 px-3 py-2 text-left text-sm hover:border-amber" key={n.id}
                    onClick={() => setSelectedId(n.id)} title={n.fullTitle}>{n.label}</button>)}
              </div>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 px-3 py-2 text-[11px] text-zinc-400">
            <span>Drag to rotate · scroll/pinch to zoom · tap a node</span>
            <select aria-label="Brain renderer" value={renderer} onChange={e=>{setRenderer(e.target.value as typeof renderer);setRotate(false)}} className="border border-white/20 bg-black p-1 text-zinc-200"><option value="webgl" disabled={threeReady===false}>Original anatomical brain</option><option value="evidence">Evidence map</option></select>
            <select value={visualStyle} onChange={e => setVisualStyle(e.target.value as typeof visualStyle)}
              aria-label="3D brain appearance" className="border border-white/20 bg-black p-1 text-zinc-200">
              <option value="bw-stencil">White stencil</option>
              <option value="adobe-glow">Glow</option>
              <option value="light-stencil">Light stencil</option>
            </select>
          </div>
        </section>

        <section className={expanded ? "fixed inset-x-0 bottom-0 z-[110] max-h-[42dvh] min-w-0 space-y-4 overflow-y-auto border-t border-white/20 bg-zinc-950 p-4 text-white shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[min(38vw,480px)] md:border-l md:border-t-0 md:pt-16" : "min-w-0 space-y-4 border border-line bg-panel p-4"} aria-live="polite" aria-label="Selected connection path evidence">
          <div className="font-mono text-[10px] uppercase tracking-wider text-amber">
            {detail.layer === "root" ? "Thinking core overview" : selected.category + " / evidence node"}
          </div>
          <h3 className="text-lg font-semibold">{detail.label}</h3>
          <p className="whitespace-pre-wrap break-words text-sm leading-6 text-fg-muted">{detail.interpretation}</p>
          {detail.layer !== "root" && <p className="text-xs text-fg-dim">
            {detail.evidenceCount} distinct cited excerpts · {detail.sourceCount} sources
            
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
            <h4 className="mb-2 font-mono text-[10px] uppercase text-amber">Related patterns ({links.length})</h4>
            <div className="flex flex-wrap gap-1.5">
              {links.map(link => <button key={link.edgeId} type="button" onClick={() => setActivePath(link.edgeId)} aria-pressed={activePath === link.edgeId}
                className={"rounded border px-2 py-1.5 text-xs " + (activePath === link.edgeId ? "border-amber text-amber" : "border-line text-fg-muted")}>
                {neural.profile.nodes.find(n => n.id === link.id)?.label || "Connected pattern"}
              </button>)}
            </div>
            {selectedPath && <div className="mt-3 border-l-2 border-amber/50 pl-3 text-xs leading-5">
              <strong>{selectedPath.kind === "same_excerpt" ? "Shared quoted passage" : "Related through the same document"}</strong>
              {selectedPath.shared.map((quote, i) => <p key={i}>“{readableReportEvidence(quote)}”</p>)}
              {selectedPath.kind === "same_source" && selectedPath.sourceUrls.map(url => <div key={url} className="mt-2">
                {[detail, neural.evidence.details[selectedPath.id]].flatMap(d => d?.citations.filter(c => c.url === url).slice(0, 1) ?? []).map((c, i) => <p key={c.key + i}>“{readableReportEvidence(c.excerpt)}”</p>)}
                <a href={url} target="_blank" rel="noreferrer noopener" className="text-amber underline break-all">Open source</a>
              </div>)}
              {selectedPath.kind === "same_excerpt" && selectedPath.sourceUrls.map(url => <a key={url} href={url} target="_blank" rel="noreferrer noopener" className="mt-1 block text-amber underline break-all">Open source</a>)}
              <button type="button" className="mt-2 text-amber underline" onClick={() => openPattern(selectedPath.id)}>Explore connected pattern</button>
            </div>}
          </div>}

          {detail.layer !== "root" && links.length === 0 && <p className="text-xs text-fg-dim">This is a standalone cited observation.</p>}

          {detail.layer === "root" && !!mp.dossier && <details open className="border-t border-line pt-3">
            <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-wider text-amber">Sourced professional context</summary>

            <div className="mt-2 max-h-48 space-y-2 overflow-auto pr-1">
              {(mp.dossier.career ?? []).slice(0, 7).map((item, i) => <div className="text-xs" key={"career:" + i}>
                <strong className="text-fg">{item.title} · {item.organization}</strong>
                <span className="block text-fg-muted">{item.years}</span>
                {item.sourceUrl?.startsWith("https://") && <a href={item.sourceUrl} target="_blank" rel="noreferrer noopener" className="break-all text-amber underline">Source</a>}
              </div>)}
              {(mp.dossier.education ?? []).slice(0, 4).map((item, i) => <div className="text-xs" key={"education:" + i}>
                <strong className="text-fg">{item.school}</strong>
                <span className="block text-fg-muted">{item.detail} {item.years}</span>
                {item.sourceUrl?.startsWith("https://") && <a href={item.sourceUrl} target="_blank" rel="noreferrer noopener" className="break-all text-amber underline">Source</a>}
              </div>)}
            </div>
          </details>}
          {!patterns && <div className="border border-amber/40 p-3 text-xs">
            Add professional writing, interviews or transcripts to populate this person’s Brain.
            <Link to="/scan" search={{ existing: mp.id }} className="mt-2 block text-amber underline">Add authorized professional sources</Link>
          </div>}
          <button type="button" className={btnGhost} onClick={() => { setSelectedId(rootId); setCategory("All patterns"); }}>Return to core</button>
        </section>
      </div>
      {categories.length > 0 && <section className="mt-4 border border-line bg-panel p-3" aria-label="Evidence clusters">
        <h3 className="mb-2 text-sm font-semibold">Explore by evidence domain</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">{categories.map(group => <button key={group.name} type="button" onClick={() => { setCategory(group.name); setQuery(""); }} aria-pressed={category === group.name} className={"min-w-0 border p-2 text-left text-xs " + (category === group.name ? "border-amber bg-amber/5" : "border-line")}>
          <strong className="block break-words">{group.name}</strong><span className="text-fg-dim">{group.count} cited patterns</span>
        </button>)}</div>
      </section>}
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="min-w-0 border border-line bg-panel p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Explore all {patterns} observed patterns</h3>
            <span className="text-xs text-fg-dim">{visiblePatterns.length} shown</span>
          </div>
          <label className="mb-3 flex items-center gap-2 border border-line bg-panel-2 px-3 py-2 text-xs">
            <Search className="size-4 shrink-0 text-amber" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a signal, skill, communication or decision pattern…"
              aria-label="Search observed patterns" className="w-full bg-transparent text-fg outline-none" />
          </label>
          <div className="max-h-80 space-y-2 overflow-auto pr-1">
            {visiblePatterns.map(n => <button key={n.id} type="button" onClick={() => openPattern(n.id)}
              className={"block w-full border px-3 py-2 text-left text-xs hover:border-amber/70 " + (selected.id === n.id ? "border-amber bg-amber/5" : "border-line")}>
              <span className="block font-mono text-[10px] uppercase text-amber">{n.category} · {n.citations} cited excerpts · {n.connections.length} paths</span>
              <strong className="mt-1 block text-fg" title={n.fullTitle}>{n.label}</strong>
            </button>)}
            {!visiblePatterns.length && <p className="text-xs text-fg-dim">No observed patterns match the current filter. Clear the search or add more verified sources.</p>}
          </div>
        </section>
        <section className="min-w-0 border border-line bg-panel p-4">
          <h3 className="text-sm font-semibold">Evidence source index</h3>
          <p className="mt-1 text-xs text-fg-muted">Original source documents behind the Brain nodes. These links are not new claims.</p>
          <div className="mt-3 max-h-80 space-y-2 overflow-auto pr-1">
            {sourceIndex.map(item => <a key={item.url} href={item.url} target="_blank" rel="noreferrer noopener"
              className="block border border-line px-3 py-2 text-xs hover:border-amber/60">
              <strong className="block break-words text-fg">{item.source}</strong>
              <span className="mt-1 block text-fg-dim">{item.appearances} cited observations</span>
              <span className="mt-1 block break-all text-amber underline">{item.url}</span>
            </a>)}
            {!sourceIndex.length && <p className="text-xs text-fg-dim">No public source URLs are attached to the current nodes. Review the evidence or add authorized material.</p>}
          </div>
          <Link to="/map" className="mt-3 inline-block text-xs text-amber underline">See relationships between people in the Relationship Map</Link>
        </section>
      </div>
      <p className="mt-3 text-xs leading-5 text-fg-dim">
        Derived from the existing Mindprint Thinking Graph. The 3D brain, heat and spatial positions are an illustrative map—not measured brain activity, clinical anatomy, or a claim to read anyone&apos;s mind.
        Solid paths connect the same passage; dashed paths connect separate passages from the same source.<Link to="/map" className="text-amber underline">Relationship Map</Link>.
      </p>
    </Panel>
  );
}
