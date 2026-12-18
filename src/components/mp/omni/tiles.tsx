/**
 * One View instrument tiles. One design system for all nine: the same header, a
 * three-cell readout row with large numbers, one compact visual sized to the tile,
 * a cited-quote strip (verbatim text + source) and a one-line status bar.
 * Sizes come from the tile's own box (container queries + measured SVGs), so the
 * visuals fill the tile at every viewport instead of shrinking a full screen.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as RMouseEvent, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import { ExternalLink, Maximize2 } from "lucide-react";
import type { GevLive, GevLock, GevRehearsal } from "@/lib/mindprint/godseye-brain";
import type { ArcLive, LabLive, MirrorLive, PrintLive, TideLive } from "@/lib/mindprint/godseye-mind";
import type { MirrorRead, VoiceRead } from "@/lib/mindprint/omni-engines";
import type { ScreenCoverage } from "@/lib/mindprint/omni-coverage";
import type { CitedQuote } from "@/lib/mindprint/provenance";
import { displayText, type TileFacts, type TileStat, type TileTone } from "@/lib/mindprint/omni-tiles";
import { inferLabel, type InferCite, type InferDate, type InferHypothesis } from "@/lib/mindprint/omni-infer";
import { cn } from "@/lib/utils";
import { Meter } from "./screen-workbench";

export const C = { cyan: "#36dcff", amber: "#ffb300", green: "#4be3a0", red: "#ff6b5e", violet: "#b9a2ff", dim: "#7d8a99", faint: "#16303a" };
const TONE_COL: Record<TileTone, string> = { cyan: C.cyan, amber: C.amber, good: C.green, bad: C.red, dim: C.dim };
const GROUP_COL: Record<string, string> = { cortex: C.cyan, limbic: C.amber, memory: C.violet, autopilot: C.green, senses: "#6aa8ff" };
const TONE = [["Pride", C.amber], ["Drive", C.cyan], ["Warmth", C.green], ["Caution", C.violet], ["Frustration", C.red]] as const;
const TONE_ID = ["pride", "drive", "warm", "caution", "frus"];
const ARC_COL: Record<string, string> = { mem: C.violet, dec: C.amber, think: C.cyan, lead: C.green };
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
// Shared type tokens.
const LABEL = "ov-mono text-[10px] uppercase tracking-[.16em] text-[var(--ov-dim)]";
const BTN = "ov-mono min-h-8 border px-2.5 text-[10px] uppercase tracking-[.14em]";
const INPUT = "min-h-8 w-0 min-w-0 flex-1 border border-[var(--ov-line-strong)] bg-[var(--ov-bg)] px-2 text-[13px] text-white outline-none focus:border-[var(--ov-cyan)]";

/** Pixel size of an element, so SVG visuals draw at 1:1 and text stays readable. */
function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const set = () => setBox(b => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    set();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(set); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}

export type TileStatus = { text: string; tone?: "good" | "bad" };
type StatInfer = NonNullable<TileStat["inferred"]>;
const whyTitle = (x: StatInfer) => inferLabel(x.p) + " · " + x.basis + (x.cites[0] ? " · “" + displayText(x.cites[0].text).slice(0, 160) + "” (" + x.cites[0].host + ")" : "");
/** The one tile shell every instrument uses. `inferredP` marks a body drawn from inferred values only. */
export function Tile({ area, n, title, sub, facts, hot, litAt, status, gap, inferredP, citesInline, onExpand, children }: {
  area: string; n: string; title: string; sub: string; facts: TileFacts; hot: boolean; litAt?: number; status?: TileStatus;
  /** `citesInline`: the body already shows each item's verbatim quote, so the quote strip is left out to give the list room. */
  gap?: ReactNode; inferredP?: number; citesInline?: boolean; onExpand: () => void; children: ReactNode;
}) {
  const [why, setWhy] = useState<number | null>(null);
  const open = why !== null ? facts.stats[why]?.inferred : undefined;
  return <section aria-label={title + (gap ? ", evidence missing" : inferredP ? ", inferred" : "")} className={cn("ov-tile omni-" + area, "relative flex flex-col overflow-hidden bg-[var(--ov-bg)] motion-safe:transition-[box-shadow] motion-safe:duration-700",
    inferredP && !gap && "ov-tile-inferred",
    hot && "z-10 shadow-[inset_0_0_0_1px_#36dcff,0_0_28px_rgba(54,220,255,.3)]", gap && !hot && "shadow-[inset_0_0_0_1px_rgba(255,179,0,.28)]")}>
    {hot && <span key={litAt} className="ov-sweep" aria-hidden />}
    <header className="ov-tile-head ov-mono flex h-8 shrink-0 items-center gap-2 border-b border-[var(--ov-line)] px-3 text-[11px] uppercase tracking-[.16em]">
      <span className="text-[10px] text-[var(--ov-dim)]">{n}</span>
      <span className={cn("size-1.5", hot ? "ov-live-dot" : gap || inferredP ? "bg-[var(--ov-amber)]" : "bg-[var(--ov-cyan)]/40")} aria-hidden />
      <span className="font-semibold text-white">{title}</span>
      {gap ? <span className="ov-tile-sub truncate text-[10px] tracking-[.12em] text-[var(--ov-amber)]">Evidence missing</span>
        : inferredP ? <span className="ov-inf-tag truncate">{inferLabel(inferredP)}</span>
        : <span className="ov-tile-sub truncate text-[10px] tracking-[.12em] text-[var(--ov-dim)]">{sub}</span>}
      <button type="button" onClick={onExpand} aria-label={"Open " + title + " full screen"} className="-mr-1.5 ml-auto grid size-8 shrink-0 place-items-center text-[var(--ov-dim)] hover:text-white"><Maximize2 size={13} /></button>
    </header>
    <dl className="ov-tile-stats grid shrink-0 grid-cols-3 border-b border-[var(--ov-line)]">
      {facts.stats.map((s, i) => <div key={s.label} title={s.inferred ? whyTitle(s.inferred) : s.hint} className={cn("relative min-w-0 px-3 py-1.5", i > 0 && "border-l border-[var(--ov-line)]", s.inferred && "ov-inferred")}>
        <dt className="ov-mono truncate text-[9.5px] uppercase tracking-[.14em] text-[var(--ov-dim)]">{s.label}</dt>
        <dd className="ov-mono flex min-w-0 items-baseline gap-1.5 leading-none">
          {s.inferred ? <button type="button" onClick={() => setWhy(w => (w === i ? null : i))} aria-expanded={why === i} aria-label={s.label + " " + s.value + ", " + inferLabel(s.inferred.p) + ". Show basis and sources"}
            className="flex min-w-0 items-baseline gap-1.5 text-left">
            <span className="ov-tile-num shrink-0 whitespace-nowrap font-semibold tabular-nums" style={{ color: TONE_COL[s.tone] }}>{s.value}</span>
            <span className="ov-inf-tag ov-tile-wide min-w-0 truncate">{s.inferred.p}%</span></button>
            : <span className={cn("ov-tile-num truncate font-semibold tabular-nums", s.hint && "ov-ready")} style={{ color: TONE_COL[s.tone] }}>{s.value}</span>}
        </dd>
      </div>)}
    </dl>
    <div className="relative min-h-0 flex-1">{gap ?? children}
      {open && <InferWhy x={open} label={facts.stats[why!].label} onClose={() => setWhy(null)} />}</div>
    {!gap && !citesInline && facts.quote && <QuoteStrip q={facts.quote} inferred={!!inferredP || !!facts.quote.inferred} />}
    <footer aria-live="polite" className={cn("ov-tile-foot ov-mono h-6 shrink-0 truncate border-t border-[var(--ov-line)] px-3 text-[10.5px] leading-6",
      status?.tone === "good" ? "text-[var(--ov-good)]" : status?.tone === "bad" ? "text-[var(--ov-bad)]" : hot ? "text-[var(--ov-cyan)]" : "text-[var(--ov-dim)]")}>
      {status ? "▸ " + status.text : gap ? "▸ waiting for evidence" : inferredP ? "▸ inferred from saved quotes · never saved as confirmed" : "▸ ready · the chat drives this tile"}</footer>
  </section>;
}

/** Verbatim citations behind an inferred value: the text exactly as saved, with its source. */
export function InferCites({ cites, max = 3 }: { cites: InferCite[]; max?: number }) {
  return <ul className="space-y-1.5">{cites.slice(0, max).map((c, i) => <li key={i}>
    <blockquote className="border-l border-dashed border-[var(--ov-amber)]/70 pl-2 text-[12px] leading-snug text-[var(--ov-text)]">“{displayText(c.text)}”</blockquote>
    <p className="ov-mono mt-0.5 truncate pl-2 text-[9.5px] uppercase tracking-[.12em] text-[var(--ov-dim)]">Source · {c.url ? <a href={c.url} target="_blank" rel="noreferrer noopener" className="text-[var(--ov-cyan)] hover:underline">{c.host} · {displayText(c.name)}</a> : <>{c.host} · {displayText(c.name)}</>}</p>
  </li>)}</ul>;
}
/** Basis panel for one inferred readout: rule, probability and every cited quote. */
function InferWhy({ x, label, onClose }: { x: StatInfer; label: string; onClose: () => void }) {
  return <div role="dialog" aria-label={label + " inference basis"} className="ov-inferred absolute inset-0 z-20 flex flex-col gap-2 overflow-y-auto bg-[var(--ov-bg)]/[.97] px-3 py-2">
    <div className="flex items-center gap-2"><span className="ov-inf-tag">{inferLabel(x.p)}</span><span className={cn(LABEL, "truncate")}>{label}</span>
      <button type="button" onClick={onClose} className={cn(BTN, "ml-auto min-h-6 border-[var(--ov-line-strong)] px-1.5 text-[var(--ov-text)]")}>Close</button></div>
    <p className="text-[12px] leading-snug text-[var(--ov-text)]"><b className="ov-mono text-[10px] uppercase tracking-wider text-[var(--ov-amber)]">Basis · </b>{x.basis}</p>
    <InferCites cites={x.cites} />
    <p className={cn(LABEL, "text-[9px]")}>Inferred, not confirmed · never saved to the profile</p>
  </div>;
}

/** Scrollable list that says how many items sit below the fold, so nothing is cut off silently. */
function useMore(dep: unknown) {
  const ref = useRef<HTMLElement>(null);
  const [more, setMore] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const f = () => { const bottom = el.scrollTop + el.clientHeight; let n = 0;
      for (const c of Array.from(el.children) as HTMLElement[]) if (c.offsetTop + c.offsetHeight / 2 > bottom + 1) n++;
      setMore(m => (m === n ? m : n)); };
    f(); el.addEventListener("scroll", f, { passive: true });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(f); ro?.observe(el);
    return () => { el.removeEventListener("scroll", f); ro?.disconnect(); };
  }, [dep]);
  return [ref, more] as const;
}
export function MoreList({ children, ordered, dep, className, label }: { children: ReactNode; ordered?: boolean; dep: unknown; className?: string; label?: string }) {
  const [ref, more] = useMore(dep);
  const reduce = !!useReducedMotion();
  const Tag = ordered ? "ol" : "ul";
  return <div className="relative min-h-0 flex-1">
    <Tag ref={ref as never} aria-label={label} className={cn("ov-scroll relative h-full overflow-y-auto pr-1", className)}>{children}</Tag>
    {more > 0 && <button type="button" className="ov-more" onClick={() => ref.current?.scrollBy({ top: Math.max(40, (ref.current.clientHeight ?? 80) * 0.8), behavior: reduce ? "auto" : "smooth" })}>▾ {more} more</button>}
  </div>;
}

/** Verbatim quote with its source. Text is decoded for display only. */
export function QuoteStrip({ q, inferred }: { q: CitedQuote; inferred?: boolean }) {
  return <figure className="ov-tile-quote shrink-0 border-t border-[var(--ov-line)] px-3 py-1.5">
    <blockquote className={cn("line-clamp-2 border-l pl-2", inferred ? "border-dashed border-[var(--ov-amber)]/70" : "border-[var(--ov-cyan)]/60", "text-[12.5px] leading-snug text-[var(--ov-text)]")} >
      {q.code && <span className={cn("ov-mono mr-1.5 text-[10px]", inferred ? "text-[var(--ov-amber)]" : "text-[var(--ov-cyan)]")}>{q.code}</span>}“{displayText(q.text)}”</blockquote>
    <figcaption className="ov-mono mt-0.5 flex min-w-0 items-center gap-1 pl-2 text-[9.5px] uppercase tracking-[.12em] text-[var(--ov-dim)]">
      <span className="shrink-0">{inferred ? "Inferred from" : "Source"}</span>
      {q.url ? <a href={q.url} target="_blank" rel="noreferrer noopener" className="flex min-w-0 items-center gap-1 text-[var(--ov-cyan)] hover:underline"><span className="truncate">{q.host} · {displayText(q.name)}</span><ExternalLink size={9} className="shrink-0" /></a>
        : <span className="truncate">{q.host} · {displayText(q.name)}</span>}
    </figcaption>
  </figure>;
}

/** Missing-evidence body: the real coverage meters and the workbench action, at tile size. */
export function GapBody({ title, g, onWorkbench }: { title: string; g: ScreenCoverage; onWorkbench?: () => void }) {
  return <div className="absolute inset-0 flex flex-col gap-2.5 overflow-y-auto px-3 py-2.5">
    <p className="text-[13px] leading-snug text-[var(--ov-text)]">{g.missing}</p>
    <div className="grid gap-2">{g.reqs.map(r => <Meter key={r.label} label={r.label} have={r.have} need={r.need} size="lg" />)}</div>
    {onWorkbench && <button type="button" onClick={onWorkbench} className={cn(BTN, "mt-auto self-start border-[var(--ov-amber)]/60 text-[var(--ov-amber)] hover:bg-[var(--ov-amber)]/10")}>Open {title} workbench</button>}
  </div>;
}

/** Empty state for a tile whose payload is missing but coverage did not flag it. */
export function TileEmpty({ text, action, busy }: { text: string; action?: [string, () => void]; busy?: boolean }) {
  return <div className="absolute inset-0 grid place-items-center p-4 text-center">
    <div><p className="mx-auto max-w-[36ch] text-[13px] leading-snug text-[var(--ov-text)]">{text}</p>
      {action && <button type="button" disabled={busy} onClick={action[1]} className={cn(BTN, "mt-2 border-[var(--ov-amber)]/60 text-[var(--ov-amber)] disabled:opacity-50")}>{busy ? "Working…" : action[0]}</button>}</div>
  </div>;
}

function Bar({ v, col }: { v: number; col: string }) {
  return <span className="block h-1 w-full bg-[var(--ov-line)]"><span className="block h-full motion-safe:transition-[width] motion-safe:duration-700" style={{ width: Math.max(2, Math.min(100, v)) + "%", background: col }} /></span>;
}
const Body = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cn("absolute inset-0 flex flex-col gap-1.5 px-3 py-2", className)}>{children}</div>;

// ---------- 01 LOCK: kept / cut / broker split + every source's verdict ----------
export function LockTile({ lock }: { lock: GevLock }) {
  const total = Math.max(1, lock.kept + lock.cut + lock.blocked);
  const seg: [string, number, string][] = [["kept", lock.kept, C.green], ["namesake cut", lock.cut, C.amber], ["broker blocked", lock.blocked, C.red]];
  return <Body>
    <div className="flex h-2 w-full gap-px" role="img" aria-label={seg.map(s => s[1] + " " + s[0]).join(", ")}>
      {seg.map(([k, v, col]) => v > 0 && <span key={k} style={{ width: (v / total) * 100 + "%", background: col }} />)}</div>
    <div className={cn(LABEL, "flex flex-wrap gap-x-3")}>{seg.map(([k, v, col]) => <span key={k}><span style={{ color: col }}>■</span> {v} {k}</span>)}</div>
    <p className="ov-mono truncate text-[10.5px] text-[var(--ov-text)]">{lock.subjectLine || "No subject line saved"}</p>
    <MoreList dep={lock.sources.length} className="space-y-0.5" label="Source verdicts">
      {lock.sources.map((s, i) => <li key={i} className="flex items-center gap-2 text-[12px]">
        <span className="ov-mono w-16 shrink-0 text-[9.5px] font-semibold tracking-wider" style={{ color: s.color }}>{s.status}</span>
        <span className="w-0 min-w-0 flex-1 truncate text-white">{s.host}</span>
        <span className="ov-tile-wide w-0 min-w-0 flex-[1.3] truncate text-[11px] text-[var(--ov-dim)]">{displayText(s.why)}</span></li>)}
    </MoreList>
  </Body>;
}

// ---------- 02 BRAIN: records placed by thinking region (illustrative shell) ----------
const SHELL: [number, number, number][] = (() => {
  const out: [number, number, number][] = []; let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 1600; i++) {
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    let x = r * Math.cos(th), y = u, z = r * Math.sin(th);
    const fold = 1 + 0.05 * Math.sin(x * 14 + y * 9) * Math.sin(z * 11 - y * 7);
    x *= 1.05 * fold; y *= 0.72 * fold; z *= 0.86 * fold;
    if (y < -0.45 && Math.abs(z) > 0.55) continue;
    x += x > 0 ? 0.04 : -0.04;
    out.push([x, y, z]);
  }
  return out;
})();

export function BrainTile({ live, hits, onPick }: { live: GevLive; hits: string[]; onPick?: (id: string) => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const reduce = !!useReducedMotion();
  const [sel, setSel] = useState<string | null>(null);
  const nodes = live.nodes, byId = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);
  const span = useMemo(() => Math.max(0.5, ...nodes.flatMap(n => [Math.abs(n.p[0]), Math.abs(n.p[1]) * 1.3])), [nodes]);
  const hitsRef = useRef(new Set(hits)); hitsRef.current = new Set(hits);
  const selRef = useRef(sel); selRef.current = sel;
  const proj = useRef(new Map<string, [number, number]>());
  useEffect(() => { if (hits.length) setSel(hits[0]); }, [hits]);
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const g = c.getContext("2d"); if (!g) return;
    let raf = 0, last = 0; const t0 = performance.now();
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < (reduce ? 250 : 33)) return; last = t;
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
      if (!W || !H) return;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const T = reduce ? 0 : (t - t0) / 1000, yaw = Math.sin(T / 9) * 0.7, pitch = 0.18, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const R = Math.min(W / 2.3, H / 1.75), cx = W / 2, cyy = H / 2 + R * 0.05;
      const P = (x: number, y: number, z: number) => { const X = x * cy + z * sy, Z0 = -x * sy + z * cy, Y = y * cp - Z0 * sp, Z = y * sp + Z0 * cp; const k = 1 / (1 + Z * 0.18); return [cx + X * R * k, cyy - Y * R * k, Z] as const; };
      const grd = g.createRadialGradient(cx, cyy, 0, cx, cyy, R * 1.2); grd.addColorStop(0, "rgba(54,220,255,.10)"); grd.addColorStop(1, "rgba(54,220,255,0)");
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      for (const s of SHELL) { const [x, y, z] = P(s[0], s[1], s[2]); const a = 0.16 + 0.55 * (1 - (z + 1.1) / 2.2); g.fillStyle = `rgba(110,210,235,${a.toFixed(3)})`; g.fillRect(x, y, 1.5, 1.5); }
      const pos = new Map<string, readonly [number, number, number]>();
      for (const n of nodes) pos.set(n.id, P(n.p[0] / span * 0.95, n.p[1] / span * 0.95 * 1.25, n.p[2] / span * 0.95));
      const H1 = hitsRef.current, S = selRef.current;
      for (const [a, b, k] of live.links) { const A = pos.get(a), B = pos.get(b); if (!A || !B) continue; const on = H1.has(a) || H1.has(b) || S === a || S === b;
        g.strokeStyle = on ? "rgba(54,220,255,.85)" : k === "x" ? "rgba(255,179,0,.22)" : "rgba(54,220,255,.13)"; g.lineWidth = on ? 1.2 : 0.6;
        g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); }
      proj.current.clear();
      for (const n of nodes) { const q = pos.get(n.id)!, col = GROUP_COL[n.g] ?? C.cyan, on = H1.has(n.id) || S === n.id;
        proj.current.set(n.id, [q[0], q[1]]);
        const r = (n.id === "core" ? 5 : on ? 4.2 : n.hyp ? 3 : 2.2) / (1 + q[2] * 0.18);
        if (on) { const pr = r * (2.4 + Math.sin(T * 4) * 0.6), gg = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], pr * 2); gg.addColorStop(0, col + "aa"); gg.addColorStop(1, col + "00"); g.fillStyle = gg; g.beginPath(); g.arc(q[0], q[1], pr * 2, 0, 7); g.fill(); }
        g.fillStyle = col; g.globalAlpha = on ? 1 : 0.85; g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.fill(); g.globalAlpha = 1;
        if (on && n.tag) { g.font = "600 11px 'JetBrains Mono', monospace"; g.fillStyle = "#e8fbff"; const lab = n.code + " " + clip(n.tag, 22), w = g.measureText(lab).width; g.fillText(lab, q[0] + r + 4 + w > W - 4 ? q[0] - r - 4 - w : q[0] + r + 4, q[1] - r - 2); }
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [nodes, live.links, span, reduce]);
  const click = (e: RMouseEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let best: string | null = null, bd = 18 * 18;
    proj.current.forEach(([px, py], id) => { const d = (px - x) ** 2 + (py - y) ** 2; if (d < bd) { bd = d; best = id; } });
    if (best) { setSel(best); onPick?.(best); }
  };
  const s = sel ? byId.get(sel) : undefined;
  const counts = Object.entries(nodes.reduce<Record<string, number>>((a, n) => { a[n.g] = (a[n.g] ?? 0) + 1; return a; }, {}));
  return <div className="absolute inset-0 flex flex-col lg:flex-row">
    <div className="relative min-h-[180px] flex-1">
      <canvas ref={cv} onClick={click} className="absolute inset-0 h-full w-full cursor-crosshair" role="img" aria-label={nodes.length + " records placed in thinking regions"} />
      <div className={cn(LABEL, "pointer-events-none absolute left-3 top-2 flex flex-wrap gap-x-3")}>
        {counts.map(([g, n]) => <span key={g}><span style={{ color: GROUP_COL[g] }}>■</span> {g} {n}</span>)}</div>
      <p className={cn(LABEL, "pointer-events-none absolute bottom-1.5 left-3 text-[9px] opacity-70")}>Regions are illustrative, not measured activity</p>
    </div>
    <aside className="flex max-h-44 flex-col gap-1.5 overflow-y-auto border-t border-[var(--ov-line)] px-3 py-2 lg:max-h-none lg:w-[38%] lg:border-l lg:border-t-0">
      {s ? <>
        <span className="ov-mono text-[10px] uppercase tracking-[.14em]" style={{ color: GROUP_COL[s.g] }}>{s.code} · {s.region}</span>
        <b className="text-[14px] font-semibold leading-snug text-white">{clip(displayText(s.title), 120)}</b>
        {s.quote && <blockquote className="border-l border-[var(--ov-cyan)]/60 pl-2 text-[13px] leading-snug text-[var(--ov-text)]">“{clip(displayText(s.quote).replace(/^[“"]|[”"]$/g, ""), 240)}”</blockquote>}
        {s.read && <p className="text-[12px] leading-snug text-[var(--ov-dim)]">{clip(displayText(s.read), 200)}</p>}
        {s.source && (s.url ? <a href={s.url} target="_blank" rel="noreferrer noopener" className="ov-mono truncate text-[10px] uppercase tracking-wider text-[var(--ov-cyan)] hover:underline">Source · {s.source}</a>
          : <span className="ov-mono truncate text-[10px] uppercase tracking-wider text-[var(--ov-dim)]">Source · {s.source}</span>)}
      </> : <>
        <span className={LABEL}>Selected record</span>
        <p className="text-[14px] leading-snug text-white">{clip(displayText(live.headline || live.subject), 160)}</p>
        <p className="text-[12px] leading-snug text-[var(--ov-dim)]">Click a point, or ask in the chat. Records your words touch light up here with their quote and source.</p>
      </>}
    </aside>
  </div>;
}

// ---------- 03 LAB: cited hypotheses, probability bars, outcome logging ----------
export function LabTile({ lab, sel, onSel, onOutcome }: { lab: LabLive; sel: string | null; onSel: (k: string) => void; onOutcome?: (k: string, r: "confirmed" | "refuted") => void }) {
  const cur = lab.h.find(h => h.key === sel);
  return <Body>
    <MoreList dep={lab.h.length} className="space-y-1" label="Cited hypotheses">
      {lab.h.map(h => { const col = h.out === "yes" ? C.green : h.out === "no" ? C.red : C.amber;
        return <li key={h.key}><button type="button" onClick={() => onSel(h.key)} aria-pressed={sel === h.key}
          className={cn("w-full border px-2 py-1 text-left", sel === h.key ? "border-[var(--ov-cyan)] bg-[var(--ov-cyan)]/10" : "border-[var(--ov-line)] hover:border-[var(--ov-line-strong)]")}>
          <span className="flex items-baseline gap-2"><span className="ov-mono w-10 shrink-0 text-[10px] text-[var(--ov-dim)]">{h.code}</span>
            <span className="w-0 min-w-0 flex-1 truncate text-[12.5px] text-white">{displayText(h.short)}</span>
            <b className="ov-mono shrink-0 text-[13px] tabular-nums" style={{ color: col }}>{h.p}%</b></span>
          <span className="mt-1 block pl-12"><Bar v={h.p} col={col} /></span>
        </button></li>; })}
    </MoreList>
    {cur && onOutcome && <div className="flex shrink-0 items-center gap-1.5">
      <span className={cn(LABEL, "mr-auto truncate")}>{cur.code} · log what happened</span>
      <button type="button" onClick={() => onOutcome(cur.key, "confirmed")} className={cn(BTN, "border-[var(--ov-good)]/50 text-[var(--ov-good)]")}>It held</button>
      <button type="button" onClick={() => onOutcome(cur.key, "refuted")} className={cn(BTN, "border-[var(--ov-bad)]/50 text-[var(--ov-bad)]")}>It did not</button></div>}
  </Body>;
}

// ---------- 04 PRINT: seven trait sliders from cited language ----------
export function PrintTile({ print, sel, onSel }: { print: PrintLive; sel: number | null; onSel: (i: number) => void }) {
  const d = sel !== null ? print.dims[sel] : undefined;
  return <Body>
    <TraitRows dims={print.dims} sel={sel} onSel={onSel} />
    <p className="line-clamp-2 shrink-0 text-[12px] leading-snug text-[var(--ov-text)]">
      {d ? <><b className="text-white">{displayText(d.title)}.</b> {displayText(d.say || d.ht)}</> : <span className="text-[var(--ov-dim)]">Click a trait for what to say and what to avoid. Faded rows have no cited language yet.</span>}</p>
  </Body>;
}
export function TraitRows({ dims, sel, onSel, you }: { dims: PrintLive["dims"]; sel?: number | null; onSel?: (i: number) => void; you?: number[] }) {
  return <div className="ov-scroll flex min-h-0 flex-1 flex-col overflow-y-auto">
    {dims.map((x, i) => <button key={x.l} type="button" disabled={!onSel} onClick={() => onSel?.(i)} aria-pressed={sel === i} title={x.known ? displayText(x.cite) : undefined}
      className={cn("ov-mono grid min-h-[20px] flex-[1_0_20px] grid-cols-[minmax(0,5.5rem)_1fr_minmax(0,5.5rem)] items-center gap-2 text-left text-[10.5px] uppercase tracking-wider", sel === i ? "text-white" : "text-[var(--ov-dim)] enabled:hover:text-[var(--ov-text)]", !x.known && "opacity-40")}>
      <span className="truncate">{x.l}</span>
      <span className="relative h-3"><span className="absolute inset-x-0 top-1/2 h-px bg-[var(--ov-line-strong)]" /><span className="absolute left-1/2 top-0 h-full w-px bg-[var(--ov-line-strong)]" />
        {x.known && <span className="absolute top-0.5 size-2 -translate-x-1/2 motion-safe:transition-[left] motion-safe:duration-700" style={{ left: x.v + "%", background: sel === i ? C.cyan : C.amber, boxShadow: sel === i ? "0 0 8px #36dcff" : "none" }} />}
        {you && <span className="absolute top-0.5 size-2 -translate-x-1/2 border motion-safe:transition-[left] motion-safe:duration-700" style={{ left: you[i] + "%", borderColor: C.cyan }} />}</span>
      <span className="truncate text-right">{x.r}</span></button>)}
  </div>;
}

// ---------- 05 VOICE: interest gauge + history sparkline + line input ----------
export function VoiceTile({ hist, rules, onTry }: { hist: VoiceRead[]; rules: number; onTry: (t: string) => void }) {
  const [t, setT] = useState("");
  const cur = hist[hist.length - 1];
  const d = cur?.d ?? 0, ang = (d / 20) * 80, col = d > 0 ? C.green : d < 0 ? C.red : C.dim;
  return <Body>
    <div className="flex min-h-0 flex-1 items-center gap-3">
      <svg viewBox="0 0 100 60" className="h-full max-h-28 w-auto shrink-0" role="img" aria-label={"Interest change " + d}>
        <path d="M10 52 A40 40 0 0 1 90 52" fill="none" stroke={C.faint} strokeWidth="7" />
        <path d="M10 52 A40 40 0 0 1 50 12" fill="none" stroke="rgba(255,107,94,.4)" strokeWidth="1.5" /><path d="M50 12 A40 40 0 0 1 90 52" fill="none" stroke="rgba(75,227,160,.4)" strokeWidth="1.5" />
        <line x1="50" y1="52" x2="50" y2="18" stroke={col} strokeWidth="2" className="motion-safe:transition-transform motion-safe:duration-700" style={{ transform: `rotate(${ang}deg)`, transformOrigin: "50px 52px" }} />
        <circle cx="50" cy="52" r="3" fill={col} />
        <text x="50" y="43" textAnchor="middle" fontSize="12" fill={col} fontWeight="700" fontFamily="JetBrains Mono, monospace">{cur ? (d > 0 ? "+" : "") + d : "—"}</text>
      </svg>
      <div className="min-w-0 flex-1 overflow-hidden">
        {cur ? <><q className="line-clamp-2 text-[13px] text-white">{cur.text}</q><p className="mt-1 line-clamp-3 text-[12px] leading-snug" style={{ color: col }}>{displayText(cur.think)}</p>
          <p className="ov-mono mt-1 truncate text-[10px] uppercase tracking-wider text-[var(--ov-dim)]">{displayText(cur.cite)}</p></>
          : <p className="text-[12.5px] leading-snug text-[var(--ov-dim)]">{rules ? rules + " cited rules ready. Type a line below or quote one in the chat." : "No cited rules yet, so lines score from general patterns only."}</p>}
      </div>
    </div>
    <div className="flex shrink-0 items-center gap-1.5">
      {hist.length > 1 && <svg viewBox={`0 0 ${hist.length * 10} 24`} className="h-7 w-20 shrink-0" role="img" aria-label="Interest change of the last lines tested"><line x1="0" x2={hist.length * 10} y1="12" y2="12" stroke={C.faint} /><polyline fill="none" stroke={C.cyan} strokeWidth="1.2" points={hist.map((h, i) => `${i * 10 + 5},${12 - h.d * .5}`).join(" ")} /></svg>}
      <form className="flex flex-1 gap-1.5" onSubmit={e => { e.preventDefault(); if (t.trim()) { onTry(t.trim()); setT(""); } }}>
        <input value={t} onChange={e => setT(e.target.value)} aria-label="Line to test" placeholder="Test a line…" className={INPUT} />
        <button type="submit" className={cn(BTN, "border-[var(--ov-cyan)]/50 text-[var(--ov-cyan)]")}>Run</button></form>
    </div>
  </Body>;
}

// ---------- 06 ARC: dated records on four lanes ----------
export function ArcTile({ arc, year, onYear }: { arc: ArcLive; year: number | null; onYear: (y: number) => void }) {
  const [ref, { w: W, h: H }] = useBox<HTMLDivElement>();
  const lanes = ["mem", "dec", "think", "lead"], top = 6, bottom = 16;
  const x = (y: number) => 8 + ((y - arc.y0) / Math.max(1, arc.y1 - arc.y0)) * Math.max(1, W - 16);
  const laneY = (c: string) => top + ((Math.max(0, lanes.indexOf(c)) + 0.5) / lanes.length) * Math.max(1, H - top - bottom);
  const pick = year !== null ? arc.rec.filter(r => Math.floor(r.y) === year) : [];
  const near = pick[0] ?? (year !== null ? [...arc.rec].sort((a, b) => Math.abs(a.y - year) - Math.abs(b.y - year))[0] : arc.rec[arc.rec.length - 1]);
  const nT = W > 360 ? 6 : 4;
  const ticks = [...new Set(Array.from({ length: nT }, (_, i: number) => Math.round(arc.y0 + (i * (arc.y1 - arc.y0)) / (nT - 1))))];
  return <Body>
    <div className={cn(LABEL, "flex flex-wrap gap-x-3")}>{[["Career", "mem"], ["Decisions", "dec"], ["Work", "think"], ["Appearances", "lead"]].map(([n, c]) => <span key={c}><span style={{ color: ARC_COL[c] }}>■</span> {n}</span>)}</div>
    <div ref={ref} className="relative min-h-[60px] flex-1">
      {W > 0 && <svg width={W} height={H} className="absolute inset-0" role="img" aria-label={"Life arc " + arc.y0 + " to " + arc.y1 + ", " + arc.rec.length + " dated records"}>
        {arc.eras.map((e, i) => <rect key={i} x={x(e.a)} y={top} width={Math.max(1, x(e.b) - x(e.a))} height={H - top - bottom} fill={e.col} opacity=".07" />)}
        {lanes.map(c => <line key={c} x1="8" x2={W - 8} y1={laneY(c)} y2={laneY(c)} stroke={C.faint} />)}
        {arc.rec.map((r, i) => <circle key={i} cx={x(r.y)} cy={laneY(r.c)} r={near === r ? 5 : 3.2} fill={ARC_COL[r.c] ?? C.cyan} opacity={year === null || Math.floor(r.y) === year ? 1 : .3} className="cursor-pointer" onClick={() => onYear(Math.floor(r.y))}><title>{displayText(r.t)}</title></circle>)}
        {year !== null && <line x1={x(year + .5)} x2={x(year + .5)} y1={top} y2={H - bottom} stroke={C.cyan} />}
        {ticks.map(t => <text key={t} x={x(t)} y={H - 3} fontSize="10" fill={C.dim} textAnchor="middle" fontFamily="JetBrains Mono, monospace">{t}</text>)}
      </svg>}
    </div>
    {near && <p className="line-clamp-2 shrink-0 text-[12.5px] leading-snug"><span className="ov-mono text-[11px] text-[var(--ov-cyan)]">{Math.floor(near.y)} · {near.code}</span> <span className="text-white">{displayText(near.t)}</span>
      <span className="ov-mono ml-1 text-[10px] uppercase text-[var(--ov-dim)]">· {displayText(near.s)}</span></p>}
  </Body>;
}

// ---------- 07 TIDE: tone of dated quotes over time, or the mood map ----------
export function TideTile({ tide, theme, map, year, onTheme, onMap }: { tide: TideLive; theme: number | null; map: boolean; year: number | null; onTheme: (i: number) => void; onMap: () => void }) {
  const [ref, { w: W, h: H }] = useBox<HTMLDivElement>();
  // Without dated quotes only the mood map can be drawn.
  if (tide.undated) map = true;
  const th = theme !== null ? tide.th[theme] : undefined;
  const inTheme = (c: number) => !th || (th.w[TONE_ID[c]] ?? 0) !== 0;
  const xYear = (y: number) => 10 + ((y - tide.y0) / Math.max(1, tide.y1 - tide.y0)) * Math.max(1, W - 20);
  const X = (q: TideLive["q"][number]) => (map ? 10 + ((q.v + 100) / 200) * Math.max(1, W - 20) : xYear(q.y));
  const Y = (q: TideLive["q"][number]) => (map ? H - 14 - (q.a / 100) * Math.max(1, H - 24) : H / 2 - (q.v / 100) * Math.max(1, H / 2 - 12));
  const pts = [...tide.q].sort((a, b) => a.y - b.y);
  return <Body>
    <div className={cn(LABEL, "flex flex-wrap items-center gap-x-2.5")}>
      {TONE.map(([n, c]) => <span key={n}><span style={{ color: c }}>■</span> {n}</span>)}
      {tide.undated ? <span className="ml-auto text-[var(--ov-dim)]">Mood map · no dated quotes yet</span>
        : <button type="button" onClick={onMap} aria-pressed={map} className={cn(BTN, "ml-auto min-h-6 border-[var(--ov-line-strong)] px-1.5 text-[var(--ov-text)]")}>{map ? "Over time" : "Mood map"}</button>}</div>
    <div ref={ref} className="relative min-h-[60px] flex-1">
      {W > 0 && <svg width={W} height={H} className="absolute inset-0" role="img" aria-label={map ? "Mood map of " + pts.length + (tide.undated ? " quotes" : " dated quotes") : "Tone of " + pts.length + " dated quotes, " + tide.y0 + " to " + tide.y1}>
        {map ? <><line x1={W / 2} x2={W / 2} y1="4" y2={H - 12} stroke={C.faint} />
          <text x="10" y={H - 2} fontSize="9.5" fill={C.dim} fontFamily="JetBrains Mono, monospace">NEGATIVE</text><text x={W - 10} y={H - 2} fontSize="9.5" fill={C.dim} textAnchor="end" fontFamily="JetBrains Mono, monospace">POSITIVE</text></>
          : <><line x1="10" x2={W - 10} y1={H / 2} y2={H / 2} stroke={C.faint} /><polyline fill="none" stroke="rgba(54,220,255,.35)" points={pts.map(q => `${X(q)},${Y(q)}`).join(" ")} />
            {year !== null && year >= tide.y0 && year <= tide.y1 && <line x1={xYear(year + .5)} x2={xYear(year + .5)} y1="2" y2={H - 2} stroke={C.cyan} />}
            <text x="10" y={H - 2} fontSize="10" fill={C.dim} fontFamily="JetBrains Mono, monospace">{tide.y0}</text><text x={W - 10} y={H - 2} fontSize="10" fill={C.dim} textAnchor="end" fontFamily="JetBrains Mono, monospace">{tide.y1}</text></>}
        {pts.map((q, i) => <circle key={i} cx={X(q)} cy={Y(q)} r={3 + q.i * 2.5} fill={TONE[q.c]?.[1] ?? C.cyan} opacity={inTheme(q.c) ? .9 : .12} className="motion-safe:transition-opacity motion-safe:duration-500"><title>{displayText(q.t)}</title></circle>)}
      </svg>}
    </div>
    <div className="grid shrink-0 grid-cols-2 gap-1">
      {tide.th.slice(0, 4).map((t, i) => <button key={i} type="button" onClick={() => onTheme(i)} aria-pressed={theme === i}
        className={cn("truncate border px-1.5 py-0.5 text-left text-[11.5px]", theme === i ? "border-[var(--ov-cyan)] text-white" : "border-[var(--ov-line)] text-[var(--ov-text)]")}>
        <span style={{ color: /LAND/.test(t.p) ? C.green : /FAIL/.test(t.p) ? C.red : C.dim }}>■</span> {displayText(t.label)}</button>)}
    </div>
    {tide.basis === "keywords" && <p className={cn(LABEL, "shrink-0 text-[9px]")}>Estimated from tone words · Rebuild analysis adds cited appraisals</p>}
  </Body>;
}

// ---------- 08 REHEARSE: five-step talk track, cited vs generic ----------
export function RehearseTile({ r, step, onTry }: { r: GevRehearsal; step?: string; onTry?: (text: string) => void }) {
  const [pick, setPick] = useState<Record<string, number>>({});
  const total = r.seg.reduce((a, s) => a + (s.opts[pick[s.k] ?? 0]?.d[0] ?? 0), 0);
  return <Body>
    <div className="flex shrink-0 items-baseline justify-between gap-2"><span className={cn(LABEL, "truncate")}>Directional lift · {displayText(r.basis)}</span>
      <b className="ov-mono text-[15px] tabular-nums" style={{ color: total >= 0 ? C.green : C.red }}>{total >= 0 ? "+" : ""}{total}</b></div>
    <MoreList ordered dep={r.seg.length} className="space-y-1" label="Talk track steps">
      {r.seg.map(s => { const i = pick[s.k] ?? 0, o = s.opts[i]; if (!o) return null;
        const col = o.r === "g" ? C.green : o.r === "a" ? C.amber : C.red;
        return <li key={s.k} className={cn("grid grid-cols-[4rem_1fr_auto] items-start gap-2", step === s.k && "bg-[var(--ov-cyan)]/10 outline outline-1 outline-[var(--ov-cyan)]")}>
          <span className={cn("ov-mono pt-0.5 text-[10px] uppercase tracking-wider", step === s.k ? "text-[var(--ov-cyan)]" : "text-[var(--ov-dim)]")}>{s.k}</span>
          <button type="button" onClick={() => setPick(p => ({ ...p, [s.k]: (i + 1) % s.opts.length }))} className="border-l-2 pl-2 text-left" style={{ borderColor: col }} title={s.opts.length > 1 ? "Tap for the next option" : o.cite}>
            <span className="line-clamp-1 text-[12.5px] text-white">{displayText(o.short)}</span><span className="line-clamp-1 text-[11.5px] text-[var(--ov-dim)]">{displayText(o.says)}</span></button>
          {onTry ? <button type="button" onClick={() => onTry(displayText(o.full))} title="Score this line in Voice" className="ov-mono self-center border border-[var(--ov-line-strong)] px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-[var(--ov-dim)] hover:border-[var(--ov-cyan)] hover:text-[var(--ov-cyan)]">Test</button> : <span />}</li>; })}
    </MoreList>
    <p className={cn(LABEL, "shrink-0 text-[9px]")}>Tap a step to switch option · green = cited · amber = no citation</p>
  </Body>;
}

// ---------- 09 MIRROR: your draft against their trait print ----------
export function MirrorTile({ m, read, onRead }: { m: MirrorLive; read: (MirrorRead & { text: string }) | null; onRead: (t: string) => void }) {
  const [t, setT] = useState("");
  const col = !read ? C.dim : read.match >= 75 ? C.green : read.match >= 55 ? C.amber : C.red;
  return <Body>
    <div className="flex shrink-0 items-center gap-3">
      <span className="ov-mono text-[22px] font-semibold leading-none tabular-nums" style={{ color: col }}>{read ? read.match + "%" : "—"}</span>
      <span className={cn(LABEL, "leading-tight")}>{read ? read.clashes + " clashes" : "paste a draft"}<br />match with them</span>
      <span className={cn(LABEL, "ml-auto flex gap-2")}><span><span style={{ color: C.amber }}>■</span> them</span><span><span style={{ color: C.cyan }}>□</span> you</span></span>
    </div>
    <TraitRows dims={m.dims} you={read?.you} />
    <form className="flex shrink-0 gap-1.5" onSubmit={e => { e.preventDefault(); if (t.trim().length > 20) { onRead(t.trim()); setT(""); } }}>
      <input value={t} onChange={e => setT(e.target.value)} aria-label="Draft to compare" placeholder="Paste a draft (20+ characters)…" className={INPUT} />
      <button type="submit" className={cn(BTN, "border-[var(--ov-cyan)]/50 text-[var(--ov-cyan)]")}>Read</button></form>
  </Body>;
}

// ---------- Inferred bodies: drawn only from inferred values, each with its verbatim quotes ----------
/** LAB / REHEARSE without confirmed hypotheses: drafts from saved quotes, labelled with probability. */
export function InferLabTile({ hyps, onWorkbench }: { hyps: InferHypothesis[]; onWorkbench?: () => void }) {
  const [sel, setSel] = useState<string | null>(null);
  return <Body>
    <MoreList dep={hyps.length + (sel ?? "")} className="space-y-1" label="Inferred hypotheses">
      {hyps.map(h => <li key={h.key}><button type="button" onClick={() => setSel(k => (k === h.key ? null : h.key))} aria-expanded={sel === h.key}
        className={cn("ov-inferred w-full px-2 py-1 text-left", sel === h.key && "bg-[var(--ov-amber)]/[.06]")}>
        <span className="flex items-baseline gap-2"><span className="ov-mono w-8 shrink-0 text-[10px] text-[var(--ov-amber)]">{h.code}</span>
          <span className="w-0 min-w-0 flex-1 truncate text-[12.5px] text-white">{h.short}</span>
          <b className="ov-mono shrink-0 text-[12px] tabular-nums text-[var(--ov-amber)]">{h.p}%</b></span>
        <span className="mt-1 block pl-10"><Bar v={h.p} col={C.amber} /></span>
        {sel !== h.key && h.cites[0] && <span className="mt-0.5 block truncate pl-10 text-[11px] text-[var(--ov-dim)]">“{displayText(h.cites[0].text)}” · {h.cites[0].host}</span>}</button>
        {sel === h.key && <div className="border-x border-b border-dashed border-[var(--ov-amber)]/50 px-2 py-1.5">
          <p className="mb-1 text-[12px] leading-snug text-[var(--ov-text)]"><b className="text-white">{h.value}.</b> {h.use}</p>
          <p className={cn(LABEL, "mb-1 text-[9px]")}>{h.basis}</p>
          <InferCites cites={h.cites} max={2} /></div>}
      </li>)}
    </MoreList>
    {onWorkbench && <button type="button" onClick={onWorkbench} className={cn(BTN, "shrink-0 self-start border-[var(--ov-amber)]/50 text-[var(--ov-amber)]")}>Confirm in workbench</button>}
  </Body>;
}
const STEP_ORDER = ["OPEN", "PROBLEM", "PROOF", "OFFER", "RISK", "ASK"];
export function InferRehearseTile({ hyps }: { hyps: InferHypothesis[] }) {
  const steps = STEP_ORDER.map(k => [k, hyps.filter(h => h.step === k)] as const).filter(([, h]) => h.length);
  return <Body>
    <MoreList ordered dep={steps.length} className="space-y-1.5" label="Inferred talk track">
      {steps.map(([k, hs]) => <li key={k} className="grid grid-cols-[4rem_1fr] items-start gap-2">
        <span className="ov-mono pt-0.5 text-[10px] uppercase tracking-wider text-[var(--ov-dim)]">{k}</span>
        <div className="border-l-2 border-dashed border-[var(--ov-amber)] pl-2" title={hs[0].basis + " · “" + displayText(hs[0].cites[0]?.text ?? "") + "”"}>
          <span className="line-clamp-2 text-[12.5px] text-white">{hs[0].use}</span>
          <span className="ov-mono line-clamp-1 text-[10px] uppercase tracking-wider text-[var(--ov-amber)]">{hs[0].code} · {hs[0].short} · {hs[0].p}%</span>
          <span className="line-clamp-1 text-[11.5px] text-[var(--ov-dim)]">“{displayText(hs[0].cites[0]?.text ?? "")}” · {hs[0].cites[0]?.host}</span></div></li>)}
    </MoreList>
    <p className={cn(LABEL, "shrink-0 text-[9px]")}>Drafted from saved quotes · amber dashed = inferred · hover a step for its basis</p>
  </Body>;
}
/** PRINT / MIRROR rows from inferred positions; the selected row shows its basis and quote. */
export function InferPrintTile({ dims }: { dims: PrintLive["dims"] }) {
  const [sel, setSel] = useState<number | null>(null);
  const d = sel !== null ? dims[sel] : undefined;
  return <Body>
    <TraitRows dims={dims} sel={sel} onSel={i => setSel(s => (s === i ? null : i))} />
    <p className="line-clamp-2 shrink-0 text-[12px] leading-snug text-[var(--ov-text)]">
      {d ? <><b className="text-white">{d.title}.</b> {d.ht}{d.q[0] && <span className="text-[var(--ov-dim)]"> · {displayText(d.q[0][0])}</span>}</> : <span className="text-[var(--ov-dim)]">Positions inferred from quoted language. Click a trait for its basis and quote. Faded rows lack enough language.</span>}</p>
  </Body>;
}
/** TIDE without dated tone reads: the inferred dates in order, each with its quote and source. */
export function InferDatesTile({ dates }: { dates: InferDate[] }) {
  return <Body>
    <MoreList dep={dates.length} className="space-y-1" label="Inferred dates">
      {[...dates].reverse().map((d, i) => <li key={i} className="ov-inferred grid grid-cols-[3rem_1fr] gap-2 px-2 py-1" title={d.basis}>
        <span className="ov-mono text-[12px] font-semibold tabular-nums text-[var(--ov-amber)]">{d.value}</span>
        <span className="min-w-0"><span className="line-clamp-2 text-[12px] leading-snug text-[var(--ov-text)]">“{displayText(d.unit.text)}”</span>
          <span className="ov-mono block truncate text-[9.5px] uppercase tracking-wider text-[var(--ov-dim)]">{d.kind} · {d.p}% · {d.unit.host}</span></span></li>)}
    </MoreList>
  </Body>;
}
