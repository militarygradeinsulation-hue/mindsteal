import { describe, expect, it } from "vitest";
import type { EvidenceGraph, DecisionRecord, OutcomeRecord } from "./evidence-graph";
import { recordDecision, recordOutcome, decisionHistory } from "./decision-ledger";
const empty = (): EvidenceGraph => ({ organizationId: "org-1", evidence: [], findings: [], connections: [], decisions: [], outcomes: [] });
const decision: DecisionRecord = { id: "d1", organizationId: "org-1", title: "Pilot revised workflow", alternatives: ["Keep existing"], assumptions: [], evidenceIds: [], expectedMeasures: ["Hours per task"], createdAt: "2026-10-31" };
const outcome: OutcomeRecord = { id: "o1", organizationId: "org-1", decisionId: "d1", measuredAt: "2026-11-30", measure: "Hours per task", baseline: 5, actual: 4, unit: "hours" };
describe("decision ledger", () => {
  it("tracks outcomes without modifying the input graph", () => {
    const graph = empty();
    const next = recordOutcome(recordDecision(graph, decision), outcome);
    expect(graph.decisions).toHaveLength(0);
    expect(decisionHistory(next, "d1")).toMatchObject({ isCausalProof: false });
    expect(decisionHistory(next, "d1")?.outcomes).toHaveLength(1);
  });
  it("rejects cross-organization records", () => {
    expect(() => recordDecision(empty(), { ...decision, organizationId: "other" })).toThrow("Organization mismatch");
  });
  it("rejects missing decisions and duplicate IDs", () => {
    expect(() => recordOutcome(empty(), outcome)).toThrow("missing decision");
    expect(() => recordDecision(recordDecision(empty(), decision), decision)).toThrow("already exists");
  });
});
