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
import { BRAIN_CORE_POSITION, BRAIN_MAX_NODES, BRAIN_NODES_PER_LAYER, placeBrainNode } from "./layer-layout";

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
      }).slice(0, BRAIN_NODES_PER_LAYER),
  ).slice(0, BRAIN_MAX_NODES);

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

  const nodes: MindprintNode[] = candidates.map(candidate => {
    const d = evidence.details[candidate.id];
    const pos = placeBrainNode(candidate.id, d.layer as ThinkingLayer);
    return {
      id: candidate.id,
      label: d.label.length > 23 ? d.label.slice(0, 21).trim() + "…" : d.label,
      fullTitle: d.label,
      category: categoryByLayer[d.layer as ThinkingLayer] ?? "Deeper hypotheses",
      x: pos.x, y: pos.y, z: pos.z,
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
    category: "All patterns", ...BRAIN_CORE_POSITION,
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
      nodes: [coreNode, ...nodes],
    },
    evidence, linked, countedLinks: exactPairs.size, contextualLinks, sourceCount,
  };
}
