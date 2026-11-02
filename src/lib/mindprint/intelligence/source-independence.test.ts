import { describe, expect, it } from "vitest";
import type { EvidenceRecord, SourceDocument } from "../types";
import type { Claim } from "../model";
import { scoreClaim } from "../scoring";
import {
  assessClaimIndependence,
  groupIndependentSources,
  verifyChain,
} from "./source-independence";

const SYNDICATED_TEXT =
  "The company announced record quarterly growth driven by new enterprise partnerships and a renewed focus on operational discipline across every regional office.";

const src = (overrides: Partial<SourceDocument>): SourceDocument => ({
  id: "s1",
  type: "article",
  name: "Source",
  date: "2026-10-01",
  text: "Unrelated original text about a different topic entirely.",
  observationType: "observed",
  reliability: 0.8,
  ...overrides,
});

describe("groupIndependentSources", () => {
  it("treats dissimilar sources as independent", () => {
    const groups = groupIndependentSources([
      src({
        id: "a",
        text: "A completely unique write-up about product strategy and roadmap decisions.",
      }),
      src({
        id: "b",
        text: "A totally different piece covering hiring plans and team structure changes.",
      }),
    ]);
    expect(groups.every((g) => g.independent)).toBe(true);
    expect(groups).toHaveLength(2);
  });

  it("clusters near-duplicate syndicated text into one non-independent group", () => {
    const groups = groupIndependentSources([
      src({ id: "a", text: SYNDICATED_TEXT }),
      src({ id: "b", text: SYNDICATED_TEXT + " Republished with permission." }),
      src({ id: "c", text: "A fully unrelated article about something else." }),
    ]);
    const syndicated = groups.find((g) => g.sourceIds.includes("a"));
    expect(syndicated?.sourceIds.sort()).toEqual(["a", "b"]);
    expect(syndicated?.independent).toBe(false);
  });
});

describe("verifyChain", () => {
  it("confirms a chain when the excerpt is a substring of the saved source text", () => {
    const sources = [
      src({
        id: "s1",
        text: "Full article body containing the exact quoted line somewhere inside it.",
      }),
    ];
    const evidence = {
      id: "e1",
      sourceId: "s1",
      rawExcerpt: "the exact quoted line",
      date: "2026-10-05",
    } as EvidenceRecord;
    expect(verifyChain(evidence, sources)).toMatchObject({
      sourceFound: true,
      excerptTraceable: true,
    });
  });

  it("flags an untraceable excerpt instead of assuming it is accurate", () => {
    const sources = [src({ id: "s1", text: "Totally different content." })];
    const evidence = {
      id: "e1",
      sourceId: "s1",
      rawExcerpt: "a line that was never written",
      date: "2026-10-05",
    } as EvidenceRecord;
    expect(verifyChain(evidence, sources).excerptTraceable).toBe(false);
  });

  it("flags a missing source rather than skipping the check", () => {
    const evidence = {
      id: "e1",
      sourceId: "missing",
      rawExcerpt: "anything",
      date: "2026-10-05",
    } as EvidenceRecord;
    expect(verifyChain(evidence, [])).toMatchObject({
      sourceFound: false,
      excerptTraceable: false,
    });
  });
});

describe("assessClaimIndependence", () => {
  const ev = (id: string, sourceId: string): EvidenceRecord => ({
    id,
    sourceId,
    sourceType: "article",
    sourceName: "n",
    date: "2026-10-01",
    rawExcerpt: "x",
    normalizedSignal: "x",
    signals: [],
    category: "communication",
    weight: 1,
    recencyWeight: 0.5,
    confidence: 1,
    observationType: "observed",
    sourceReliability: 0.8,
  });
  const claimOf = (evidence: EvidenceRecord[]): Claim => ({
    key: "k",
    label: "L",
    statement: "s",
    evidence,
    contradicting: [],
    confidence: scoreClaim(evidence),
  });

  it("flags five copies of one syndicated article as one witness, not independent corroboration", () => {
    const sources = ["a", "b", "c"].map((id) => src({ id, text: SYNDICATED_TEXT }));
    const evidence = ["a", "b", "c"].map((id) => ev(`e-${id}`, id));
    const result = assessClaimIndependence(claimOf(evidence), sources);
    expect(result.distinctIndependentSources).toBe(1);
    expect(result.corroborationIsIndependent).toBe(false);
  });

  it("confirms independent corroboration when evidence spans unrelated sources", () => {
    const sources = [
      src({ id: "a", text: "A unique product-strategy write-up." }),
      src({ id: "b", text: "A completely different hiring-plans piece." }),
    ];
    const evidence = [ev("e-a", "a"), ev("e-b", "b")];
    const result = assessClaimIndependence(claimOf(evidence), sources);
    expect(result.distinctIndependentSources).toBe(2);
    expect(result.corroborationIsIndependent).toBe(true);
  });
});
