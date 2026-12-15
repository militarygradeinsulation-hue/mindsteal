import { useState, useEffect, useRef, useMemo } from "react";
import { Minus, Plus, RotateCcw, ArrowLeft, ArrowRight } from "lucide-react";
import { particles } from "./research-flow-panel";
import {
  palette,
  lensValue,
  type TrailLens,
  shorten,
  type Moment,
} from "@/lib/mindprint/life-trail";
import {
  projectPoint,
  normalizeCamera,
  type Point3,
} from "@/lib/mindprint/spatial-investigation";

const initial = { yaw: -0.22, pitch: 0.16, zoom: 1 };
const sizeOf = (w: number, h: number) =>
  Math.max(0.45, Math.min(1.38, (w / h) * 0.78));
const point = (i: number, n: number): Point3 => {
  const u = n < 2 ? 0.5 : i / (n - 1);
  return {
    x: (u - 0.5) * 3.05,
    y: Math.sin(u * 8 - 0.7) * 0.44 + 0.12 + Math.sin(i * 2.4) * 0.23,
    z: Math.cos(u * 10) * 0.58 + 0.19 * Math.cos(i * 1.8),
  };
};
type Props = {
  lens: TrailLens;
  rows: Moment[];
  selected?: Moment;
  pin?: Moment;
  onSelect: (id: string) => void;
  terrain: boolean;
  undated: boolean;
  stop: () => void;
};
export function TrailScene({
  lens,
  rows,
  selected,
  pin,
  onSelect,
  terrain,
  undated,
  stop,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 720, h: 540 });
  const [cam, setCam] = useState(initial);
  const [slice, setSlice] = useState(100);
  const [rotate, setRotate] = useState(false);
  const drag = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(false);
  const dots = useMemo(particles, []);
  const { w, h } = size;
  const index = rows.findIndex((r) => r.id === selected?.id);
  const start = Math.floor(Math.max(0, index) / 32) * 32;
  const page = useMemo(() => rows.slice(start, start + 32), [rows, start]);
  const visibleIndex = index - start;
  const camera = useMemo(
    () => ({ ...cam, zoom: cam.zoom * sizeOf(w, h) }),
    [cam, w, h],
  );
  const coords = useMemo(
    () =>
      page.map((m, i) => {
        const p = point(i, page.length);
        return {
          ...projectPoint(terrain ? { ...p, z: p.z * 1.45 } : p, camera, w, h),
          m,
        };
      }),
    [page, camera, w, h, terrain],
  );
  const zoom = (n: number) =>
    setCam((c) => normalizeCamera({ ...c, zoom: c.zoom * n }));
  const turn = (x: number, y = 0) =>
    setCam((c) =>
      normalizeCamera({ ...c, yaw: c.yaw + x, pitch: c.pitch + y }),
    );
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const resize = () => {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (w && h) setSize({ w, h });
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    const wheel = (e: WheelEvent) => {
      if (!e.deltaY) return;
      e.preventDefault();
      setRotate(false);
      zoom(
        Math.exp(
          -Math.max(-180, Math.min(180, e.deltaY * (e.deltaMode ? 16 : 1))) *
            0.00175,
        ),
      );
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", wheel);
      observer.disconnect();
    };
  }, []);
  useEffect(() => {
    if (!rotate) return;
    let frame = 0,
      prev = performance.now();
    const loop = (now: number) => {
      if (now - prev >= 40) {
        if (!document.hidden) turn(Math.min(now - prev, 80) * 0.00018);
        prev = now;
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [rotate]);
  useEffect(() => {
    const cv = canvas.current,
      ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const proj = (p: Point3) => projectPoint(p, camera, w, h);
    const line = (pts: Point3[], color: string, width: number) => {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      pts.forEach((p, i) => {
        const q = proj(p);
        if (i) ctx.lineTo(q.x, q.y);
        else ctx.moveTo(q.x, q.y);
      });
      ctx.stroke();
    };
    ctx.globalAlpha = 1;
    // Adapt the supplied rehearsal surface into a navigable depth grid. Its
    // height is purely a visual reference and never a measurement of emotion.
    const terrainPoint = (i: number, j: number) => {
      const x = i / 11,
        z = j / 12;
      return {
        x,
        z,
        y: terrain
          ? -0.91 +
            0.49 * (1 - Math.exp(-z * z * 0.65)) +
            0.13 * Math.sin(x * 3.2) * Math.cos(z * 2.1) +
            0.07 * Math.sin(7 * x + 4 * z)
          : -1.13,
      };
    };
    const grid = Array.from({ length: 61 }, (_, i) => i - 30);
    grid.forEach((i) => {
      if (!terrain && i % 3) return;
      line(
        grid.map((j) => terrainPoint(j, i)),
        terrain ? "#26cee15c" : "#21c4e531",
        0.65,
      );
      line(
        grid.map((j) => terrainPoint(i, j)),
        terrain ? "#229db642" : "#2abce128",
        0.65,
      );
    });
    if (!terrain) {
      const cy = Math.cos(camera.yaw),
        sy = Math.sin(camera.yaw),
        cp = Math.cos(camera.pitch),
        sp = Math.sin(camera.pitch);
      const band = page.length
        ? point(Math.max(0, visibleIndex), page.length).x
        : 0;
      for (const dot of dots) {
        const q = proj(dot.to);
        if (q.depth > 2.25 * (slice / 50 - 1)) continue;
        const face =
          dot.normal.y * sp + (-dot.normal.x * sy + dot.normal.z * cy) * cp;
        const rim = Math.pow(1 - Math.abs(face), 2);
        const lit = Math.abs(dot.to.x - band) < 0.115 && !!selected;
        ctx.globalAlpha = Math.min(
          1,
          (q.depth < 0 ? 0.44 : 0.98) *
            (0.26 + rim * 0.69 + Math.max(face, 0) * 0.63) *
            (dot.groove > 0 ? 1 : 0.43) +
            (lit ? 0.28 : 0),
        );
        ctx.fillStyle = lit
          ? palette[selected!.kind]
          : dot.groove > 0.4
            ? "#b6f7ff"
            : face > 0.2
              ? "#38d1fa"
              : "#1799d7";
        const r = Math.max(
          1.06,
          (dot.groove > 0.4 ? 2.25 : 1.42) * q.perspective * camera.zoom,
        );
        ctx.fillRect(q.x, q.y, r, r);
      }
      ctx.globalAlpha = 1;
      for (const a of [-1, 1]) {
        const ring = Array.from({ length: 141 }, (_, i) => {
          const t = (2 * Math.PI * i) / 140;
          return {
            x: 2.11 * Math.cos(t),
            y: a * 0.45 * Math.cos(t) + 0.36 * Math.sin(t),
            z: 1.23 * Math.sin(t),
          };
        });
        line(ring, a > 0 ? "#f9ad4940" : "#29deff5c", 0.86);
      }
    }
    coords.forEach(({ m, x, y }, i) => {
      const p = point(i, page.length);
      const foot = proj({
        ...p,
        y: terrain ? terrainPoint(p.x * 11, p.z * 1.45 * 12).y : -1.13,
        z: terrain ? p.z * 1.45 : p.z,
      });
      const g = ctx.createLinearGradient(x, y, foot.x, foot.y);
      g.addColorStop(0, palette[m.kind] + "9c");
      g.addColorStop(1, palette[m.kind] + "16");
      ctx.beginPath();
      ctx.strokeStyle = g;
      ctx.moveTo(x, y);
      ctx.lineTo(foot.x, foot.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.strokeStyle = palette[m.kind] + "77";
      ctx.ellipse(foot.x, foot.y, 6, 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
  }, [
    dots,
    coords,
    page,
    camera,
    w,
    h,
    terrain,
    slice,
    visibleIndex,
    selected,
  ]);
  const labels = useMemo(() => {
    const placed: { x: number; y: number }[] = [];
    const result = new Map<string, { x: number; y: number }>();
    const width = w < 490 ? 106 : 138;
    const priority = (m: Moment) =>
      m.id === selected?.id
        ? 0
        : m.id === pin?.id
          ? 1
          : lensValue(m, lens)
            ? 2
            : 3;
    for (const q of [...coords].sort((a, b) => priority(a.m) - priority(b.m))) {
      if (q.x < 0 || q.x > w || q.y < 0 || q.y > h) continue;
      for (const d of [-48, 49, -91, 92, -132, 133]) {
        const x = Math.max(width / 2 + 6, Math.min(w - width / 2 - 6, q.x)),
          y = q.y + d;
        if (
          y < 45 ||
          y > h - 43 ||
          placed.some(
            (p) => Math.abs(p.x - x) < width + 4 && Math.abs(p.y - y) < 39,
          ) ||
          coords.some(
            (p) => Math.abs(p.x - x) < width / 2 + 9 && Math.abs(p.y - y) < 26,
          )
        )
          continue;
        placed.push({ x, y });
        result.set(q.m.id, { x, y });
        break;
      }
    }
    return result;
  }, [coords, w, h, selected, pin, lens]);
  const end = (id: number) => {
    drag.current.delete(id);
  };
  const segment = (i: number) => {
    const a = coords[i - 1],
      b = coords[i],
      dx = (b.x - a.x) * 0.4;
    return (
      "M" +
      a.x +
      " " +
      a.y +
      " C" +
      (a.x + dx) +
      " " +
      a.y +
      " " +
      (b.x - dx) +
      " " +
      b.y +
      " " +
      b.x +
      " " +
      b.y
    );
  };
  return (
    <div className="lt-scene">
      <div
        className="lt-space"
        ref={box}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          if (!drag.current.size) moved.current = false;
          setRotate(false);
          drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (drag.current.size > 1) moved.current = true;
        }}
        onPointerMove={(e) => {
          const last = drag.current.get(e.pointerId);
          if (!last) return;
          const dx = e.clientX - last.x,
            dy = e.clientY - last.y;
          if (!moved.current && Math.hypot(dx, dy) < 5) return;
          moved.current = true;
          if (!e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.setPointerCapture(e.pointerId);
          const next = { x: e.clientX, y: e.clientY };
          const second = [...drag.current.entries()].find(
            ([k]) => k !== e.pointerId,
          )?.[1];
          if (second) {
            const distance = (p: typeof next) =>
              Math.max(8, Math.hypot(p.x - second.x, p.y - second.y));
            zoom(distance(next) / distance(last));
          } else turn(dx * 0.008, dy * 0.008);
          drag.current.set(e.pointerId, next);
        }}
        onPointerUp={(e) => end(e.pointerId)}
        onPointerCancel={(e) => end(e.pointerId)}
        onPointerLeave={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) end(e.pointerId);
        }}
      >
        <canvas ref={canvas} aria-hidden />
        <svg viewBox={"0 0 " + w + " " + h} aria-hidden>
          {!undated &&
            coords.map(
              ({ m }, i) =>
                i > 0 && (
                  <g key={m.id}>
                    <path
                      d={segment(i)}
                      stroke={palette[m.kind]}
                      opacity={i <= visibleIndex ? 0.27 : 0.09}
                      strokeWidth="6"
                    />
                    <path
                      d={segment(i)}
                      stroke={i <= visibleIndex ? palette[m.kind] : "#bcd6ea"}
                      opacity={i <= visibleIndex ? 0.98 : 0.45}
                      strokeWidth="1.6"
                      strokeDasharray={
                        coords[i - 1].m.date.slice(0, 4) === m.date.slice(0, 4)
                          ? "2 4"
                          : undefined
                      }
                    />
                    {i === visibleIndex && (
                      <path
                        d={segment(i)}
                        className="lt-flow"
                        stroke="#fff"
                        strokeWidth="2.8"
                        strokeDasharray="5 41"
                      />
                    )}
                  </g>
                ),
            )}
          {coords.map((q) => {
            const prior = coords.find((c) => c.m.id === q.m.prior);
            const label = labels.get(q.m.id);
            return (
              <g key={q.m.id}>
                {prior && (
                  <path
                    d={
                      "M" +
                      prior.x +
                      " " +
                      prior.y +
                      " Q" +
                      (prior.x + q.x) / 2 +
                      " " +
                      (Math.min(prior.y, q.y) - 85) +
                      " " +
                      q.x +
                      " " +
                      q.y
                    }
                    stroke="#ff97ba"
                    strokeWidth="2"
                    strokeDasharray={q.m.note?.reported ? "7 3" : "2 6"}
                  />
                )}
                {label && (
                  <path
                    d={"M" + q.x + " " + q.y + " L" + label.x + " " + label.y}
                    stroke={palette[q.m.kind]}
                    opacity=".72"
                  />
                )}
              </g>
            );
          })}
        </svg>
        {coords.map(({ m, x, y, depth }) => {
          const active = m.id === selected?.id,
            label = labels.get(m.id);
          const click = (e: React.MouseEvent) => {
            if (moved.current && e.detail) return;
            stop();
            onSelect(m.id);
          };
          return (
            <div
              key={m.id}
              className={lensValue(m, lens) ? "lt-match" : "lt-faded"}
              style={{ "--tone": palette[m.kind] } as React.CSSProperties}
            >
              <button
                type="button"
                className="lt-point"
                style={{
                  left: x,
                  top: y,
                  zIndex: active ? 11 : Math.round(depth) + 6,
                }}
                onClick={click}
                tabIndex={-1}
                aria-label={"Inspect " + m.title}
                aria-pressed={active}
                data-pin={m.id === pin?.id}
              >
                <i />
              </button>
              {label && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden
                  className="lt-label"
                  aria-pressed={active}
                  style={{ top: label.y, left: label.x }}
                  onClick={click}
                >
                  <small>
                    {m.date?.slice(0, 4) || "Undated"} · {m.kind}
                  </small>
                  {shorten(lensValue(m, lens) || m.title, w < 490 ? 14 : 20)}
                </button>
              )}
            </div>
          );
        })}
        <div className="lt-hud">
          {terrain ? "Terrain" : "Brain"} / {start + 1}–{start + page.length} of{" "}
          {rows.length}
        </div>
        <div className="lt-instruct">
          Drag to rotate · Scroll or pinch to zoom
        </div>
      </div>
      <div className="lt-camera">
        <button
          type="button"
          aria-label="Rotate trail left"
          onClick={() => turn(-0.26)}
        >
          <ArrowLeft size={14} />
        </button>
        <button
          type="button"
          aria-label="Rotate trail right"
          onClick={() => turn(0.26)}
        >
          <ArrowRight size={14} />
        </button>
        <button
          type="button"
          aria-label="Zoom trail out"
          onClick={() => zoom(0.85)}
        >
          <Minus size={14} />
        </button>
        <span>{Math.round(cam.zoom * 100)}%</span>
        <button
          type="button"
          aria-label="Zoom trail in"
          onClick={() => zoom(1.18)}
        >
          <Plus size={14} />
        </button>
        <button
          type="button"
          aria-label="Reset trail camera"
          onClick={() => {
            setCam(initial);
            setSlice(100);
            setRotate(false);
          }}
        >
          <RotateCcw size={14} />
        </button>
        <button
          type="button"
          aria-pressed={rotate}
          onClick={() => setRotate(!rotate)}
        >
          Orbit
        </button>
        {!terrain && (
          <label>
            Slice{" "}
            <input
              type="range"
              min="15"
              max="100"
              value={slice}
              onChange={(e) => setSlice(Number(e.target.value))}
            />
          </label>
        )}
      </div>
    </div>
  );
}
