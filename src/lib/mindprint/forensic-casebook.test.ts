import { describe, expect, it } from "vitest";
import { buildModel } from "./model";
import { buildForensicCasebook, evidenceFingerprint } from "./forensic-casebook";
import type { EvidenceRecord, Mindprint, SourceDocument } from "./types";

const date = "2026-10-28T12:00:00Z";
function doc(id: string, text: string, url?: string, observationType: SourceDocument["observationType"] = "observed"): SourceDocument {
  return { id, type: "article", name: "Source " + id, url, date, text,
    observationType, reliability: 0.8 };
}
function e(id: string, sourceId: string, rawExcerpt: string, signals: string[]): EvidenceRecord {
  return {
    id, sourceId, sourceName: "Source " + sourceId, sourceType: "article",
    sourceUrl: "https://example.com/article", date, rawExcerpt,
    normalizedSignal: "professional text", signals, category: "communication",
    weight: 1, recencyWeight: 1, confidence: 0.8, observationType: "observed",
    sourceReliability: 0.9,
  };
}
function scan(sources: SourceDocument[], evidence: EvidenceRecord[]): Mindprint {
  return {
    id: "p", subject: { name: "Example", headline: "Operator", role: "Owner", company: "Example" },
    goal: "Understand", depth: "Full Intelligence", sources, evidence,
    createdAt: date, updatedAt: date, demo: true, favorite: false,
    pinned: false, tags: [], stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced",
  };
}

describe("forensic casebook", () => {
  it("does not invent identity, motives or evidence from a profile shell", () => {
    const p = scan([], []);
    const c = buildForensicCasebook(p, buildModel(p));
    expect(c.audit.uniqueExcerpts).toBe(0);
    expect(c.hypotheses.every(h => h.compatible === 0)).toBe(true);
    expect(c.timeline).toHaveLength(0);
    expect(c.flags.some(x => x.includes("No usable"))).toBe(true);
  });
  it("collapses copied excerpts across sources and preserves traceability", () => {
    const excerpt = "I reviewed implementation risk and tested the pilot before expanding to other facilities.";
    const p = scan([
      doc("a", excerpt, "https://example.com/story"),
      doc("b", excerpt, "https://mirror.example.net/story"),
    ], [
      e("1", "a", excerpt, ["risk.cautious", "proof.pilot"]),
      e("2", "b", excerpt, ["risk.cautious", "proof.pilot"]),
    ]);
    const c = buildForensicCasebook(p, buildModel(p));
    expect(c.audit.usableEvidence).toBe(2);
    expect(c.audit.uniqueExcerpts).toBe(1);
    expect(c.audit.duplicateExcerpts).toBe(1);
    expect(c.matrix).toHaveLength(1);
    expect(c.hypotheses.find(x => x.id === "uncertainty")?.compatible).toBe(1);
  });
  it("marks an observation shared across explanations as compatible, not diagnostic", () => {
    const excerpt = "The team reviewed technical results before the launch.";
    const p = scan([doc("a", excerpt, "https://example.com/story")], [
      e("1", "a", excerpt, ["trust.evidence", "lead.team"]),
    ]);
    const c = buildForensicCasebook(p, buildModel(p));
    expect(c.matrix[0].fits.evidence).toBe("shared");
    expect(c.matrix[0].fits.accountability).toBe("shared");
    expect(c.matrix[0].specificTo).toBeNull();
  });
  it("keeps document publication dates distinct from event dates, reports broken provenance", () => {
    const p = scan([doc("a", "The decision was announced", undefined, "user_provided")], [
      e("1", "no-source", "We decided after the evidence review", ["comm.data"]),
    ]);
    p.snapshots.push({ id: "snap", date: "2026-10-20", headline: "", role: "", company: "", topics: [],
      overall: 20, evidenceCount: 1, spectrum: {}, language: {} });
    const c = buildForensicCasebook(p, buildModel(p));
    expect(c.audit.missingEvidenceSources).toBe(1);
    expect(c.timeline.some(x => x.type === "snapshot")).toBe(true);
    expect(c.timeline.every(x => x.explanation.includes("not ") || x.explanation.includes("not independently"))).toBe(true);
    expect(c.sources[0].flags.some(x => x.includes("provenance"))).toBe(true);
  });
  it("preserves useful work context even when no fixed hypothesis matches", () => {
    const quote = "She became the sole owner of the firm in 2022.";
    const p = scan([doc("a", quote, "https://example.org/bio")], [e("1", "a", quote, ["fact.professional"])]);
    const c = buildForensicCasebook(p, buildModel(p));
    const row = c.matrix.find(r => r.excerpt === quote);
    expect(row?.context).toBe("Business development and ownership");
    expect(row?.url).toBe("https://example.org/bio");
    expect(row?.excerpt).toBe(quote);
  });
  it("recovers valid saved source text and excludes untraceable or boilerplate rows", () => {
    const quote = "She managed project delivery and construction administration for local clients.";
    const p = scan([doc("a", quote + " Request a demo to view all our services.", "https://example.org/bio")], [
      e("bad", "a", "Request a demo to view all our services.", ["think.operational"]),
      e("invented", "a", "This professional made a decision not described in the source.", ["think.analytical"]),
    ]);
    const c = buildForensicCasebook(p, buildModel(p));
    expect(c.matrix.some(r => r.excerpt === quote)).toBe(true);
    expect(c.matrix.every(r => p.sources.some(s => s.id === r.sourceId && s.text.includes(r.excerpt)))).toBe(true);
    expect(c.matrix.some(r => r.id === "bad" || r.id === "invented")).toBe(false);
  });
  it("normalizes evidence punctuation and casing", () => {
    expect(evidenceFingerprint(" Evidence—based; REVIEW! ")).toBe("evidence based review");
  });
});
