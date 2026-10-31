import type { CompanyGoldenReport, CompanyWorkspace } from "../types";
import type { EvidenceGraph, EvidenceRecord, Finding } from "./evidence-graph";

/** Import source-attributed report statements as hypotheses, not verified conclusions. */
export function importGoldenEvidence(workspace: CompanyWorkspace): EvidenceGraph {
  const evidence: EvidenceRecord[] = [];
  const findings: Finding[] = [];
  for (const report of (workspace.goldenReports ?? []).filter(r => !r.deletedAt)) {
    for (let i = 0; i < report.findings.length; i++) {
      const item = report.findings[i];
      const id = "golden:" + report.id + ":finding:" + i;
      const excerpt = [item.title, item.summary].filter(Boolean).join(" — ").trim();
      if (!excerpt) continue;
      evidence.push({
        id, organizationId: workspace.id, sourceId: report.id,
        sourceLabel: report.fileName + " (version " + report.version + ")",
        kind: "golden_report", excerpt, capturedAt: report.uploadedAt,
      });
      findings.push({
        id: id + ":claim", organizationId: workspace.id, statement: item.title || excerpt,
        status: "hypothesis", supportingEvidenceIds: [id],
        contradictingEvidenceIds: [], alternativeExplanations: [],
        createdAt: report.uploadedAt,
      });
    }
  }
  return { organizationId: workspace.id, evidence, findings, connections: [], decisions: [], outcomes: [] };
}
