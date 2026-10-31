import { describe, expect, it } from "vitest";
import { calculateScenario, isValidTenantId, validateEvidenceGraph, type EvidenceGraph } from "./evidence-graph";

const base = (): EvidenceGraph => ({
  tenantId: "tenant_9822",
  evidence: [{ kind: "evidence", id: "e1", tenantId: "tenant_9822", origin: "public_source", excerpt: "x", recordedAt: "2026-01-01" }],
  findings: [{ kind: "finding", id: "f1", tenantId: "tenant_9822", statement: "s", evidenceIds: ["e1"], confidence: 0.6 }],
  decisions: [{ kind: "decision", id: "d1", tenantId: "tenant_9822", title: "t", findingIds: ["f1"] }],
  outcomes: [{ kind: "outcome", id: "o1", tenantId: "tenant_9822", decisionId: "d1", metric: "m" }],
});
const codes = (g: EvidenceGraph) => validateEvidenceGraph(g).map(i => i.code);

describe("evidence graph", () => {
  it("accepts a complete graph", () => expect(codes(base())).toEqual([]));
  it("validates tenant IDs", () => {
    expect(isValidTenantId("tenant_9822")).toBe(true);
    for (const bad of ["", "ab", "../x", "a b c", null, 42]) expect(isValidTenantId(bad)).toBe(false);
    expect(codes({ ...base(), tenantId: "!" })).toContain("invalid_tenant");
  });
  it("flags cross-tenant nodes", () => {
    const g = base(); g.findings[0].tenantId = "other_tenant";
    expect(codes(g)).toContain("tenant_mismatch");
  });
  it("flags missing evidence references", () => {
    const g = base(); g.findings[0].evidenceIds = ["e404"];
    expect(codes(g)).toEqual(["missing_evidence"]);
    g.findings[0].evidenceIds = [];
    expect(codes(g)).toEqual(["missing_evidence"]);
  });
  it("requires consent for private self-reports", () => {
    const g = base(); g.evidence[0].origin = "private_self_report";
    expect(codes(g)).toEqual(["missing_consent"]);
    g.evidence[0].consentRef = "consent-1";
    expect(codes(g)).toEqual([]);
  });
  it("flags broken decision and outcome links", () => {
    const g = base(); g.decisions[0].findingIds = ["f9"]; g.outcomes[0].decisionId = "d9";
    expect(codes(g)).toEqual(["missing_finding", "missing_decision"]);
  });
  it("calculates deterministic scenarios with an explicit label", () => {
    const r = calculateScenario({ baseline: 100, adjustments: [{ label: "a", deltaPct: 10 }, { label: "b", deltaPct: -50 }] });
    expect(r.result).toBe(55);
    expect(r.steps.map(s => s.value)).toEqual([110, 55]);
    expect(r.label).toBe("Deterministic scenario — not validated forecasting");
    expect(calculateScenario({ baseline: 100, adjustments: [{ label: "a", deltaPct: 10 }] })).toEqual(calculateScenario({ baseline: 100, adjustments: [{ label: "a", deltaPct: 10 }] }));
    expect(() => calculateScenario({ baseline: NaN, adjustments: [] })).toThrow();
  });
});
