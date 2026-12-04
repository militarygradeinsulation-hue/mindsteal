import { describe, expect, it } from "vitest";
import { evidenceOnlyDossier, type Dossier, type Inference } from "./dossier";
import type { SourceDocument } from "./types";

const quote1 = "We evaluate measurable outcomes before we approve an investment.";
const quote2 = "Our team publishes benchmark results to evaluate the next step.";
const sources: SourceDocument[] = [
  { id: "one", type: "article", name: "Interview one", url: "https://example.com/one", date: "2026-11-01", text: quote1, observationType: "observed", reliability: 0.8 },
  { id: "two", type: "article", name: "Interview two", url: "https://example.org/two", date: "2026-11-02", text: quote2, observationType: "observed", reliability: 0.8 },
];
const finding = (claim: string, supporting: Inference["supporting"]): Inference => ({
  category: "Decision", claim, probability: 65, reasoning: "Compare documented statements.", chain: [],
  supporting, contradicting: [], wouldChangeIf: "", basis: "triangulated",
});
const dossier: Dossier = {
  generatedAt: "2026-11-01", summary: "Unknown", location: "Not provided", education: [], career: [], businesses: [],
  links: [], topics: [], searchedPages: 2, sources: [], mbti: null,
  psychology: { overview: "", motivators: [], workingStyle: [], decisionStyle: [], pressurePoints: [], howToEngage: [] },
  inferences: [
    finding("Evidence-first evaluation", [{text: quote1, sourceUrl: sources[0].url!}, {text: quote2, sourceUrl: sources[1].url!}]),
    finding("Unsupported conclusion", []),
    finding("Invented conclusion", [{text: "Invented quotation absent from saved text.", sourceUrl: sources[0].url!}]),
    finding("Single source conclusion", [{text: quote1, sourceUrl: sources[0].url!}]),
  ],
};
describe("evidence-only dossier presentation", () => {
  it("preserves corroborated findings and omits unsupported fields without altering stored research", () => {
    const result = evidenceOnlyDossier(dossier, sources);
    expect(result.inferences?.map(f => f.claim)).toEqual(["Evidence-first evaluation"]);
    expect(result.summary).toBe("");
    expect(result.location).toBe("");
    expect(dossier.inferences).toHaveLength(4);
  });
  it("does not count search previews as verified source evidence", () => {
    const result = evidenceOnlyDossier(dossier, sources.map(s => ({ ...s, name: "Search result corroboration: " + s.name })));
    expect(result.inferences).toHaveLength(0);
  });
});
