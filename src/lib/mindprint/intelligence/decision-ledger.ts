import type { DecisionRecord, EvidenceGraph, OutcomeRecord } from "./evidence-graph";
import { validateEvidenceGraph } from "./evidence-graph";

function assertValid(graph: EvidenceGraph): EvidenceGraph {
  const errors = validateEvidenceGraph(graph);
  if (errors.length) throw new Error(errors.join("; "));
  return graph;
}

/** Immutable update; callers must persist the returned graph in an authorized store. */
export function recordDecision(graph: EvidenceGraph, decision: DecisionRecord): EvidenceGraph {
  if (decision.organizationId !== graph.organizationId) throw new Error("Organization mismatch");
  if (graph.decisions.some(d => d.id === decision.id)) throw new Error("Decision already exists");
  return assertValid({ ...graph, decisions: [...graph.decisions, decision] });
}

/** Outcome must reference a recorded decision; measurements are descriptive. */
export function recordOutcome(graph: EvidenceGraph, outcome: OutcomeRecord): EvidenceGraph {
  if (outcome.organizationId !== graph.organizationId) throw new Error("Organization mismatch");
  if (graph.outcomes.some(o => o.id === outcome.id)) throw new Error("Outcome already exists");
  return assertValid({ ...graph, outcomes: [...graph.outcomes, outcome] });
}

export function decisionHistory(graph: EvidenceGraph, decisionId: string) {
  const decision = graph.decisions.find(d => d.id === decisionId);
  if (!decision) return null;
  return {
    decision,
    evidence: graph.evidence.filter(e => decision.evidenceIds.includes(e.id)),
    outcomes: graph.outcomes.filter(o => o.decisionId === decisionId).sort((a, b) => a.measuredAt.localeCompare(b.measuredAt)),
    isCausalProof: false as const,
  };
}
