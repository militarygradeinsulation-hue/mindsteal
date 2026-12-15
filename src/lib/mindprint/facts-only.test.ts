import { describe, expect, it } from "vitest";
import { eligibleEvidence, factsOnlyMindprint, hasReportValue, isSubstantivePassage } from "./facts-only";
import { extractEvidence, withRecoveredEvidence } from "./extract";
import { buildModel } from "./model";
import { buildThinkingGraph } from "./thinking-graph";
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
  it("rejects the actual consent and provider metadata patterns from saved reports without deleting professional text", () => {
    const junk = [
      "Non-necessary Non-necessary Any cookies that may not be particularly necessary for the website to function and is used specifically to collect user personal data via analytics, ads, other embedded contents are termed as non-necessary cookies.",
      "It is mandatory to procure user consent prior to running these cookies on your website.",
      "This category only includes cookies that ensures basic functionalities and security features of the website.",
      "- **Title**: President - **Company**: Example & Associates, LLC - **Data build**: 2026-12-10",
    ];
    const valid = "I measured project delivery outcomes and used performance metrics to improve operations.";
    const docs = [...junk, valid].map((body,i) => source("s"+i,"Professional source",body));
    const p = mp(docs, docs.map(d => record(d)));
    expect(junk.every(q => !isSubstantivePassage(q))).toBe(true);
    expect(isSubstantivePassage(valid)).toBe(true);
    expect(isSubstantivePassage("We implemented a privacy-preserving analytics system to measure customer experience.")).toBe(true);
    expect(extractEvidence(docs).every(e => !junk.includes(e.rawExcerpt))).toBe(true);
    expect(withRecoveredEvidence(p).evidence.map(e => e.rawExcerpt)).toEqual([valid]);
    const model = buildModel(p);
    const graph = buildThinkingGraph(p,model);
    expect(Object.values(graph.details).flatMap(n=>n.citations).every(c=>!junk.includes(c.excerpt))).toBe(true);
    expect(graph.graph.nodes.length).toBeGreaterThan(1);
    expect(p.sources).toHaveLength(5);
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
