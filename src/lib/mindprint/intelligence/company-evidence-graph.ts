import type { CompanyWorkspace } from "../types";
import type { EvidenceGraph, DecisionRecord, OutcomeRecord } from "./evidence-graph";
import { validateEvidenceGraph } from "./evidence-graph";
import { importGoldenEvidence } from "./golden-evidence-import";
import { importWorkflowEvidence } from "./workflow-evidence";

export interface CompanyEvidenceResult {
  graph: EvidenceGraph;
  errors: string[];
  excludedWorkflowLinks: { id: string; reason: string }[];
}

/** Combine two explicitly sourced company datasets without inferring missing links. */
export function buildCompanyEvidenceGraph(workspace: CompanyWorkspace): CompanyEvidenceResult {
  const golden = importGoldenEvidence(workspace);
  const workflow = importWorkflowEvidence(workspace);
  const decisions: DecisionRecord[] = (workspace.decisionLedger ?? []).map(d => ({
    id: d.id, organizationId: workspace.id, title: d.title,
    alternatives: [], assumptions: d.rationale ? [d.rationale] : [],
    evidenceIds: [], expectedMeasures: [...new Set(d.outcomes.map(o => o.measure))], createdAt: d.createdAt,
  }));
  const outcomes: OutcomeRecord[] = (workspace.decisionLedger ?? []).flatMap(d => d.outcomes.map(o => ({
    id: o.id, organizationId: workspace.id, decisionId: d.id, measuredAt: o.measuredAt,
    measure: o.measure, baseline: o.baseline, actual: o.actual, unit: o.unit,
  })));
  const graph: EvidenceGraph = {
    organizationId: workspace.id,
    evidence: [...golden.evidence, ...workflow.evidence],
    findings: golden.findings,
    connections: workflow.connections,
    decisions,
    outcomes,
  };
  return {
    graph,
    errors: validateEvidenceGraph(graph),
    excludedWorkflowLinks: workflow.excluded,
  };
}
