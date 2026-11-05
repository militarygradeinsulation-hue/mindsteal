import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Activity, Brain, Network, Pause, Play, RotateCcw, ShieldCheck, Search, BookOpen, Link2 } from "lucide-react";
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
  const [includeContext, setIncludeContext] = useState(true);
  const [query, setQuery] = useState("");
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
    setQuery("");
  }, [rootId]);

  const selected = neural.profile.nodes.find(n => n.id === selectedId) ?? neural.profile.nodes[0];
  const detail = neural.evidence.details[selected.id] ?? neural.evidence.details[rootId];
  const links = (neural.linked[selected.id] ?? []).filter(link =>
    includeContext || link.kind === "same_excerpt");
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
    (!query.trim() || (n.fullTitle + " " + n.description + " " + n.category)
      .toLowerCase().includes(query.toLowerCase().trim())));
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
  const openPattern = (id: string) => { setSelectedId(id); setCategory("All patterns"); };

  return (
    <Panel eyebrow="Mindprint / Expanded evidence network" title="Brain Intelligence & Connection Paths">
      <p className="mb-4 max-w-3xl text-sm leading-6 text-fg-muted">
        Explore <strong className="text-fg">{mp.subject.name}</strong>&apos;s communication, thinking, decisions, leadership,
        proof preferences, professional priorities, risk and workplace patterns. All pattern nodes require real citations.
        Solid paths share the same cited words; dashed paths reference separate passages in the exact same document.
      </p>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1 border border-line px-3 py-1.5"><Brain className="size-3.5 text-amber" />{patterns} evidence-backed patterns</span>
        <span className="inline-flex items-center gap-1 border border-line px-3 py-1.5"><Network className="size-3.5 text-amber" />{neural.countedLinks} exact quote paths</span>
        <span className="inline-flex items-center gap-1 border border-line px-3 py-1.5"><Link2 className="size-3.5 text-amber" />{neural.contextualLinks} same-document paths</span>
        <span className="inline-flex items-center gap-1 border border-line px-3 py-1.5"><BookOpen className="size-3.5 text-amber" />{neural.sourceCount} supporting sources</span>
        <span className="inline-flex items-center gap-1 border border-line px-3 py-1.5"><ShieldCheck className="size-3.5 text-amber" />Citation-grounded</span>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2" aria-label="Connection path category filters">
        <button type="button" aria-pressed={category === "All patterns"} onClick={() => setCategory("All patterns")}
          className={"border px-3 py-1.5 text-xs " + (category === "All patterns" ? "border-amber text-amber" : "border-line text-fg-muted")}>All patterns</button>
        {categories.map(({ name, count }) => (
          <button type="button" key={name} aria-pressed={category === name} onClick={() => setCategory(name)}
            className={"border px-3 py-1.5 text-xs " + (category === name ? "border-amber text-amber" : "border-line text-fg-muted")}>{name} ({count})</button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border border-line bg-panel-2 px-3 py-2 text-xs">
        <label className="inline-flex items-center gap-2 text-fg-muted">
          <input type="checkbox" checked={includeContext} onChange={e => setIncludeContext(e.target.checked)} />
          Show contextual same-document connections (dashed)
        </label>
        <span className="text-fg-dim">{categories.length} evidence domains · exact quoted links remain solid</span>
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
                  <BrainCanvas profile={displayProfile} selectedNode={selected} onSelectNode={node => setSelectedId(node?.id ?? rootId)}
                    activeCategory={category} autoRotate={rotate} heatmapMode={heatmap} onToggleHeatmap={() => setHeatmap(s => !s)}
                    visualStyle={visualStyle} resetCameraTrigger={cameraTick} />
                </Suspense>
              ) : <div className="h-full overflow-y-auto p-4 text-zinc-300">
                <p className="mb-3 text-sm">3D rendering is unavailable on this device. The source-backed pattern list remains interactive below.</p>
                {visiblePatterns.map(n =>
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
            <h4 className="mb-2 font-mono text-[10px] uppercase text-amber">Explore connected evidence ({links.length})</h4>
            <div className="space-y-2">
              {links.map(link => <div key={link.edgeId} className="border border-line px-3 py-2 text-left text-xs">
                <button type="button" onClick={() => openPattern(link.id)} className="block w-full text-left hover:text-amber">
                  <span className="mb-1 block font-mono text-[10px] uppercase text-amber">{link.kind === "same_excerpt" ? "Solid / same quoted passage" : "Dashed / same source document"}</span>
                  <strong className="block text-fg">{neural.evidence.details[link.id]?.label || "Connected pattern"}</strong>
                </button>
                {link.kind === "same_excerpt"
                  ? <span className="mt-1 block text-fg-muted">Both patterns cite: “{readableReportEvidence(link.shared[0] || "").slice(0, 180)}”</span>
                  : <div className="mt-1 space-y-2 text-fg-muted">
                    <p>Different cited passages appear in the same document. This is context, not proof that one pattern influences another.</p>
                    {link.sourceUrls.slice(0, 2).map(url => {
                      const first = detail.citations.find(c => c.url === url);
                      const second = neural.evidence.details[link.id]?.citations.find(c => c.url === url &&
                        c.excerpt.toLowerCase().replace(/\s+/g, " ").trim() !==
                        first?.excerpt.toLowerCase().replace(/\s+/g, " ").trim());
                      return <div key={url} className="space-y-1 border-l border-amber/40 pl-2">
                        {first && <p><strong className="text-fg">This pattern:</strong> “{readableReportEvidence(first.excerpt).slice(0, 180)}”</p>}
                        {second && <p><strong className="text-fg">Linked pattern:</strong> “{readableReportEvidence(second.excerpt).slice(0, 180)}”</p>}
                        <a href={url} target="_blank" rel="noreferrer noopener" className="block break-all text-amber underline">Open the shared source document</a>
                      </div>;
                    })}
                  </div>}
              </div>)}
            </div>
          </div>}
          {detail.layer !== "root" && links.length === 0 && <p className="border border-line p-3 text-xs text-fg-dim">No linked citation or shared document was established for this pattern. It still has its own inspectable evidence.</p>}
          {detail.whatWouldChange && <p className="text-xs text-fg-muted">What would change this interpretation: {detail.whatWouldChange}</p>}
          {detail.layer === "root" && !!mp.dossier && <details open className="border-t border-line pt-3">
            <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-wider text-amber">Sourced professional context</summary>
            <p className="mt-2 text-xs text-fg-dim">Recorded career and education facts are distinct from interpretations of thinking style.</p>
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
              <strong className="mt-1 block text-fg">{n.fullTitle}</strong>
              <span className="mt-1 block line-clamp-2 text-fg-muted">{n.description}</span>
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
        Solid connections show an exact shared quoted passage; dashed connections mean separate passages from one identical source URL. Neither establishes causation or a person's private mental state.
        Actual relationships between different people remain in the <Link to="/map" className="text-amber underline">Relationship Map</Link>.
      </p>
      <details className="mt-3 border-t border-line pt-3 text-sm">
        <summary className="cursor-pointer text-amber">Open the complete 2D evidence connection graph</summary>
        <div className="mt-3"><ThinkingGraphPanel mp={mp} model={model} /></div>
      </details>
    </Panel>
  );
}
