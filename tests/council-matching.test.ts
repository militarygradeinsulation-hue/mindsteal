import { describe, expect, it } from "vitest";
import { rankSavedCouncilPeople } from "../src/lib/mindprint/council-matching";
import type { Mindprint, EvidenceRecord } from "../src/lib/mindprint/types";

function profile(id: string, role: string, excerpt = "", demo = false): Mindprint {
  const evidence: EvidenceRecord[] = excerpt ? [{
    id: "e-" + id, sourceId: "source-" + id, sourceType: "linkedin_manual",
    sourceName: "Saved professional profile", rawExcerpt: excerpt, normalizedSignal: "",
    signals: [], category: "communication", date: "2026-10-01",
    weight: 1, recencyWeight: 1, confidence: 50,
    observationType: "observed", sourceReliability: 0.5,
  }] : [];
  return {
    id, subject: { name: id, headline: "", role, company: "Example Inc" },
    goal: "Understand", depth: "Quick Scan", sources: [], evidence,
    createdAt: "2026-10-01", updatedAt: "2026-10-01", demo,
    favorite: false, pinned: false, tags: [], stakeholderRole: "Unassigned",
    snapshots: [], crmStatus: "not_synced",
  };
}

describe("Intelligence Council professional matching", () => {
  it("prioritizes documented expertise over a generic unverified profile", () => {
    const candidates = [profile("generic", "Advisor"), profile("marketer", "Marketing Director", "Led demand generation and marketing campaigns")];
    const matches = rankSavedCouncilPeople(candidates, ["marketing"]);
    expect(matches[0].id).toBe("marketer");
    expect(matches[0].score).toBeGreaterThan(0);
    expect(matches[0].source?.name).toBe("Saved professional profile");
    expect(matches[1].score).toBe(0);
  });

  it("never treats unobserved inference as evidence", () => {
    const p = profile("inference", "Advisor", "I run marketing campaigns");
    p.evidence[0].observationType = "inferred";
    const match = rankSavedCouncilPeople([p], ["marketing"])[0];
    expect(match.evidenceCount).toBe(0);
    expect(match.source).toBeUndefined();
  });

  it("excludes demo profiles and the current subject", () => {
    const people = [profile("demo", "Chief Marketing Officer", "", true), profile("current", "Marketer"), profile("other", "Marketer")];
    expect(rankSavedCouncilPeople(people, ["marketing"], "", "current").map(p => p.id)).toEqual(["other"]);
  });

  it("supports professional topics without fabricating a personal belief", () => {
    const [person] = rankSavedCouncilPeople([profile("jane", "Software Architect", "Building internal automation systems")], ["product"], "automation");
    expect(person.matchedRoles).toContain("product");
    expect(person.reasons.some(reason => reason.includes("topic"))).toBe(true);
    expect(person.source?.excerpt).toContain("automation");
  });
});
