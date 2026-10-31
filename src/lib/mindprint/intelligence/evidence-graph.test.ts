import { describe, expect, it } from "vitest";
import { calculateLaborScenario, reviewFinding, validateEvidenceGraph, type EvidenceGraph } from "./evidence-graph";
const graph: EvidenceGraph = {
  organizationId: "org-a",
  evidence: [{ id:"e1",organizationId:"org-a",sourceId:"report-1",sourceLabel:"Golden Report",kind:"golden_report",excerpt:"Approval took 12 days",capturedAt:"2026-10-31" }],
  findings: [{ id:"f1",organizationId:"org-a",statement:"Approval delays",status:"hypothesis",supportingEvidenceIds:["e1"],contradictingEvidenceIds:[],alternativeExplanations:["Capacity constraints"],createdAt:"2026-10-31" }],
  connections: [], decisions: [], outcomes: [],
};
describe("Mindprint evidence graph", () => {
  it("accepts sourced, tenant-scoped evidence", () => {
    expect(validateEvidenceGraph(graph)).toEqual([]);
    expect(reviewFinding(graph,"f1")?.readyForReview).toBe(true);
  });
  it("rejects cross-tenant evidence", () => {
    expect(validateEvidenceGraph({...graph,evidence:[{...graph.evidence[0],organizationId:"org-b"}]})).toContain("evidence e1: organization mismatch");
  });
  it("flags missing source references instead of inventing them", () => {
    const altered = {...graph,findings:[{...graph.findings[0],supportingEvidenceIds:["missing"]}]};
    expect(reviewFinding(altered,"f1")?.missingEvidenceIds).toEqual(["missing"]);
  });
  it("requires consent reference for private self-reports", () => {
    const altered = {...graph,evidence:[{...graph.evidence[0],kind:"verified_self_report" as const}]};
    expect(validateEvidenceGraph(altered)).toContain("evidence e1: consent reference required");
  });
  it("calculates transparent scenario arithmetic without claiming forecasting", () => {
    expect(calculateLaborScenario(80,0.5,75)).toEqual({annualHours:480,annualLaborValue:36000,isValidatedForecast:false});
    expect(() => calculateLaborScenario(-1,1,75)).toThrow();
  });
});
