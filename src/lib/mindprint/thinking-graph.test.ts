import { describe, expect, it } from "vitest";
import { buildModel } from "./model";
import { buildThinkingGraph, graphDisplayLabel } from "./thinking-graph";
import { buildNeuralPathData } from "./brain-network/from-thinking-graph";
import type { EvidenceRecord, Mindprint } from "./types";

function subject(evidence: EvidenceRecord[] = []): Mindprint {
  return {
    id: "subject-1", subject: { name: "Example Person", headline: "Operator", role: "Owner", company: "Example Company" },
    goal: "Understand", depth: "Full Intelligence", evidence,
    // Evidence counts only when its excerpt is in a saved source.
    sources: [...new Set(evidence.map(e => e.sourceId))].map(id => { const rs = evidence.filter(e => e.sourceId === id); return {
      id, type: rs[0]!.sourceType, name: rs[0]!.sourceName, url: rs[0]!.sourceUrl, date: rs[0]!.date,
      text: rs.map(e => e.rawExcerpt).join(" "), observationType: rs[0]!.observationType, reliability: 0.9 }; }),
    createdAt: "2026-10-30", updatedAt: "2026-10-30", demo: true, favorite: false,
    pinned: false, tags: [], stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced",
  };
}
function record(id: string, signals: string[], excerpt: string, sourceId = "src-a"): EvidenceRecord {
  return {
    id, sourceId, sourceName: "Verified professional interview", sourceType: "article",
    sourceUrl: "https://example.com/professional-interview", date: "2026-10-30",
    rawExcerpt: excerpt, normalizedSignal: "observed", signals, category: "decision",
    weight: 1, recencyWeight: 1, confidence: 0.85, sourceReliability: 0.9,
    observationType: "observed",
  };
}

describe("Thinking Core Graph", () => {
  it("keeps unsupported thinking domains absent instead of inventing an identity", () => {
    const p = subject();
    const result = buildThinkingGraph(p, buildModel(p));
    expect(result.graph.nodes).toHaveLength(1);
    expect(result.graph.edges).toHaveLength(0);
    expect(result.details["core:subject-1"].confidence).toBeNull();
    expect(result.unknowns.length).toBeGreaterThan(0);
  });
  it("creates citation-backed signals and shared-citation edges only", () => {
    const p = subject([
      record("e1", ["think.analytical", "trust.evidence"], "I ask for evidence and the cost before deciding.", "src-a"),
      record("e2", ["trust.expertise"], "The team's demonstrated expertise matters to me.", "src-b"),
    ]);
    const result = buildThinkingGraph(p, buildModel(p));
    const analytic = result.details["thinking:think.analytical"];
    const evidenceTrust = result.details["trust:trust.evidence"];
    expect(analytic.citations[0].excerpt).toContain("ask for evidence");
    expect(evidenceTrust.sourceCount).toBe(1);
    expect(result.graph.edges.some(e =>
      e.kind === "explicit" &&
      [e.a, e.b].includes(analytic.id) && [e.a, e.b].includes(evidenceTrust.id))).toBe(true);
    expect(result.graph.edges.some(e =>
      e.kind === "explicit" &&
      [e.a, e.b].includes("trust:trust.expertise") &&
      [e.a, e.b].includes(analytic.id))).toBe(false);
  });
  it("keeps short node labels in both views without removing any selected-node evidence", () => {
    const quote = "I ask for evidence and the cost before deciding.";
    const p = subject([record("e1", ["think.analytical", "trust.evidence"], quote)]);
    const model = buildModel(p);
    const graph = buildThinkingGraph(p, model);
    const brain = buildNeuralPathData(p, model);
    expect(graphDisplayLabel("professional", quote, "Client value and project delivery")).toBe("Client value");
    expect(graphDisplayLabel("thinking", "Strategic thinking")).toBe("Strategic thinking");
    expect(graphDisplayLabel("decisions", "Risk posture: Risk-managed")).toBe("Risk-managed");
    expect(graph.graph.nodes.every(n => n.label.split(/\s+/).length <= 2)).toBe(true);
    for (const n of brain.profile.nodes.filter(n => n.id !== "core:" + p.id)) {
      expect(n.label).toBe(graph.graph.nodes.find(x => x.id === n.id)?.label);
      expect(n.fullTitle).toBe(graph.details[n.id].label);
      expect(brain.evidence.details[n.id].citations).toEqual(graph.details[n.id].citations);
      expect(n.description).toBe(graph.details[n.id].interpretation);
    }
  });
  it("does not show unsupported psychological claims, even when text is present", () => {
    const p = subject();
    p.dossier = {
      generatedAt: "2026-10-30", summary: "", location: "", education: [], career: [],
      businesses: [], links: [], topics: [], sources: [], searchedPages: 0, mbti: null,
      psychology: {
        overview: "", workingStyle: [], decisionStyle: [], howToEngage: [], pressurePoints: [],
        motivators: [{ label: "Private motive", explanation: "Unsupported", confidence: 99, evidence: [] }],
      },
    };
    const result = buildThinkingGraph(p, buildModel(p));
    expect(Object.values(result.details).map(x => x.label)).not.toContain("Private motive");
  });
});
