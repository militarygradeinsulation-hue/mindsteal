import { describe, expect, it } from "vitest";
import { eligibleEvidence, factsOnlyMindprint, hasReportValue, isSubstantivePassage } from "./facts-only";
import type { Mindprint, SourceDocument, EvidenceRecord } from "./types";

const text = "I integrate applications to support business objectives and deliver operational improvements.";
const source = (id: string, name: string, body = text): SourceDocument => ({
  id, name, url: "https://example.com/" + id, text: body, type: "website",
  observationType: "observed", date: "2026-11-01", reliability: .8,
});
const record = (s: SourceDocument, rawExcerpt = s.text): EvidenceRecord => ({
  id: "e-" + s.id, sourceId: s.id, sourceType: s.type, sourceName: s.name, sourceUrl: s.url,
  rawExcerpt, date: s.date, normalizedSignal: "Documented work",
  signals: ["think.systems", "comm.detailed", "proof.technical", "decision.consensus"],
  category: "strategic thinking", weight: 1, recencyWeight: 1, sourceReliability: .8,
  confidence: 60, observationType: "observed",
});
const mp = (sources: SourceDocument[], evidence: EvidenceRecord[]): Mindprint => ({
  id: "p", demo: false, subject: { name: "Example Person", role: "Role not provided", company: "Company not provided", headline: "", linkedinUrl: "https://www.linkedin.com/in/example-person" },
  sources, evidence, requestedResearch: [{ question: "Competitors", searchedAt: "2026-11-01", findings: [], status: "not_found" }],
} as unknown as Mindprint);

describe("facts-only Mindprint presentation", () => {
  it("omits unknown values and rejects the directory advertising and connection-list examples", () => {
    for (const s of ["Role not provided", "rank is unknown", "Insufficient attributable material", "not yet observed"]) expect(hasReportValue(s)).toBe(false);
    expect(isSubstantivePassage("Request a Demo # Win Deals Through Your Network Transform relationships into insights.")).toBe(false);
    expect(isSubstantivePassage("Nick Hunter's Connections (17) Partner Business Development and Growth Marketing")).toBe(false);
    expect(isSubstantivePassage(text)).toBe(true);
  });
  it("rejects same-name-only matches, search previews, unrelated profile URLs and fabricated quotations", () => {
    const weak = source("weak", "Name + author page URL match (review attribution): Executive bio");
    const preview = source("preview", "Search result corroboration: Example Person");
    const mismatch = { ...source("wrong", "Other professional"), url: "https://www.linkedin.com/in/different-person" };
    const good = source("good", "Company biography");
    const profile = mp([weak, preview, mismatch, good], [record(weak), record(preview), record(mismatch), record(good,"This quotation is not present in the captured text.")]);
    expect(eligibleEvidence(profile)).toEqual([]);
    expect(factsOnlyMindprint(profile).sources.map(s=>s.id)).toEqual(["good"]);
    expect(factsOnlyMindprint(profile).requestedResearch).toEqual([]);
    expect(profile.sources).toHaveLength(4);
  });
  it("deduplicates repeated passages and does not treat third-party text as personal communication or proof preference", () => {
    const a = source("a","Company biography"), b = source("b","Syndicated biography");
    const result = eligibleEvidence(mp([a,b],[record(a),record(b),record(a)]));
    expect(result).toHaveLength(1);
    // Behavioral families (thinking, decisions) apply; communication style and proof preference need their own voice.
    expect(result[0].signals).toEqual(["think.systems", "decision.consensus"]);
  });
});
