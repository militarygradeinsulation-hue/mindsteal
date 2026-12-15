import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildModel } from "./model";
import type { EvidenceRecord, Mindprint, SourceDocument } from "./types";
import { thinkingStyleFindings } from "./thinking-style-evidence";

const textA = "I ask to see the data, the pilot results, and the cost before we decide on a rollout.";
const textB = "Our team reviews implementation metrics and provides clear accountability for every decision.";
const source = (id: string, text: string): SourceDocument => ({
  id, name: "Published professional interview", type: "article",
  url: "https://example.com/interview/" + id, text, date: "2026-10-22",
  observationType: "observed", reliability: 0.9,
});
const evidence = (id: string, sourceId: string, rawExcerpt: string, signals: string[],
  observationType: EvidenceRecord["observationType"] = "observed"): EvidenceRecord => ({
  id, sourceId, sourceType: "article", sourceName: "Published professional interview",
  sourceUrl: "https://example.com/interview/" + sourceId, date: "2026-10-22",
  rawExcerpt, signals, category: "strategic thinking", normalizedSignal: "observable",
  weight: 1, recencyWeight: 1, confidence: 0.82,
  sourceReliability: 0.9, observationType,
});
function person(sources: SourceDocument[], ev: EvidenceRecord[]): Mindprint {
  return {
    id: "p1", subject: { name: "Example Person", role: "Director", headline: "Director", company: "Example Co" },
    goal: "Understand", depth: "Deep Scan", sources, evidence: ev,
    createdAt: "2026-10-22", updatedAt: "2026-10-22", demo: false,
    favorite: false, pinned: false, tags: [], stakeholderRole: "Unassigned",
    snapshots: [], crmStatus: "not_synced",
  };
}

describe("Thinking style / Why / Source focused reports", () => {
  it("shows only traceable thinking signals and the exact supporting quote and URL", () => {
    const mp = person([source("a", textA), source("b", textB)], [
      evidence("e1", "a", textA, ["think.analytical", "trust.evidence", "proof.pilot"]),
      evidence("e2", "b", textB, ["think.operational", "lead.accountability", "comm.direct"]),
    ]);
    const rows = thinkingStyleFindings(mp, buildModel(mp));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].group).toBe("Thinking");
    expect(rows[0].why).toBe(textA);
    expect(rows[0].sourceUrl).toBe("https://example.com/interview/a");
    expect(rows.some(x => x.why === textB)).toBe(true);
    expect(rows.map(x => x.why).filter(x => x === textA)).toHaveLength(1);
  });
  it("does not infer a thinking style from empty or untraceable material", () => {
    const blank = person([], []);
    expect(thinkingStyleFindings(blank, buildModel(blank))).toEqual([]);
    const bad = person([source("a", textA)], [
      evidence("wrong", "a", "This text is not in the actual published source and should not count.", ["think.analytical"]),
    ]);
    const rows = thinkingStyleFindings(bad, buildModel(bad));
    // buildModel can independently recover valid quotations from saved source
    // text. It must not promote a fabricated submitted excerpt into findings.
    expect(rows.every(row => row.why === textA)).toBe(true);
    expect(rows.some(row => row.why.includes("This text is not in"))).toBe(false);
  });
  it("does not present inferred records as observed quotations", () => {
    const mp = person([source("a", textA)], [evidence("guess", "a", textA, ["think.analytical"], "inferred")]);
    // The saved source itself can still support an observed finding; the inferred record never does.
    const rows = thinkingStyleFindings(mp, buildModel(mp));
    expect(rows.every(row => row.provenance === "observed" && row.sourceUrl === "https://example.com/interview/a")).toBe(true);
    expect(rows.some(row => row.id.includes("guess"))).toBe(false);
  });
  it("makes the focused report the default while keeping extended material opt-in", () => {
    const scan = readFileSync(new URL("../../routes/_app.scan.tsx", import.meta.url), "utf8");
    expect(scan).toContain("Research diagnostics and source details");
    expect(scan).not.toContain("No readable, identity-matched sources were attached.");
    expect(scan).not.toContain("No corroborated page text was obtained yet.");
    const report = readFileSync(new URL("../../routes/reports.$id.tsx", import.meta.url), "utf8");
    expect(report).toContain("showDetailed && <div");
    expect(report).toContain("<ThinkingWhySourceReport mp={mp} model={m} compact={quick} />");
    expect(report).toContain("Explore extended analysis");
    expect(report).toContain("Show concise report");
    expect(report).not.toContain('t="Executive Summary"');
  });
});
