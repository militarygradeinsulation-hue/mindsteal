import { describe, expect, it } from "vitest";
import { triangulateDecisionTraits } from "./decision-triangulation";
import type { EvidenceRecord } from "./types";

const record = (id: string, sourceId: string, signals: string[], excerpt = id, observationType: EvidenceRecord["observationType"] = "observed"): EvidenceRecord => ({
  id, sourceId, sourceType: "linkedin_post", sourceName: "Source " + sourceId, rawExcerpt: excerpt,
  sourceUrl: "https://example.com/" + sourceId, date: "2026-10-20",
  normalizedSignal: "", signals, category: "decision", weight: 1,
  recencyWeight: 1, confidence: 70, observationType, sourceReliability: 0.8,
});

describe("decision missing-information triangulation", () => {
  it("corroborates multiple independent source signals for a working hypothesis", () => {
    const traits = triangulateDecisionTraits([
      record("a", "one", ["trust.evidence", "proof.roi"], "I require quantified outcomes"),
      record("b", "two", ["proof.technical", "think.analytical"], "I inspect technical benchmarks"),
    ]);
    const threshold = traits.find(t => t.label === "Information threshold")!;
    expect(threshold.value).toContain("Likely");
    expect(threshold.independentSources).toBe(2);
    expect(threshold.claim.evidence).toHaveLength(2);
    expect(threshold.supportScore).toBeLessThanOrEqual(85);
    expect(threshold.validationQuestion.length).toBeGreaterThan(20);
  });
  it("caps evidence support for a single source instead of making up high probabilities", () => {
    const [speed] = triangulateDecisionTraits([record("one", "source-one", ["exec.focus", "proof.speed"])]);
    expect(speed.value).toContain("Possible");
    expect(speed.supportScore).toBeLessThanOrEqual(48);
  });
  it("does not treat multiple duplicate snippets from one document as independent", () => {
    const traits = triangulateDecisionTraits([
      record("one", "same", ["proof.pilot", "risk.cautious"], "Start with a pilot"),
      record("two", "same", ["proof.pilot", "risk.cautious"], "Start with a pilot"),
    ]);
    expect(traits.find(t => t.label === "Risk posture")?.independentSources).toBe(1);
  });
  it("shows uncertainty rather than hallucinating when no signal is available", () => {
    const traits = triangulateDecisionTraits([]);
    expect(traits).toHaveLength(6);
    for (const trait of traits) {
      expect(trait.value).toBe("Insufficient evidence");
      expect(trait.supportScore).toBe(0);
      expect(trait.claim.evidence).toHaveLength(0);
    }
  });
  it("does not promote inferred evidence to observed inputs", () => {
    const traits = triangulateDecisionTraits([
      record("inferred", "source", ["risk.cautious"], "Assumed cautious", "inferred"),
    ]);
    expect(traits.find(t => t.label === "Risk posture")?.basis).toBe("insufficient");
  });
  it("shows mixed hypotheses when competing evidence is similarly supported", () => {
    const traits = triangulateDecisionTraits([
      record("a", "a", ["risk.cautious"], "Discusses controlled risk"),
      record("b", "b", ["risk.experimental"], "Favors experiments"),
    ]);
    expect(traits.find(t => t.label === "Risk posture")?.value).toContain("Mixed");
    expect(traits.find(t => t.label === "Risk posture")?.claim.contradicting.length).toBeGreaterThan(0);
  });
  it("uses cited dossier interpretations only as a cautious fallback", () => {
    const dossier = {
      psychology: { decisionStyle: [{
        label: "Risk evaluation", explanation: "Risk evaluation and caution appear in documented statements.",
        confidence: 80, evidence: [{ text: "We run a limited pilot before committing the whole organization.", sourceUrl: "https://example.com/pilot" }],
      }] },
    } as unknown as import("./dossier").Dossier;
    const trait = triangulateDecisionTraits([], dossier).find(t => t.label === "Risk posture")!;
    expect(trait.basis).toBe("triangulated");
    expect(trait.value).toContain("Possible");
    expect(trait.dossierCitations).toHaveLength(1);
    expect(trait.claim.evidence).toHaveLength(0);
    expect(trait.supportScore).toBeLessThanOrEqual(55);
  });

});
