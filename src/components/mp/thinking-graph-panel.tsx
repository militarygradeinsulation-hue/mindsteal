import { ThinkingBrain3D } from "./thinking-brain-3d";
import { useMemo, useRef, useState } from "react";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { type ThinkingLayer } from "@/lib/mindprint/thinking-graph";
import { buildNeuralPathData } from "@/lib/mindprint/brain-network/from-thinking-graph";
import { layout } from "@/lib/mindprint/graph";
import { GraphCanvas, type CanvasHandle } from "./graph-canvas";
import { Panel } from "./kit";
import { Minus, Plus, ScanSearch, Network } from "lucide-react";
import { readableReportEvidence } from "@/lib/mindprint/report-evidence-display";

const groups: { id: ThinkingLayer; name: string }[] = [
  { id: "professional", name: "Documented work" },
  { id: "thinking", name: "How they think" },
  { id: "communication", name: "Communication" },
  { id: "leadership", name: "Leadership" },
  { id: "proof", name: "Proof preferences" },
  { id: "risk", name: "Risk & change" },
  { id: "decisions", name: "Decisions" },
  { id: "trust", name: "Trust" },
  { id: "drivers", name: "Expressed drivers" },
  { id: "friction", name: "Workplace friction" },
  { id: "hypotheses", name: "Deeper hypotheses" },
  { id: "situations", name: "Work events" },
];

export function ThinkingGraphPanel({ mp, model, expanded = false }: { mp: Mindprint; model: Model; expanded?: boolean }) {
  const neural = useMemo(() => buildNeuralPathData(mp, model), [mp, model]);
  const [showContext, setShowContext] = useState(true);
  // The labeled map stays the default; the 3D brain is an optional second view.
  const [view, setView] = useState<"map" | "brain3d">("map");
  const result = useMemo(() => {
    const base = neural.evidence;
    const context = Object.entries(neural.linked).flatMap(([a, links]) => links.filter(l => l.kind === "same_source" && a.localeCompare(l.id) < 0).map(l => ({ id: l.edgeId, a, b: l.id, kind: "theme" as const })));
    return { ...base, graph: { ...base.graph, edges: showContext ? [...base.graph.edges, ...context] : base.graph.edges } };
  }, [neural, showContext]);
  const pos = useMemo(() => layout(result.graph, 300), [result.graph]);
  const canvas = useRef<CanvasHandle>(null);
  const root = "core:" + mp.id;
  const [selection, setSelection] = useState(root);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [layer, setLayer] = useState<ThinkingLayer | "all">("all");
  const visible = useMemo(() => new Set(result.graph.nodes
    .filter(n => n.id === root || layer === "all" || result.details[n.id]?.layer === layer)
    .map(n => n.id)), [result, layer, root]);
  const selected = visible.has(selection) ? selection : root;
  const detail = result.details[selected] || result.details[root];
  const crossLinks = result.graph.edges.filter(e => e.id.startsWith("shared:")).length;
  const contextLinks = result.graph.edges.filter(e => e.id.startsWith("document:")).length;
  const selectedLinks = (neural.linked[selected] ?? []).filter(l => showContext || l.kind === "same_excerpt");
  const selectedPath = selectedLinks.find(l => l.edgeId === activePath);
  const openNode = (id: string) => { setSelection(id); setActivePath(null); };
  const nodeWeights = Object.fromEntries(Object.entries(result.details).map(([id, d]) => [id, d.evidenceCount]));
  const edgeWeights = Object.fromEntries(Object.entries(neural.linked).flatMap(([, links]) => links.map(l => [l.edgeId, Math.max(1, l.shared.length, l.sourceUrls.length)])));

  return <Panel eyebrow="Thinking architecture / Evidence network" title="Thinking Core Graph">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="max-w-2xl text-sm leading-6 text-fg-muted">
        Select a pattern or connection to inspect its original evidence. Node size reflects cited passages; solid paths share a passage and dashed paths share a document.
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded border border-line px-3 py-2 text-xs hover:text-amber" onClick={() => canvas.current?.zoomBy(1.25)} aria-label="Zoom in"><Plus className="h-4 w-4" /></button>
        <button type="button" className="rounded border border-line px-3 py-2 text-xs hover:text-amber" onClick={() => canvas.current?.zoomBy(0.8)} aria-label="Zoom out"><Minus className="h-4 w-4" /></button>
        <button type="button" className="inline-flex items-center gap-2 rounded border border-line px-3 py-2 text-xs hover:text-amber" onClick={() => canvas.current?.fit()}><ScanSearch className="h-4 w-4" /> Fit graph</button>
      </div>
    </div>
    <div className="mb-3 flex flex-wrap items-center gap-3 text-xs">
      <div className="inline-flex rounded border border-line" role="group" aria-label="Thinking graph view">
        <button type="button" aria-pressed={view === "map"} onClick={() => setView("map")} className={"px-3 py-1.5 " + (view === "map" ? "text-amber" : "text-fg-muted")}>Labeled map</button>
        <button type="button" aria-pressed={view === "brain3d"} onClick={() => setView("brain3d")} className={"border-l border-line px-3 py-1.5 " + (view === "brain3d" ? "text-amber" : "text-fg-muted")}>3D brain</button>
      </div>
      {view === "map" && <label className="flex items-center gap-2"><input type="checkbox" checked={showContext} onChange={e => setShowContext(e.target.checked)} /> Show contextual paths</label>}
    </div>
    <div className="mb-4 flex flex-wrap gap-2" aria-label="Filter thinking domains">
      <button type="button" onClick={() => setLayer("all")} aria-pressed={layer === "all"} className={"rounded border px-3 py-1.5 text-xs " + (layer === "all" ? "border-amber text-amber" : "border-line text-fg-muted")}>All patterns</button>
      {groups.filter(x => Object.values(result.details).some(d => d.layer === x.id)).map(x => <button key={x.id} type="button" onClick={() => setLayer(x.id)} aria-pressed={layer === x.id} className={"rounded border px-3 py-1.5 text-xs " + (layer === x.id ? "border-amber text-amber" : "border-line text-fg-muted")}>{x.name}</button>)}
    </div>
    <div className="grid min-w-0 gap-4">
      <div className="ms-report-graph min-w-0">
        {view === "brain3d" ? <ThinkingBrain3D mp={mp} model={model} /> : <>
        <GraphCanvas graph={result.graph} pos={pos} visible={visible} lit={null} pathEdges={new Set()} selected={selected} onSelect={openNode} handle={canvas} showAllLabels nodeWeights={nodeWeights} edgeWeights={edgeWeights} onSelectEdge={id => { const edge = result.graph.edges.find(e => e.id === id); if (!edge) return; openNode(edge.a === root ? edge.b : edge.a); setActivePath(id); }} />
        </>}
        <div className="ms-report-graph-print-index" aria-label="Full thinking graph node labels">
          {result.graph.nodes.filter(n => n.id !== root).map(n => <div key={n.id}>
            <span className="min-w-0">{result.details[n.id]?.label ?? n.label}</span>
            <strong>{result.details[n.id]?.evidenceCount ?? 0} cited</strong>
          </div>)}
        </div>
        <p className="mt-2 font-mono text-[11px] text-fg-dim">{result.graph.nodes.length - 1} evidence-backed patterns · {crossLinks} shared-citation links · {contextLinks} same-document paths · Tap a node to inspect</p>
      </div>
      <section className="min-w-0 rounded border border-line bg-panel p-4" aria-live="polite">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-amber"><Network className="h-4 w-4" /> {detail.layer === "root" ? "Core overview" : detail.layer}</div>
        <h3 className="mt-2 text-lg font-semibold">{detail.label}</h3>
        <p className="mt-3 text-sm leading-6 text-fg-muted">{detail.interpretation}</p>
        {detail.layer !== "root" && <p className="mt-3 text-xs text-fg-dim">{detail.evidenceCount} distinct excerpts · {detail.sourceCount} sources</p>}
        {detail.citations.length > 0 && <div className="mt-4 space-y-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-amber">Why this node exists</div>
          {detail.citations.map((c, i) => <div key={c.key + i} className="break-words border-l-2 border-amber/50 pl-3 text-xs leading-5">
            <p className="ms-report-evidence-text text-fg-muted">“{readableReportEvidence(c.excerpt)}”</p>
            {c.url?.startsWith("https://") ? <a className="mt-1 inline-block break-all text-amber underline" target="_blank" rel="noreferrer" href={c.url}>{c.source}</a> : <p className="mt-1 text-fg-dim">{c.source}</p>}
          </div>)}
        </div>}
        {!!selectedLinks.length && <div className="mt-4 space-y-2"><h4 className="text-xs font-semibold text-amber">Related patterns ({selectedLinks.length})</h4><div className="flex flex-wrap gap-1.5">{selectedLinks.map(link => <button key={link.edgeId} type="button" aria-pressed={activePath === link.edgeId} onClick={() => setActivePath(link.edgeId)} className={"rounded border px-2 py-1.5 text-xs " + (activePath === link.edgeId ? "border-amber text-amber" : "border-line text-fg-muted")}>{result.graph.nodes.find(n => n.id === link.id)?.label ?? "Connected pattern"}</button>)}</div>
          {selectedPath && <div className="border-l-2 border-amber/50 pl-3 text-xs leading-5"><strong>{selectedPath.kind === "same_excerpt" ? "Shared quoted passage" : "Related through the same document"}</strong>
            {selectedPath.shared.map((quote, i) => <p key={i}>“{readableReportEvidence(quote)}”</p>)}
            {selectedPath.kind === "same_source" && selectedPath.sourceUrls.map(url => <div key={url} className="mt-2">{[detail, result.details[selectedPath.id]].flatMap(d => d?.citations.filter(c => c.url === url).slice(0, 1) ?? []).map(c => <p key={c.key}>“{readableReportEvidence(c.excerpt)}”</p>)}<a className="break-all text-amber underline" href={url} target="_blank" rel="noreferrer">Open source</a></div>)}
            {selectedPath.kind === "same_excerpt" && selectedPath.sourceUrls.map(url => <a key={url} className="mt-1 block break-all text-amber underline" href={url} target="_blank" rel="noreferrer">Open source</a>)}
            <button className="mt-2 text-amber underline" onClick={() => { setLayer("all"); openNode(selectedPath.id); }}>Explore connected pattern</button></div>}
        </div>}
        {detail.whatWouldChange && <p className="mt-3 text-xs text-fg-muted">What could change this interpretation: {detail.whatWouldChange}</p>}
        {false && selected === root && result.unknowns.length > 0 && <div className="mt-5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-amber">Questions that unlock deeper understanding</div>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-xs leading-5 text-fg-muted">{result.unknowns.map(x => <li key={x}>{x}</li>)}</ul>
        </div>}
        {detail.layer !== "root" && detail.layer !== "professional" && <p className="mt-4 text-xs text-fg-dim">These are working hypotheses based on observable evidence. Interview examples and observed decisions can confirm or challenge them.</p>}
      </section>
    </div>
    {expanded && <section className="ms-intel-graph-details mt-7 border-t border-line pt-5" aria-label="Every thinking graph node and cited rationale">
      <h3 className="mb-2 text-lg font-medium">Complete node-by-node reasoning and evidence</h3>
      <p className="mb-4 text-xs leading-5 text-fg-muted">All available node details and source citations are included. Links show common evidence, not proven causation.</p>
      <div className="space-y-4">{result.graph.nodes.filter(node => node.id !== root).map(node => {
        const entry = result.details[node.id];
        if (!entry) return null;
        return <article key={node.id} className="rounded border border-line p-3">
          <div className="text-[10px] font-mono uppercase text-amber">{entry.layer} · {entry.evidenceCount} cited passages · {entry.sourceCount} sources</div>
          <h4 className="mt-1 text-sm font-semibold">{entry.label}</h4>
          <p className="mt-2 text-sm leading-5 text-fg-muted">{entry.interpretation}</p>
          
          {entry.citations.map((citation, i) => <div key={citation.key + ":" + i} className="mt-2 border-l-2 border-amber/40 pl-2 text-xs leading-5">
            <p className="whitespace-pre-wrap break-words">“{readableReportEvidence(citation.excerpt)}”</p>
            {citation.url?.startsWith("https://") ? <a href={citation.url} target="_blank" rel="noreferrer" className="break-all text-amber underline">{citation.source}</a> : <span className="text-fg-dim">{citation.source}</span>}
          </div>)}
          {entry.whatWouldChange && <p className="mt-2 text-xs text-fg-muted">Could change this interpretation: {entry.whatWouldChange}</p>}
        </article>;
      })}</div>
    </section>}
    {model.friction.some(x => x.claim.evidence.length > 0) && <div className="mt-5 border-t border-line pt-4">
      <h3 className="font-medium">Situational friction to test</h3>
      <p className="mt-1 text-xs text-fg-muted">Conditional workplace examples based on communication samples. Not emotional triggers, diagnoses or predictions about personal life.</p>
      <div className="mt-3 grid gap-3 md:grid-cols-3">{model.friction.filter(x => x.claim.evidence.length > 0).slice(0, expanded ? undefined : 3).map(item => <article key={item.label} className="rounded border border-line p-3 text-xs">
        <div className="font-medium text-amber">{item.label}</div>
        <p className="mt-2 text-fg-muted">Scenario: {item.example}</p>
        <p className="mt-2 text-fg-muted">Possible friction: {item.why}</p>
        <p className="mt-2 text-fg">Better approach: {item.alternative}</p>
        <p className="mt-3 font-mono text-[10px] text-fg-dim">{item.claim.evidence.length} observed signal(s) · needs real-world validation</p>
      </article>)}</div>
    </div>}
  </Panel>;
}
