import type { MindprintNode, MindprintProfile, CategoryType } from './types';
import type { ThinkingLayer } from '../thinking-graph';
import { BRAIN_CORE_POSITION, BRAIN_NODES_PER_LAYER, placeBrainNode } from './layer-layout';

/**
 * Anonymous homepage illustration rendered with the SAME BrainCanvas,
 * geometry, layer anchors and per-domain caps as the report Thinking Pattern
 * brain. Authored data only: no store, report, subject or evidence inputs.
 * Topics are generic lenses; links are illustrative and carry no citations.
 */
const domains: { layer: ThinkingLayer; category: CategoryType; topics: string[] }[] = [
  { layer: 'thinking', category: 'How they think', topics: ['Framing', 'Abstraction', 'Systems view', 'Pattern seeking', 'Analogies', 'First principles', 'Sequencing', 'Reframing'] },
  { layer: 'communication', category: 'Communication', topics: ['Clarity', 'Directness', 'Storytelling', 'Brevity', 'Questions', 'Tone', 'Specificity', 'Listening cues'] },
  { layer: 'decisions', category: 'Decisions', topics: ['Tradeoffs', 'Speed', 'Reversibility', 'Criteria', 'Escalation', 'Consensus', 'Ownership', 'Timing'] },
  { layer: 'trust', category: 'Trust', topics: ['Credibility', 'Consistency', 'Candor', 'Reciprocity', 'Follow-through', 'Openness', 'Boundaries', 'Repair'] },
  { layer: 'proof', category: 'Proof preferences', topics: ['Data', 'Case studies', 'Demos', 'References', 'Benchmarks', 'Pilots', 'Expert view', 'Track record'] },
  { layer: 'leadership', category: 'Leadership', topics: ['Vision', 'Delegation', 'Coaching', 'Standards', 'Alignment', 'Recognition', 'Accountability', 'Focus'] },
  { layer: 'risk', category: 'Risk & change', topics: ['Caution', 'Experiments', 'Rollout', 'Contingency', 'Change pace', 'Novelty', 'Safeguards', 'Downside'] },
  { layer: 'drivers', category: 'Expressed drivers', topics: ['Growth', 'Mastery', 'Impact', 'Autonomy', 'Recognition', 'Stability', 'Craft', 'Mission'] },
  { layer: 'friction', category: 'Workplace friction', topics: ['Ambiguity', 'Delays', 'Rework', 'Overload', 'Misalignment', 'Handoffs', 'Scope creep', 'Silos'] },
  { layer: 'hypotheses', category: 'Deeper hypotheses', topics: ['Motivation', 'Priorities', 'Constraints', 'Incentives', 'Context', 'Identity at work', 'Values', 'Long view'] },
  { layer: 'situations', category: 'Work events', topics: ['Launches', 'Negotiations', 'Hiring', 'Reviews', 'Crises', 'Planning', 'Pitches', 'Retros'] },
];

const CORE_ID = 'public-core';
const nodes: MindprintNode[] = [];
const kinds = new Map<string, Map<string, 'same_excerpt' | 'same_source'>>();
const link = (a: string, b: string, kind: 'same_excerpt' | 'same_source') => {
  if (a === b || kinds.get(a)?.has(b)) return;
  (kinds.get(a) ?? kinds.set(a, new Map()).get(a)!).set(b, kind);
  (kinds.get(b) ?? kinds.set(b, new Map()).get(b)!).set(a, kind);
};
const idOf = (d: number, t: number) => `public:${domains[d].layer}:${t}`;

domains.forEach((domain, d) => domain.topics.slice(0, BRAIN_NODES_PER_LAYER).forEach((topic, t) => {
  const id = idOf(d, t);
  nodes.push({
    id, label: topic, fullTitle: topic, category: domain.category,
    ...placeBrainNode(id, domain.layer),
    // A few anchors per domain read as "High" so the shared heat palette varies.
    significance: t < 2 ? 'High' : 'Medium',
    description: `Illustrative ${domain.category.toLowerCase()} lens. In a real report this node only appears with cited source excerpts.`,
    citations: 0,
    visualWeight: 1 + ((t * 5 + d * 3) % 4),
    connections: [],
  });
}));

// Dense intra-domain web (every pair inside a domain), mirroring how a rich
// report clusters patterns that share passages.
domains.forEach((domain, d) => {
  for (let a = 0; a < domain.topics.length; a++)
    for (let b = a + 1; b < domain.topics.length; b++) link(idOf(d, a), idOf(d, b), 'same_excerpt');
});
// Cross-domain bridges, approaching the ~1,000-link density of a rich report
// brain (Joseph's saved report draws 64 patterns / 1,088 connections).
domains.forEach((_, d) => {
  for (let t = 0; t < BRAIN_NODES_PER_LAYER; t++) {
    for (let step = 1; step <= 5; step++) link(idOf(d, t), idOf((d + step) % domains.length, t), 'same_excerpt');
    link(idOf(d, t), idOf((d + 1) % domains.length, (t + 3) % BRAIN_NODES_PER_LAYER), 'same_excerpt');
    link(idOf(d, t), idOf((d + 2) % domains.length, (t + 5) % BRAIN_NODES_PER_LAYER), 'same_excerpt');
  }
});
// Contextual (dashed) paths, capped like the report: <=4 per node, <=100 total.
{
  const count = new Map<string, number>();
  let total = 0;
  for (let d = 0; d < domains.length && total < 100; d++)
    for (let t = 0; t < BRAIN_NODES_PER_LAYER && total < 100; t++) {
      const a = idOf(d, t), b = idOf((d + 5) % domains.length, (t * 3 + 1) % BRAIN_NODES_PER_LAYER);
      if ((count.get(a) ?? 0) >= 4 || (count.get(b) ?? 0) >= 4 || kinds.get(a)?.has(b)) continue;
      link(a, b, 'same_source');
      count.set(a, (count.get(a) ?? 0) + 1); count.set(b, (count.get(b) ?? 0) + 1);
      total++;
    }
}
for (const node of nodes) {
  const map = kinds.get(node.id) ?? new Map();
  node.connections = [...map.keys()];
  node.connectionKinds = Object.fromEntries(map);
}

const core: MindprintNode = {
  id: CORE_ID, label: 'Thinking core', fullTitle: 'Thinking core', category: 'All patterns',
  ...BRAIN_CORE_POSITION, significance: 'Core', citations: 0, visualWeight: 12, connections: [],
  description: 'Where a real report summarizes cited patterns. This homepage view is an anonymous illustration.',
};

export const publicBrainIllustration: MindprintProfile = {
  id: 'public-illustration', name: '', role: '', title: 'Pattern connections',
  subtitle: 'Illustrative network — not a person’s profile or a brain measurement.',
  coreOverview: '', unlockedQuestions: [],
  nodes: [core, ...nodes],
};

/** Unique undirected pattern links drawn on top of the anatomical web. */
export function countBrainLinks(profile: MindprintProfile) {
  const pairs = new Set<string>();
  for (const n of profile.nodes) for (const id of n.connections) pairs.add([n.id, id].sort().join('|'));
  return pairs.size;
}
