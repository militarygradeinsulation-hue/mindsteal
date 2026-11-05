/**
 * Mindprint -> Brain evidence adapter.
 * Spatial coordinates are illustrative, never neurological measurements.
 * Solid paths = an identical cited excerpt.
 * Dashed paths = DIFFERENT cited excerpts from the same exact document URL.
 * Neither relationship proves causation or interpersonal connections.
 */
import type { Mindprint } from "../types";
import type { Model } from "../model";
import { buildThinkingGraph, type ThinkingGraph, type ThinkingLayer } from "../thinking-graph";
import type { MindprintNode, MindprintProfile, CategoryType } from "./types";
import { spreadBrainNodePositions } from "./brain-node-layout";

export const BRAIN_CATEGORIES: { layer: ThinkingLayer; category: CategoryType }[] = [
  { layer: "thinking", category: "How they think" },
  { layer: "communication", category: "Communication" },
  { layer: "decisions", category: "Decisions" },
  { layer: "trust", category: "Trust" },
  { layer: "proof", category: "Proof preferences" },
  { layer: "leadership", category: "Leadership" },
  { layer: "risk", category: "Risk & change" },
  { layer: "drivers", category: "Expressed drivers" },
  { layer: "friction", category: "Workplace friction" },
  { layer: "hypotheses", category: "Deeper hypotheses" },
  { layer: "situations", category: "Work events" },
];
const categoryByLayer: Record<ThinkingLayer, CategoryType> =
  Object.fromEntries(BRAIN_CATEGORIES.map(x => [x.layer, x.category])) as Record<ThinkingLayer, CategoryType>;
const coordinates: Record<ThinkingLayer, [number, number, number]> = {
  thinking: [0.66, 0.82, 0.68],
  communication: [-1.45, 0.69, 0.60],
  decisions: [-0.53, 0.72, 0.70],
  trust: [-0.91, -0.25, 0.70],
  proof: [-1.10, 0.06, 0.65],
  leadership: [-0.32, 0.01, 1.12],
  risk: [1.01, -0.39, 0.76],
  drivers: [-1.35, 0.33, 0.61],
  friction: [0.88, -0.26, 0.77],
  hypotheses: [1.40, 0.38, 0.60],
  situations: [0.20, -0.87, 0.65],
};
function hash(s: string) {
  let value = 2166136261;
  for (let i = 0; i < s.length; i++) {
    value ^= s.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}
function jitter(seed: number, offset: number) {
  const value = Math.imul(seed ^ (seed >>> (offset + 1)), 2654435761 + offset * 17);
  return ((value >>> 0) % 1000) / 1000 - 0.5;
}
export type BrainLink = {
  id: string;
  edgeId: string;
  kind: "same_excerpt" | "same_source";
  shared: string[];
  /** Exact identical document URLs; never an inferred shared affiliation. */
  sourceUrls: string[];
};
export type NeuralPathData = {
  profile: MindprintProfile;
  evidence: ThinkingGraph;
  linked: Record<string, BrainLink[]>;
  countedLinks: number;
  contextualLinks: number;
  sourceCount: number;
};
const documentUrls = (citations: { url?: string }[]) =>
  new Set(citations.map(c => c.url).filter((url): url is string =>
    typeof url === "string" && /^https:\/\//i.test(url)));

export function buildNeuralPathData(mp: Mindprint, model: Model): NeuralPathData {
  const evidence = buildThinkingGraph(mp, model);
  const rootId = "core:" + mp.id;
  // Spread the visible selection across all populated evidence domains.
  // A single noisy domain must not crowd out communication or leadership.
  const candidates = BRAIN_CATEGORIES.flatMap(({ layer }) =>
    evidence.graph.nodes
      .filter(n => n.id !== rootId && evidence.details[n.id]?.layer === layer &&
        evidence.details[n.id]?.citations.length)
      .sort((a, b) => {
        const x = evidence.details[a.id], y = evidence.details[b.id];
        return y.sourceCount - x.sourceCount || y.evidenceCount - x.evidenceCount ||
          (y.confidence ?? 0) - (x.confidence ?? 0);
      }).slice(0, 8),
  ).slice(0, 88);

  const included = new Set(candidates.map(n => n.id));
  const linked: Record<string, BrainLink[]> = {};
  const exactPairs = new Set<string>();
  const pairKey = (a: string, b: string) => [a, b].sort().join("|");
  function addLink(a: string, b: string, edgeId: string,
    kind: BrainLink["kind"], shared: string[], sourceUrls: string[]) {
    (linked[a] ??= []).push({ id: b, edgeId, kind, shared, sourceUrls });
    (linked[b] ??= []).push({ id: a, edgeId, kind, shared, sourceUrls });
  }

  for (const edge of evidence.graph.edges) {
    if (!edge.id.startsWith("shared:") || !included.has(edge.a) || !included.has(edge.b)) continue;
    const shared = evidence.sharedEvidence[edge.id] ?? [];
    if (!shared.length) continue;
    const key = pairKey(edge.a, edge.b);
    if (exactPairs.has(key)) continue;
    exactPairs.add(key);
    const aUrls = documentUrls(evidence.details[edge.a].citations);
    const urls = [...documentUrls(evidence.details[edge.b].citations)].filter(url => aUrls.has(url));
    addLink(edge.a, edge.b, edge.id, "same_excerpt", shared, urls);
  }

  // Contextual links expand discovery without inventing psychological,
  // causal, or person-to-person relationships. Both different passages must
  // cite the very same HTTPS DOCUMENT URL; matching domains alone is not enough.
  const contextCandidates: { a: string; b: string; urls: string[]; strength: number }[] = [];
  for (let i = 0; i < candidates.length; i++) for (let j = i + 1; j < candidates.length; j++) {
    const a = candidates[i].id, b = candidates[j].id;
    const da = evidence.details[a], db = evidence.details[b];
    if (da.layer === db.layer || exactPairs.has(pairKey(a, b))) continue;
    const first = documentUrls(da.citations);
    if (!first.size) continue;
    const urls = [...documentUrls(db.citations)].filter(url => {
      if (!first.has(url)) return false;
      const aText = new Set(da.citations.filter(c => c.url === url)
        .map(c => c.excerpt.toLowerCase().replace(/\s+/g, " ").trim()));
      // A contextual path needs genuinely different cited passages, not one
      // identical excerpt accidentally counted under two observations.
      return db.citations.some(c => c.url === url &&
        !aText.has(c.excerpt.toLowerCase().replace(/\s+/g, " ").trim()));
    });
    if (!urls.length) continue;
    contextCandidates.push({
      a, b, urls: urls.slice(0, 3),
      strength: urls.length * 100 + da.sourceCount + db.sourceCount,
    });
  }
  contextCandidates.sort((a, b) => b.strength - a.strength ||
    pairKey(a.a, a.b).localeCompare(pairKey(b.a, b.b)));
  const contextCounts = new Map<string, number>();
  let contextualLinks = 0;
  for (const candidate of contextCandidates) {
    // Avoid a hairball: no more than four contextual branches per node and
    // 100 contextual paths for a large report.
    if (contextualLinks >= 100) break;
    if ((contextCounts.get(candidate.a) ?? 0) >= 4 ||
        (contextCounts.get(candidate.b) ?? 0) >= 4) continue;
    addLink(candidate.a, candidate.b, "document:" + candidate.a + ":" + candidate.b,
      "same_source", [], candidate.urls);
    contextCounts.set(candidate.a, (contextCounts.get(candidate.a) ?? 0) + 1);
    contextCounts.set(candidate.b, (contextCounts.get(candidate.b) ?? 0) + 1);
    contextualLinks++;
  }
  for (const edges of Object.values(linked)) {
    edges.sort((a, b) =>
      (a.kind === "same_excerpt" ? 0 : 1) - (b.kind === "same_excerpt" ? 0 : 1) ||
      a.id.localeCompare(b.id));
  }

  const categoryOrdinal = new Map<ThinkingLayer, number>();
  const nodes: MindprintNode[] = candidates.map(candidate => {
    const d = evidence.details[candidate.id];
    const base = coordinates[d.layer as ThinkingLayer] ?? coordinates.thinking;
    const seed = hash(candidate.id);
    const layer = d.layer as ThinkingLayer;
    const ordinal = categoryOrdinal.get(layer) ?? 0;
    categoryOrdinal.set(layer, ordinal + 1);
    const angle = ordinal * 2.39996323 + (seed % 101) * 0.003;
    const radius = 0.24 + Math.sqrt(ordinal + 0.5) * 0.25;
    return {
      id: candidate.id,
      label: d.label.length > 23 ? d.label.slice(0, 21).trim() + "…" : d.label,
      fullTitle: d.label,
      category: categoryByLayer[d.layer as ThinkingLayer] ?? "Deeper hypotheses",
      x: base[0] + Math.cos(angle) * radius + jitter(seed, 3) * 0.13,
      y: base[1] + Math.sin(angle) * radius * 0.82 + jitter(seed, 8) * 0.12,
      z: base[2] + jitter(seed, 12) * 0.54,
      significance: d.sourceCount >= 2 && d.evidenceCount >= 3 ? "High" : "Medium",
      description: d.interpretation,
      citations: d.evidenceCount,
      connections: (linked[candidate.id] ?? []).map(link => link.id),
      connectionKinds: Object.fromEntries((linked[candidate.id] ?? []).map(link =>
        [link.id, link.kind])),
    };
  });
  const core = evidence.details[rootId];
  const coreNode: MindprintNode = {
    id: rootId, label: "Thinking core", fullTitle: mp.subject.name + " / Thinking core",
    category: "All patterns", x: -0.45, y: -0.03, z: 0.48,
    significance: "Core", description: core?.interpretation ?? "No attributable thinking patterns have been observed yet.",
    citations: core?.evidenceCount ?? 0, connections: [],
  };
  const sourceCount = new Set(candidates.flatMap(n =>
    evidence.details[n.id].citations.map(c => c.url || c.source))).size;
  return {
    profile: {
      id: mp.id, reportId: mp.id,
      name: mp.subject.name, role: mp.subject.role || mp.subject.company || "Professional profile",
      title: "THINKING CORE", subtitle: "Source-grounded professional patterns",
      coreOverview: coreNode.description, unlockedQuestions: evidence.unknowns,
      nodes: spreadBrainNodePositions([coreNode, ...nodes]),
    },
    evidence, linked, countedLinks: exactPairs.size, contextualLinks, sourceCount,
  };
}
