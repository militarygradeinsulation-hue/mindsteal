import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { CalendarPlus, Pause, Play, RotateCcw, Box, Square } from "lucide-react";
import type { Moment } from "@/lib/mindprint/life-trail";
import { buildArc, arcDateText } from "@/lib/mindprint/trail-arc";
import "./trail-arc.css";

type Props = { rows: Moment[]; selected?: Moment; onSelect: (m: Moment) => void; onDate: (m: Moment) => void; onInspect:()=>void; onAdd: () => void };
type Cam = { yaw: number; pitch: number; zoom: number };
const START: Cam = { yaw: -.5, pitch: .38, zoom: 1 };
const FLAT: Cam = { yaw: 0, pitch: 0, zoom: 1 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Career and event arc in 3D, with time as the fourth dimension (playback). */
export function TrailArc({ rows, selected, onSelect, onDate, onInspect, onAdd }: Props) {
  const arc = useMemo(() => buildArc(rows), [rows]);
  const wrap = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 900, h: 420 });
  const [cam, setCam] = useState<Cam>(START);
  const [cursor, setCursor] = useState(1);
  const [playing, setPlaying] = useState(false);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const span = arc.max - arc.min || 1;
  const laneZ = (i: number) => .5 - (i + 1) * (1.5 / Math.max(2, arc.lanes.length + 1));
  const xOf = (t: number) => ((t - arc.min) / span - .5) * 3.4;
  const yOf = (v: number) => (v / arc.peak) * 1.05;
  const at = (values: number[], t: number) => {
    const f = clamp(((t - arc.min) / span) * (values.length - 1), 0, values.length - 1), i = Math.floor(f), k = f - i;
    return values[i] * (1 - k) + (values[Math.min(values.length - 1, i + 1)] ?? values[i]) * k;
  };
  const project = (x: number, y: number, z: number) => {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
    const y2 = (y - .45) * cp - z1 * sp, z2 = (y - .45) * sp + z1 * cp;
    const s = (4.2 / (4.2 - z2)) * cam.zoom * Math.min(size.w / 3.9, size.h / 1.9);
    return { x: size.w / 2 + x1 * s, y: size.h * .54 - y2 * s, s };
  };
  const now = arc.min + span * cursor;

  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const fit = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth || 900, h: el.clientHeight || 420 }));
    fit(); const o = new ResizeObserver(fit); o.observe(el);
    const wheel = (e: WheelEvent) => { e.preventDefault(); setCam((c) => ({ ...c, zoom: clamp(c.zoom * Math.exp(-e.deltaY * .0015), .55, 2.6) })); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { o.disconnect(); el.removeEventListener("wheel", wheel); };
  }, [arc.keys.length > 0]);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now(), frame = 0;
    const tick = (t: number) => { const d = Math.min(100, t - last); last = t; setCursor((c) => { const n = c + d / 9000; if (n >= 1) { setPlaying(false); return 1; } return n; }); frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  useEffect(() => { if (!selected) return; const k = arc.keys.find((k) => k.moment.id === selected.id); if (k && !playing && (k.t - arc.min) / span > cursor) setCursor(1); }, [selected?.id]);

  useEffect(() => {
    const cv = canvas.current, ctx = cv?.getContext("2d"); if (!cv || !ctx) return;
    const { w, h } = size, dpr = Math.min(1.6, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, "#04121a"); bg.addColorStop(1, "#010406"); ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const zFront = .62, zBack = laneZ(arc.lanes.length - 1) - .2;
    // Floor grid: one line per year (or per few years on long careers).
    const every = span > 30 ? 5 : span > 14 ? 2 : 1;
    ctx.lineWidth = 1; ctx.font = "10px ui-monospace,monospace"; ctx.textAlign = "center";
    for (let y = Math.ceil(arc.min); y <= arc.max; y++) {
      const a = project(xOf(y), 0, zFront), b = project(xOf(y), 0, zBack), major = y % every === 0;
      ctx.globalAlpha = major ? .32 : .1; ctx.strokeStyle = "#36dcff"; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      if (major) { ctx.globalAlpha = .75; ctx.fillStyle = "#8fd8ea"; ctx.fillText(String(y), a.x, a.y + 15); }
    }
    for (const z of [zFront, zBack]) { const a = project(xOf(arc.min), 0, z), b = project(xOf(arc.max), 0, z); ctx.globalAlpha = .35; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    const ribbon = (values: number[], z: number, color: string, width: number, fillAlpha: number) => {
      const pts = arc.times.map((t, i) => ({ t, p: project(xOf(t), yOf(values[i]), z) }));
      const past = pts.filter((q) => q.t <= now + 1e-6);
      // Curtain under the line, then the line, brighter up to the playhead.
      const base = (list: typeof pts) => { if (list.length < 2) return; const g = ctx.createLinearGradient(0, Math.min(...list.map((q) => q.p.y)), 0, project(0, 0, z).y); g.addColorStop(0, color + "55"); g.addColorStop(1, color + "00"); ctx.fillStyle = g; ctx.beginPath(); list.forEach((q, i) => (i ? ctx.lineTo(q.p.x, q.p.y) : ctx.moveTo(q.p.x, q.p.y))); for (let i = list.length - 1; i >= 0; i--) { const b = project(xOf(list[i].t), 0, z); ctx.lineTo(b.x, b.y); } ctx.closePath(); ctx.fill(); };
      ctx.globalAlpha = fillAlpha; base(past);
      const stroke = (list: typeof pts, alpha: number) => { if (list.length < 2) return; ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); list.forEach((q, i) => (i ? ctx.lineTo(q.p.x, q.p.y) : ctx.moveTo(q.p.x, q.p.y))); ctx.stroke(); };
      ctx.shadowColor = color; ctx.shadowBlur = 10; stroke(past, .95); ctx.shadowBlur = 0; stroke(pts.filter((q) => q.t >= now - 1e-6), .14);
    };
    // Back to front so nearer ribbons sit on top.
    [...arc.lanes.entries()].reverse().forEach(([i, l]) => ribbon(l.values, laneZ(i), l.color, 1.6, .5));
    ribbon(arc.overall, zFront, "#ffc45e", 2.6, .7);
    // Lane names at the start of each ribbon.
    ctx.textAlign = "right"; ctx.font = "10px ui-monospace,monospace";
    arc.lanes.forEach((l, i) => { const p = project(xOf(arc.min) - .06, .02, laneZ(i)); ctx.globalAlpha = .85; ctx.fillStyle = l.color; ctx.fillText(l.kind.toUpperCase(), p.x, p.y); });
    { const p = project(xOf(arc.min) - .06, .02, zFront); ctx.fillStyle = "#ffc45e"; ctx.fillText("OVERALL", p.x, p.y); }
    // The playhead plane: time is the fourth axis.
    const c1 = project(xOf(now), 0, zFront), c2 = project(xOf(now), 0, zBack), c3 = project(xOf(now), 1.15, zBack), c4 = project(xOf(now), 1.15, zFront);
    ctx.globalAlpha = .1; ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(c3.x, c3.y); ctx.lineTo(c4.x, c4.y); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = .7; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c4.x, c4.y); ctx.stroke();
    ctx.globalAlpha = 1; ctx.textAlign = "left";
  });

  // Key points: starts, ends and dated events, on their own lane line.
  const placed = useMemo(() => {
    const laneIndex = new Map(arc.lanes.map((l, i) => [l.kind, i]));
    return arc.keys.flatMap((k) => {
      const i = laneIndex.get(k.kind); if (i === undefined) return [];
      const p = project(xOf(k.t), yOf(at(arc.lanes[i].values, k.t)), laneZ(i));
      return [{ k, p, color: arc.lanes[i].color }];
    });
  }, [arc, cam, size]); // eslint-disable-line react-hooks/exhaustive-deps
  const labelled = useMemo(() => {
    const boxes: { x: number; y: number }[] = [], out = new Set<string>();
    const order = [...placed].sort((a, b) => Number(b.k.moment.id === selected?.id) - Number(a.k.moment.id === selected?.id) || Number(a.k.edge === "end") - Number(b.k.edge === "end"));
    for (const q of order) { if (boxes.some((b) => Math.abs(b.x - q.p.x) < 170 && Math.abs(b.y - q.p.y) < 36)) continue; boxes.push(q.p); out.add(q.k.id); if (out.size >= 14) break; }
    return out;
  }, [placed, selected]);

  const down = (e: PointerEvent<HTMLDivElement>) => { if ((e.target as HTMLElement).closest("button,input")) return; drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent<HTMLDivElement>) => { const d = drag.current; if (!d || d.id !== e.pointerId) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; setCam((c) => ({ ...c, yaw: clamp(c.yaw + dx * .006, -1.3, 1.3), pitch: clamp(c.pitch + dy * .004, -.1, 1.1) })); };
  const up = () => { drag.current = null; };
  const flat = cam.yaw === 0 && cam.pitch === 0;
  // Never stagnant: conflicts first, then gaps, then records still off the arc.
  const next = [
    ...arc.conflicts.map((m) => ({ key: "c" + m.id, tone: "conflict", title: "Conflicting dates", text: m.dateResolution?.next ?? "Two records give different dates for “" + m.title + "”.", button: "Choose the date", act: () => onDate(m) })),
    ...arc.gaps.map((g) => ({ key: "g" + g.from, tone: "gap", title: "Gap " + Math.floor(g.from) + "–" + Math.floor(g.to), text: g.question, button: "Add an event", act: onAdd })),
    ...arc.undated.map((m) => ({ key: "u" + m.id, tone: "undated", title: "Not on the arc yet", text: m.dateResolution?.next ?? "When did “" + m.title + "” happen?", button: "Add its date", act: () => onDate(m) })),
  ];
  if (!next.length) next.push({ key: "done", tone: "done", title: "Every record is placed", text: "Add the next event as it happens, or a dated account of an earlier one.", button: "Add an event", act: onAdd });
  const dated = rows.length - arc.undated.length;

  if(!dated)return <section className="lt-arc" aria-label="Life arc: career and events over time">
    <h3>Records awaiting dates</h3><p>Select a record to review its source or add a date.</p>
    <div className="lt-time-cards">{rows.map(m=><button key={m.id} onClick={()=>{onSelect(m);onInspect()}}><small>{m.kind}</small><strong>{m.title}</strong><span>{m.source}</span></button>)}</div>
  </section>;
  return <section className="lt-arc" aria-label="Life arc: career and events over time">
    <header className="lt-arc-head">
      <div><b>LIFE ARC</b><small>{dated} of {rows.length} records placed · {arc.spans.length} roles with dates · {arc.keys.filter((k) => k.edge === "event").length} dated events</small></div>
      <div className="lt-arc-tools"><button type="button" onClick={()=>{setPlaying(false);onInspect()}}>Open full event</button>
        <button type="button" onClick={() => { if (cursor >= 1) setCursor(0); setPlaying((p) => !p); }} aria-label={playing ? "Pause arc playback" : "Play arc through time"}>{playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Pause" : "Play"}</button>
        <button type="button" aria-pressed={!flat} onClick={() => setCam(flat ? START : FLAT)}>{flat ? <Box size={14} /> : <Square size={14} />} {flat ? "3D" : "Flat"}</button>
        <button type="button" aria-label="Reset arc view" onClick={() => { setCam(START); setCursor(1); setPlaying(false); }}><RotateCcw size={14} /></button>
      </div>
    </header>
    <div ref={wrap} className="lt-arc-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      tabIndex={0} aria-label="Drag to orbit, wheel to zoom. Arrow keys move through time."
      onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setPlaying(false); setCursor((c) => clamp(c + (e.key === "ArrowRight" ? 1 : -1) / Math.max(1, span), 0, 1)); } }}>
      <canvas ref={canvas} aria-hidden="true" />
      {placed.map(({ k, p, color }) => {
        const active = k.moment.id === selected?.id, future = k.t > now + 1e-6;
        return <button key={k.id} type="button" className="lt-arc-key" data-edge={k.edge} aria-pressed={active}
          aria-label={k.title + ", " + k.label + (k.method ? ", " + k.method : "")}
          style={{ left: p.x, top: p.y, "--tone": color, opacity: future ? .25 : 1 } as CSSProperties}
          onClick={() => { setPlaying(false); onSelect(k.moment); }}>
          <i />{(labelled.has(k.id) || active) && !future && <span><small>{k.label}</small>{k.title}</span>}
        </button>;
      })}
      <div className="lt-arc-now"><b>{arcDateText(now)}</b><small>Height = roles held at that time + dated events nearby. Not a score of success or mood.</small></div>
    </div>
    <input className="lt-arc-time" type="range" min={0} max={1000} value={Math.round(cursor * 1000)} aria-label="Arc time" onChange={(e) => { setPlaying(false); setCursor(Number(e.target.value) / 1000); }} />
    <div className="lt-arc-next" aria-label="Next steps for the arc">
      {next.slice(0, 3).map((n) => <article key={n.key} data-tone={n.tone}><b>{n.title}</b><p>{n.text}</p><button type="button" onClick={n.act}><CalendarPlus size={13} /> {n.button}</button></article>)}
    </div>
    {next.length > 3 && <p className="lt-arc-more">{next.length - 3} more to place or confirm. Use “Date review” in the list to see them all.</p>}
  </section>;
}
