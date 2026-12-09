/**
 * Evidence-anchored Thinking Graph. This models possible working patterns, never
 * a person's diagnosis, private mental state, or a causal personality theory.
 * Root edges mean "part of this evidence map"; cross-edges mean literal shared
 * evidence, NOT that one characteristic causes another.
 */
import { withRecoveredEvidence } from "./extract";
import { canonicalSourceUrl, isIdentityBoundSource, isSubstantivePassage, professionalPassageLabel, normalizedText } from "./facts-only";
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
  excerpt: e.rawExcerpt.trim(), source: e.sourceName,
  ...(e.sourceUrl ? { url: e.sourceUrl } : {}),
  key: e.sourceId + ":" + clean(e.rawExcerpt),
}));
const citationsFromDossier = (citations: Cited[]): ThinkingCitation[] => citations
  .filter(e => {
    try { return e.text.trim().length >= 14 && ["https:", "http:"].includes(new URL(e.sourceUrl).protocol); }
    catch { return false; }
  })
  .map(e => ({
    excerpt: e.text.trim(), source: new URL(e.sourceUrl).hostname,
    url: e.sourceUrl, key: e.sourceUrl + ":" + clean(e.text),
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

/** Compact canvas labels only; full titles, evidence and IDs stay unchanged. */
export function compactThinkingLabel(label: string): string {
  const short = label.replace(/\b(?:evidence of|documented|observed|professional|expressed|published|context|signal|style|pattern)\b/gi, " ")
    .replace(/\s+/g, " ").replace(/^\W+|\W+$/g, "").trim();
  const words = (short || label).split(/\s+/);
  return words.slice(0, 3).join(" ");
}

export function buildThinkingGraph(mp: Mindprint, model: Model): ThinkingGraph {
  const rootId = "core:" + mp.id;
  const nodes: GraphNode[] = [{ id: rootId, kind: "person", label: "Thinking Core", meetings: 0 }];
  const edges: GraphEdge[] = [];
  const details: Record<string, ThinkingDetail> = {};
  const selected: ThinkingDetail[] = [];
  const visualLabels = new Map<string, number>();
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
    const base = compactThinkingLabel(layer === "professional" ? interpretation.split(":")[0] : label);
    const occurrence = (visualLabels.get(base.toLowerCase()) ?? 0) + 1;
    visualLabels.set(base.toLowerCase(), occurrence);
    const display = occurrence > 1 ? base + " " + occurrence : base;
    nodes.push({ id, kind: "theme", label: display, meetings: 0 });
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
  // Preserve substantive evidence from ALL accepted source formats, not just
  // compiled profiles. Passage nodes explain what the material actually says.
  // Never assign extra personality traits simply to increase graph density.
  const sources = (mp.sources ?? []).filter(src => isIdentityBoundSource(src, mp));
  const sourceById = new Map(sources.map(src => [src.id, src]));
  const workByQuote = new Map<string, { citation: ThinkingCitation; topic: string }>();
  const addPassage = (citation: ThinkingCitation, topic: string) => {
    if (!isSubstantivePassage(citation.excerpt) ||
        /\b(?:diagnos\w*|medical|religio\w*|politic\w*|sexual|ethnic\w*|trauma|home address|phone number|personal email)\b/i.test(citation.excerpt)) return;
    const key = normalizedText(citation.excerpt);
    if (!workByQuote.has(key)) workByQuote.set(key, { citation, topic });
  };
  for (const e of withRecoveredEvidence(mp).evidence) {
    const src = sourceById.get(e.sourceId);
    if (!src || !normalizedText(src.text).includes(normalizedText(e.rawExcerpt))) continue;
    const topic = professionalPassageLabel(e.rawExcerpt) ||
      ({ execution: "Documented execution", leadership: "Leadership context", "strategic thinking": "Professional strategy", priorities: "Stated professional priorities", "change orientation": "Innovation and change", decision: "Decision context", learning: "Professional learning", communication: "Published communication" } as Record<string,string>)[e.category];
    if (!topic) continue;
    addPassage(citationsFromRecords([e])[0], topic);
  }
  for (const f of mp.researchGraph?.facts ?? []) {
    if (!["role", "organization", "business", "communication", "priority", "process", "technology", "market"].includes(f.kind)) continue;
    const src = sources.find(s => s.url && canonicalSourceUrl(s.url) === canonicalSourceUrl(f.sourceUrl) &&
      normalizedText(s.text).includes(normalizedText(f.quote)));
    if (!src) continue;
    addPassage({ excerpt: f.quote.trim(), source: src.name, url: src.url, key: src.id + ":" + clean(f.quote) },
      "Documented " + f.kind);
  }
  // Round-robin topics so a single source or keyword does not dominate the view.
  const perTopic = new Map<string, { citation: ThinkingCitation; topic: string }[]>();
  for (const entry of workByQuote.values()) {
    const list = perTopic.get(entry.topic) ?? []; list.push(entry); perTopic.set(entry.topic, list);
  }
  const ordered: { citation: ThinkingCitation; topic: string }[] = [];
  for (let i = 0; i < 40; i++) for (const list of perTopic.values()) if (list[i]) ordered.push(list[i]);
  for (const [i, entry] of ordered.slice(0, 40).entries()) {
    const text = entry.citation.excerpt.replace(/\s+/g, " ").trim();
    const words = text.split(" ");
    const short = words.slice(0, 11).join(" ");
    make("professional", "passage:" + i, short + (words.length > 11 ? "…" : ""),
      entry.topic + ": " + text, [entry.citation], null);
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
    evidenceCount: new Set(selected.flatMap(item => item.citations.map(c => clean(c.excerpt)))).size,
    sourceCount: new Set(selected.flatMap(item => item.citations.map(sourceKey))).size,
    confidence: null, citations: [],
  };
  const graph: Graph = { nodes, edges, byId: new Map(nodes.map(n => [n.id, n])) };
  return { graph, details, unknowns, sharedEvidence };
}
