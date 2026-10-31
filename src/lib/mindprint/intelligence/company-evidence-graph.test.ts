import { describe, expect, it } from "vitest";
import type { CompanyWorkspace } from "../types";
import { buildCompanyEvidenceGraph } from "./company-evidence-graph";

describe("company evidence graph", () => {
  it("combines Golden Report hypotheses with documented workflow links", () => {
    const workspace = {
      id: "org", members: [{ id: "a" }, { id: "b" }],
      goldenReports: [{ id: "report", fileName: "golden.json", version: 1, uploadedAt: "2026-10-31", findings: [{ title: "Slow approval", summary: "Handoffs take time" }] }],
      relationships: [{ id: "link", fromMemberId: "a", toMemberId: "b", type: "handoff", status: "confirmed", evidence: "Owner confirmed handoff", updatedAt: "2026-10-31" }],
    } as CompanyWorkspace;
    const result = buildCompanyEvidenceGraph(workspace);
    expect(result.errors).toEqual([]);
    expect(result.graph.evidence).toHaveLength(2);
    expect(result.graph.findings[0].status).toBe("hypothesis");
    expect(result.graph.connections[0].confirmed).toBe(true);
  });
  it("includes recorded decisions and outcomes without claiming causal proof", () => {
    const workspace = { id: "org", members: [], decisionLedger: [{ id: "d1", title: "Test workflow", rationale: "Pilot first", evidenceNote: "", createdAt: "2026-10-31", outcomes: [{ id: "o1", measure: "Hours", baseline: 10, actual: 8, unit: "hours", measuredAt: "2026-11-30" }] }] } as unknown as CompanyWorkspace;
    const result = buildCompanyEvidenceGraph(workspace);
    expect(result.errors).toEqual([]);
    expect(result.graph.decisions).toHaveLength(1);
    expect(result.graph.outcomes[0]).toMatchObject({ decisionId: "d1", baseline: 10, actual: 8 });
  });
  it("keeps invalid workflow references out of the combined graph", () => {
    const workspace = {
      id: "org", members: [{ id: "a" }],
      relationships: [{ id: "bad", fromMemberId: "a", toMemberId: "missing", type: "reports_to", status: "confirmed", updatedAt: "2026-10-31" }],
    } as CompanyWorkspace;
    const result = buildCompanyEvidenceGraph(workspace);
    expect(result.graph.connections).toEqual([]);
    expect(result.excludedWorkflowLinks).toHaveLength(1);
  });
});
