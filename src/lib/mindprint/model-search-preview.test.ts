import { describe, expect, it } from "vitest";
import { extractEvidence } from "./extract";
import { buildModel, languageMetrics } from "./model";
import type { Mindprint, SourceDocument } from "./types";

const preview: SourceDocument = {
  id: "preview", type: "website", name: "Search result corroboration: executive profile",
  url: "https://publisher.example.com/executive", observationType: "observed",
  date: "2026-11-16", reliability: 0.8,
  text: "The leader explained strategic systems and measured outcomes. " +
    "Our team evaluated priorities, reduced risk and approved the project.",
};
const full: SourceDocument = {
  ...preview, id: "full", name: "Publisher interview: executive profile",
  url: "https://different.example.com/interview",
  text: "I built a system for our customer team. We tested the process and delivered it.",
};
const fixture = (sources: SourceDocument[]): Mindprint => ({
  id: "test-mp",
  subject: { name: "Morgan Example", role: "Executive", company: "Example Systems",
    headline: "Executive" },
  goal: "Understand", depth: "Full Intelligence",
  createdAt: "2026-11-16", updatedAt: "2026-11-16",
  sources, evidence: [],
  demo: false, favorite: false, pinned: false, tags: [],
  stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced",
});

describe("saved search previews never become behavioral evidence", () => {
  it("does not rebuild signals or language traits from preview-only legacy records", () => {
    const mp = fixture([preview]);
    // Simulate stale evidence from an older version that did not distinguish
    // search descriptions from full publisher pages.
    mp.evidence = extractEvidence([{ ...preview, name: "Old misclassified text" }]);
    expect(mp.evidence.length).toBeGreaterThan(0);
    const model = buildModel(mp);
    expect(model.evidenceCount).toBe(0);
    expect(model.sourceTypes).toEqual([]);
    expect(model.attention.terms).toEqual([]);
    expect(model.language.samples).toEqual([]);
    expect(languageMetrics(mp).recurringWords).toEqual([]);
  });

  it("keeps actual retrieved material while removing preview contamination", () => {
    const mp = fixture([preview, full]);
    mp.evidence = extractEvidence([{ ...preview, name: "Old misclassified text" }, full]);
    const model = buildModel(mp);
    expect(model.evidenceCount).toBeGreaterThan(0);
    expect(model.sourceTypes).toEqual([full.type]);
    expect(model.language.samples.every(record => record.sourceId === full.id)).toBe(true);
    expect(model.attention.terms.some(term => term.term === "strategic")).toBe(false);
  });
});
