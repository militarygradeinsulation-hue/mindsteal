import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ExternalLink, Search, X } from "lucide-react";
import type { ProofClaim, ProofGraph as Graph, ProofQuote, ProofSource } from "@/lib/mindprint/provenance";
import { cn } from "@/lib/utils";
import { Readout, ovButton } from "./instrument";

type Focus = { t: "claim" | "quote" | "source"; id: string } | null;
type Edge = { id: string; a: string; b: string; d: string };

const kindLabel = (c: ProofClaim) => c.kind === "hypothesis" ? "Hypothesis" : "Trait";

/**
 * Proof: every claim on the profile traced back to the verbatim quote that
 * supports it and the saved source that quote came from. Only claims with at
 * least one bound quote reach this component (see provenanceGraph).
 */
export function ProofGraph({ graph, name, onOpenLab }: { graph: Graph; name: string; onOpenLab?: () => void }) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<Focus>(null);
  const [pin, setPin] = useState<Focus>(null);
  const [kind, setKind] = useState<"all" | "hypothesis" | "trait">("all");
  const [minP, setMinP] = useState(0);
  const [query, setQuery] = useState("");

  const qById = useMemo(() => new Map(graph.quotes.map(q => [q.id, q])), [graph]);
  const sById = useMemo(() => new Map(graph.sources.map(s => [s.id, s])), [graph]);
  const claims = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return graph.claims.filter(c => (kind === "all" || c.kind === kind) && c.p >= minP &&
      (!needle || c.claim.toLowerCase().includes(needle) || c.category.toLowerCase().includes(needle) || c.quoteIds.some(id => qById.get(id)?.text.toLowerCase().includes(needle))));
  }, [graph, kind, minP, query, qById]);
  const quotes = useMemo(() => { const ids = new Set(claims.flatMap(c => c.quoteIds)); return graph.quotes.filter(q => ids.has(q.id)); }, [claims, graph]);
  const sources = useMemo(() => { const ids = new Set(quotes.map(q => q.sourceId)); return graph.sources.filter(s => ids.has(s.id)); }, [quotes, graph]);

  const focus = pin ?? hover;
  const lit = useMemo(() => {
    if (!focus) return null;
    const set = new Set<string>();
    const addClaim = (c: ProofClaim) => { set.add(c.id); c.quoteIds.forEach(q => { set.add(q); const s = qById.get(q)?.sourceId; if (s) set.add(s); }); };
    if (focus.t === "claim") { const c = claims.find(x => x.id === focus.id); if (c) addClaim(c); }
    if (focus.t === "quote") { const q = qById.get(focus.id); if (q) { set.add(q.id); set.add(q.sourceId); claims.filter(c => c.quoteIds.includes(q.id)).forEach(c => set.add(c.id)); } }
    if (focus.t === "source") { set.add(focus.id); quotes.filter(q => q.sourceId === focus.id).forEach(q => { set.add(q.id); claims.filter(c => c.quoteIds.includes(q.id)).forEach(c => set.add(c.id)); }); }
    return set;
  }, [focus, claims, quotes, qById]);
  const state = (id: string) => (lit ? (lit.has(id) ? "is-on" : "is-off") : "");

  // Edge geometry from measured node boxes.
  const wrap = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<string, HTMLElement>());
  const reg = useCallback((id: string) => (el: HTMLElement | null) => { if (el) nodes.current.set(id, el); else nodes.current.delete(id); }, []);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const measure = useCallback(() => {
    const w = wrap.current; if (!w) return;
    const r = w.getBoundingClientRect();
    const box = (id: string) => { const el = nodes.current.get(id); if (!el) return null; const b = el.getBoundingClientRect(); return { l: b.left - r.left, rr: b.right - r.left, y: b.top - r.top + b.height / 2 }; };
    const path = (a: string, b: string) => { const p = box(a), q = box(b); if (!p || !q) return null; const dx = Math.max(24, (q.l - p.rr) / 2); return `M${p.rr},${p.y} C${p.rr + dx},${p.y} ${q.l - dx},${q.y} ${q.l},${q.y}`; };
    const out: Edge[] = [];
    for (const q of quotes) { const d = path(q.sourceId, q.id); if (d) out.push({ id: q.sourceId + ">" + q.id, a: q.sourceId, b: q.id, d }); }
    for (const c of claims) for (const qid of c.quoteIds) { const d = path(qid, c.id); if (d) out.push({ id: qid + ">" + c.id, a: qid, b: c.id, d }); }
    setEdges(out); setSize({ w: r.width, h: r.height });
  }, [claims, quotes]);
  useLayoutEffect(() => { measure(); }, [measure]);
  useEffect(() => {
    const w = wrap.current; if (!w || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure()); ro.observe(w);
    return () => ro.disconnect();
  }, [measure]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setPin(null); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);

  const toggle = (f: NonNullable<Focus>) => setPin(p => (p && p.t === f.t && p.id === f.id ? null : f));
  const hoverProps = (f: NonNullable<Focus>) => ({ onMouseEnter: () => setHover(f), onMouseLeave: () => setHover(null), onFocus: () => setHover(f), onBlur: () => setHover(null), onClick: () => toggle(f) });
  const enter = (i: number) => reduce ? {} : { initial: { opacity: 0, x: -6 }, animate: { opacity: 1, x: 0 }, transition: { delay: Math.min(0.6, i * 0.035), duration: 0.35 } };
  const pinnedClaim = pin?.t === "claim" ? claims.find(c => c.id === pin.id) : undefined;
  const hyps = graph.claims.filter(c => c.kind === "hypothesis");
  const tested = hyps.filter(c => c.loop.tried + c.loop.confirmed + c.loop.refuted > 0).length;

  return <div className="ov-grid flex min-h-0 flex-1 flex-col">
    <div className="flex flex-wrap items-end gap-2 border-b border-[var(--ov-line)] px-4 py-3">
      <div className="mr-auto">
        <p className="ov-mono text-[10px] uppercase tracking-[.22em] text-[var(--ov-cyan)]">Proof · citation provenance</p>
        <h2 className="text-sm text-white">Every claim about {name}, traced to the exact words and the page they came from.</h2>
      </div>
      <Readout label="Claims" value={graph.claims.length} />
      <Readout label="Verbatim quotes" value={graph.quotes.length} />
      <Readout label="Sources" value={graph.sources.length} />
      <Readout label="Tested in loop" value={tested} unit={"/ " + hyps.length} tone="amber" hint="Hypotheses with a logged try or outcome" />
    </div>
    <div className="flex flex-wrap items-center gap-2 border-b border-[var(--ov-line)] px-4 py-2">
      <div role="radiogroup" aria-label="Claim type" className="flex border border-[var(--ov-line-strong)]">
        {(["all", "hypothesis", "trait"] as const).map(k => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
          className={cn("ov-mono min-h-8 px-2.5 text-[10px] uppercase tracking-wider", kind === k ? "bg-[var(--ov-cyan)] text-black" : "text-[var(--ov-dim)] hover:text-white")}>{k === "all" ? "All" : k + "s"}</button>)}
      </div>
      <label className="ov-mono flex items-center gap-2 text-[10px] uppercase tracking-wider text-[var(--ov-dim)]">
        Min confidence <input type="range" min={0} max={90} step={5} value={minP} onChange={e => setMinP(Number(e.target.value))} className="w-28 accent-[#36dcff]" aria-valuetext={minP + "%"} />
        <span className="w-8 tabular-nums text-[var(--ov-cyan)]">{minP}%</span>
      </label>
      <label className="flex min-h-8 flex-1 items-center gap-2 border border-[var(--ov-line)] px-2 sm:max-w-xs">
        <Search size={12} className="text-[var(--ov-dim)]" aria-hidden />
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Filter claims or quotes" aria-label="Filter claims or quotes" className="w-full bg-transparent text-sm text-white outline-none placeholder:text-[var(--ov-dim)]" />
      </label>
      {pin && <button type="button" className={ovButton} onClick={() => setPin(null)}><X size={12} /> Clear trace</button>}
    </div>

    <div className="grid min-h-0 flex-1 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-h-0 overflow-auto p-4">
        {!claims.length ? <p className="ov-mono p-6 text-center text-[11px] uppercase tracking-wider text-[var(--ov-dim)]">No claims match these filters.</p> : <>
          {/* Wide screens: three-column connection graph. */}
          <div ref={wrap} className="relative hidden grid-cols-[minmax(0,.75fr)_minmax(0,1.35fr)_minmax(0,1.2fr)] gap-x-14 md:grid">
            <svg className="pointer-events-none absolute inset-0" width={size.w} height={size.h} aria-hidden>
              {edges.map(e => <path key={e.id} d={e.d} pathLength={1} className={cn("ov-edge is-draw", lit && (lit.has(e.a) && lit.has(e.b) ? "is-on" : "is-off"))} />)}
              {lit && !reduce && edges.filter(e => lit.has(e.a) && lit.has(e.b)).map(e => <path key={"f" + e.id} d={e.d} className="ov-flow" />)}
            </svg>
            <Column title="Sources" count={sources.length}>
              {sources.map((s, i) => <motion.button key={s.id} type="button" ref={reg(s.id)} {...enter(i)} {...hoverProps({ t: "source", id: s.id })} aria-pressed={pin?.id === s.id}
                className={cn("ov-node relative w-full border border-[var(--ov-line)] bg-[var(--ov-panel)] px-2.5 py-2 text-left", state(s.id))}>
                <SourceLine s={s} />
              </motion.button>)}
            </Column>
            <Column title="Verbatim quotes" count={quotes.length}>
              {quotes.map((q, i) => <motion.button key={q.id} type="button" ref={reg(q.id)} {...enter(i)} {...hoverProps({ t: "quote", id: q.id })} aria-pressed={pin?.id === q.id}
                className={cn("ov-node relative w-full border border-[var(--ov-line)] bg-[var(--ov-panel)] px-2.5 py-2 text-left", state(q.id))}>
                <span className="line-clamp-3 text-[12px] leading-snug text-[var(--ov-text)]">“{q.text}”</span>
                <span className="ov-mono mt-1 block truncate text-[9px] uppercase tracking-wider text-[var(--ov-dim)]">{sById.get(q.sourceId)?.host}</span>
              </motion.button>)}
            </Column>
            <Column title="Claims" count={claims.length}>
              {claims.map((c, i) => <motion.button key={c.id} type="button" ref={reg(c.id)} {...enter(i)} {...hoverProps({ t: "claim", id: c.id })} aria-pressed={pin?.id === c.id}
                className={cn("ov-node relative w-full border border-[var(--ov-line)] bg-[var(--ov-panel)] px-2.5 py-2 text-left", state(c.id))}>
                <ClaimHead c={c} />
                <span className="line-clamp-3 text-[12px] leading-snug text-white">{c.claim}</span>
                <span className="ov-meter mt-1.5 block"><i style={{ width: c.p + "%" }} /></span>
              </motion.button>)}
            </Column>
          </div>
          {/* Narrow screens: each claim with its quotes and sources nested under it. */}
          <ol className="space-y-2 md:hidden">
            {claims.map(c => <li key={c.id}>
              <button type="button" onClick={() => toggle({ t: "claim", id: c.id })} aria-pressed={pin?.id === c.id}
                className={cn("ov-node w-full border border-[var(--ov-line)] bg-[var(--ov-panel)] p-2.5 text-left", pin?.id === c.id && "is-on")}>
                <ClaimHead c={c} /><span className="text-[13px] text-white">{c.claim}</span>
                <span className="ov-meter mt-1.5 block"><i style={{ width: c.p + "%" }} /></span>
              </button>
              <ul className="ml-3 border-l border-[var(--ov-line-strong)]">
                {c.quoteIds.map(id => { const q = qById.get(id)!, s = sById.get(q.sourceId); return <li key={id} className="relative py-1.5 pl-3 before:absolute before:left-0 before:top-4 before:h-px before:w-2 before:bg-[var(--ov-line-strong)]">
                  <p className="text-[12px] leading-snug text-[var(--ov-text)]">“{q.text}”</p>
                  {s && <a href={s.url} target="_blank" rel="noreferrer noopener" className="ov-mono flex items-center gap-1 text-[10px] uppercase tracking-wider text-[var(--ov-cyan)]"><span className="w-0 min-w-0 flex-1 truncate">{s.host}</span><ExternalLink size={10} /></a>}
                </li>; })}
              </ul>
            </li>)}
          </ol>
        </>}
      </div>

      <aside className={cn(pin ? "block" : "hidden xl:block", "min-h-0 overflow-auto border-t border-[var(--ov-line)] bg-[var(--ov-panel)]/70 p-4 xl:border-l xl:border-t-0")} aria-live="polite">
        {pinnedClaim ? <ClaimDetail c={pinnedClaim} qById={qById} sById={sById} onOpenLab={onOpenLab} />
          : pin?.t === "source" && sById.get(pin.id) ? <SourceDetail s={sById.get(pin.id)!} quotes={graph.quotes.filter(q => q.sourceId === pin.id)} claims={graph.claims.filter(c => c.quoteIds.some(id => qById.get(id)?.sourceId === pin.id))} />
          : pin?.t === "quote" && qById.get(pin.id) ? <QuoteDetail q={qById.get(pin.id)!} s={sById.get(qById.get(pin.id)!.sourceId)} claims={graph.claims.filter(c => c.quoteIds.includes(pin.id))} />
          : <div className="space-y-3 text-sm text-[var(--ov-dim)]">
            <p className="ov-mono text-[10px] uppercase tracking-[.2em] text-[var(--ov-cyan)]">Trace</p>
            <p>Hover a node to light its chain. Click to pin it and read the full citation here.</p>
            <p>A claim appears only when a quote supporting it is found word for word in a saved, identity-bound source. Anything else is left out.</p>
            {graph.contradicted > 0 && <p className="text-[var(--ov-amber)]">{graph.contradicted} hypotheses also carry contradicting evidence. Their scores already account for it.</p>}
          </div>}
      </aside>
    </div>
  </div>;
}

function Column({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-2">
    <p className="ov-mono sticky top-0 z-[1] flex items-center justify-between border-b border-[var(--ov-line)] bg-[var(--ov-bg)]/90 py-1 text-[9px] uppercase tracking-[.2em] text-[var(--ov-dim)]">{title}<span className="text-[var(--ov-cyan)]">{count}</span></p>
    {children}
  </div>;
}
function SourceLine({ s }: { s: ProofSource }) {
  return <>
    <span className="ov-mono block truncate text-[11px] text-[var(--ov-cyan)]">{s.host}</span>
    <span className="block truncate text-[11px] text-[var(--ov-dim)]">{s.name}</span>
    <span className="ov-mono mt-1 flex gap-2 text-[9px] uppercase tracking-wider text-[var(--ov-dim)]"><span>{s.quotes} quote{s.quotes === 1 ? "" : "s"}</span><span>{s.type.replace(/_/g, " ")}</span></span>
  </>;
}
function ClaimHead({ c }: { c: ProofClaim }) {
  const tried = c.loop.tried + c.loop.confirmed + c.loop.refuted;
  return <span className="ov-mono mb-1 flex items-center gap-2 text-[9px] uppercase tracking-wider">
    <span className={c.kind === "hypothesis" ? "text-[var(--ov-cyan)]" : "text-[var(--ov-amber)]"}>{c.code}</span>
    <span className="min-w-0 flex-1 truncate text-[var(--ov-dim)]">{c.category}</span>
    {tried > 0 && <span className="border border-[var(--ov-amber)]/60 px-1 text-[var(--ov-amber)]" title="Logged in the learning loop">loop {tried}</span>}
    <span className="tabular-nums text-white">{c.p}%</span>
  </span>;
}
function Cite({ q, s }: { q: ProofQuote; s?: ProofSource }) {
  return <figure className="border-l-2 border-[var(--ov-cyan)] pl-3">
    <blockquote className="text-[13px] leading-relaxed text-white">“{q.text}”</blockquote>
    {s && <figcaption className="ov-mono mt-1 flex items-center gap-1 text-[10px] uppercase tracking-wider">
      <a href={s.url} target="_blank" rel="noreferrer noopener" className="flex w-0 min-w-0 flex-1 items-center gap-1 text-[var(--ov-cyan)] hover:underline"><span className="truncate">{s.host} · {s.name}</span><ExternalLink size={10} className="shrink-0" /></a>
      {s.date && <span className="text-[var(--ov-dim)]">{s.date.slice(0, 10)}</span>}
    </figcaption>}
  </figure>;
}
function ClaimDetail({ c, qById, sById, onOpenLab }: { c: ProofClaim; qById: Map<string, ProofQuote>; sById: Map<string, ProofSource>; onOpenLab?: () => void }) {
  return <div className="space-y-4">
    <div>
      <ClaimHead c={c} />
      <p className="text-[15px] leading-snug text-white">{c.claim}</p>
      <div className="ov-meter mt-2"><i key={c.id} style={{ width: c.p + "%" }} /></div>
      <p className="ov-mono mt-1 text-[10px] uppercase tracking-wider text-[var(--ov-dim)]">{kindLabel(c)} · {c.p}% {c.kind === "hypothesis" ? "after learning loop" : "stated confidence"}{c.basis ? " · " + c.basis : ""}</p>
    </div>
    <div className="space-y-3">
      <p className="ov-mono text-[10px] uppercase tracking-[.2em] text-[var(--ov-cyan)]">Cited by {c.quoteIds.length} verbatim quote{c.quoteIds.length === 1 ? "" : "s"}</p>
      {c.quoteIds.map(id => <Cite key={id} q={qById.get(id)!} s={sById.get(qById.get(id)!.sourceId)} />)}
    </div>
    {c.prediction && <div><p className="ov-mono mb-1 text-[10px] uppercase tracking-[.2em] text-[var(--ov-amber)]">Testable prediction</p><p className="text-[13px] text-[var(--ov-text)]">{c.prediction}</p></div>}
    {c.kind === "hypothesis" && <div>
      <p className="ov-mono mb-1.5 text-[10px] uppercase tracking-[.2em] text-[var(--ov-dim)]">Learning loop</p>
      <div className="grid grid-cols-4 border border-[var(--ov-line)] text-center">
        {([["Tried", c.loop.tried, ""], ["Landed", c.loop.landed, "text-[var(--ov-good)]"], ["Missed", c.loop.missed, "text-[var(--ov-bad)]"], ["Yes / No", c.loop.confirmed + "/" + c.loop.refuted, "text-[var(--ov-amber)]"]] as const).map(([l, v, tone]) =>
          <div key={l} className="border-r border-[var(--ov-line)] py-1.5 last:border-r-0"><div className={cn("ov-mono text-sm tabular-nums text-white", tone)}>{v}</div><div className="ov-mono text-[8px] uppercase tracking-wider text-[var(--ov-dim)]">{l}</div></div>)}
      </div>
      {onOpenLab && <button type="button" className={cn(ovButton, "mt-2")} onClick={onOpenLab}>Log an outcome in Lab</button>}
    </div>}
  </div>;
}
function SourceDetail({ s, quotes, claims }: { s: ProofSource; quotes: ProofQuote[]; claims: ProofClaim[] }) {
  return <div className="space-y-3">
    <p className="ov-mono text-[10px] uppercase tracking-[.2em] text-[var(--ov-cyan)]">Source</p>
    <a href={s.url} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1 text-white hover:underline"><span className="w-0 min-w-0 flex-1 truncate">{s.name}</span><ExternalLink size={12} /></a>
    <p className="ov-mono text-[10px] uppercase tracking-wider text-[var(--ov-dim)]">{s.host} · {s.type.replace(/_/g, " ")}{s.date ? " · saved " + s.date.slice(0, 10) : ""}</p>
    <p className="text-sm text-[var(--ov-dim)]">{quotes.length} quote{quotes.length === 1 ? "" : "s"} from this page support {claims.length} claim{claims.length === 1 ? "" : "s"}.</p>
    <ul className="space-y-1.5">{claims.map(c => <li key={c.id} className="text-[12px] text-white"><span className="ov-mono mr-2 text-[10px] text-[var(--ov-cyan)]">{c.code}</span>{c.claim}</li>)}</ul>
  </div>;
}
function QuoteDetail({ q, s, claims }: { q: ProofQuote; s?: ProofSource; claims: ProofClaim[] }) {
  return <div className="space-y-3">
    <p className="ov-mono text-[10px] uppercase tracking-[.2em] text-[var(--ov-cyan)]">Verbatim quote</p>
    <Cite q={q} s={s} />
    <p className="ov-mono text-[10px] uppercase tracking-[.2em] text-[var(--ov-dim)]">Supports</p>
    <ul className="space-y-1.5">{claims.map(c => <li key={c.id} className="text-[12px] text-white"><span className="ov-mono mr-2 text-[10px] text-[var(--ov-cyan)]">{c.code}</span>{c.claim}</li>)}</ul>
  </div>;
}
