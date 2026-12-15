// Pan/zoom SVG canvas for the Relationship Intelligence Map.
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Graph, GraphNode, Pos } from "@/lib/mindprint/graph";

export interface CanvasHandle { zoomBy: (f: number) => void; fit: () => void; reset: () => void }
interface T { x: number; y: number; k: number }
const MIN = 0.05, MAX = 3;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export function GraphCanvas({ graph, pos, visible, lit, pathEdges, selected, onSelect, handle, nodeWeights, edgeWeights, onSelectEdge, showAllLabels = false }: {
  graph: Graph; pos: Map<string, Pos>; visible: Set<string>; lit: Set<string> | null; pathEdges: Set<string>;
  selected: string | null; onSelect: (id: string) => void; handle: Ref<CanvasHandle>;
  nodeWeights?: Record<string, number>; edgeWeights?: Record<string, number>; onSelectEdge?: (id: string) => void; showAllLabels?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 560 });
  const [t, setT] = useState<T>({ x: 400, y: 280, k: 1 });
  const tRef = useRef(t); tRef.current = t;
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const fit = useCallback(() => {
    const ps = [...visible].map((id) => pos.get(id)).filter(Boolean) as Pos[];
    if (!ps.length) { setT({ x: size.w / 2, y: size.h / 2, k: 1 }); return; }
    const x0 = Math.min(...ps.map((p) => p.x - p.r)), x1 = Math.max(...ps.map((p) => p.x + p.r));
    const y0 = Math.min(...ps.map((p) => p.y - 30)), y1 = Math.max(...ps.map((p) => p.y + 40));
    const k = clamp(Math.min((size.w - 100) / (x1 - x0 || 1), (size.h - 120) / (y1 - y0 || 1)), MIN, 1.4);
    setT({ k, x: size.w / 2 - ((x0 + x1) / 2) * k, y: size.h / 2 - ((y0 + y1) / 2) * k });
  }, [visible, pos, size]);

  // Fit on load, resize, and whenever the visible set changes.
  const visKey = [...visible].sort().join("|");
  useEffect(() => { fit(); }, [visKey, size.w, size.h]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoomAt = (next: number, px: number, py: number) => setT((o) => {
    const k = clamp(next, MIN, MAX), f = k / o.k;
    return { k, x: px - (px - o.x) * f, y: py - (py - o.y) * f };
  });
  useImperativeHandle(handle, () => ({
    zoomBy: (f) => zoomAt(tRef.current.k * f, size.w / 2, size.h / 2),
    fit, reset: () => setT({ x: size.w / 2, y: size.h / 2, k: 1 }),
  }), [fit, size]);

  useEffect(() => {
    const el = box.current; if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      zoomAt(tRef.current.k * Math.exp(-dy * 0.0018), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const pts = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const pinch = useRef<{ d: number; k: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved.current = 0;
    if (pts.current.size === 2) { const [a, b] = [...pts.current.values()]; pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), k: tRef.current.k }; }
  };
  const onMove = (e: React.PointerEvent) => {
    const prev = pts.current.get(e.pointerId); if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY }; pts.current.set(e.pointerId, cur);
    if (pts.current.size === 2 && pinch.current) {
      const [a, b] = [...pts.current.values()]; const r = box.current!.getBoundingClientRect();
      zoomAt(pinch.current.k * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d), (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      moved.current += 10; return;
    }
    const dx = cur.x - prev.x, dy = cur.y - prev.y; moved.current += Math.abs(dx) + Math.abs(dy);
    if (moved.current > 4) { if (!box.current!.hasPointerCapture(e.pointerId)) box.current!.setPointerCapture(e.pointerId); setT((o) => ({ ...o, x: o.x + dx, y: o.y + dy })); }
  };
  const onUp = (e: React.PointerEvent) => { pts.current.delete(e.pointerId); if (pts.current.size < 2) pinch.current = null; };

  const focus = hover ?? selected;
  const edgeOn = (a: string, b: string) => visible.has(a) && visible.has(b);
  const hoverLit = focus ? new Set([focus, ...graph.edges.filter((e) => e.a === focus || e.b === focus).flatMap((e) => [e.a, e.b])]) : null;
  const isLit = (id: string) => (lit ? lit.has(id) : true) && (hoverLit ? hoverLit.has(id) : true);

  return (
    <div ref={box} className="mp-relationships relative min-h-[420px] w-full touch-none select-none overflow-hidden rounded-sm border border-line bg-bg" style={{ cursor: "grab", height: "min(70vh, 680px)" }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <svg width={size.w} height={size.h} role="group" aria-label="Relationship network. Use Tab to move between nodes and Enter to open details." className="block">
        <g transform={`translate(${t.x},${t.y}) scale(${t.k})`}>
          {graph.edges.map((e) => {
            if (!edgeOn(e.a, e.b)) return null;
            const a = pos.get(e.a)!, b = pos.get(e.b)!;
            const onPath = pathEdges.has(e.id);
            const on = onPath || (isLit(e.a) && isLit(e.b) && (!focus || e.a === focus || e.b === focus || !hoverLit));
            const st = e.kind === "explicit" ? { s: "var(--amber)", w: 2.6, d: undefined, o: 0.9 }
              : e.kind === "affiliation" ? { s: "var(--fg-dim)", w: 1.2, d: undefined, o: 0.5 }
              : { s: "var(--gold-2)", w: 1, d: "4 5", o: 0.4 };
            return <g key={e.id}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={onPath?"mp-path-ink":undefined} stroke={onPath ? "var(--amber)" : st.s} strokeWidth={(onPath ? 4 : st.w + Math.min(3, Math.log2(edgeWeights?.[e.id] ?? 1))) / Math.max(0.6, t.k)} strokeDasharray={st.d} strokeOpacity={on ? (onPath ? 1 : st.o) : 0.06} style={{ transition: "stroke-opacity 160ms" }} />
              {onSelectEdge && (e.id.startsWith("shared:") || e.id.startsWith("document:")) && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={10 / Math.max(0.6, t.k)} className="cursor-pointer" role="button" tabIndex={0} aria-label="Inspect evidence connection" onClick={() => { if (moved.current <= 4) onSelectEdge(e.id); }} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelectEdge(e.id); } }} />}
            </g>;
          })}
          {graph.nodes.map((n) => visible.has(n.id) && (
            <Node key={n.id} n={n} p={pos.get(n.id)!} k={t.k} dim={!isLit(n.id)} sel={selected === n.id} showLabel={showAllLabels || focus === n.id || (hoverLit?.has(n.id) ?? false) || (lit?.has(n.id) ?? false) || (n.kind === "theme" ? t.k > 0.85 : t.k > 0.5)}
              weight={nodeWeights?.[n.id]} onHover={setHover} onOpen={() => { if (moved.current <= 4) onSelect(n.id); }} />
          ))}
        </g>
      </svg>
    </div>
  );
}

function Node({ n, p, k, dim, sel, showLabel, onHover, onOpen, weight }: { n: GraphNode; p: Pos; k: number; dim: boolean; sel: boolean; showLabel: boolean; onHover: (id: string | null) => void; onOpen: () => void; weight?: number }) {
  const s = Math.min(2.1, 1 / k); // legible when zoomed out; layout reserves ~1.45x label room so this can't collide
  const max = n.kind === "theme" ? 14 : 20;
  return (
    <g transform={`translate(${p.x},${p.y})`} tabIndex={0} role="button" aria-label={`${n.kind}: ${n.label}${n.meetings ? `, ${n.meetings} upcoming meeting${n.meetings > 1 ? "s" : ""}` : ""}`}
      className="cursor-pointer outline-none [&:focus-visible_.ring]:opacity-100" opacity={dim ? 0.18 : 1} style={{ transition: "opacity 160ms" }}
      onMouseEnter={() => onHover(n.id)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(n.id)} onBlur={() => onHover(null)}
      onClick={onOpen} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}>
      <title>{n.label}</title>
      <g transform={`scale(${s})`}>
        <circle className="ring" r={22} fill="none" stroke="var(--amber)" strokeWidth={1.5} opacity={sel ? 1 : 0} />
        {n.kind === "company" && <rect x={-11} y={-11} width={22} height={22} fill="#102b3f" stroke="var(--chart-2)" strokeWidth={1.5} />}
        {n.kind === "person" && <circle r={11} fill="var(--bg)" stroke="var(--amber)" strokeWidth={n.meetings ? 3.5 : 1.5} />}
        {n.kind === "person" && n.meetings > 0 && <circle cx={10} cy={-10} r={4} fill="var(--amber)" />}
        {n.kind === "theme" && <circle r={weight ? Math.min(13, 5 + Math.log2(1 + weight) * 1.8) : 5} fill="var(--chart-4)" />}
        {showLabel && <>
          <text y={n.kind === "theme" ? -12 : 30} textAnchor="middle" fontSize={n.kind === "theme" ? 12 : 14} stroke="var(--bg)" strokeWidth={4} strokeLinejoin="round" className="font-mono" aria-hidden>{short(n.label, max)}</text>
          <text y={n.kind === "theme" ? -12 : 30} textAnchor="middle" fontSize={n.kind === "theme" ? 12 : 14} fill={n.kind === "theme" ? "var(--chart-4)" : "var(--fg)"} className="font-mono" aria-hidden>{short(n.label, max)}</text>
        </>}
      </g>
    </g>
  );
}
