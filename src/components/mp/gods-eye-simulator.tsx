// God's Eye Simulator — built into Mindprint
//
// Canvas-based 3D meeting rehearsal (ported from the God's Eye mockup), driven by
// live Mindprint data: subject, objections, friction, proof, decision traits and
// evidence. Dark space aesthetic: #01060b→#062230, cyan #36dcff, green #4be3a0,
// amber #ffb300, red #ff453a. Fonts: Inter + JetBrains Mono.

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Copy, Play, Pause, RefreshCw, Clipboard } from "lucide-react";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { Panel } from "@/components/mp/kit";
import { cn } from "@/lib/utils";

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Data model (mirrors the God's Eye mockup, populated from Mindprint)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type SegmentKey = "OPEN" | "PROBLEM" | "OFFER" | "PROOF" | "ASK";
export type Reaction = "g" | "a" | "r"; // green / amber / red

export interface TalkOption {
  id: string;
  short: string;
  full: string;
  d: [number, number]; // [trustDelta, convictionDelta]
  r: Reaction;
  says: string;
  cite: string;
  fix?: string;
  ask?: [string, string];
  bring?: string;
}

export interface SegmentDef {
  k: SegmentKey;
  full: string;
  opts: TalkOption[];
}

const CK_G = [40, 80, 120, 160, 200];
const CK_END = 228;
const CK_T0 = 55;
const CK_C0 = 40;
const CK_RC: Record<Reaction, string> = { g: "#4be3a0", a: "#ffb300", r: "#ff453a" };
const CK_SEG_LABELS: Record<number, string> = { 0: "OPEN", 1: "PROBLEM", 2: "OFFER", 3: "PROOF", 4: "ASK" };

function ckX(z: number) { return 3 * Math.sin(z / 30); }
function ckH(x: number, z: number) {
  const d = x - ckX(z);
  return 9 * (1 - Math.exp(-d * d / 260)) + 0.8 * Math.sin(0.33 * x) * Math.cos(0.19 * z) + 0.45 * Math.sin(0.8 * x + 0.37 * z) - 0.9;
}
function ckSm(x: number) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
function ckAlt(c: number) { return 0.7 + Math.max(0, c) / 100 * 7.5; }

function buildSegments(mp: Mindprint): SegmentDef[] {
  const name = mp.subject.name;
  const company = mp.subject.company;
  const cite = (i: number) => (mp.evidence[i]?.sourceName || `Source ${i + 1}`);

  const segs: SegmentDef[] = [
    {
      k: "OPEN",
      full: "Company intro and client logos",
      opts: [
        {
          id: "o1", short: "Company intro", full: "Company intro and client logos",
          d: [-2, -6], r: "a",
          says: `"What does this do to my cost per load?"`,
          cite: cite(0),
          fix: "Skip the intro. Open with her number.",
        },
        {
          id: "o2", short: "Cost of delay", full: `Cost of delay at ${company}`,
          d: [4, 12], r: "g",
          says: `"Show me how you got that number."`,
          cite: cite(1),
          ask: ["How did you get that figure?", "Dwell hours × loads × cost per hour, on one slide."],
          bring: "The $/week math on one slide",
        },
        {
          id: "o3", short: "Ask her goals", full: `Ask about ${name}'s cost goals for next quarter`,
          d: [6, 4], r: "g",
          says: `"Cost per load down 6% by Q3."`,
          cite: cite(2),
        },
      ],
    },
    {
      k: "PROBLEM",
      full: "Visibility gaps across the network",
      opts: [
        {
          id: "p1", short: "Network gaps", full: "Visibility gaps across the network",
          d: [-3, -8], r: "r",
          says: `"Big-bang fixes are how you lose a quarter."`,
          cite: cite(0),
          fix: "Name one lane, not the network.",
        },
        {
          id: "p2", short: "Worst lane", full: "The one lane with the worst dwell time",
          d: [3, 10], r: "g",
          says: `"That is lane 7. I know it."`,
          cite: cite(1),
          ask: ["Why that lane first?", "Highest dwell hours and a site lead who will run it."],
        },
      ],
    },
    {
      k: "OFFER",
      full: "Rollout across all lanes",
      opts: [
        {
          id: "f1", short: "90-day rollout", full: "90-day rollout across all lanes",
          d: [-4, -14], r: "r",
          says: `"We pilot in one lane first."`,
          cite: cite(0),
          fix: "Cut it to a 30-day pilot in one lane.",
        },
        {
          id: "f2", short: "30-day pilot", full: "30-day pilot in one lane, with a rollback plan",
          d: [5, 14], r: "g",
          says: `"What if cost per load does not move?"`,
          cite: cite(1),
          ask: ["What if cost per load does not move?", "Rollback in one day, no fee if the number does not move."],
          bring: "A one-page rollback plan",
        },
      ],
    },
    {
      k: "PROOF",
      full: "Live dashboard demo",
      opts: [
        {
          id: "r1", short: "Dashboard demo", full: "Live dashboard demo",
          d: [2, 6], r: "g",
          says: `"I want to see it with my own data."`,
          cite: cite(1),
        },
        {
          id: "r2", short: "Case study", full: "Customer case study with ROI",
          d: [1, 4], r: "a",
          says: `"How did they measure it?"`,
          cite: cite(2),
        },
      ],
    },
    {
      k: "ASK",
      full: "Next step and decision timeline",
      opts: [
        {
          id: "a1", short: "Working session", full: "Propose a working session with their operators",
          d: [3, 8], r: "g",
          says: `"Who else needs to be in that room?"`,
          cite: cite(0),
        },
        {
          id: "a2", short: "Send a proposal", full: "Send a proposal and follow up next week",
          d: [-1, -2], r: "a",
          says: `"We'll review it and get back to you."`,
          cite: cite(1),
        },
      ],
    },
  ];

  // Adapt from Mindprint friction labels.
  const friction = modelFriction(mp);
  if (friction.length > 0) {
    segs[1].opts[0].full = `${friction[0]} across the network`;
    segs[1].opts[0].says = `"That's been a problem for us."`;
  }
  return segs;
}

function modelFriction(mp: Mindprint): string[] {
  // Read friction-like signals from evidence/source names as a lightweight proxy.
  return mp.evidence
    .slice(0, 3)
    .map((e) => e.sourceName)
    .filter((s) => /(risk|blocker|concern|objection|gap|delay)/i.test(s));
}

function ckPlan(choice: Record<SegmentKey, string>, segs: SegmentDef[]) {
  const opts = segs.map((s) => s.opts.find((o) => o.id === choice[s.k]) || s.opts[0]);
  let tr = CK_T0, cv = CK_C0;
  const cum: [number, number][] = [];
  let lost = -1;
  opts.forEach((o, i) => {
    tr += o.d[0]; cv += o.d[1]; cum.push([tr, cv]);
    if (lost < 0 && cv <= 10) lost = i;
  });
  const fc = Math.max(0, Math.min(100, cv));
  const p = lost >= 0 ? 0.04 : 0.06 + 0.77 / (1 + Math.exp(-(fc - 60) / 9));
  return { opts, cum, lost, trust: Math.max(0, Math.min(100, tr)), conv: lost >= 0 ? Math.max(0, cum[lost][1]) : fc, p };
}
function ckConvAt(plan: ReturnType<typeof ckPlan>, z: number) {
  let c = CK_C0;
  for (let i = 0; i < 5; i++) {
    if (plan.lost >= 0 && i > plan.lost) break;
    c += plan.opts[i].d[1] * ckSm((z - (CK_G[i] - 7)) / 14);
  }
  return c;
}
function ckTrustAt(plan: ReturnType<typeof ckPlan>, z: number) {
  let c = CK_T0;
  for (let i = 0; i < 5; i++) {
    if (plan.lost >= 0 && i > plan.lost) break;
    c += plan.opts[i].d[0] * ckSm((z - (CK_G[i] - 7)) / 14);
  }
  return c;
}
function ckY(plan: ReturnType<typeof ckPlan>, z: number) {
  let y = ckAlt(ckConvAt(plan, z));
  if (plan.lost >= 0) {
    const g = CK_G[plan.lost];
    y = y * (1 - ckSm((z - g) / 22)) + (ckH(ckX(z), z) - 0.2) * ckSm((z - g) / 22);
  }
  return y;
}
function ckEndZ(plan: ReturnType<typeof ckPlan>) {
  return plan.lost >= 0 ? CK_G[plan.lost] + 22 : CK_END;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// React component
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export interface GodsEyeSimulatorProps {
  mp: Mindprint;
  model: Model;
}

export function GodsEyeSimulator({ mp, model }: GodsEyeSimulatorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const frameRef = useRef<((t: number) => void) | null>(null);
  const lastRef = useRef(performance.now());
  const segsRef = useRef<SegmentDef[]>(buildSegments(mp));
  const passedRef = useRef<{ [key: string]: boolean }>({});

  // Mutable state synced from React state so the animation loop reads fresh values.
  const stRef = useRef<{
    choice: Record<SegmentKey, string>;
    running: boolean;
    speed: number;
    outcome: string | null;
    copied: boolean;
    focus: number;
  }>({
    choice: { OPEN: "o2", PROBLEM: "p2", OFFER: "f2", PROOF: "r1", ASK: "a1" },
    running: false,
    speed: 1,
    outcome: null,
    copied: false,
    focus: -1,
  });
  const sRef = useRef(0);
  const subRef = useRef<{ i: number; t: number } | null>(null);
  const ovRef = useRef(1);

  const [st, setSt] = useState(stRef.current);
  const [s, setS] = useState(0);
  const [sub, setSub] = useState<{ i: number; t: number } | null>(null);
  const [ov, setOv] = useState(1);

  // Keep refs in sync with state.
  useEffect(() => {
    stRef.current = st;
    sRef.current = s;
    subRef.current = sub;
    ovRef.current = ov;
  }, [st, s, sub, ov]);

  const plan = useMemo(() => ckPlan(st.choice, segsRef.current), [st.choice]);
  const endZ = ckEndZ(plan);
  const cNow = ckConvAt(plan, s / 16 * endZ);
  const tNow = ckTrustAt(plan, s / 16 * endZ);
  const pNow = plan.p;

  // ---- Animation loop (RAF set up once, reads from refs) ----
  const frame = useCallback((t: number) => {
    const cv = canvasRef.current;
    if (!cv) return;
    const last = lastRef.current;
    const dt = Math.min(0.05, (t - last) / 1000);
    lastRef.current = t;
    const W = cv.clientWidth, Hh = cv.clientHeight;
    if (!W || !Hh) { rafRef.current = requestAnimationFrame(frame); return; }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Hh * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr);
    }
    const pState = stRef.current;
    const v = vRef.current;
    const curPlan = ckPlan(pState.choice, segsRef.current);
    const curEndZ = ckEndZ(curPlan);
    if (pState.running && !pState.outcome) {
      const ns = Math.min(1, sRef.current + dt * pState.speed / 16);
      sRef.current = ns;
      setS(ns);
    }
    const z = sRef.current / 16 * curEndZ;

    // ---- segment events ----
    for (let gi = 0; gi < 5; gi++) {
      if (curPlan.lost >= 0 && gi > curPlan.lost) break;
      if (z >= CK_G[gi] && !passedRef.current[gi]) {
        passedRef.current[gi] = true;
        const ev = { i: gi, t };
        subRef.current = ev;
        setSub(ev);
      }
    }
    if (sRef.current / 16 >= 1 && !pState.outcome) {
      const oc = curPlan.lost >= 0 ? 'no' : (curPlan.conv >= 75 ? 'yes' : (curPlan.conv >= 35 ? 'maybe' : 'no'));
      stRef.current = { ...stRef.current, outcome: oc, running: false };
      setSt({ ...stRef.current });
    }
    const ovT = (!pState.running && sRef.current / 16 === 0) ? 1 : 0;
    ovRef.current += (ovT - ovRef.current) * 0.05;
    const ovVal = ovRef.current;

    // ---- camera ----
    const px = ckX(z), py = ckY(curPlan, z);
    const dx = ckX(z + 2) - ckX(z - 2);
    const hd = Math.atan2(dx, 4) * (1 - ovVal);
    const dd2 = ckX(z + 6) - 2 * ckX(z) + ckX(z - 6);
    const roll = Math.max(-0.4, Math.min(0.4, -dd2 * 0.9)) * (1 - ovVal);
    const dy = ckY(curPlan, z + 3) - ckY(curPlan, z - 3);
    const climb = Math.atan2(dy, 6) * (1 - ovVal);
    v.lx += (v.tlx + v.hx * 0.2 - v.lx) * 0.08;
    v.ly += (v.tly - v.hy * 0.08 - v.ly) * 0.08;
    const ex = 1 + 1.6 * ovVal;
    const endZ0 = ckEndZ(curPlan);
    const zm = endZ0 * 0.42;
    const xm = ckX(zm);
    const oxp = xm + 78, oyp = 44, ozp = zm - 80;
    const x = px + (oxp - px) * ovVal;
    const y = py * ex + (oyp - py * ex) * ovVal;
    const zc = z + (ozp - z) * ovVal;
    const oyaw = Math.atan2(xm - oxp, zm - ozp);
    const opit = Math.atan2(4 * ex - oyp, Math.sqrt((xm - oxp) * (xm - oxp) + (zm - ozp) * (zm - ozp)));
    const yaw = hd + (oyaw - hd) * ovVal + v.lx;
    const pit = (-0.04 + climb * 0.6) * (1 - ovVal) + opit * ovVal + v.ly;
    const cyw = Math.cos(yaw), syw = Math.sin(yaw);
    const cpt = Math.cos(pit), spt = Math.sin(pit);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const LP = 404, RP = 372;
    const CX = LP + (W - LP - RP) / 2;
    const CY = Hh * 0.45;
    const F = Hh * 0.95 * (1 - 0.5 * ovVal);
    const P = [0, 0, 0];
    const cam = (wx: number, wy: number, wz: number) => {
      const ddx = wx - x, ddy = wy * ex - y, ddz = wz - zc;
      const x1 = ddx * cyw - ddz * syw, z1 = ddx * syw + ddz * cyw;
      const y2 = ddy * cpt - z1 * spt, z2 = ddy * spt + z1 * cpt;
      const x3 = x1 * cr - y2 * sr, y3 = x1 * sr + y2 * cr;
      P[0] = CX + x3 / z2 * F;
      P[1] = CY - y3 / z2 * F;
      P[2] = z2;
      return z2 > 0.4;
    };
    const ctx = cv.getContext('2d');
    if (!ctx) { rafRef.current = requestAnimationFrame(frame); return; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);

    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, Hh);
    sky.addColorStop(0, '#01060b'); sky.addColorStop(0.45, '#062230');
    sky.addColorStop(0.6, '#04131b'); sky.addColorStop(1, '#010407');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, Hh);

    cam(x + Math.sin(yaw) * 4000, 0, zc + Math.cos(yaw) * 4000);
    const hzY = P[1];
    const hg = ctx.createLinearGradient(0, hzY - 60, 0, hzY + 40);
    hg.addColorStop(0, 'rgba(54,220,255,0)'); hg.addColorStop(0.7, 'rgba(54,220,255,0.14)');
    hg.addColorStop(1, 'rgba(54,220,255,0)');
    ctx.fillStyle = hg; ctx.fillRect(0, hzY - 60, W, 100);

    // stars (procedural, stable)
    const R = (seed: number) => { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
    const r = R(5);
    ctx.fillStyle = '#cfefff';
    for (let si = 0; si < 260; si++) {
      const sv = [r() * 6.283, r() * 0.5, r()];
      const sxp = ((sv[0] - yaw) % 6.283 + 6.283) % 6.283;
      if (sxp > 3.1) continue;
      ctx.globalAlpha = 0.25 + sv[2] * 0.5;
      ctx.fillRect(sxp / 3.1 * W * 1.6 - W * 0.3, hzY - 40 - sv[1] * Hh * 0.8, 1.2, 1.2);
    }

    // terrain (hidden-line rows)
    const z0 = Math.floor((zc + ovVal * 70) / 3) * 3;
    const xc = Math.round((x - ovVal * 70) / 3) * 3;
    const ROWS = 50 + Math.round(ovVal * 30);
    const COLS = 24;
    let prev: ([number, number] | null)[] | null = null;
    for (let rr = ROWS; rr >= 1; rr--) {
      const zz = z0 + rr * 3;
      const pts: ([number, number] | null)[] = [];
      const fade = Math.pow(1 - rr / (ROWS + 2), 1.3);
      for (let c = -COLS; c <= COLS; c++) {
        const wx = xc + c * 3;
        pts.push(cam(wx, ckH(wx, zz), zz) ? [P[0], P[1]] : null);
      }
      if (prev) {
        ctx.strokeStyle = '#36dcff';
        ctx.globalAlpha = 0.26 * fade;
        ctx.beginPath();
        for (let c1 = 0; c1 < pts.length; c1++) {
          const point = pts[c1];
          const previousPoint = prev[c1];
          if (point && previousPoint) {
            ctx.moveTo(previousPoint[0], previousPoint[1]);
            ctx.lineTo(point[0], point[1]);
          }
        }
        ctx.stroke();
      }
      let first = -1, last = -1;
      for (let c3 = 0; c3 < pts.length; c3++) if (pts[c3]) { if (first < 0) first = c3; last = c3; }
      if (first >= 0) {
        ctx.globalAlpha = 1 - ovVal;
        ctx.fillStyle = rr > 34 ? '#020b11' : '#03111a';
        ctx.beginPath();
        ctx.moveTo(pts[first]![0], Hh + 10);
        for (let c4 = first; c4 <= last; c4++) if (pts[c4]) ctx.lineTo(pts[c4]![0], pts[c4]![1]);
        ctx.lineTo(pts[last]![0], Hh + 10);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#36dcff';
        ctx.globalAlpha = 0.6 * fade * (1 - 0.6 * ovVal);
        ctx.beginPath();
        let s1 = false;
        for (let c5 = first; c5 <= last; c5++) { if (!pts[c5]) { s1 = false; continue; } if (!s1) { ctx.moveTo(pts[c5]![0], pts[c5]![1]); s1 = true; } else ctx.lineTo(pts[c5]![0], pts[c5]![1]); }
        ctx.stroke();
      }
      prev = pts;
    }

    // decision levels
    const levels: [number, string, string][] = [[20, '#ff453a', 'NO ZONE · CONVICTION < 20'], [75, '#4be3a0', 'YES ALTITUDE · CONVICTION 75']];
    levels.forEach((lv) => {
      const ly = ckAlt(lv[0]);
      ctx.strokeStyle = lv[1];
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1;
      let lab: [number, number] | null = null;
      const kmax = ovVal > 0.5 ? 20 : 10;
      for (let k = 1; k <= kmax; k++) {
        const lz = (ovVal > 0.5 ? 0 : Math.ceil(zc / 12) * 12) + k * 12;
        const lx0 = ckX(lz);
        if (!cam(lx0 - 5, ly, lz)) continue;
        const ax = P[0], ay = P[1];
        cam(lx0 + 5, ly, lz);
        ctx.globalAlpha = ovVal > 0.5 ? 0.45 : 0.5 * (1 - k / 11);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(P[0], P[1]);
        ctx.stroke();
        if (k === 2) lab = [ax, ay];
      }
      ctx.setLineDash([]);
      if (lab) {
        ctx.globalAlpha = 0.85;
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.fillStyle = lv[1];
        try { ctx.letterSpacing = '1.4px'; } catch {}
        ctx.textAlign = 'right';
        ctx.fillText(lv[2], Math.max(LP + 200, lab[0] - 8), lab[1] + 3);
        ctx.textAlign = 'left';
        try { ctx.letterSpacing = '0px'; } catch {}
      }
    });

    // flight path ribbon
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    const segCol = (zz: number) => {
      let col = '#36dcff';
      for (let i = 0; i < 5; i++)
        if (zz >= CK_G[i] && !(curPlan.lost >= 0 && i > curPlan.lost))
          col = CK_RC[curPlan.opts[i].r];
      if (curPlan.lost >= 0 && zz > CK_G[curPlan.lost]) col = '#ff453a';
      return col;
    };
    let prevP: [number, number] | null = null;
    const rzStart = ovVal > 0.5 ? 0 : Math.ceil(zc + 1);
    for (let rz = rzStart; rz <= curEndZ; rz += 1.5) {
      const ok = cam(ckX(rz), ckY(curPlan, rz), rz);
      const col = segCol(rz);
      if (ok && prevP) {
        ctx.strokeStyle = col;
        ctx.globalAlpha = rz < z ? 0.25 : 0.9;
        ctx.beginPath();
        ctx.moveTo(prevP[0], prevP[1]);
        ctx.lineTo(P[0], P[1]);
        ctx.stroke();
      }
      prevP = ok ? [P[0], P[1]] : null;
    }

    // drop lines
    ctx.lineWidth = 1;
    const dzStart = ovVal > 0.5 ? 0 : Math.ceil(zc / 8) * 8;
    for (let dz = dzStart; dz <= curEndZ; dz += 8) {
      const dxp = ckX(dz), dyp = ckY(curPlan, dz);
      if (!cam(dxp, dyp, dz)) continue;
      const ax2 = P[0], ay2 = P[1];
      if (!cam(dxp, ckH(dxp, dz), dz)) continue;
      ctx.strokeStyle = segCol(dz);
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.moveTo(ax2, ay2);
      ctx.lineTo(P[0], P[1]);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';

    // gates
    for (let g = 4; g >= 0; g--) {
      const gz = CK_G[g];
      if (ovVal < 0.5 && (gz < z + 1 || gz - z > 190)) continue;
      if (curPlan.lost >= 0 && g > curPlan.lost) continue;
      const o = curPlan.opts[g];
      const gc = CK_RC[o.r];
      const gx = ckX(gz), gy = ckY(curPlan, gz);
      const C = [[-2.2, -1.4], [2.2, -1.4], [2.2, 1.4], [-2.2, 1.4]];
      const pts2: [number, number][] = [];
      let okg = true;
      C.forEach((cc) => { if (!cam(gx + cc[0], gy + cc[1], gz)) okg = false; pts2.push([P[0], P[1]]); });
      if (!okg) continue;
      const foc = pState.focus === g;
      const fade2 = ovVal > 0.5 ? 1 : Math.min(1, (190 - (gz - z)) / 50);
      let nextG = -1;
      for (let q = 0; q < 5; q++) if (nextG < 0 && CK_G[q] > z) nextG = q;
      ctx.globalAlpha = fade2;
      ctx.strokeStyle = gc;
      ctx.lineWidth = foc ? 3 : 2;
      ctx.shadowColor = gc;
      ctx.shadowBlur = foc ? 18 : 10;
      ctx.beginPath();
      pts2.forEach((p, k) => { if (k === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
      ctx.closePath();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = fade2 * 0.1;
      ctx.fillStyle = gc;
      ctx.fill();
      ctx.lineWidth = 1;
      const gw = pts2[1][0] - pts2[0][0];
      const fs = Math.max(9, Math.min(13, gw / 10));
      if (ovVal < 0.5 && g !== nextG && !foc) continue;
      ctx.globalAlpha = fade2;
      ctx.fillStyle = gc;
      ctx.textAlign = 'center';
      ctx.font = '700 ' + fs + 'px "JetBrains Mono", monospace';
      try { ctx.letterSpacing = '1.2px'; } catch {}
      ctx.fillText('0' + (g + 1) + ' ' + CK_SEG_LABELS[g] + ' · ' + o.short.toUpperCase(), (pts2[2][0] + pts2[3][0]) / 2, pts2[3][1] - 8);
      try { ctx.letterSpacing = '0px'; } catch {}
      ctx.textAlign = 'left';
      if (o.r === 'r') {
        const plx = gx + 3.4;
        if (cam(plx, ckH(plx, gz), gz)) {
          const b0 = [P[0], P[1]];
          cam(plx, gy + 3.5, gz);
          const grd = ctx.createLinearGradient(b0[0], b0[1], P[0], P[1]);
          grd.addColorStop(0, 'rgba(255,69,58,0.9)'); grd.addColorStop(1, 'rgba(255,69,58,0)');
          ctx.globalAlpha = fade2;
          ctx.strokeStyle = grd;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(b0[0], b0[1]);
          ctx.lineTo(P[0], P[1]);
          ctx.stroke();
          ctx.lineWidth = 1;
          ctx.fillStyle = '#ff453a';
          ctx.font = '700 10px "JetBrains Mono", monospace';
          ctx.fillText('OBJECTION · ' + o.cite.split(' · ')[0], P[0] + 8, P[1] + 12);
        }
      }
    }

    // decision gate
    if (curPlan.lost < 0 && (ovVal > 0.5 || CK_END - z < 190)) {
      const tx = ckX(CK_END), ty = ckY(curPlan, CK_END);
      let okt = true;
      ctx.strokeStyle = curPlan.conv >= 75 ? '#4be3a0' : '#ffb300';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let a = 0; a <= 48; a++) {
        const an = a / 48 * 6.283;
        if (!cam(tx + Math.cos(an) * 3, ty + Math.sin(an) * 3, CK_END)) okt = false;
        if (a === 0) ctx.moveTo(P[0], P[1]); else ctx.lineTo(P[0], P[1]);
      }
      if (okt) {
        ctx.globalAlpha = 0.9;
        ctx.shadowColor = ctx.strokeStyle as string;
        ctx.shadowBlur = 14;
        ctx.stroke();
        ctx.shadowBlur = 0;
        cam(tx, ty + 3.8, CK_END);
        ctx.fillStyle = ctx.strokeStyle as string;
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('DECISION', P[0], P[1]);
        ctx.textAlign = 'left';
      }
      ctx.lineWidth = 1;
    }

    // ===== HUD =====
    const ink = 'rgba(0,255,255,0.66)';
    const hot = 'rgba(240,252,250,0.95)';
    const dim = 'rgba(178,214,212,0.62)';
    const font = (sz: number, w = 500) => (w || 500) + ' ' + sz + 'px "JetBrains Mono", ui-monospace, monospace';
    const txt = (str: string, x0: number, y0: number, sz: number, c: string, al: CanvasTextAlign = 'left', w = 400, ls = 1.6) => {
      ctx.font = font(sz, w);
      ctx.textAlign = al;
      ctx.fillStyle = c;
      try { ctx.letterSpacing = ls + 'px'; } catch {}
      ctx.shadowColor = c;
      ctx.shadowBlur = 5;
      ctx.fillText(str, x0, y0);
      ctx.shadowBlur = 0;
      try { ctx.letterSpacing = '0px'; } catch {}
      ctx.textAlign = 'left';
    };
    ctx.globalAlpha = 1;

    let curSeg = -1;
    for (let i2 = 0; i2 < 5; i2++) if (z >= CK_G[i2] - 20) curSeg = i2;
    const hudA = 1 - ovVal * 0.75;

    // reticle
    const RR = Math.min(Hh * 0.25, (W - LP - RP) * 0.3);
    ctx.globalAlpha = 0.5 * hudA;
    ctx.strokeStyle = ink;
    ctx.beginPath();
    ctx.arc(CX, CY, RR, 0, 6.283);
    ctx.stroke();
    ctx.beginPath();
    for (let tk = 0; tk < 72; tk++) {
      const ta = tk / 72 * 6.283;
      const l = tk % 6 === 0 ? 9 : 4;
      ctx.moveTo(CX + Math.cos(ta) * RR, CY + Math.sin(ta) * RR);
      ctx.lineTo(CX + Math.cos(ta) * (RR - l), CY + Math.sin(ta) * (RR - l));
    }
    ctx.stroke();

    // flight path marker
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(-roll);
    ctx.globalAlpha = 0.7 * hudA;
    const hy0 = pit * 57.3 * RR / 32;
    ctx.beginPath();
    ctx.moveTo(-RR * 0.95, hy0);
    ctx.lineTo(-RR * 0.14, hy0);
    ctx.moveTo(RR * 0.14, hy0);
    ctx.lineTo(RR * 0.95, hy0);
    for (let k2 = -2; k2 <= 2; k2++) {
      if (!k2) continue;
      const yy = hy0 - k2 * RR / 3.4;
      ctx.moveTo(-RR * 0.36, yy);
      ctx.lineTo(-RR * 0.16, yy);
      ctx.moveTo(RR * 0.16, yy);
      ctx.lineTo(RR * 0.36, yy);
    }
    ctx.stroke();
    ctx.restore();

    if (cam(ckX(z + 26), ckY(curPlan, z + 26), z + 26)) {
      const fcol = segCol(z + 26);
      ctx.globalAlpha = hudA;
      ctx.strokeStyle = fcol;
      ctx.lineWidth = 2;
      ctx.shadowColor = fcol;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(P[0], P[1], 8, 0, 6.283);
      ctx.moveTo(P[0] - 22, P[1]);
      ctx.lineTo(P[0] - 8, P[1]);
      ctx.moveTo(P[0] + 8, P[1]);
      ctx.lineTo(P[0] + 22, P[1]);
      ctx.moveTo(P[0], P[1] - 8);
      ctx.lineTo(P[0], P[1] - 16);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1;
    }

    // callsign
    txt('REHEARSAL 0412', LP + 16, 96, 22, hot, 'left', 600, 2);
    txt(`${mp.subject.name} · ${mp.subject.headline}`, LP + 16, 116, 10, dim);
    txt(ovVal > 0.5 ? 'FLIGHT PLAN · PREDICTED FROM MINDPRINT EVIDENCE'
      : (curSeg >= 0 ? `SEGMENT 0${curSeg + 1} / 05 · ${segsRef.current[curSeg].k}`
        : 'TAKEOFF'), LP + 16, 134, 10, ink);
    txt(`${pState.speed}× ${pState.outcome ? 'DONE' : (pState.running ? 'LIVE' : (sRef.current > 0 ? 'PAUSED' : 'PLAN'))}`,
      W - RP - 70, 96, 18, '#36dcff', 'right', 600, 2);

    // conviction altimeter tape
    const TX = W - RP - 54, TY0 = 160, TY1 = Hh - 190;
    const tyOf = (c: number) => TY1 - (TY1 - TY0) * c / 100;
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = 'rgba(2,10,14,0.7)';
    ctx.fillRect(TX - 2, TY0, 26, TY1 - TY0);
    ctx.fillStyle = 'rgba(75,227,160,0.22)';
    ctx.fillRect(TX - 2, TY0, 26, tyOf(75) - TY0);
    ctx.fillStyle = 'rgba(255,69,58,0.22)';
    ctx.fillRect(TX - 2, tyOf(20), 26, TY1 - tyOf(20));
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.6;
    ctx.strokeRect(TX - 2, TY0, 26, TY1 - TY0);
    ctx.beginPath();
    for (let c6 = 0; c6 <= 100; c6 += 10) {
      ctx.moveTo(TX - 2, tyOf(c6));
      ctx.lineTo(TX + (c6 % 50 === 0 ? 10 : 5), tyOf(c6));
    }
    ctx.stroke();
    txt('CONVICTION', TX + 11, TY0 - 10, 9, dim, 'center');
    txt('YES', TX + 32, tyOf(88) + 3, 9, '#4be3a0', 'left');
    txt('NO', TX + 32, tyOf(10) + 3, 9, '#ff453a', 'left');
    const fcv = curPlan.conv;
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#ffb300';
    ctx.beginPath();
    ctx.moveTo(TX - 4, tyOf(fcv));
    ctx.lineTo(TX - 12, tyOf(fcv) - 5);
    ctx.lineTo(TX - 12, tyOf(fcv) + 5);
    ctx.fill();
    txt('END ' + Math.round(fcv), TX - 16, tyOf(fcv) + 3, 9, '#ffb300', 'right');

    const cy0 = tyOf(Math.max(0, Math.min(100, cNow)));
    ctx.fillStyle = '#020407';
    ctx.strokeStyle = hot;
    ctx.globalAlpha = 1;
    ctx.fillRect(TX - 10, cy0 - 12, 44, 24);
    ctx.strokeRect(TX - 10, cy0 - 12, 44, 24);
    txt(String(Math.round(Math.max(0, cNow))), TX + 12, cy0 + 5, 13, hot, 'center', 600, 0);

    // subtitle
    if (subRef.current && t - subRef.current.t < 3200 / pState.speed) {
      const so = curPlan.opts[subRef.current.i];
      const sc = CK_RC[so.r];
      const sa = Math.min(1, (3200 / pState.speed - (t - subRef.current.t)) / 500);
      const bw = Math.min(560, W - LP - RP - 60);
      const bx = CX - bw / 2;
      const byy = Hh - 238;
      ctx.globalAlpha = 0.9 * sa;
      ctx.fillStyle = 'rgba(2,6,9,0.88)';
      ctx.fillRect(bx, byy, bw, 70);
      ctx.strokeStyle = sc;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, byy, bw, 70);
      ctx.globalAlpha = sa;
      txt(`0${subRef.current.i + 1} ${CK_SEG_LABELS[subRef.current.i]} · ${so.short.toUpperCase()}  ${so.d[1] >= 0 ? '+' : ''}${so.d[1]}`,
        bx + 14, byy + 20, 10, sc, 'left', 700);
      ctx.font = '500 14px Inter, system-ui, sans-serif';
      ctx.fillStyle = hot;
      ctx.fillText('She will likely say: ' + so.says, bx + 14, byy + 42);
      txt('FROM ' + so.cite, bx + 14, byy + 60, 9, dim);
      ctx.lineWidth = 1;
    }

    // readouts
    const rby = Hh - 118;
    ctx.globalAlpha = 1;
    txt('TRUST', CX - 140, rby - 22, 10, dim, 'center');
    txt(String(Math.round(Math.max(0, tNow))), CX - 140, rby + 6, 28, hot, 'center', 500, 1);
    txt('P(YES) IF YOU RUN THIS', CX, rby - 22, 10, dim, 'center');
    txt(Math.round(pNow * 100) + '%', CX, rby + 8, 34, pNow >= 0.6 ? '#4be3a0' : (pNow >= 0.3 ? '#ffb300' : '#ff453a'), 'center', 600, 1);
    txt('CONVICTION', CX + 140, rby - 22, 10, dim, 'center');
    txt(String(Math.round(Math.max(0, cNow))), CX + 140, rby + 6, 28, cNow < 20 ? '#ff453a' : hot, 'center', 500, 1);

    // segment timeline
    const tl0 = CX - 230, tl1 = CX + 230, tly = Hh - 62;
    for (let sgi = 0; sgi < 5; sgi++) {
      const a0 = tl0 + (tl1 - tl0) * (sgi / 5);
      const a1 = tl0 + (tl1 - tl0) * ((sgi + 1) / 5) - 4;
      const so2 = curPlan.opts[sgi];
      const dead = curPlan.lost >= 0 && sgi > curPlan.lost;
      ctx.globalAlpha = dead ? 0.2 : 0.85;
      ctx.fillStyle = CK_RC[so2.r];
      ctx.fillRect(a0, tly - 3, a1 - a0, 6);
      txt(CK_SEG_LABELS[sgi], (a0 + a1) / 2, tly + 18, 9,
        dead ? 'rgba(178,214,212,0.3)' : dim, 'center');
    }
    const cur = tl0 + (tl1 - tl0) * Math.min(1, z / curEndZ);
    ctx.globalAlpha = 1;
    ctx.fillStyle = hot;
    ctx.beginPath();
    ctx.moveTo(cur, tly - 6);
    ctx.lineTo(cur - 5, tly - 13);
    ctx.lineTo(cur + 5, tly - 13);
    ctx.fill();

    // outcome overlay
    if (pState.outcome) {
      const oc2 = pState.outcome;
      const col2 = oc2 === 'yes' ? '#4be3a0' : (oc2 === 'maybe' ? '#ffb300' : '#ff453a');
      const ow = Math.min(480, W - LP - RP - 40);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#020407';
      ctx.fillRect(CX - ow / 2, CY - 70, ow, 140);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = col2;
      ctx.lineWidth = 2;
      ctx.strokeRect(CX - ow / 2, CY - 70, ow, 140);
      ctx.lineWidth = 1;
      txt(oc2 === 'yes' ? 'PREDICTED: SHE SAYS YES'
        : (oc2 === 'maybe' ? 'PREDICTED: NO DECISION YET' : 'PREDICTED: SHE SAYS NO'),
        CX, CY - 36, 11, col2, 'center', 700, 2);
      txt(Math.round(curPlan.p * 100) + '%', CX, CY + 6, 36, col2, 'center', 600, 1);
      txt(curPlan.lost >= 0 ? `Lost her at ${CK_SEG_LABELS[curPlan.lost]}: ${curPlan.opts[curPlan.lost].short}.`
        : (oc2 === 'yes' ? 'Every segment lands. Run this one.' : 'Fix the amber and red segments on the left.'),
        CX, CY + 36, 11, hot, 'center', 500, 0.5);
      txt(oc2 === 'yes' ? 'Copy the brief on the right.' : 'Fix the red and amber gates, then re-run.',
        CX, CY + 54, 10, dim, 'center');
    }

    // overview hint
    if (ovVal > 0.5 && !pState.outcome) {
      txt('PREDICTED FLIGHT · GREEN LANDS · AMBER COSTS YOU · RED IS AN OBJECTION',
        CX, Hh - 248, 9, 'rgba(178,214,212,0.75)', 'center');
    }

    rafRef.current = requestAnimationFrame(frame);
  }, []);

  // Set up RAF once.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    lastRef.current = performance.now();
    rafRef.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafRef.current);
  }, [frame]);

  // Pointer controls
  const vRef = useRef({ lx: 0, ly: 0, tlx: 0, tly: 0, drag: null as { x: number; y: number; lx: number; ly: number } | null, hx: 0, hy: 0 });
  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current;
    if (!cv) return;
    const r = cv.getBoundingClientRect();
    const p = [e.clientX - r.left, e.clientY - r.top, r.width, r.height];
    try { cv.setPointerCapture(e.pointerId); } catch {}
    vRef.current.drag = { x: p[0], y: p[1], lx: vRef.current.tlx, ly: vRef.current.tly };
  }, []);
  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current;
    const v = vRef.current;
    const drag = v.drag;
    if (!cv || !drag) return;
    const r = cv.getBoundingClientRect();
    const p = [e.clientX - r.left, e.clientY - r.top, r.width, r.height];
    v.tlx = Math.max(-1.2, Math.min(1.2, drag.lx + (p[0] - drag.x) * 0.004));
    v.tly = Math.max(-0.4, Math.min(0.4, drag.ly - (p[1] - drag.y) * 0.003));
  }, []);
  const onPointerUp = useCallback(() => { vRef.current.drag = null; vRef.current.tlx = 0; vRef.current.tly = 0; }, []);
  const onPointerLeave = useCallback(() => { vRef.current.hx = 0; vRef.current.hy = 0; }, []);

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Control UI values
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  const best = useMemo(() => {
    const b: Record<SegmentKey, string> = {} as Record<SegmentKey, string>;
    segsRef.current.forEach((s) => {
      const bestOpt = [...s.opts].sort((a, c) => c.d[1] - a.d[1])[0];
      b[s.k] = bestOpt.id;
    });
    return b;
  }, []);

  const isBest = useMemo(() => segsRef.current.every((s) => st.choice[s.k] === best[s.k]), [st.choice, best]);
  const draftChoice: Record<SegmentKey, string> = { OPEN: "o2", PROBLEM: "p2", OFFER: "f2", PROOF: "r1", ASK: "a1" };
  const isDraft = useMemo(() => segsRef.current.every((s) => st.choice[s.k] === draftChoice[s.k]), [st.choice]);

  const objections = useMemo(() => {
    const obs: Array<{ seg: string; cite: string; says: string; fix: string; color: string }> = [];
    plan.opts.forEach((o, i) => {
      if (plan.lost >= 0 && i > plan.lost) return;
      if (o.r !== 'g') obs.push({ seg: CK_SEG_LABELS[i], cite: o.cite, says: o.says, fix: o.fix || '', color: CK_RC[o.r] });
    });
    return obs;
  }, [plan]);

  const asks = useMemo(() => {
    const qs: Array<{ q: string; a: string }> = [];
    plan.opts.forEach((o) => { if (o.ask) qs.push({ q: o.ask[0], a: o.ask[1] }); });
    return qs;
  }, [plan]);

  const bring = useMemo(() => {
    const bs: Array<{ t: string }> = [];
    plan.opts.forEach((o) => { if (o.bring) bs.push({ t: o.bring }); });
    return bs;
  }, [plan]);

  const pPct = Math.round(pNow * 100);
  const brief = useMemo(() => {
    const lines: string[] = [];
    lines.push(`Meeting brief · ${mp.subject.name}`);
    lines.push(`${mp.subject.headline} · ${mp.subject.company}`);
    lines.push('');
    plan.opts.forEach((o, i) => { lines.push(`${i + 1}. ${CK_SEG_LABELS[i]}: ${o.full}`); });
    lines.push('');
    lines.push(`Predicted yes: ${pPct}%`);
    if (asks.length > 0) lines.push(`She will ask: ${asks.map((a) => a.q + ' → ' + a.a).join(' | ')}`);
    if (bring.length > 0) lines.push(`Bring: ${bring.map((b) => b.t).join('; ')}`);
    return lines.join('\n');
  }, [plan, pPct, asks, bring, mp.subject.name, mp.subject.headline, mp.subject.company]);

  const verdict = useMemo(() => {
    if (plan.lost >= 0) return `She stops listening at ${CK_SEG_LABELS[plan.lost]}.`;
    if (plan.conv >= 75) return 'Likely yes. Every segment lands.';
    if (plan.conv >= 35) return 'Coin flip. Expect a follow-up, not a decision.';
    return 'Likely no.';
  }, [plan]);

  const segControls = segsRef.current.map((s, i) => {
    const sel = st.choice[s.k];
    const so = s.opts.find((o) => o.id === sel)!;
    const dead = plan.lost >= 0 && i > plan.lost;
    return {
      n: '0' + (i + 1), k: s.k, full: so.full,
      delta: (so.d[1] >= 0 ? '+' : '') + so.d[1],
      dcol: CK_RC[so.r],
      dead, alive: !dead,
      focus: () => setSt((prev) => ({ ...prev, focus: i })),
      opts: s.opts.map((o) => {
        const on = o.id === sel;
        return {
          id: o.id,
          label: o.short,
          delta: (o.d[1] >= 0 ? '+' : '') + o.d[1],
          pressed: on ? 'true' : 'false',
          bg: on ? (o.r === 'g' ? 'rgba(75,227,160,.16)' : (o.r === 'a' ? 'rgba(255,179,0,.14)' : 'rgba(255,69,58,.14)')) : 'transparent',
          edge: on ? CK_RC[o.r] : 'rgba(0,255,255,.2)',
          color: on ? '#e8fbff' : '#9cc4d4',
          pick: () => {
            const c = { ...st.choice };
            c[s.k] = o.id;
            setSt((prev) => ({ ...prev, choice: c, running: false, outcome: null }));
            sRef.current = 0;
            setS(0);
            passedRef.current = {};
            subRef.current = null;
            setSub(null);
          },
        };
      }),
    };
  });

  const runLabel = st.outcome ? 'FLY AGAIN' : (st.running ? 'PAUSE' : (sRef.current > 0 ? 'RESUME' : 'RUN REHEARSAL'));
  const handleRun = () => {
    if (st.outcome) {
      stRef.current = { ...stRef.current, running: true, outcome: null };
      setSt({ ...stRef.current });
      sRef.current = 0;
      setS(0);
      passedRef.current = {};
      subRef.current = null;
      setSub(null);
    } else {
      setSt((prev) => ({ ...prev, running: !prev.running }));
      stRef.current = { ...stRef.current, running: !stRef.current.running };
    }
  };

  const copyBrief = () => {
    navigator.clipboard.writeText(brief).then(() => {
      setSt((prev) => ({ ...prev, copied: true }));
      setTimeout(() => setSt((prev) => ({ ...prev, copied: false })), 1500);
    });
  };

  const useDraftPlan = () => {
    stRef.current = { ...stRef.current, choice: draftChoice, running: false, outcome: null };
    setSt({ ...stRef.current });
    sRef.current = 0;
    setS(0);
    passedRef.current = {};
    subRef.current = null;
    setSub(null);
  };

  const useBestPlan = () => {
    stRef.current = { ...stRef.current, choice: best, running: false, outcome: null };
    setSt({ ...stRef.current });
    sRef.current = 0;
    setS(0);
    passedRef.current = {};
    subRef.current = null;
    setSub(null);
  };

  const speeds = [1, 2].map((sp) => {
    const on = st.speed === sp;
    return { label: sp + '×', pressed: on ? 'true' : 'false', bg: on ? '#36dcff' : 'transparent', color: on ? '#02161c' : '#9cc4d4', pick: () => setSt((prev) => ({ ...prev, speed: sp })) };
  });

  return (
    <div className="flex flex-col h-full min-h-[700px] bg-[#010407] text-[#f5f5f0]">
      {/* Canvas stage */}
      <div className="relative flex-1 w-full overflow-hidden">
        <canvas
          ref={canvasRef}
          data-gev="cockpit"
          className="w-full h-full block"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerLeave}
        />
      </div>

      {/* Control rail */}
      <div className="border-t border-[#1a2430] bg-[#0a0f14]/80 backdrop-blur p-4 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-wider text-cyan-400">God's Eye · Meeting Rehearsal</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              className={cn("rounded border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-mono text-cyan-400 hover:bg-cyan-400/20 transition-colors", st.copied && "bg-amber-500/20 border-amber-500/40 text-amber-400")}
              onClick={copyBrief}
              title="Copy meeting brief"
            >
              <Clipboard className="w-3 h-3 mr-1" /> {st.copied ? 'COPIED' : 'COPY BRIEF'}
            </button>
            <button
              className={cn("rounded border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-mono text-cyan-400 hover:bg-cyan-400/20 transition-colors")}
              onClick={handleRun}
            >
              {st.running ? <Pause className="w-3 h-3 mr-1" /> : <Play className="w-3 h-3 mr-1" />}
              {runLabel}
            </button>
            <button
              className={cn("rounded border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-mono text-cyan-400 hover:bg-cyan-400/20 transition-colors")}
              onClick={() => { stRef.current = { ...stRef.current, running: false, outcome: null }; setSt({ ...stRef.current }); sRef.current = 0; setS(0); passedRef.current = {}; subRef.current = null; setSub(null); }}
            >
              <RefreshCw className="w-3 h-3 mr-1" /> RESET
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-[#9cc4d4]">
          <span>SPEED</span>
          {speeds.map((sp) => (
            <button key={sp.label} className={cn("rounded border px-2 py-0.5", sp.bg, sp.pressed === 'true' ? "border-transparent text-[#02161c]" : "border-cyan-400/40 text-[#9cc4d4]")} onClick={sp.pick}>
              {sp.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button className={cn("rounded border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-mono", isDraft ? "border-amber-500 text-amber-400 bg-amber-500/20" : "border-cyan-400/30 text-[#9cc4d4]")} onClick={useDraftPlan}>
            {isDraft ? <Copy className="w-3 h-3 mr-1" /> : <Clipboard className="w-3 h-3 mr-1" />} DRAFT
          </button>
          <button className={cn("rounded border border-green-400/30 bg-green-400/10 px-3 py-1.5 text-xs font-mono", isBest ? "border-green-400 text-green-400 bg-green-400/20" : "border-cyan-400/30 text-[#9cc4d4]")} onClick={useBestPlan}>
            BEST
          </button>
        </div>

        {/* Segment controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {segControls.map((seg) => (
            <div key={seg.k} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#9cc4d4]">{seg.n} {seg.k}</span>
                {seg.dead && <span className="text-[10px] text-[#4b5563]">dead</span>}
              </div>
              <div className="flex flex-col gap-0.5">
                {seg.opts.map((o) => (
                  <button key={o.id} className={cn("rounded border px-2 py-1 text-left text-[10px] font-mono transition-colors", o.pressed === 'true' ? cn("border-transparent", o.bg, "text-[#e8fbff]") : cn("border-cyan-400/20 text-[#9cc4d4]", "hover:bg-white/5 hover:border-cyan-400"))} onClick={o.pick}>
                    <span className="block">{o.label}</span>
                    <span className="block text-[9px]">{o.delta}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Objections panel */}
        {objections.length > 0 && (
          <Panel eyebrow="Objections flagged" title="What she will likely say" className="bg-[#0a0f14]/60 border-[#1a2430]">
            <div className="space-y-3">
              {objections.map((ob, i) => (
                <div key={i} className="rounded border border-[#1a2430] p-3 bg-[#05080c]/40">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: ob.color }}>{ob.seg}</span>
                    <span className="font-mono text-[10px] text-[#9cc4d4]">{ob.cite}</span>
                  </div>
                  <p className="text-sm text-[#e8fbff]">{ob.says}</p>
                  {ob.fix && <p className="mt-1 text-xs text-[#4be3a0]">Fix: {ob.fix}</p>}
                </div>
              ))}
            </div>
          </Panel>
        )}

        {/* Verdict strip */}
        <div className="flex items-center justify-between rounded border border-[#1a2430] bg-[#05080c]/40 p-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#9cc4d4]">VERDICT</div>
            <div className="text-sm font-mono text-[#e8fbff]">{verdict}</div>
          </div>
          <div className="text-right">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#9cc4d4]">END CONVICTION</div>
            <div className="text-2xl font-mono" style={{ color: plan.conv >= 75 ? '#4be3a0' : plan.conv >= 35 ? '#ffb300' : '#ff453a' }}>{Math.round(plan.conv)}</div>
          </div>
        </div>

        {/* Meeting brief */}
        <div className="flex items-center justify-between">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#9cc4d4]">MEETING BRIEF</div>
          <button className={cn("rounded border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 text-[10px] font-mono text-cyan-400 hover:bg-cyan-400/20", st.copied && "bg-amber-500/20 border-amber-500/40 text-amber-400")} onClick={copyBrief} title="Copy brief">{st.copied ? 'COPIED' : 'COPY'}</button>
        </div>
        <div className="rounded border border-[#1a2430] bg-[#05080c] p-3 text-xs font-mono text-[#9cc4d4] whitespace-pre-wrap max-h-48 overflow-y-auto">{brief}</div>
      </div>
    </div>
  );
}
