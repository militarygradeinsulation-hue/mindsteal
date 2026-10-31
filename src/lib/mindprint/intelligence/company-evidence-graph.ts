import type { CompanyWorkspace } from "../types";
import type { EvidenceGraph } from "./evidence-graph";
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
  const graph: EvidenceGraph = {
    organizationId: workspace.id,
    evidence: [...golden.evidence, ...workflow.evidence],
    findings: golden.findings,
    connections: workflow.connections,
    decisions: [],
    outcomes: [],
  };
  return {
    graph,
    errors: validateEvidenceGraph(graph),
    excludedWorkflowLinks: workflow.excluded,
  };
}
