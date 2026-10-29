// Relationship Intelligence graph: pure, deterministic helpers.
// Semantics: person→company = factual affiliation (subject.company); person→theme = shared keyword topic
// (never a person↔person relationship); explicit = user-entered Relationship only. Nothing is inferred.
import type { Relationship, RelationType } from "./types";

export type NodeKind = "person" | "company" | "theme";
export type EdgeKind = "affiliation" | "theme" | "explicit";

export interface GraphNode { id: string; kind: NodeKind; label: string; ref?: string; meetings: number }
export interface GraphEdge { id: string; a: string; b: string; kind: EdgeKind; relId?: string; term?: string }
export interface Graph { nodes: GraphNode[]; edges: GraphEdge[]; byId: Map<string, GraphNode> }

export interface PersonInput { id: string; name: string; company: string; terms: string[] }
export interface MeetingInput { mindprintId: string; at: string }

export const RELATION_TYPES: RelationType[] = ["knows", "introduced", "collaborated", "referred", "partnered", "other"];
export const personId = (mpId: string) => `p:${mpId}`;
export const companyId = (name: string) => `c:${name.trim().toLowerCase()}`;
const themeId = (t: string) => `t:${t.toLowerCase()}`;

export function upcoming<T extends MeetingInput>(rs: T[], now = Date.now()): T[] {
  return rs.filter((r) => { const t = Date.parse(r.at); return Number.isFinite(t) && t > now; }).sort((a, b) => a.at.localeCompare(b.at));
}

export function buildGraph(people: PersonInput[], relationships: Relationship[], reminders: MeetingInput[], opts: { maxThemes?: number; termsPerPerson?: number; now?: number } = {}): Graph {
  const nodes: GraphNode[] = []; const edges: GraphEdge[] = []; const byId = new Map<string, GraphNode>();
  const add = (n: GraphNode) => { if (!byId.has(n.id)) { byId.set(n.id, n); nodes.push(n); } return byId.get(n.id)!; };
  const future = upcoming(reminders, opts.now);
  for (const p of people) {
    const pid = personId(p.id);
    add({ id: pid, kind: "person", label: p.name || "Unnamed", ref: p.id, meetings: future.filter((r) => r.mindprintId === p.id).length });
    const co = p.company?.trim();
    if (co) {
      const cid = companyId(co);
      add({ id: cid, kind: "company", label: co, ref: co, meetings: 0 });
      edges.push({ id: `aff:${pid}`, a: pid, b: cid, kind: "affiliation" });
    }
  }
  // Shared topics: a keyword in at least two people's top terms.
  const per = opts.termsPerPerson ?? 10;
  const termMap = new Map<string, Set<string>>();
  for (const p of people) for (const t of p.terms.slice(0, per)) {
    const k = t.trim().toLowerCase(); if (!k) continue;
    termMap.set(k, (termMap.get(k) ?? new Set()).add(p.id));
  }
  const shared = [...termMap.entries()].filter(([, s]) => s.size > 1).sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0])).slice(0, opts.maxThemes ?? 12);
  for (const [t, ids] of shared) {
    const tid = themeId(t);
    add({ id: tid, kind: "theme", label: t, meetings: 0 });
    for (const id of ids) edges.push({ id: `th:${tid}:${id}`, a: personId(id), b: tid, kind: "theme", term: t });
  }
  for (const r of relationships) {
    if (!byId.has(r.fromId) || !byId.has(r.toId) || r.fromId === r.toId) continue;
    edges.push({ id: `rel:${r.id}`, a: r.fromId, b: r.toId, kind: "explicit", relId: r.id });
  }
  return { nodes, edges, byId };
}

export function adjacency(edges: GraphEdge[]) {
  const adj = new Map<string, GraphEdge[]>();
  for (const e of edges) { adj.set(e.a, [...(adj.get(e.a) ?? []), e]); adj.set(e.b, [...(adj.get(e.b) ?? []), e]); }
  return adj;
}

export function neighborhood(edges: GraphEdge[], start: string, hops: number): Set<string> {
  const adj = adjacency(edges); const seen = new Set([start]); let frontier = [start];
  for (let h = 0; h < hops; h++) {
    const next: string[] = [];
    for (const n of frontier) for (const e of adj.get(n) ?? []) { const o = e.a === n ? e.b : e.a; if (!seen.has(o)) { seen.add(o); next.push(o); } }
    frontier = next;
  }
  return seen;
}

export interface PathHop { from: string; to: string; edge: GraphEdge }
/** Shortest path (BFS). Explicit links preferred over affiliations, then themes, by exploring them first. */
export function findPath(edges: GraphEdge[], from: string, to: string): PathHop[] | null {
  if (from === to) return [];
  const rank: Record<EdgeKind, number> = { explicit: 0, affiliation: 1, theme: 2 };
  const adj = adjacency(edges);
  const prev = new Map<string, PathHop>(); const seen = new Set([from]); const q = [from];
  while (q.length) {
    const n = q.shift()!;
    for (const e of [...(adj.get(n) ?? [])].sort((x, y) => rank[x.kind] - rank[y.kind])) {
      const o = e.a === n ? e.b : e.a; if (seen.has(o)) continue;
      seen.add(o); prev.set(o, { from: n, to: o, edge: e });
      if (o === to) { const out: PathHop[] = []; let c = to; while (c !== from) { const h = prev.get(c)!; out.unshift(h); c = h.from; } return out; }
      q.push(o);
    }
  }
  return null;
}

export function explainHop(h: PathHop, g: Graph, rels: Relationship[]): string {
  const A = g.byId.get(h.from)?.label ?? h.from, B = g.byId.get(h.to)?.label ?? h.to;
  if (h.edge.kind === "affiliation") {
    const [p, c] = g.byId.get(h.from)?.kind === "person" ? [A, B] : [B, A];
    return `${p} lists ${c} as their company on their saved profile (factual affiliation).`;
  }
  if (h.edge.kind === "theme") return `Shared topic "${h.edge.term}" appears in the saved evidence — a common theme, not a relationship.`;
  const r = rels.find((x) => x.id === h.edge.relId);
  if (!r) return `${A} — ${B}: user-entered link.`;
  return `${A} — ${B}: ${r.type} (${r.status}, entered by you${r.date ? `, ${r.date}` : ""})${r.source ? `. Source: ${r.source}` : ""}.`;
}

/** Robustly coerce older/remote vault data into valid relationships. */
export function sanitizeRelationships(input: unknown): Relationship[] {
  if (!Array.isArray(input)) return [];
  const out: Relationship[] = [];
  for (const x of input) {
    if (!x || typeof x !== "object") continue;
    const r = x as Partial<Relationship>;
    if (typeof r.id !== "string" || typeof r.fromId !== "string" || typeof r.toId !== "string" || r.fromId === r.toId) continue;
    const now = new Date(0).toISOString();
    out.push({
      id: r.id, fromId: r.fromId, toId: r.toId,
      type: RELATION_TYPES.includes(r.type as RelationType) ? (r.type as RelationType) : "other",
      status: r.status === "confirmed" ? "confirmed" : "unverified",
      source: typeof r.source === "string" ? r.source : undefined,
      date: typeof r.date === "string" ? r.date : undefined,
      notes: typeof r.notes === "string" ? r.notes : undefined,
      createdAt: typeof r.createdAt === "string" ? r.createdAt : now,
      updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : (typeof r.createdAt === "string" ? r.createdAt : now),
    });
  }
  return out;
}

// ---------- Deterministic layout ----------
export interface Pos { x: number; y: number; r: number }
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967295; };
export const labelWidth = (n: GraphNode) => Math.min(n.kind === "theme" ? 14 : 20, n.label.length) * (n.kind === "theme" ? 9.5 : 12) + 16;

/** Force layout with deterministic seeding; collision radius covers each node's label so nothing overlaps. */
export function layout(g: Graph, iterations = 320): Map<string, Pos> {
  const P = new Map<string, Pos & { vx: number; vy: number }>();
  const companies = g.nodes.filter((n) => n.kind === "company");
  const R0 = 140 + g.nodes.length * 14;
  companies.forEach((c, i) => { const a = (i / Math.max(1, companies.length)) * Math.PI * 2; P.set(c.id, { x: Math.cos(a) * R0, y: Math.sin(a) * R0, r: 0, vx: 0, vy: 0 }); });
  const aff = new Map(g.edges.filter((e) => e.kind === "affiliation").map((e) => [e.a, e.b]));
  for (const n of g.nodes) {
    if (P.has(n.id)) continue;
    const base = aff.get(n.id) ? P.get(aff.get(n.id)!) : undefined;
    const a = hash(n.id) * Math.PI * 2, d = n.kind === "theme" ? R0 * 0.35 * hash(n.id + "r") : 90;
    P.set(n.id, { x: (base?.x ?? 0) * (base ? 1 : 0) + Math.cos(a) * (base ? d : R0 * 0.6 + d), y: (base?.y ?? 0) + Math.sin(a) * (base ? d : R0 * 0.6 + d), r: 0, vx: 0, vy: 0 });
  }
  for (const n of g.nodes) P.get(n.id)!.r = Math.max(labelWidth(n) / 2, 22) + 10;
  const ids = g.nodes.map((n) => n.id);
  for (let it = 0; it < iterations; it++) {
    const alpha = 1 - it / iterations;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = P.get(ids[i])!, b = P.get(ids[j])!;
      let dx = b.x - a.x, dy = b.y - a.y; let d2 = dx * dx + dy * dy;
      if (d2 < 0.01) { dx = 0.1 * (i - j); dy = 0.1; d2 = dx * dx + dy * dy; }
      const d = Math.sqrt(d2); const f = (2600 / d2) * alpha;
      a.vx -= (dx / d) * f; a.vy -= (dy / d) * f; b.vx += (dx / d) * f; b.vy += (dy / d) * f;
    }
    for (const e of g.edges) {
      const a = P.get(e.a)!, b = P.get(e.b)!; const dx = b.x - a.x, dy = b.y - a.y; const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const target = e.kind === "affiliation" ? 120 : e.kind === "explicit" ? 170 : 210;
      const k = (e.kind === "theme" ? 0.02 : 0.06) * (d - target) * alpha;
      a.vx += (dx / d) * k; a.vy += (dy / d) * k; b.vx -= (dx / d) * k; b.vy -= (dy / d) * k;
    }
    for (const id of ids) { const p = P.get(id)!; p.vx -= p.x * 0.004 * alpha; p.vy -= p.y * 0.004 * alpha; p.x += Math.max(-30, Math.min(30, p.vx)); p.y += Math.max(-30, Math.min(30, p.vy)); p.vx *= 0.6; p.vy *= 0.6; }
    collide(P, ids);
  }
  for (let k = 0; k < 40; k++) collide(P, ids);
  return new Map([...P].map(([k, v]) => [k, { x: v.x, y: v.y, r: v.r }]));
}

function collide(P: Map<string, Pos>, ids: string[]) {
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = P.get(ids[i])!, b = P.get(ids[j])!;
    const dx = b.x - a.x, dy = (b.y - a.y) * 1.6; const d = Math.sqrt(dx * dx + dy * dy) || 0.01; const min = a.r + b.r;
    if (d < min) { const m = (min - d) / 2; const ux = dx / d, uy = dy / d; a.x -= ux * m; a.y -= (uy * m) / 1.6; b.x += ux * m; b.y += (uy * m) / 1.6; }
  }
}
