import { describe, expect, it } from "vitest";
import { buildModel } from "../model";
import type { EvidenceRecord, Mindprint } from "../types";
import { buildNeuralPathData } from "./from-thinking-graph";

function person(id = "person-1", evidence: EvidenceRecord[] = []): Mindprint {
  return {
    id, subject: { name: "Sample Professional", headline: "Operations", role: "Owner", company: "Example Co" },
    goal: "Understand", depth: "Full Intelligence", evidence,
    // Evidence counts only when its excerpt is in a saved source.
    sources: [...new Set(evidence.map(e => e.sourceId))].map(id => { const rs = evidence.filter(e => e.sourceId === id); return {
      id, type: rs[0]!.sourceType, name: rs[0]!.sourceName, url: rs[0]!.sourceUrl, date: rs[0]!.date,
      text: rs.map(e => e.rawExcerpt).join(" "), observationType: rs[0]!.observationType, reliability: 0.9 }; }),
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
    expect(mapped.profile.coreOverview).toMatch(/Add a professional interview/i);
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

  it("expands all supported work lenses and distinguishes exact quotes from same-document context", () => {
    const mp = person("deep-professional", [
      rec("a1", ["think.analytical", "trust.evidence", "proof.pilot", "risk.experimental"],
        "I always ask for evidence and pilot outcomes before deciding what to scale.", "publication-a"),
      rec("a2", ["comm.direct", "lead.accountability", "lead.team"],
        "I describe team responsibilities directly and ask leaders to own the result.", "publication-a"),
      rec("b1", ["comm.data", "proof.roi", "risk.cautious"],
        "We publish the data and expected costs when evaluating a new program.", "publication-b"),
      rec("c1", ["think.strategic", "lead.culture"],
        "My strategy focuses on building teams and culture over several years.", "publication-c"),
    ]);
    const result = buildNeuralPathData(mp, buildModel(mp));
    const categories = new Set<string>(result.profile.nodes.map(node => node.category));
    for (const label of ["Communication", "Leadership", "Proof preferences", "Risk & change", "How they think", "Trust"]) {
      expect(categories.has(label), label).toBe(true);
    }
    expect(result.profile.nodes.length).toBeGreaterThan(8);
    expect(result.countedLinks).toBeGreaterThan(0);
    expect(result.contextualLinks).toBeGreaterThan(0);
    expect(result.sourceCount).toBe(3);
    const exact = result.linked["thinking:think.analytical"].find(link =>
      link.id === "trust:trust.evidence");
    expect(exact?.kind).toBe("same_excerpt");
    expect(exact?.shared[0]).toContain("pilot outcomes");
    const contextual = result.linked["communication:directness"].find(link =>
      link.kind === "same_source");
    expect(contextual).toBeDefined();
    expect(contextual?.sourceUrls).toEqual(["https://example.com/interview/publication-a"]);
    const contextualOther = result.profile.nodes.find(node => node.id === "communication:directness")!;
    expect(contextualOther.connectionKinds?.[contextual!.id]).toBe("same_source");
    expect(contextualOther.connections).toContain(contextual!.id);
    expect(result.profile.nodes[0].connections).toEqual([]);
  });

  it("never connects two unrelated sources just because they share one hostname", () => {
    const mp = person("separate-sources", [
      rec("a", ["comm.direct"], "I give direct, unambiguous direction in meetings.", "page-one"),
      rec("b", ["lead.team"], "Our teams set collaboration goals every quarter.", "page-two"),
    ]);
    const result = buildNeuralPathData(mp, buildModel(mp));
    const comm = result.profile.nodes.find(node => node.id === "communication:directness");
    const lead = result.profile.nodes.find(node => node.id === "leadership:lead.team");
    expect(comm).toBeDefined();
    expect(lead).toBeDefined();
    expect(result.linked[comm!.id]?.some(link => link.id === lead!.id) ?? false).toBe(false);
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
