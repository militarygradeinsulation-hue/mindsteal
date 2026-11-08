import { describe, expect, it } from "vitest";
import {
  comparisonListCandidates, comparisonTitleCandidates, selectCompetitiveEvidence,
  unavailableCompetitiveLandscape, validateCompetitorSelections,
} from "./competitor-research.server";

const comparison = {
  url: "https://example.org/industry/acme-competitors",
  title: "Acme competitors | Research roundup",
  description: "Acme competitors include Beta Industrial, Gamma Fabrication and Delta Manufacturing.",
};

describe("evidence-backed competitive landscape", () => {
  it("rejects company name matches that do not discuss competition", () => {
    const hits = [
      { url: "https://example.org/news/acme", title: "Acme appoints a CEO", description: "Acme hired a new executive." },
      { url: "https://example.org/unrelated", title: "Top competitors in banking", description: "Acme is not discussed here." },
      comparison,
      { url: "http://127.0.0.1/internal", title: "Acme rivals", description: "Acme competitors include Test Rival." },
    ];
    const selected = selectCompetitiveEvidence("Acme", hits);
    expect(selected).toHaveLength(1);
    expect(selected[0].url).toBe(comparison.url);
  });

  it("extracts explicitly listed competitors without any AI/model call", () => {
    const evidence = selectCompetitiveEvidence("Acme", [comparison]);
    const proposed = comparisonListCandidates("Acme", evidence);
    expect(proposed.map(c => c.name)).toEqual(["Beta Industrial", "Gamma Fabrication", "Delta Manufacturing"]);
    const validated = validateCompetitorSelections("Acme", evidence, proposed);
    expect(validated.map(c => c.name)).toEqual(["Beta Industrial", "Gamma Fabrication", "Delta Manufacturing"]);
    expect(validated.every(c => c.evidenceUrl === comparison.url)).toBe(true);
  });

  it("extracts company versus rival titles and keeps only literal source names", () => {
    const evidence = selectCompetitiveEvidence("Acme", [
      { url: "https://example.org/comparison", title: "Acme vs Atlas Manufacturing | Features",
        description: "Acme vs Atlas Manufacturing competitor comparison." },
    ]);
    const names = validateCompetitorSelections("Acme", evidence, comparisonTitleCandidates("Acme", evidence));
    expect(names[0].name).toBe("Atlas Manufacturing");
    expect(names[0].evidenceUrl).toBe("https://example.org/comparison");
  });

  it("does not invent competitors, promote unsupported names, or include employer itself", () => {
    const evidence = selectCompetitiveEvidence("Acme", [comparison]);
    expect(validateCompetitorSelections("Acme", evidence, [
      { name: "Imaginary Company", source: 0 }, { name: "Acme", source: 0 },
      { name: "Beta Industrial", source: 999 }, { name: "Beta Industrial", source: 0 },
      { name: "Beta Industrial", source: 0 },
    ])).toEqual([expect.objectContaining({ name: "Beta Industrial" })]);
    expect(unavailableCompetitiveLandscape("", "company_unresolved").competitors).toEqual([]);
  });
});
