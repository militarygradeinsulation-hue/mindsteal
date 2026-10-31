import { describe, expect, it } from "vitest";
import { importGoldenEvidence } from "./golden-evidence-import";
import { validateEvidenceGraph } from "./evidence-graph";
import type { CompanyWorkspace } from "../types";
describe("Golden Report evidence import", () => {
  it("creates organization-scoped source-backed hypotheses", () => {
    const workspace = {
      id: "company-1",
      goldenReports: [{
        id: "report-1", fileName: "audit.json", version: 2,
        uploadedAt: "2026-10-31T00:00:00Z", findings: [
          { title: "Delayed handoffs", summary: "Recorded in the report" },
        ],
      }],
    } as CompanyWorkspace;
    const graph = importGoldenEvidence(workspace);
    expect(graph.evidence[0]).toMatchObject({ organizationId: "company-1", sourceId: "report-1", kind: "golden_report" });
    expect(graph.findings[0].status).toBe("hypothesis");
    expect(validateEvidenceGraph(graph)).toEqual([]);
  });
  it("skips deleted reports", () => {
    const workspace = { id: "company-1", goldenReports: [{ deletedAt: "2026-10-31" }] } as unknown as CompanyWorkspace;
    expect(importGoldenEvidence(workspace).findings).toHaveLength(0);
  });
});
