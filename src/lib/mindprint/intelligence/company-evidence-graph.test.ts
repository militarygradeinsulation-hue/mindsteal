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
