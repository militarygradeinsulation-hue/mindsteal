/**
 * Adaptation layer: ported Brain's visual topology, powered exclusively by
 * existing Mindprint's identity-scoped, cited Thinking Graph.
 *
 * Coordinates are display layout, NOT neuroanatomical localization.
 * Node-to-node edges are ONLY established by shared exact source citations.
 */
import type { Mindprint } from "../types";
import type { Model } from "../model";
import { buildThinkingGraph, type ThinkingGraph, type ThinkingLayer } from "../thinking-graph";
import type { MindprintNode, MindprintProfile, CategoryType } from "./types";

export const BRAIN_CATEGORIES: { layer: ThinkingLayer; category: CategoryType }[] = [
  { layer: "thinking", category: "How they think" },
  { layer: "decisions", category: "Decisions" },
  { layer: "trust", category: "Trust" },
  { layer: "drivers", category: "Expressed drivers" },
  { layer: "friction", category: "Workplace friction" },
  { layer: "hypotheses", category: "Deeper hypotheses" },
  { layer: "situations", category: "Work events" },
];

const categoryByLayer: Record<ThinkingLayer, CategoryType> =
  Object.fromEntries(BRAIN_CATEGORIES.map(x => [x.layer, x.category])) as Record<ThinkingLayer, CategoryType>;
const coordinates: Record<ThinkingLayer, [number, number, number]> = {
  thinking: [0.65, 0.78, 0.67],
  decisions: [-0.55, 0.72, 0.69],
  trust: [-0.90, -0.26, 0.70],
  drivers: [-1.29, 0.30, 0.62],
  friction: [0.85, -0.26, 0.76],
  hypotheses: [1.35, 0.37, 0.58],
  situations: [0.20, -0.84, 0.63],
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

export type NeuralPathData = {
  profile: MindprintProfile;
  evidence: ThinkingGraph;
  /** Symmetric links backed by shared exact excerpts only; root is an index, not a link. */
  linked: Record<string, { id: string; edgeId: string; shared: string[] }[]>;
  countedLinks: number;
};

export function buildNeuralPathData(mp: Mindprint, model: Model): NeuralPathData {
  const evidence = buildThinkingGraph(mp, model);
  const rootId = "core:" + mp.id;
  const candidates = evidence.graph.nodes
    .filter(n => n.id !== rootId && evidence.details[n.id]?.citations.length)
    .slice(0, 28);
  const included = new Set(candidates.map(n => n.id));
  const linked: NeuralPathData["linked"] = {};
  const pairSet = new Set<string>();
  for (const edge of evidence.graph.edges) {
    if (!edge.id.startsWith("shared:") || !included.has(edge.a) || !included.has(edge.b)) continue;
    const shared = evidence.sharedEvidence[edge.id] ?? [];
    if (!shared.length) continue;
    const pairKey = [edge.a, edge.b].sort().join("|");
    if (pairSet.has(pairKey)) continue;
    pairSet.add(pairKey);
    (linked[edge.a] ??= []).push({ id: edge.b, edgeId: edge.id, shared });
    (linked[edge.b] ??= []).push({ id: edge.a, edgeId: edge.id, shared });
  }
  const nodes: MindprintNode[] = candidates.map(candidate => {
    const d = evidence.details[candidate.id];
    const base = coordinates[d.layer as ThinkingLayer] ?? coordinates.thinking;
    const seed = hash(candidate.id);
    const x = base[0] + jitter(seed, 3) * 0.46;
    const y = base[1] + jitter(seed, 8) * 0.38;
    const z = base[2] + jitter(seed, 12) * 0.29;
    return {
      id: candidate.id,
      label: d.label.length > 21 ? d.label.slice(0, 19).trim() + "…" : d.label,
      fullTitle: d.label,
      category: categoryByLayer[d.layer as ThinkingLayer] ?? "Deeper hypotheses",
      x, y, z,
      significance: d.sourceCount >= 3 && d.evidenceCount >= 3 ? "High" : "Medium",
      description: d.interpretation,
      citations: d.evidenceCount,
      connections: (linked[candidate.id] ?? []).map(link => link.id),
    };
  });
  const core = evidence.details[rootId];
  const coreNode: MindprintNode = {
    id: rootId, label: "Thinking core", fullTitle: mp.subject.name + " / Thinking core",
    category: "All patterns", x: -0.45, y: -0.03, z: 0.48,
    significance: "Core", description: core?.interpretation ?? "No source-grounded thinking patterns have been observed yet.",
    citations: core?.evidenceCount ?? 0,
    connections: [], // The central hub is NOT falsely represented as a shared-citation connection.
  };
  return {
    profile: {
      id: mp.id, reportId: mp.id,
      name: mp.subject.name, role: mp.subject.role || mp.subject.company || "Professional profile",
      title: "THINKING CORE", subtitle: "Source-grounded professional patterns",
      coreOverview: coreNode.description, unlockedQuestions: evidence.unknowns,
      nodes: [coreNode, ...nodes],
    },
    evidence, linked, countedLinks: pairSet.size,
  };
}
