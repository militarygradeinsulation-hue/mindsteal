/**
 * Evidence-anchored Thinking Graph. This models possible working patterns, never
 * a person's diagnosis, private mental state, or a causal personality theory.
 * Root edges mean "part of this evidence map"; cross-edges mean literal shared
 * evidence, NOT that one characteristic causes another.
 */
import { withRecoveredEvidence } from "./extract";
import type { Mindprint, EvidenceRecord } from "./types";
import type { Claim, Model } from "./model";
import type { DossierTrait, Cited } from "./dossier";
import type { Graph, GraphNode, GraphEdge } from "./graph";

export type ThinkingLayer = "thinking" | "communication" | "decisions" | "trust" | "proof" | "leadership" | "risk" | "drivers" | "friction" | "hypotheses" | "situations" | "professional";
export type ThinkingCitation = { excerpt: string; source: string; url?: string; key: string };
export type ThinkingDetail = {
  id: string; layer: ThinkingLayer | "root"; label: string; interpretation: string;
  evidenceCount: number; sourceCount: number; confidence: number | null;
  citations: ThinkingCitation[]; whatWouldChange?: string;
};
export type ThinkingGraph = {
  graph: Graph; details: Record<string, ThinkingDetail>; unknowns: string[];
  sharedEvidence: Record<string, string[]>;
};

const clean = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const sourceKey = (e: ThinkingCitation) => e.url || e.source;
const citationsFromRecords = (records: EvidenceRecord[]): ThinkingCitation[] => records.map(e => ({
  excerpt: e.rawExcerpt.trim().slice(0, 420), source: e.sourceName,
  ...(e.sourceUrl ? { url: e.sourceUrl } : {}),
  key: e.sourceId + ":" + clean(e.rawExcerpt).slice(0, 180),
}));
const citationsFromDossier = (citations: Cited[]): ThinkingCitation[] => citations
  .filter(e => {
    try { return e.text.trim().length >= 14 && ["https:", "http:"].includes(new URL(e.sourceUrl).protocol); }
    catch { return false; }
  })
  .map(e => ({
    excerpt: e.text.trim().slice(0, 420), source: new URL(e.sourceUrl).hostname,
    url: e.sourceUrl, key: e.sourceUrl + ":" + clean(e.text).slice(0, 180),
  }));
function uniqueCitations(items: ThinkingCitation[]) {
  const seen = new Set<string>();
  return items.filter(e => {
    const key = clean(e.excerpt);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 12);
}

export function buildThinkingGraph(mp: Mindprint, model: Model): ThinkingGraph {
  const rootId = "core:" + mp.id;
  const nodes: GraphNode[] = [{ id: rootId, kind: "person", label: "Thinking Core", meetings: 0 }];
  const edges: GraphEdge[] = [];
  const details: Record<string, ThinkingDetail> = {};
  const selected: ThinkingDetail[] = [];
  const make = (layer: ThinkingLayer, key: string, label: string, interpretation: string,
                citations: ThinkingCitation[], confidence: number | null, whatWouldChange?: string) => {
    const found = uniqueCitations(citations);
    if (!found.length || !label.trim()) return;
    const id = layer + ":" + key;
    if (details[id]) return;
    const sources = new Set(found.map(sourceKey));
    const detail: ThinkingDetail = {
      id, layer, label, interpretation, evidenceCount: found.length,
      sourceCount: sources.size, confidence, citations: found, whatWouldChange,
    };
    details[id] = detail;
    selected.push(detail);
    nodes.push({ id, kind: "theme", label: label.slice(0, 76), meetings: 0 });
    edges.push({ id: "root:" + id, a: rootId, b: id, kind: "theme" });
  };
  const fromClaim = (layer: ThinkingLayer, key: string, label: string, c: Claim, interpretation?: string) =>
    make(layer, key, label, c.evidence[0]?.rawExcerpt || interpretation || c.statement,
         citationsFromRecords(c.evidence), c.confidence.score);
  const fromTrait = (layer: ThinkingLayer, key: string, trait: DossierTrait) =>
    make(layer, key, trait.label, trait.explanation, citationsFromDossier(trait.evidence), trait.confidence);

  model.thinking.filter(x => x.claim.evidence.length).slice(0, 9)
    .forEach(x => fromClaim("thinking", x.key, x.label, x.claim,
      x.claim.evidence[0]?.rawExcerpt || x.label));
  model.spectrum.filter(x => x.claim.evidence.length).slice(0, 7)
    .forEach(x => fromClaim("communication", x.key, x.claim.label, x.claim,
      "Communication style: " + x.claim.statement));
  model.leadership.filter(x => x.claim.evidence.length).slice(0, 7)
    .forEach(x => fromClaim("leadership", x.key, x.label, x.claim,
      "Leadership signal: " + x.claim.statement));
  model.risk.filter(x => x.claim.evidence.length).slice(0, 5)
    .forEach(x => fromClaim("risk", x.key, x.label, x.claim, x.description +
      "."));
  model.proof.filter(x => x.claim.evidence.length).slice(0, 7)
    .forEach(x => fromClaim("proof", x.key, x.label, x.claim,
      "Proof-related signal: " + x.claim.statement));
  model.trust.filter(x => x.claim.evidence.length).slice(0, 8)
    .forEach(x => fromClaim("trust", x.key, x.label, x.claim,
      "Trust signal: " + x.claim.statement));
  model.decisionTraits.filter(x => x.claim.evidence.length && x.value !== "Unclear" && x.value !== "Not observed")
    .slice(0, 6).forEach((x, i) =>
      fromClaim("decisions", String(i) + ":" + x.label, x.label + ": " + x.value, x.claim,
        "Decision style: " + x.claim.statement));
  model.priorities.filter(x => x.evidence.length).slice(0, 5)
    .forEach(x => fromClaim("drivers", x.key, x.label, x,
      "Expressed priority: " + x.statement));
  (mp.dossier?.psychology.motivators ?? []).slice(0, 5)
    .forEach((x, i) => fromTrait("drivers", "motivation:" + i, x));
  (mp.dossier?.psychology.decisionStyle ?? []).slice(0, 5)
    .forEach((x, i) => fromTrait("decisions", "dossier:" + i, x));
  (mp.dossier?.psychology.pressurePoints ?? []).slice(0, 4)
    .forEach((x, i) => fromTrait("friction", "work-context:" + i, x));

  // Deeper professional-priority hypotheses must be supported by independent
  // sources, not a single headline recycled into several AI conclusions.
  (mp.dossier?.inferences ?? []).filter(f => f.basis !== "direct" && f.claim.trim() &&
    !/health|trauma|diagnos|religion|politic|sex life|family status|ethnic|sexual orientation|vulnerability/i.test(f.category + " " + f.claim))
    .filter(f => new Set(citationsFromDossier(f.supporting).map(sourceKey)).size >= 2)
    .slice(0, 6).forEach((f, i) => make("hypotheses", "cited-inference:" + i, f.category,
      f.claim + (f.reasoning ? " " + f.reasoning : ""),
      citationsFromDossier(f.supporting), Math.min(65, f.probability), f.wouldChangeIf));
  model.timing.filter(c => c.evidence.length).slice(0, 5)
    .forEach(c => fromClaim("situations", c.key, c.label,
      c, c.statement));

  // Link additional source-backed workplace/communication observations without
  // treating hypothetical friction as a confirmed problem.
  model.friction.filter(x => x.claim.evidence.length).slice(0, 5)
    .forEach((x, i) => fromClaim("friction", "observed:" + i, x.label, x.claim,
      "Communication friction: " + x.why + (x.alternative ? " Alternative approach: " + x.alternative : "")));
  model.contradictions.filter(x => x.claim.evidence.length).slice(0, 4)
    .forEach((x, i) => fromClaim("friction", "contrast:" + i,
      "Stated vs observed: " + x.stated, x.claim,
      x.interpretation));
  // The model already normalizes cited dossier working-style traits into
  // thinkingInsights; do not duplicate them from the raw dossier.
  model.thinkingInsights.slice(0, 6)
    .forEach((x, i) => fromTrait("thinking", "triangulated:" + i, x));
  // A compiled profile is not authored speech, but its documented work still
  // belongs in the evidence network. Each node is a different saved passage,
  // never a fabricated trait or a duplicate node for the same observation.
  const work = withRecoveredEvidence(mp).evidence.filter(e => e.signals.includes("fact.professional"));
  const perTopic = new Map<string, EvidenceRecord[]>();
  for (const e of work) {
    const list = perTopic.get(e.normalizedSignal) ?? [];
    list.push(e); perTopic.set(e.normalizedSignal, list);
  }
  const ordered: EvidenceRecord[] = [];
  for (let i = 0; i < 24; i++) for (const list of perTopic.values()) if (list[i]) ordered.push(list[i]);
  for (const e of ordered.slice(0, 24)) {
    const text = e.rawExcerpt.trim().replace(/\s+/g, " ");
    const words = text.split(" ");
    const short = words.slice(0, 9).join(" ");
    make("professional", e.id, short + (words.length > 9 ? "…" : ""),
      e.normalizedSignal + ": " + text, citationsFromRecords([e]), null);
  }
  // Use only a bounded number of grounded observations, keeping the graph readable.
  // Add cross-connections only where the same excerpt is cited by both nodes.
  const sharedEvidence: Record<string, string[]> = {};
  for (let i = 0; i < selected.length; i++) for (let j = i + 1; j < selected.length; j++) {
    const a = selected[i], b = selected[j];
    const shared = a.citations.filter(x => b.citations.some(y =>
      x.key === y.key || (clean(x.excerpt).length > 45 && clean(x.excerpt) === clean(y.excerpt))));
    if (!shared.length) continue;
    const id = "shared:" + a.id + ":" + b.id;
    sharedEvidence[id] = shared.map(x => x.excerpt.slice(0, 220));
    edges.push({ id, a: a.id, b: b.id, kind: "explicit" });
  }
  const coverage = new Map(model.coverage.map(x => [x.category, x.total]));
  const unknowns = [
    ["decision", "Ask for an actual decision: alternatives considered, evidence requested and why the choice changed."],
    ["leadership", "Ask how they delegated and resolved disagreement in a real project."],
    ["relationship style", "Ask what makes collaboration effective and how they handle a missed commitment."],
    ["risk", "Ask for a project that went wrong and how they responded to the setback."],
  ].filter(([category]) => (coverage.get(category as typeof model.coverage[number]["category"]) || 0) === 0)
    .map(([, question]) => question).slice(0, 4);

  const strongest = selected.filter(x => x.layer !== "professional").sort((a, b) => b.sourceCount - a.sourceCount || b.evidenceCount - a.evidenceCount).slice(0, 3);
  details[rootId] = {
    id: rootId, layer: "root", label: "Thinking Core",
    interpretation: strongest.length
      ? "Leading observed styles: " + strongest.map(x => x.label).join(", ") + ". Select a node to see why and its source."
      : selected.length ? "Explore documented professional work and stated practices. Each node opens a cited passage." : "Add a professional interview, article, writing sample or transcript to populate the Brain.",
    evidenceCount: selected.reduce((sum, item) => sum + item.evidenceCount, 0),
    sourceCount: new Set(selected.flatMap(item => item.citations.map(sourceKey))).size,
    confidence: null, citations: [],
  };
  const graph: Graph = { nodes, edges, byId: new Map(nodes.map(n => [n.id, n])) };
  return { graph, details, unknowns, sharedEvidence };
}
