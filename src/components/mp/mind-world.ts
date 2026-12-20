import {portraitScene} from "./portrait-mesh";
import { memoryLandscape, type Landscape } from "./memory-landscape";
import { neuralFlight } from "./neural-flight";
/**
 * Mind World: the WebGL (three.js) version of the Mind Space atrium.
 *
 * Same contract as mind-atrium.ts (focus, show, surface, pause, hold, release,
 * dispose) so mind-space.tsx can swap it in and fall back to the 2D atrium when
 * WebGL is not available.
 *
 * What it adds:
 * - A real 3D space you walk and fly through (WASD / arrows, drag to look, wheel or
 *   touchpad to walk and strafe, right/shift-drag to pan, two-finger pinch and drag on touch).
 * - A Life Road: every dated record from the Life Trail is a station on a path
 *   that spirals out from the brain in time order. Undated records float apart.
 * - Living thought pathways: opening a record grows a pathway from it into the
 *   brain region for that kind of thinking and to the records it shares a source
 *   with; every record you open stays linked to the one before, so the path you
 *   explored builds up in the room.
 * - Memory stations: entering an event shows its context, the decision and what
 *   followed as orbiting satellites, and its open questions as dashed, hollow
 *   "possible" orbs that are labelled as questions, not forecasts.
 * - The 4D Life Trail's terrain: the ground is a valley carved by the Life Road
 *   (same cockpit relief as the trail), with a gate frame at every station.
 * - The Omni View brain: its synapses (godseye-brain.ts) sit inside the brain in
 *   the zone their own words name, wired to each other and to the Life Road
 *   station that shares their source or year.
 * - 4D movement: time(year) flies along the road to that year and dims every
 *   station and synapse that comes after it; time(null) shows all time.
 * - Emotional context: a record glows in a cue colour only when its own words
 *   carry that cue (accent from inner-world.ts); everything else stays neutral.
 */
import * as THREE from "three";
import { generateAnatomicalBrainNetwork } from "@/lib/mindprint/brain-network/brainGeometry";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";

export type Portal = { title: string; preview: string; count: number; color: string };
export type WorldRecord = { title: string; label: string; date?: string; accent?: string; signal?: string; url?: string; source?: string; context?: string; decision?: string; outcome?: string; question?: string };
export type LifeStop = { title: string; date?: string; year?: number; accent?: string; url?: string; source?: string };
/** An Omni View synapse: zone-space point (x frontal +, y up, z hemisphere).
 * `hub` marks a structural anchor (the thalamus-like "core" and the sensory
 * "intake" gateway) that every other synapse's first link routes through —
 * it is a real, lit, connected point in the room, opens a related record. */
export type Synapse = { id: string; p: [number, number, number]; color: string; title: string; year?: number; url?: string; hub?: boolean };
export type WorldExtras = { landscape?:Landscape; synapses?: Synapse[]; links?: [string, string, string][] };
/** Gallery index of the Omni View synapses room. */
export const SYNAPSE_ROOM = 7;

const TAU = Math.PI * 2;
/** Brain-local anchor for each gallery (frontal is -x, up is +y). */
const REGION: [number, number, number][] = [
  [0.6, 0.85, 0.35],   // 0 Present: parietal, attention to now
  [-0.2, -0.5, 0.8],   // 1 Origins: temporal lobe, memory
  [-1.35, 0.25, 0.3],  // 2 Thinking: prefrontal
  [-1.15, -0.3, 0.3],  // 3 Decisions: orbitofrontal
  [-0.1, 0.95, 0.4],   // 4 In practice: motor strip
  [-1.6, 0.05, 0],     // 5 Possibilities: frontal pole
  [0.05, -0.1, 0],     // 6 Inner World: limbic core
];
const FIXED_SCALE = 0.0016;
/** Camera layer for labels: rendered after bloom so text stays sharp. */
const TEXT_LAYER = 1;
const BRAIN_Y = 1.7, BRAIN_S = 1.05, ARCH_R = 5.2, ROAD_R0 = 7.2, ROAD_R1 = 17;

export function webglAvailable(): boolean {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}

/** A text sprite. `fixed` keeps it the same size on screen at any distance (for the cards you are reading). */
function label(text: string, opts: { color?: string; size?: number; max?: number; sub?: string; fixed?: boolean } = {}): THREE.Sprite {
  const size = opts.size ?? 28, max = opts.max ?? 26;
  const t = text.length > max ? text.slice(0, max - 1).trimEnd() + "…" : text;
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  g.font = `600 ${size}px system-ui, sans-serif`;
  const w = Math.ceil(Math.max(g.measureText(t).width, opts.sub ? g.measureText(opts.sub).width * 0.7 : 0)) + 28;
  const h = Math.round(size * (opts.sub ? 2.3 : 1.6));
  c.width = w; c.height = h;
  g.font = `600 ${size}px system-ui, sans-serif`;
  g.fillStyle = "rgba(3,10,19,.72)"; g.fillRect(0, 0, w, h);
  g.fillStyle = opts.color ?? "#eaf8ff"; g.textBaseline = "top"; g.fillText(t, 14, size * 0.25);
  if (opts.sub) { g.font = `500 ${Math.round(size * 0.62)}px ui-monospace, monospace`; g.fillStyle = "#9cc4d4"; g.fillText(opts.sub, 14, size * 1.35); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: !opts.fixed, sizeAttenuation: !opts.fixed }));
  if (opts.fixed) s.renderOrder = 10;
  // Text is drawn in a second, un-bloomed pass so glow never smears it.
  s.layers.set(TEXT_LAYER);
  const scale = opts.fixed ? FIXED_SCALE : 0.0085;
  s.scale.set(w * scale, h * scale, 1);
  return s;
}

function dotTexture(): THREE.Texture {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.35, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** A large, very soft radial glow for drifting nebula clouds — a wide, low-contrast
 * falloff so many overlapping sprites read as atmosphere, never as visible discs. */
function nebulaTexture(): THREE.Texture {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d")!, r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, "rgba(255,255,255,.55)"); r.addColorStop(0.3, "rgba(255,255,255,.22)");
  r.addColorStop(0.65, "rgba(255,255,255,.06)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/** A thick, bloom-friendly, gently bulging curve between two points — the same
 * "living pathway" shape as `pathway()` below, reused for synapse connections so
 * the brain's wiring is never a hairline. Returns the curve for a travelling pulse. */
function glowLink(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, color: string, opts: { width?: number; opacity?: number; bulge?: number } = {}) {
  const mid = a.clone().lerp(b, 0.5);
  const dir = b.clone().sub(a);
  const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar((opts.bulge ?? 0.18) * a.distanceTo(b) + 0.02);
  mid.add(perp).add(new THREE.Vector3(0, (opts.bulge ?? 0.18) * 0.4, 0));
  const curve = new THREE.CatmullRomCurve3([a, mid, b]);
  const pts = curve.getPoints(24);
  const positions = new Float32Array(pts.length * 3);
  pts.forEach((p, i) => positions.set([p.x, p.y, p.z], i * 3));
  const geo = new LineGeometry(); geo.setPositions(positions);
  const mat = new LineMaterial({ color, transparent: true, opacity: opts.opacity ?? 0.55, linewidth: opts.width ?? 2.2, depthWrite: false, blending: THREE.AdditiveBlending });
  const line = new Line2(geo, mat); line.computeLineDistances();
  parent.add(line);
  return { line, mat, curve };
}

type Path = { line: THREE.Line; dots: THREE.Points; curve: THREE.CatmullRomCurve3; born: number; grow: number; keep: boolean; n: number };

export function mindWorld(canvas: HTMLCanvasElement, portals: Portal[], seed: number, select: (i: number, record?: number) => void, life: LifeStop[] = [], extras: WorldExtras = {}, passage?: {
    layer: HTMLElement; titles:string[]; pick:(index:number)=>void; active:(value:boolean)=>void;
  }) {
  if (!webglAvailable()) throw new Error("webgl");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
  canvas.dataset.engine = "webgl"; canvas.dataset.surface = "cortex";
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const plan=extras.landscape??{primary:"#64d8ff",secondary:"#c6afff",stops:[]};
  const tint=new THREE.Color(plan.primary);
  const ink=tint.clone().multiplyScalar(.018).add(new THREE.Color("#030714"));
  scene.background = ink;
  scene.fog = new THREE.FogExp2(ink, 0.022);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 200);
  const dot = dotTexture(), nebula = nebulaTexture();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let paused = reduced, dirty = true, frame = 0, last = performance.now(), clock = 0;
  // Every LineMaterial needs the renderer's pixel size to draw true-width lines.
  const lineMats: LineMaterial[] = [];

  // Bloom makes every additive-blended glow in this scene (brain, synapses,
  // pathways, life road) actually bloom instead of reading as flat sprites.
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.26, 0.35, 0.6);
  composer.addPass(bloom);

  // ---------- environment: a living mental universe, not a flat void ----------
  scene.add(new THREE.AmbientLight("#6d8fb0", 0.6));
  const key = new THREE.PointLight("#9fe8ff", 40, 30); key.position.set(0, 7, 4); scene.add(key);
  const lightDir = new THREE.Vector3(0, 7, 4).normalize();
  let r = seed || 7; const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
  {
    // Two parallax star layers — near (brighter, bigger, slightly faster to
    // drift past) and far (dimmer, smaller, almost static) — read as depth
    // rather than a single flat scattering of dots.
    const layers: [number, number, number, string][] = [[1400, 24, 50, "#bfefff"], [2200, 50, 90, "#6f9ab8"]];
    for (const [n, rMin, rMax, color] of layers) {
      const pos = new Float32Array(n * 3), size = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, d = rMin + rnd() * (rMax - rMin);
        pos.set([Math.cos(a) * d, rnd() * 46 - 8, Math.sin(a) * d], i * 3);
        size[i] = 0.5 + rnd();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
      const field = new THREE.Points(g, new THREE.PointsMaterial({ color, size: rMin < 30 ? 0.13 : 0.08, map: dot, transparent: true, depthWrite: false, opacity: rMin < 30 ? 0.75 : 0.4, sizeAttenuation: true }));
      scene.add(field);
    }
  }
  // Soft colour-tinted nebula clouds drifting slowly through the void, tinted
  // toward the gallery colours so the space itself feels like zones of thought.
  const nebulaSprites: { s: THREE.Sprite; speed: number; radius: number; angle: number; baseY: number }[] = [];
  {
    const palette = [plan.primary,plan.secondary];
    for (let i = 0; i < 7; i++) {
      const color = palette[i % palette.length];
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: nebula, color, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending }));
      const radius = 16 + rnd() * 34, angle = rnd() * TAU, baseY = -3 + rnd() * 20;
      s.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
      s.scale.setScalar(10 + rnd() * 16);
      scene.add(s);
      nebulaSprites.push({ s, speed: (0.01 + rnd() * 0.02) * (rnd() < 0.5 ? 1 : -1), radius, angle, baseY });
    }
  }

  // ---------- brain ----------
  const brain = new THREE.Group(); brain.position.set(0, BRAIN_Y, 0); brain.scale.setScalar(BRAIN_S); scene.add(brain);
  const net = generateAnatomicalBrainNetwork(1);
  // Fake-lit shell: each point's brightness follows its own surface normal
  // against the key light, so the point cloud reads as a lit volume instead
  // of a flat-shaded scatter. Colour only — geometry is untouched.
  const shellColor = new Float32Array(net.surfacePositions.length);
  for (let i = 0; i < shellColor.length; i += 3) {
    const nx = net.surfaceNormals[i], ny = net.surfaceNormals[i + 1], nz = net.surfaceNormals[i + 2];
    const lit = THREE.MathUtils.clamp(nx * lightDir.x + ny * lightDir.y + nz * lightDir.z, -1, 1) * 0.5 + 0.5;
    const base = tint.clone().multiplyScalar(.3+lit).lerp(new THREE.Color("#ffffff"),.42*Math.pow(lit,3));
    shellColor[i] = base.r; shellColor[i + 1] = base.g; shellColor[i + 2] = base.b;
  }
  const shellGeo = new THREE.BufferGeometry();
  shellGeo.setAttribute("position", new THREE.BufferAttribute(net.surfacePositions, 3));
  shellGeo.setAttribute("color", new THREE.BufferAttribute(shellColor, 3));
  const shellMat = new THREE.PointsMaterial({ size: 0.036, map: dot, vertexColors: true, transparent: true, depthWrite: false, opacity: 0.5, blending: THREE.AdditiveBlending });
  const shell = new THREE.Points(shellGeo, shellMat); brain.add(shell);
  // Halo: a sparse, larger, dimmer outer layer — the soft aura bloom picks up,
  // reading as a glowing field around the cortex rather than a hard edge.
  const haloGeo = new THREE.BufferGeometry(); haloGeo.setAttribute("position", new THREE.BufferAttribute(net.haloPositions, 3));
  const haloMat = new THREE.PointsMaterial({ color: plan.primary, size: 0.09, map: dot, transparent: true, depthWrite: false, opacity: 0.12, blending: THREE.AdditiveBlending });
  const halo = new THREE.Points(haloGeo, haloMat);
  brain.add(halo);
  const haloLineGeo = new THREE.BufferGeometry(); haloLineGeo.setAttribute("position", new THREE.BufferAttribute(net.haloLinePositions, 3));
  const haloLines = new THREE.LineSegments(haloLineGeo, new THREE.LineBasicMaterial({ color: "#5fb8d8", transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false }));
  brain.add(haloLines);
  const coreGeo = new THREE.BufferGeometry(); coreGeo.setAttribute("position", new THREE.BufferAttribute(net.coreLinePositions, 3));
  const core = new THREE.LineSegments(coreGeo, new THREE.LineBasicMaterial({ color: plan.secondary, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
  brain.add(core);
  // Inner lines: deeper connective structure, dimmer still, for parallax depth
  // when the brain turns — the cortex is no longer a single flat lattice.
  const innerGeo = new THREE.BufferGeometry(); innerGeo.setAttribute("position", new THREE.BufferAttribute(net.innerLinePositions, 3));
  const innerLines = new THREE.LineSegments(innerGeo, new THREE.LineBasicMaterial({ color: "#8fd8ff", transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }));
  brain.add(innerLines);
  const regionGlow: THREE.Sprite[] = REGION.map(([x, y, z], i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: portals[i]?.color ?? "#80ffe0", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.set(x, y, z); s.scale.setScalar(0.9); brain.add(s); return s;
  });
  const brainHit = new THREE.Mesh(new THREE.SphereGeometry(1.9, 16, 12), new THREE.MeshBasicMaterial({ visible: false }));
  brainHit.position.copy(brain.position); brainHit.userData = { pick: 6 }; scene.add(brainHit);
  const innerLabel = label("Inner World", { color: "#98ffdd", size: 30, sub: "tap the brain" }); innerLabel.position.set(0, BRAIN_Y + 2.6, 0); scene.add(innerLabel);
  const regionWorld = (i: number) => brain.localToWorld(new THREE.Vector3(...REGION[i] ?? REGION[6]));

  // ---------- gallery arches ----------
  const angles = [0.89, -0.89, 1.93, -1.93, 2.83, -2.83];
  const archPos = (i: number) => { const a = angles[i] ?? 0; return new THREE.Vector3(Math.sin(a) * ARCH_R, 0, -Math.cos(a) * ARCH_R); };
  const pickables: THREE.Object3D[] = [brainHit];
  /** World labels that fade out when you stand close, so they never cover what you are reading. */
  const fadeNear: THREE.Sprite[] = [innerLabel];
  portals.slice(0, 6).forEach((p, i) => {
    const g = new THREE.Group(), pos = archPos(i); g.position.copy(pos); g.lookAt(0, 0, 0);
    const col = new THREE.Color(p.color);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.045, 8, 48, Math.PI), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: p.count ? 0.6 : 0.22 }));
    arch.position.y = -0.35; g.add(arch);
    const veil = new THREE.Mesh(new THREE.CircleGeometry(1.2, 32, 0, Math.PI), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false }));
    veil.position.y = -0.35; veil.userData = { pick: i }; g.add(veil); pickables.push(veil);
    const l = label(p.title, { color: p.color, size: 30, sub: p.count + " record" + (p.count === 1 ? "" : "s") }); l.position.set(0, 1.35, 0); g.add(l); fadeNear.push(l); l.userData.gallery = i;
    scene.add(g);
  });

  const landscape=memoryLandscape(scene,plan,seed,pickables,
    (title,sub)=>label(title,{size:26,max:34,color:"#f4faff",sub}));
  // ---------- life road ----------
  const dated = life.map((s, i) => ({ s, i })).filter(x => x.s.year !== undefined).sort((a, b) => (a.s.year! - b.s.year!));
  const undated = life.map((s, i) => ({ s, i })).filter(x => x.s.year === undefined);
  const stationPos = new Map<number, THREE.Vector3>();
  /** Fades with time travel: [object, year, full opacity]. */
  const timed: [THREE.Object3D & { material: THREE.Material }, number, number][] = [];
  const at = (t: number) => { const a = -Math.PI / 2 + t * TAU * 1.15; const r = ROAD_R0 + t * (ROAD_R1 - ROAD_R0); return new THREE.Vector3(Math.cos(a) * r, -1.2 + t * 1.4, Math.sin(a) * r); };
  const y0 = dated.length ? dated[0].s.year! : 0, y1 = dated.length ? Math.max(y0 + 1, dated[dated.length - 1].s.year!) : 1;
  const yearT = (y: number) => THREE.MathUtils.clamp((y - y0) / (y1 - y0), 0, 1);
  if (dated.length) {
    const road = new THREE.CatmullRomCurve3(Array.from({ length: 64 }, (_, k) => at(k / 63)));
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(road, 400, 0.05, 6, false), new THREE.MeshBasicMaterial({ color: plan.primary, transparent: true, opacity: 0.86 })));
    const yearsShown = new Set<number>();
    dated.forEach(({ s, i }, k) => {
      const t = (s.year! - y0) / (y1 - y0) + (k % 3) * 0.004;
      const p = at(Math.min(1, t)); p.y += 0.25 + (k % 2) * 0.35; stationPos.set(i, p);
      const col = new THREE.Color(s.accent ?? "#ffe19e");
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshBasicMaterial({ color: col, transparent: true }));
      orb.position.copy(p); orb.userData = { pick: 1, record: i, station: true }; scene.add(orb); pickables.push(orb); timed.push([orb, s.year!, 1]);
      // Trail gate: the 4D Life Trail's square frame around each station.
      const gate = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector3(x * 0.34, y * 0.34, 0))),
        new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.85 }));
      gate.position.copy(p); gate.lookAt(0, p.y, 0); scene.add(gate); timed.push([gate, s.year!, 0.85]);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: col, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
      halo.position.copy(p); halo.scale.setScalar(0.9); scene.add(halo); timed.push([halo, s.year!, 0.45]);
      const pole = new THREE.Line(new THREE.BufferGeometry().setFromPoints([p, new THREE.Vector3(p.x, -1.55, p.z)]), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.25 }));
      scene.add(pole);
      const l = label(s.title, { size: 22, max: 30, sub: s.date || String(s.year) }); l.position.copy(p).add(new THREE.Vector3(0, 0.55, 0)); scene.add(l); fadeNear.push(l);
      if (!yearsShown.has(s.year!) && (s.year! - y0) % Math.max(1, Math.round((y1 - y0) / 8)) === 0) {
        yearsShown.add(s.year!);
        const yl = label(String(s.year), { color: "#ffc98e", size: 34 }); yl.position.copy(at(Math.min(1, t))).add(new THREE.Vector3(0, -0.35, 0)); scene.add(yl);
      }
    });
    const start = label("Life Road · " + y0 + " → " + y1, { color: "#ffc98e", size: 26 }); start.position.copy(at(0)).add(new THREE.Vector3(0, 1.3, 0)); scene.add(start);
  }

  // ---------- Omni View synapses ----------
  const synapseGroup = new THREE.Group(); brain.add(synapseGroup);
  const synapses = extras.synapses ?? [];
  // Decorative dendrites stay local to each source node. Only evidence links span nodes.
  const fibres: number[] = [], dyes: number[] = [];
  const synMesh: THREE.Mesh[] = [];
  const synLocal = (p: [number, number, number]) => new THREE.Vector3(-p[0] * 1.85, p[1] * 1.55 + 0.05, p[2] * 1.6);
  /** A point travelling along a connection curve, read as a signal firing
   * along the synapse — `curve` is a getter so a thread's pulse keeps
   * following its curve after `updateThreads()` rebuilds it every frame. */
  const pulses: { sprite: THREE.Sprite; curve: () => THREE.Curve<THREE.Vector3>; speed: number; offset: number }[] = [];
  const spark = (color: string, size: number, parent: THREE.Object3D) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(size); parent.add(s); return s;
  };
  synapses.forEach((n, k) => {
    const size = n.hub ? 0.11 : 0.065;
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 10), new THREE.MeshBasicMaterial({ color: n.hub ? "#fff3d8" : n.color, transparent: true }));
    m.position.copy(synLocal(n.p)); synapseGroup.add(m); synMesh.push(m);
    if (k < 180) {
      const tint = new THREE.Color(n.color);
      for (let j = 0; j < 6; j++) {
        const direction = new THREE.Vector3(rnd()-.5,rnd()-.5,rnd()-.5).normalize();
        let tip = m.position.clone();
        for (let t = 0; t < 8; t++) {
          const next = tip.clone().addScaledVector(direction, .064)
            .add(new THREE.Vector3(rnd()-.5,rnd()-.5,rnd()-.5).multiplyScalar(.048));
          fibres.push(...tip.toArray(), ...next.toArray());
          for (const brightness of [1-t/8, 1-(t+1)/8]) dyes.push(...tint.clone().multiplyScalar(brightness).toArray());
          tip = next;
        }
      }
    }
    // Structural hubs open their linked evidence rather than a synthetic record.
    if (n.hub) {
      const link=extras.links?.find(([a,b])=>(a===n.id||b===n.id)&&synapses.some(x=>!x.hub&&x.id===(a===n.id?b:a)));
      const index=link?synapses.findIndex(x=>!x.hub&&x.id===(link[0]===n.id?link[1]:link[0])):synapses.findIndex(x=>!x.hub);
      if(index>=0){m.userData={pick:SYNAPSE_ROOM,record:index,synapse:true};pickables.push(m)}
    } else {
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.copy(m.position); hit.userData = { pick: SYNAPSE_ROOM, record: k, synapse: true }; synapseGroup.add(hit); pickables.push(hit);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: n.hub ? "#ffe9b8" : n.color, transparent: true, opacity: n.hub ? 0.8 : 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.copy(m.position); glow.scale.setScalar(n.hub ? 0.55 : 0.32); synapseGroup.add(glow);
    if (n.year !== undefined) { timed.push([m, n.year, 1]); timed.push([glow, n.year, n.hub ? 0.8 : 0.55]); }
  });
  {
    const fibreGeo = new THREE.BufferGeometry();
    fibreGeo.setAttribute("position", new THREE.Float32BufferAttribute(fibres, 3));
    fibreGeo.setAttribute("color", new THREE.Float32BufferAttribute(dyes, 3));
    synapseGroup.add(new THREE.LineSegments(fibreGeo, new THREE.LineBasicMaterial({
      vertexColors:true, blending:THREE.AdditiveBlending, transparent:true, opacity:.48, depthWrite:false
    })));
    const index = new Map(synapses.map((n, k) => [n.id, k]));
    for (const [a, b] of extras.links ?? []) {
      const i = index.get(a), j = index.get(b);
      if (i === undefined || j === undefined) continue;
      const hub = synapses[i]?.hub || synapses[j]?.hub;
      const { curve, mat } = glowLink(synapseGroup, synMesh[i].position, synMesh[j].position, hub ? "#ffe3ad" : "#7fe9ff",
        { width: hub ? 2.6 : 1.8, opacity: hub ? 0.5 : 0.38, bulge: 0.12 });
      lineMats.push(mat);
      const sprite=spark("#ffffff",0.12,synapseGroup);
      const record=synapses[j].hub?(synapses[i].hub?synMesh[j].userData.record:i):j;
      if(record!==undefined){sprite.userData={pick:SYNAPSE_ROOM,record,synapse:true};pickables.push(sprite)}
      pulses.push({ sprite, curve: () => curve, speed: 0.16 + rnd() * 0.12, offset: rnd() });
    }
  }
  // Threads from each synapse to the Life Road station with the same source, else the same year.
  const threads: { k: number; sp: THREE.Vector3; yr: number }[] = [];
  synapses.forEach((n, k) => {
    if (n.hub) return;
    let j = n.url ? life.findIndex((s, q) => stationPos.has(q) && s.url === n.url) : -1;
    if (j < 0 && n.year !== undefined) j = life.findIndex((s, q) => stationPos.has(q) && s.year === n.year);
    if (j >= 0) threads.push({ k, sp: stationPos.get(j)!, yr: n.year ?? life[j].year ?? y1 });
  });
  const wp0 = new THREE.Vector3();
  const threadLinks = threads.map(t => {
    const { line, mat, curve } = glowLink(scene, wp0, t.sp, "#ffc98e", { width: 2, opacity: 0.3, bulge: 0.08 });
    line.frustumCulled = false; lineMats.push(mat);
    const rec = { ...t, line, mat, curve };
    const sprite=spark("#ffe9b8",0.12,scene);
    sprite.userData={pick:SYNAPSE_ROOM,record:t.k,synapse:true};pickables.push(sprite);
    pulses.push({ sprite, curve: () => rec.curve, speed: 0.2 + rnd() * 0.1, offset: rnd() });
    return rec;
  });
  function updateThreads() {
    for (const t of threadLinks) {
      synMesh[t.k].getWorldPosition(wp0);
      const far = timeYear !== null && t.yr > timeYear;
      const b = far ? wp0.clone() : t.sp;
      const mid = wp0.clone().lerp(b, 0.5);
      const dir = b.clone().sub(wp0);
      const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(0.08 * wp0.distanceTo(b) + 0.02);
      mid.add(perp).add(new THREE.Vector3(0, 0.04, 0));
      t.curve = new THREE.CatmullRomCurve3([wp0.clone(), mid, b]);
      const pts = t.curve.getPoints(16);
      const positions = new Float32Array(pts.length * 3);
      pts.forEach((p, i) => positions.set([p.x, p.y, p.z], i * 3));
      t.line.geometry.setPositions(positions);
      t.mat.opacity = far ? 0.08 : 0.3;
    }
  }

  // ---------- 4D: time travel ----------
  let timeYear: number | null = null;
  const now = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  now.scale.setScalar(1.6); scene.add(now);
  const nowLabel = label("Now", { color: "#ffe19e", size: 26 }); nowLabel.visible = false; scene.add(nowLabel);
  const span = (() => {
    const ys = [...dated.map(x => x.s.year!), ...synapses.map(n => n.year).filter((y): y is number => y !== undefined)];
    return ys.length ? { min: Math.min(...ys), max: Math.max(...ys) } : null;
  })();
  function time(year: number | null) {
    if(year!==null)leavePassage();
    timeYear = year;
    landscape.time(year);
    for (const [o, y, full] of timed) { o.material.opacity = year === null || y <= year ? full : full * 0.12; o.material.transparent = true; }
    if (year === null || !dated.length) { now.material.opacity = 0; nowLabel.visible = false; }
    else {
      const p = at(yearT(year)).add(new THREE.Vector3(0, 0.45, 0));
      now.position.copy(p); now.material.opacity = 0.9;
      nowLabel.position.copy(p).add(new THREE.Vector3(0, 1.1, 0)); nowLabel.visible = true;
      (nowLabel.material.map as THREE.CanvasTexture).dispose();
      const fresh = label(String(year), { color: "#ffe19e", size: 30 });
      nowLabel.material.map = fresh.material.map; nowLabel.scale.copy(fresh.scale); fresh.material.dispose();
      goal = view(p, 4.4);
      if (reduced && goal) { cam.pos.copy(goal.pos); cam.yaw = goal.yaw; cam.pitch = goal.pitch; goal = null; }
    }
    dirty = true;
  }
  if (undated.length) {
    const cx = new THREE.Vector3(-ROAD_R0 - 4, 2.5, ROAD_R0 + 2);
    const ul = label("Source context", { color: "#9cc4d4", size: 24, sub: undated.length + " records" }); ul.position.copy(cx).add(new THREE.Vector3(0, 1.8, 0)); scene.add(ul);
    undated.forEach(({ s, i }, k) => {
      const a = k * 2.399, r = 0.4 + Math.sqrt(k) * 0.45, p = cx.clone().add(new THREE.Vector3(Math.cos(a) * r, Math.sin(k * 1.3) * 0.6, Math.sin(a) * r));
      stationPos.set(i, p);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshBasicMaterial({ color: s.accent ?? "#7c95a6" }));
      orb.position.copy(p); orb.userData = { pick: 1, record: i, station: true }; scene.add(orb); pickables.push(orb);
    });
  }

  // ---------- current gallery records, pathways and memory satellites ----------
  const cards = new THREE.Group(); scene.add(cards);
  const sats = new THREE.Group(); scene.add(sats);
  const paths: Path[] = [];
  let trailPrev: THREE.Vector3 | null = null;
  let gallery = -1;

  function clear(g: THREE.Group) {
    for (const o of [...g.children]) {
      g.remove(o);
      o.traverse(x => { const m = x as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(mm => { (mm as THREE.SpriteMaterial).map?.dispose(); mm.dispose(); }); });
    }
  }
  function pathway(a: THREE.Vector3, b: THREE.Vector3, color: string, keep: boolean) {
    const mid = a.clone().lerp(b, 0.5); mid.y += 1.2 + a.distanceTo(b) * 0.12;
    const curve = new THREE.CatmullRomCurve3([a, mid, b]);
    const n = 80, pts = curve.getPoints(n);
    const geo = new THREE.BufferGeometry().setFromPoints(pts); geo.setDrawRange(0, 0);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: keep ? 0.35 : 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6 * 3), 3));
    const dots = new THREE.Points(dg, new THREE.PointsMaterial({ color, size: 0.22, map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(line, dots);
    paths.push({ line, dots, curve, born: clock, grow: reduced ? 0 : 1.1, keep, n: n + 1 });
    if (reduced) geo.setDrawRange(0, n + 1);
  }
  function dropLive() {
    for (let k = paths.length - 1; k >= 0; k--) if (!paths[k].keep) { const p = paths[k]; scene.remove(p.line, p.dots); p.line.geometry.dispose(); p.dots.geometry.dispose(); (p.line.material as THREE.Material).dispose(); (p.dots.material as THREE.Material).dispose(); paths.splice(k, 1); }
  }

  function show(i: number, list: WorldRecord[], index: number) {
    gallery = i; clear(cards); clear(sats); dropLive();
    regionGlow.forEach((s, k) => { s.material.opacity = k === i ? 0.9 : 0; });
    if (i !== SYNAPSE_ROOM) synMesh.forEach(m => m.scale.setScalar(1));
    if (i < 0) { dirty = true; return; }
    const rec = list[index];
    let focusPos: THREE.Vector3;
    if (i === SYNAPSE_ROOM && rec) {
      const k = synapses.findIndex(n => n.title === rec.title);
      synMesh.forEach((m, q) => m.scale.setScalar(q === k ? 2.4 : 1));
      focusPos = k >= 0 ? synMesh[k].getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, BRAIN_Y, 0);
    } else if (i === 1 && rec) {
      // Origins: records live on the Life Road. Find the station by title.
      const k = life.findIndex(s => s.title === rec.title && (s.date ?? "") === (rec.date ?? s.date ?? ""));
      focusPos = (k >= 0 && stationPos.get(k)) || archPos(1).setY(0.5);
    } else {
      // Other galleries: a fan of record cards in front of the arch.
      const base = i === 6 ? new THREE.Vector3(0, BRAIN_Y - 0.2, -3.1) : archPos(i).setLength(6.7).setY(0.5);
      const toCentre = new THREE.Vector3(-base.x, 0, -base.z).normalize();
      const side = new THREE.Vector3(toCentre.z, 0, -toCentre.x);
      const shown = list.slice(Math.max(0, index - 2), index + 3);
      const off = Math.max(0, index - 2);
      shown.forEach((r, k) => {
        const j = off + k, d = j - index;
        const p = base.clone().add(side.clone().multiplyScalar(d * 1.25)).add(new THREE.Vector3(0, d === 0 ? 0.45 : -0.15, 0)).add(toCentre.clone().multiplyScalar(-Math.abs(d) * 0.3));
        const col = r.accent ?? portals[i]?.color ?? "#9fe8ff";
        const l = label(r.title, { color: d === 0 ? "#ffffff" : "#9fb8c6", size: d === 0 ? 30 : 22, max: d === 0 ? 30 : 18, sub: d === 0 ? (r.date || r.label) : undefined, fixed: true });
        if (d !== 0) l.material.opacity = 0.75;
        l.position.copy(p); l.userData = { pick: i, record: j }; cards.add(l);
        const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: col, transparent: true, opacity: d === 0 ? 0.95 : 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
        orb.position.copy(p).add(new THREE.Vector3(0, -0.45, 0)); orb.scale.setScalar(d === 0 ? 0.8 : 0.45); cards.add(orb);
      });
      focusPos = base.clone().add(new THREE.Vector3(0, 0.15, 0));
    }
    if (rec) {
      const col = rec.accent ?? portals[i]?.color ?? "#80ffe0";
      // Live pathway: record → brain region for this kind of thinking.
      pathway(focusPos, regionWorld(i), col, false);
      // Same source on the Life Road.
      let same = 0;
      life.forEach((s, k) => { const sp = stationPos.get(k); if (same < 3 && sp && rec.url && s.url === rec.url && sp.distanceTo(focusPos) > 0.3) { same++; pathway(focusPos, sp, "#ffc98e", false); } });
      // Explored trail: each opened record links to the one before.
      if (trailPrev && trailPrev.distanceTo(focusPos) > 0.3) pathway(trailPrev, focusPos, "#5fa8c8", true);
      trailPrev = focusPos.clone();
      // Memory satellites: context, decision, what followed; open questions as hollow orbs.
      const parts: [string, string, boolean][] = [];
      if (rec.context) parts.push(["Context", rec.context, false]);
      if (rec.decision) parts.push(["Decision", rec.decision, false]);
      if (rec.outcome) parts.push(["What followed", rec.outcome, false]);
      if (rec.question) parts.push(["Possible · question", rec.question, true]);
      parts.forEach(([name, text, open], k) => {
        const a = (k / Math.max(1, parts.length)) * TAU, p = focusPos.clone().add(new THREE.Vector3(Math.cos(a) * 1.25, 0.9 + Math.sin(a) * 0.3, Math.sin(a) * 1.25));
        const m = open
          ? new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: "#c6afff", wireframe: true, transparent: true, opacity: 0.8 }))
          : new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshBasicMaterial({ color: col }));
        m.position.copy(p); sats.add(m);
        const l = label(name, { color: open ? "#c6afff" : "#ffffff", size: 20, max: 22, sub: text.length > 30 ? text.slice(0, 29) + "…" : text, fixed: true }); l.position.copy(p).add(new THREE.Vector3(0, 0.3, 0)); sats.add(l);
        const g = new THREE.BufferGeometry().setFromPoints([focusPos, p]);
        sats.add(new THREE.Line(g, open ? new THREE.LineDashedMaterial({ color: "#c6afff", dashSize: 0.08, gapSize: 0.06 }) : new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.6 })));
        (sats.children[sats.children.length - 1] as THREE.Line).computeLineDistances?.();
      });
      if (i === 1 || i === 6) goal = view(focusPos, i === 6 ? 3.4 : 4.6);
      if (i === SYNAPSE_ROOM) goal = lookFrom(focusPos.clone().add(new THREE.Vector3(-1.15, 0.28, 1.55)), focusPos);
    }
    dirty = true;
  }

  // ---------- camera and movement ----------
  const cam = { pos: new THREE.Vector3(0, 1.4, 11), yaw: 0, pitch: -0.05 };
  let goal: { pos: THREE.Vector3; yaw: number; pitch: number } | null = null;
  function view(target: THREE.Vector3, dist: number) {
    const flat = new THREE.Vector3(target.x, 0, target.z);
    const away = flat.lengthSq() > 0.01 ? flat.clone().normalize() : new THREE.Vector3(0, 0, 1);
    const pos = target.clone().add(away.multiplyScalar(dist)).setY(target.y + 0.6);
    const d = target.clone().sub(pos);
    return { pos, yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
  }
  /** Stand at `pos` and look at `target`. */
  function lookFrom(pos: THREE.Vector3, target: THREE.Vector3) {
    const d = target.clone().sub(pos);
    return { pos, yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
  }
  const flight=neuralFlight(scene,dot,seed,BRAIN_Y,plan);
  let entering=true, auto=false, progress=0, inPassage=false;
  flight.root.visible=false;
  let projected:ReturnType<typeof flight.project>=[];
  const badges=passage?Array.from({length:4},()=>{
    const b=document.createElement("button");
    b.type="button";b.hidden=true;
    b.onclick=()=>passage.pick(Number(b.dataset.index));
    passage.layer.appendChild(b);
    return b;
  }):[];
  function targetAt(e:PointerEvent){
    if(!passage?.titles.length || !projected.length)return -1;
    const r=canvas.getBoundingClientRect();
    let best=e.pointerType==="touch"?24:15, index=-1;
    for(const d of projected){
      if(!d.visible)continue;
      const distance=Math.hypot(e.clientX-r.left-d.x,e.clientY-r.top-d.y);
      if(distance<best){best=distance;index=d.id%passage.titles.length}
    }
    return index;
  }
  function annotate(){
    if(!passage)return;
    if(!inPassage||auto||cam.pos.z>10.3||!passage.titles.length){
      projected=[];passage.layer.hidden=true;return;
    }
    const w=canvas.clientWidth,h=canvas.clientHeight;
    projected=flight.project(camera,w,h);
    passage.layer.hidden=false;
    const used=new Set<number>(), placed:{x:number;y:number}[]=[];
    const width=Math.min(182,w*.43);
    for(let i=0;i<118&&placed.length<(w<600?2:4);i++){
      const d=projected[i],index=i%passage.titles.length;
      if(!d.visible||used.has(index)||d.y<85||d.y>h-138||d.x<12||d.x>w-12)continue;
      const x=d.x<w/2?d.x:d.x-width;
      if(placed.some(p=>Math.abs(p.x-x)<width+12&&Math.abs(p.y-d.y)<56))continue;
      const b=badges[placed.length];
      b.hidden=false;
      if(b.dataset.index!==String(index)){
        b.dataset.index=String(index);b.textContent=b.title=passage.titles[index];
      }
      b.style.transform="translate("+Math.round(x)+"px,"+Math.round(d.y-18)+"px)";
      b.style.width=width+"px";b.style.direction="ltr";
      b.style.borderLeftColor=d.x<w/2?"#7cffe4":"";
      b.style.borderRightColor=d.x>=w/2?"#7cffe4":"";
      placed.push({x,y:d.y});used.add(index);
    }
    for(let i=placed.length;i<badges.length;i++)badges[i].hidden=true;
  }
  let portrait:ReturnType<typeof portraitScene>|undefined;
  let faceYaw=0,faceZoom=0,facePitch=0,portraitClock=0,lastPortrait=-100,readingLandmark=false;
  function closePortrait(){portrait?.dispose();portrait=undefined;dirty=true}
  function fly(){
    closePortrait();
    if(reduced)return;
    passage?.active(true);goal=null;keys.clear();progress=0;auto=true;inPassage=true;dirty=true;
    cam.pos.set(0,BRAIN_Y-.64,10+Math.max(6,3.85/camera.aspect));cam.pitch=0;cam.yaw=0;
  }
  function leavePassage(){if(inPassage)passage?.active(false);auto=false;inPassage=false;dirty=true}

  function focus(i: number) {
    keys.clear();
    if(entering && i<0 && !reduced){entering=false;fly();return}
    leavePassage();
    if (entering && i < 0 && synapses.length) {
      entering = false;
      goal = lookFrom(new THREE.Vector3(0,BRAIN_Y+.12,3.1),new THREE.Vector3(0,BRAIN_Y,0));
    } else if (i < 0) goal = { pos: new THREE.Vector3(0, 1.4, 11), yaw: 0, pitch: -0.05 };
    else if (i === SYNAPSE_ROOM) goal = lookFrom(new THREE.Vector3(-3.6, BRAIN_Y + 0.8, 3.6), new THREE.Vector3(0, BRAIN_Y, 0));
    else if (i === 6) goal = lookFrom(new THREE.Vector3(0, BRAIN_Y + 0.7, -6.2), new THREE.Vector3(0, BRAIN_Y, 0));
    else goal = lookFrom(archPos(i).setLength(9.8).setY(1.5), archPos(i).setLength(5.4).setY(0.7));
    if (reduced && goal) { cam.pos.copy(goal.pos); cam.yaw = goal.yaw; cam.pitch = goal.pitch; goal = null; }
    dirty = true;
  }
  const keys = new Set<string>();
  function step(dt: number) {
    if (goal) {
      const k = 1 - Math.pow(0.0025, dt*(readingLandmark?(extras.landscape?.story?.pace??1):1));
      cam.pos.lerp(goal.pos, k);
      let dy = goal.yaw - cam.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      cam.yaw += dy * k; cam.pitch += (goal.pitch - cam.pitch) * k;
      if (cam.pos.distanceTo(goal.pos) < 0.01 && Math.abs(dy) < 0.002) goal = null;
      dirty = true;
    }
    if (keys.size) {
      const sp = 4.2 * dt, fwd = new THREE.Vector3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw)), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      if (keys.has("w") || keys.has("arrowup")) cam.pos.addScaledVector(fwd, sp);
      if (keys.has("s") || keys.has("arrowdown")) cam.pos.addScaledVector(fwd, -sp);
      if (keys.has("a")) cam.pos.addScaledVector(right, -sp);
      if (keys.has("d")) cam.pos.addScaledVector(right, sp);
      if (keys.has("arrowleft")) cam.yaw += 1.6 * dt;
      if (keys.has("arrowright")) cam.yaw -= 1.6 * dt;
      if (keys.has("e") || keys.has(" ")) cam.pos.y += sp;
      if (keys.has("q")) cam.pos.y -= sp;
      cam.pos.y = THREE.MathUtils.clamp(cam.pos.y, -1, 9);
      const r = Math.hypot(cam.pos.x, cam.pos.z); if (r > ROAD_R1 + 6) cam.pos.multiplyScalar((ROAD_R1 + 6) / r);
      dirty = true;
    }
    camera.position.copy(cam.pos);
    camera.rotation.set(cam.pitch, cam.yaw, 0, "YXZ");
  }

  // ---------- input ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  ray.layers.enableAll(); // record cards live on the text layer and stay clickable
  let drag: { x: number; y: number; moved: number; pan: boolean } | null = null;
  const touches = new Map<number, { x: number; y: number }>();
  let pinch: { d: number; x: number; y: number } | null = null;
  canvas.style.touchAction = "none";
  const fwdVec = () => new THREE.Vector3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
  const rightVec = () => new THREE.Vector3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
  /** Walk forward/back, strafe and rise in world units, from any device. */
  const move = (forward: number, strafe: number, rise = 0) => {
    auto=false;goal = null;
    cam.pos.addScaledVector(fwdVec(), forward).addScaledVector(rightVec(), strafe);
    cam.pos.y = THREE.MathUtils.clamp(cam.pos.y + rise, -1, 9);
    const r = Math.hypot(cam.pos.x, cam.pos.z); if (r > ROAD_R1 + 6) { cam.pos.x *= (ROAD_R1 + 6) / r; cam.pos.z *= (ROAD_R1 + 6) / r; }
    dirty = true;
  };
  const twoFinger = () => {
    const [a, b] = [...touches.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  function endTouch(id:number){
    touches.delete(id);
    if(!pinch)return false;
    if(touches.size>=2){pinch=twoFinger();return true}
    pinch=null;
    const finger=touches.values().next().value;
    drag=finger?{...finger,moved:10,pan:false}:null;
    return true;
  }
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId); auto=false; goal = null;
    if (e.pointerType === "touch") {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size >= 2) { pinch = twoFinger(); drag = null; return; }
    }
    drag = { x: e.clientX, y: e.clientY, moved: 0, pan: e.button === 2 || e.button === 1 || e.shiftKey };
  };
  canvas.onpointermove = e => {
    if (e.pointerType === "touch" && touches.has(e.pointerId)) {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && touches.size >= 2) {
        const now = twoFinger();
        move((now.d - pinch.d) * 0.02, -(now.x - pinch.x) * 0.012, (now.y - pinch.y) * 0.012);
        pinch = now; return;
      }
    }
    if (!drag && e.pointerType === "mouse") {
      if(inPassage){
        const index=targetAt(e);
        canvas.title=passage?.titles[index]??"";
        canvas.style.cursor=index>=0?"pointer":"grab";return;
      }
      const bounds = canvas.getBoundingClientRect();
      ndc.set(2*(e.clientX-bounds.left)/bounds.width-1,1-2*(e.clientY-bounds.top)/bounds.height);
      ray.setFromCamera(ndc,camera);
      const node = ray.intersectObjects(pickables,false).find(h=>h.object.userData.synapse || h.object.userData.landmark);
      canvas.title = node ? node.object.userData.title ?? synapses[node.object.userData.record]?.title ?? "" : "";
      canvas.style.cursor = node ? "pointer" : "grab";
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.pan) { move(0, -dx * 0.012, dy * 0.012); return; }
    const sensitivity=e.pointerType==="touch"?Math.min(.009,3.2/Math.max(320,canvas.clientWidth)):.0042;
    cam.yaw += dx*sensitivity; cam.pitch=THREE.MathUtils.clamp(cam.pitch+dy*sensitivity*.84,-1.2,1.2); dirty=true;
  };
  canvas.onpointerup = e => {
    if(endTouch(e.pointerId))return;
    const wasClick = drag && drag.moved < 6 && e.button === 0; drag = null;
    if (!wasClick) return;
    if(inPassage){const index=targetAt(e);if(index>=0)passage?.pick(index);dirty=true;return}
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects([...pickables, ...cards.children], false).filter(h=>!(h.object instanceof THREE.Sprite)||h.object.material.visible);
    const hit = hits.find(h => h.object.userData?.landmark && !inPassage && h.distance < 10) ?? hits.find(h => h.object.userData?.synapse) ?? hits.find(h => (!inPassage || !h.object.userData.landmark) && h.object.userData && h.object.userData.pick !== undefined);
    if (hit) select(hit.object.userData.pick, hit.object.userData.record);
  };
  canvas.onpointercancel = e => { if(!endTouch(e.pointerId))drag=null; };
  // Mouse wheel and touchpad: scroll walks forward/back, sideways scroll
  // strafes, pinch (ctrl+wheel) walks faster, shift+scroll strafes.
  canvas.onwheel = e => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const dx = e.deltaX * unit, dy = e.deltaY * unit;
    if (e.ctrlKey) move(-dy * 0.03, 0);
    else if (e.shiftKey) move(0, (dy || dx) * 0.006);
    else move(-dy * 0.006, dx * 0.006);
  };
  canvas.onkeydown = e => { const k = e.key.toLowerCase(); if (/^(w|a|s|d|q|e| |arrowleft|arrowright|arrowup|arrowdown)$/.test(k)) { e.preventDefault(); auto=false;goal = null; keys.add(k); } };
  canvas.onkeyup = e => { keys.delete(e.key.toLowerCase()); };
  canvas.onblur = () => keys.clear();

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    composer.setSize(w, h); bloom.setSize(w, h);
    for (const m of lineMats) m.resolution.set(w, h);
    dirty = true;
  };
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  // Measure the same perspective-scaled quads Three draws in the text pass.
  // Recompute after camera motion, including pinch, walk and timeline changes.
  function arrangeText(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const visible:{x:number;y:number;rx:number;ry:number;rank:number;object:THREE.Sprite}[]=[];
    const point=new THREE.Vector3(),scale=new THREE.Vector3();
    scene.traverseVisible(o=>{
      if(!(o instanceof THREE.Sprite)||!o.layers.test(camera.layers))return;
      const mat=o.material;
      mat.visible=false;
      if(readingLandmark||mat.opacity<.38)return;
      point.setFromMatrixPosition(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const depth=-point.z;
      if(depth<=camera.near||depth>=camera.far)return;
      scale.setFromMatrixScale(o.matrixWorld);
      const unit=h*.5*camera.projectionMatrix.elements[5]/(mat.sizeAttenuation?depth:1);
      const rx=scale.x*unit*.5,ry=scale.y*unit*.5;
      point.applyMatrix4(camera.projectionMatrix);
      const x=(point.x+1)*w*.5,y=(1-point.y)*h*.5;
      if(ry<8||ry>42||x-rx<4||x+rx>w-4||y-ry<6||y+ry>h-8)return;
      const rank=(mat.sizeAttenuation?0:5)+(o===nowLabel?4:0)+(o.userData.gallery!==undefined?2:0)
        -Math.hypot(point.x,point.y)-depth*.008;
      visible.push({object:o,x,y,rx,ry,rank});
    });
    const kept:typeof visible=[];
    for(const item of visible.sort((a,b)=>b.rank-a.rank)){
      if(kept.length>=(w<800?4:9))break;
      if(kept.some(p=>Math.abs(p.x-item.x)<p.rx+item.rx+12&&Math.abs(p.y-item.y)<p.ry+item.ry+10))continue;
      item.object.material.visible=true;
      kept.push(item);
    }
    canvas.dataset.sceneLabels=String(kept.length);
  }

  // ---------- loop ----------
  function loop(t: number) {
    frame = requestAnimationFrame(loop);
    const dt = THREE.MathUtils.clamp((t-last)/1000,0,.05); last = t;
    if(portrait){
      if(!paused)portraitClock+=dt*(extras.landscape?.story?.pace??1);
      if(dirty||(!paused&&t-lastPortrait>=30)){
        portrait.draw(renderer,camera.aspect,faceYaw,faceZoom,portraitClock,facePitch);
        dirty=false;lastPortrait=t;
      }
      return;
    }
    const live = !paused || goal || keys.size || paths.some(p => clock - p.born < p.grow);
    if (!live && !dirty) return;
    clock += dt;
    if(auto&&!paused){
      progress=Math.min(1,progress+dt/10);
      const u=progress, smooth=THREE.MathUtils.smoothstep;
      const start=Math.max(6,3.85/camera.aspect);
      const z=u<.4?10+start-(start-1.85)*Math.pow(u/.4,1.5):11.85-9.35*(1-Math.pow((1-u)/.6,1.52));
      const arc=Math.sin(Math.PI*u);
      cam.pos.set(.16*arc*Math.sin(u*10),BRAIN_Y-.64*(1-smooth(u,0,.37))+.07*arc*Math.sin(u*13),z);
      cam.yaw=.035*arc*Math.sin(u*9);cam.pitch=.025*arc*Math.sin(u*12);
      if(passage && u>=.505)auto=false;
      if(u>=1)leavePassage();
    }
    step(dt);
    if(inPassage && cam.pos.z<2.55)leavePassage();
    landscape.update(paused ? 0 : clock,inPassage);
    flight.root.visible=inPassage;
    if(inPassage)flight.update(clock,cam.pos.z,camera);
    const tunnel=inPassage&&cam.pos.z>6.2;
    bloom.strength=inPassage ? .26+.54*THREE.MathUtils.smoothstep(cam.pos.z,3,8):.26;
    if (!paused) {
      brain.rotation.y = Math.sin(clock * 0.15) * 0.12;
      const near = THREE.MathUtils.smoothstep(camera.position.distanceTo(brain.position), 2.2, 6);
      shellMat.opacity = (.12 + .38 * near) * (1 + Math.sin(clock * 1.3) * .12);
      haloMat.opacity = 0.12 + Math.sin(clock * 0.9 + 1.1) * 0.04;
      for (const nb of nebulaSprites) {
        nb.angle += nb.speed * dt * 0.1;
        nb.s.position.set(Math.cos(nb.angle) * nb.radius, nb.baseY + Math.sin(clock * 0.07 + nb.angle) * 1.4, Math.sin(nb.angle) * nb.radius);
      }
      synMesh.forEach((m,k)=>{
        const wave = Math.max(0,Math.cos(clock*2.3-k*1.71))**12;
        (m.material as THREE.MeshBasicMaterial).color.set(synapses[k].hub ? "#fff3d8" : synapses[k].color).lerp(new THREE.Color(0xffffff),wave*.82);
      });
      for (const p of pulses) {
        const u = ((clock * p.speed + p.offset) % 1 + 1) % 1;
        p.sprite.position.copy(p.curve().getPointAt(u));
        p.sprite.material.opacity = 0.5 + Math.sin(u * Math.PI) * 0.45;
      }
    }
    if (threads.length) updateThreads();
    for (const p of paths) {
      const age = clock - p.born, f = p.grow ? Math.min(1, age / p.grow) : 1;
      p.line.geometry.setDrawRange(0, Math.max(2, Math.floor(p.n * f)));
      const arr = p.dots.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let k = 0; k < 6; k++) { const u = paused ? k / 6 : ((clock * (p.keep ? 0.08 : 0.25) + k / 6) % 1) * f; const v = p.curve.getPointAt(Math.min(1, u)); arr.setXYZ(k, v.x, v.y, v.z); }
      arr.needsUpdate = true;
    }
    const wp = new THREE.Vector3();
    for (const l of fadeNear) { l.getWorldPosition(wp); const d = wp.distanceTo(cam.pos); l.material.opacity = l.userData.gallery === gallery ? 0 : THREE.MathUtils.clamp((d - 3) / 3, 0, 1); }
    camera.layers.set(tunnel?3:0);
    if(inPassage)camera.layers.enable(3);
    composer.render();
    if(inPassage||projected.length)annotate();
    // Labels on top, crisp and un-bloomed.
    renderer.autoClear = false;
    camera.layers.set(tunnel?4:TEXT_LAYER);
    if(!tunnel)arrangeText();
    const bg = scene.background;
    scene.background = null; // a background here would repaint over the bloomed frame
    renderer.clearDepth();
    renderer.render(scene, camera);
    scene.background = bg;
    renderer.autoClear = true;
    camera.layers.set(0);
    canvas.dataset.ready = "1";
    dirty = false;
  }
  frame = requestAnimationFrame(loop);

  return {
    portrait:(fit:Parameters<typeof portraitScene>[0])=>{
      closePortrait();leavePassage();goal=null;keys.clear();
      portrait=portraitScene(fit,plan.primary,shellGeo);faceYaw=0;faceZoom=0;facePitch=0;portraitClock=0;dirty=true;
    },
    chapter:(active:boolean)=>{readingLandmark=active;dirty=true},
    adjustFace:(yaw:number,zoom:number,pitch=0)=>{facePitch=pitch;faceYaw=yaw;faceZoom=zoom;dirty=true},
    closePortrait,
    visit:(index:number)=>{
      const gate=landscape.gates[index];
      if(!gate)return;
      leavePassage();keys.clear();
      goal=lookFrom(gate.eye,gate.target);
      if(reduced){cam.pos.copy(goal.pos);cam.yaw=goal.yaw;cam.pitch=goal.pitch;goal=null}
      dirty=true;
    },
    walk: (forward:number,side:number)=>move(forward,side),
    fly,
    light:(index:number|null,related:number[])=>{flight.highlight(index,related);dirty=true},
    enter:()=>{leavePassage();goal=lookFrom(new THREE.Vector3(0,BRAIN_Y,2.5),brain.position)},
    focus,
    show,
    surface: (on: boolean) => { if(!on&&inPassage){leavePassage();goal=lookFrom(new THREE.Vector3(0,BRAIN_Y,3.1),brain.position)} shell.visible = halo.visible = haloLines.visible = innerLines.visible = on; core.material.opacity = on ? 0.18 : 0.55; canvas.dataset.surface = on ? "cortex" : "network"; dirty = true; },
    pause: (on: boolean) => { paused = on || reduced; dirty = true; },
    hold: (k: string) => { auto=false;goal = null; keys.add(k); },
    time,
    timeSpan: () => span,
    release: () => keys.clear(),
    dispose: () => {
      badges.forEach(b=>b.remove());cancelAnimationFrame(frame); ro.disconnect();
      canvas.onpointerdown = canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = canvas.oncontextmenu = null;
      canvas.onwheel = canvas.onkeydown = canvas.onkeyup = canvas.onblur = null;
      scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(mm => { (mm as THREE.SpriteMaterial).map?.dispose(); mm.dispose(); }); });
      closePortrait();landscape.dispose();dot.dispose(); nebula.dispose(); composer.dispose(); renderer.dispose();
    },
  };
}
