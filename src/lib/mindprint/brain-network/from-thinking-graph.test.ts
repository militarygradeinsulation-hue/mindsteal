import { describe, expect, it } from "vitest";
import { buildModel } from "../model";
import type { EvidenceRecord, Mindprint } from "../types";
import { buildNeuralPathData } from "./from-thinking-graph";

function person(id = "person-1", evidence: EvidenceRecord[] = []): Mindprint {
  return {
    id, subject: { name: "Sample Professional", headline: "Operations", role: "Owner", company: "Example Co" },
    goal: "Understand", depth: "Full Intelligence", sources: [], evidence,
    createdAt: "2026-11-05", updatedAt: "2026-11-05", demo: false, favorite: false,
    pinned: false, tags: [], stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced",
  };
}
function rec(id: string, signals: string[], excerpt: string, source = "source-" + id): EvidenceRecord {
  return {
    id, sourceId: source, sourceType: "article", sourceName: "Public professional interview",
    sourceUrl: "https://example.com/interview/" + source,
    date: "2026-11-05", rawExcerpt: excerpt, normalizedSignal: excerpt, signals,
    category: "decision", weight: 1, recencyWeight: 1, confidence: 0.8,
    sourceReliability: 0.9, observationType: "observed",
  };
}

describe("Brain source-to-Mindprint adapter", () => {
  it("gives every saved person a distinct non-diagnostic core without manufacturing traits", () => {
    const empty = person();
    const mapped = buildNeuralPathData(empty, buildModel(empty));
    expect(mapped.profile.id).toBe(empty.id);
    expect(mapped.profile.nodes).toHaveLength(1);
    expect(mapped.profile.nodes[0].significance).toBe("Core");
    expect(mapped.profile.nodes[0].connections).toEqual([]);
    expect(mapped.countedLinks).toBe(0);
    expect(mapped.profile.coreOverview).toMatch(/No attributable evidence/i);
  });

  it("includes only evidence-cited links, symmetric and matched to the person's own scan", () => {
    const mp = person("person-alex", [
      rec("one", ["think.analytical", "trust.evidence"],
        "I always ask for evidence and costs before agreeing to a decision.", "same-page"),
      rec("two", ["trust.expertise"],
        "We depend on demonstrated expertise and experienced operators.", "other-page"),
    ]);
    const result = buildNeuralPathData(mp, buildModel(mp));
    const analytic = result.profile.nodes.find(n => n.id === "thinking:think.analytical");
    const trust = result.profile.nodes.find(n => n.id === "trust:trust.evidence");
    expect(analytic).toBeDefined();
    expect(trust).toBeDefined();
    expect(analytic?.connections).toContain(trust?.id);
    expect(trust?.connections).toContain(analytic?.id);
    expect(result.linked[analytic!.id][0].shared[0]).toContain("ask for evidence");
    const expertise = result.profile.nodes.find(n => n.id === "trust:trust.expertise");
    expect(expertise?.connections).not.toContain(analytic?.id);
    expect(result.countedLinks).toBeGreaterThan(0);
    expect(result.profile.nodes.every(n => n.id.startsWith("core:") || result.evidence.details[n.id]?.citations.length)).toBe(true);
  });

  it("remaps every new or saved scan deterministically without static demo profiles", () => {
    const a = person("person-a", [rec("a1", ["think.analytical"], "We need evidence and costs on every proposal.")]);
    const b = person("person-b", [rec("b1", ["trust.expertise"], "We check expertise, skills, and evidence.")]);
    const ax = buildNeuralPathData(a, buildModel(a));
    const ay = buildNeuralPathData(a, buildModel(a));
    const bx = buildNeuralPathData(b, buildModel(b));
    expect(ax.profile.nodes).toEqual(ay.profile.nodes);
    expect(ax.profile.id).toBe("person-a");
    expect(bx.profile.id).toBe("person-b");
    expect(ax.profile.name).toBe("Sample Professional");
    expect(ax.profile.nodes.map(n=>n.id)).not.toEqual(bx.profile.nodes.map(n=>n.id));
  });
});
