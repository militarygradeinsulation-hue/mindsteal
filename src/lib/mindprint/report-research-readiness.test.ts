import { describe, expect, it } from "vitest";
import type { EvidenceRecord, Mindprint, SourceDocument } from "./types";
import { reportResearchReadiness, reportReadinessWarning } from "./report-research-readiness";

const prose = (n: number) => [
  "The professional described a specific customer challenge, documented how the team approached its work and explained why reliable delivery matters in business.",
  "They discussed practical collaboration, individual responsibility, evaluation of the result and evidence that informed the decision.",
  "A later discussion reported a change to the process when clients provided feedback.",
].join(" ") + " Article " + n + ".";
const make = (n: number, observed = true): SourceDocument => ({
  id: "source-" + n,
  type: n % 3 === 0 ? "article" : "website",
  name: "Interview " + n,
  url: "https://publisher-" + n + ".example/interview",
  text: prose(n),
  date: "2026-10-28",
  observationType: observed ? "observed" : "user_provided",
  reliability: 0.7,
});
const categories = ["communication", "decision", "leadership", "trust", "priorities"] as const;
const evidenceFor = (source: SourceDocument, index: number, part: number): EvidenceRecord => {
  const excerpt = source.text.split(" Article ")[0].split(" ").slice(part * 12, part * 12 + 19).join(" ");
  return {
    id: source.id + "-e" + part, sourceId: source.id, sourceType: source.type,
    sourceName: source.name, sourceUrl: source.url, date: source.date,
    rawExcerpt: excerpt, normalizedSignal: "A documented professional work example.",
    category: categories[index % categories.length], signals: ["comm.data"],
    weight: 1, recencyWeight: 1, confidence: 0.8, observationType: source.observationType,
    sourceReliability: source.reliability,
  };
};
const sample = (sources: SourceDocument[]): Mindprint => ({
  id: "fixture", subject: { name: "Example Professional", role: "Leader", company: "Example", headline: "Leader" },
  goal: "Understand", depth: "Full Intelligence", createdAt: "2026-10-28", updatedAt: "2026-10-28",
  sources, evidence: sources.flatMap((s, i) => [evidenceFor(s, i, 0), evidenceFor(s, i, 1)]),
  demo: false, favorite: false, pinned: false, tags: [], stakeholderRole: "Unassigned",
  snapshots: [], crmStatus: "not_synced",
});

describe("full-report research readiness", () => {
  it("does not count eleven saved search excerpts as eleven readable publisher pages", () => {
    const previews = Array.from({ length: 11 }, (_, i) => ({
      ...make(i), name: "Search result corroboration: Interview " + i,
    }));
    const quality = reportResearchReadiness(sample(previews));
    expect(quality.totalSources).toBe(11);
    expect(quality.searchPreviews).toBe(11);
    expect(quality.substantiveSources).toBe(0);
    expect(quality.sourceDomains).toBe(0);
    expect(quality.independentDomains).toBe(0);
    expect(quality.traceableEvidence).toBe(0);
    expect(quality.grade).toBe("limited");
  });

  it("recognizes diverse, substantiated, independently observed professional source text", () => {
    const result = reportResearchReadiness(sample(Array.from({ length: 6 }, (_, i) => make(i, i < 4))));
    expect(result.grade).toBe("ready");
    expect(result.substantiveSources).toBe(6);
    expect(result.independentDomains).toBe(4);
    expect(result.traceableEvidence).toBe(12);
    expect(result.categories).toBe(5);
    expect(result.untraceableEvidence).toBe(0);
    expect(reportReadinessWarning(sample(Array.from({ length: 6 }, (_, i) => make(i, i < 4))), "intel")).toBeNull();
  });
  it("does not mistake short unsourced snippets for a complete scan", () => {
    const doc = { ...make(1, false), text: "Only a LinkedIn search preview." };
    const result = reportResearchReadiness(sample([doc]));
    expect(result.grade).toBe("limited");
    expect(result.substantiveSources).toBe(0);
    expect(result.independentDomains).toBe(0);
    expect(reportReadinessWarning(sample([doc]), "full")).toContain("limitations anyway");
    expect(reportReadinessWarning(sample([doc]), "quick")).toBeNull();
  });
  it("does not count manually pasted biographies as independently crawled publishers", () => {
    const mp = sample(Array.from({ length: 6 }, (_, i) => make(i, false)));
    const result = reportResearchReadiness(mp);
    expect(result.grade).toBe("developing");
    expect(result.sourceDomains).toBe(6);
    expect(result.independentDomains).toBe(0);
    expect(result.issues.join(" ")).toContain("independently retrieved");
  });
  it("finds evidence excerpts that no longer exist in their original source", () => {
    const mp = sample(Array.from({ length: 6 }, (_, i) => make(i, i < 4)));
    mp.evidence[0] = { ...mp.evidence[0], rawExcerpt: "A conclusion that was never actually present in the saved source text." };
    const result = reportResearchReadiness(mp);
    expect(result.untraceableEvidence).toBe(1);
    expect(result.grade).not.toBe("ready");
  });
  it("deduplicates identical documents but keeps separate observed and owner-provided provenance", () => {
    const first = make(1, false);
    const duplicate = { ...first, id: "manual-again" };
    const retrieved = { ...first, id: "independent-read", observationType: "observed" as const };
    const result = reportResearchReadiness(sample([first, duplicate, retrieved]));
    expect(result.duplicateDocuments).toBe(1);
    expect(result.substantiveSources).toBe(2);
    expect(result.independentlyRetrievedSources).toBe(1);
  });
});
