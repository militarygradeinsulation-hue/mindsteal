import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildModel } from "./model";
import type { CompanyWorkspace, EvidenceRecord, Mindprint, Relationship } from "./types";
import { authorizedCompanyScans, selectedScans } from "./collaboration";
import { buildDecisionRounds, buildVisualPeople, chooseDecision, percent, uniqueVisualEvidence, visualComparisons, visualEdges, visualHistory, visualSummary } from "./visual-intelligence";

const now = "2026-10-31T12:00:00Z";
function evidence(id = "e1", signals = ["think.analytical", "comm.data", "comm.detailed", "proof.technical"]): EvidenceRecord {
  return { id, sourceId: "source-1", sourceType: "meeting_notes", sourceName: "Private meeting record", sourceUrl: "https://private.example.com/confidential", date: now,
    rawExcerpt: "PRIVATE EXCERPT: review the technical data and the detailed assumptions", normalizedSignal: "Review evidence", signals,
    category: "communication", weight: 1, recencyWeight: 1, confidence: 0.8, observationType: "observed", sourceReliability: 0.9 };
}
// Evidence counts only when its excerpt is in a saved source (facts-only projection).
function sourcesFor(records: EvidenceRecord[]) {
  const ids = [...new Set(records.map(r => r.sourceId))];
  return ids.map(id => { const rs = records.filter(r => r.sourceId === id); return { id, type: "meeting_notes" as const, name: rs[0]!.sourceName, url: rs[0]!.sourceUrl, date: now,
    text: rs.map(r => r.rawExcerpt).join(" "), observationType: rs[0]!.observationType, reliability: 0.9 }; });
}
function person(id = "a", records: EvidenceRecord[] = []): Mindprint {
  return { id, subject: { name: `Person ${id}`, company: "Example", headline: "Operations", role: "Operator" }, goal: "Understand", depth: "Quick Scan", sources: sourcesFor(records), evidence: records,
    createdAt: now, updatedAt: now, demo: false, favorite: false, pinned: false, tags: [], stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced" };
}
function company(): CompanyWorkspace {
  return { id: "co", name: "Example", createdAt: now, updatedAt: now, actions: [], members: [
    { id: "ma", name: "A", role: "Owner", department: "Ops", mindprintId: "a", consentStatus: "authorized", createdAt: now, updatedAt: now },
    { id: "mb", name: "B", role: "Team", department: "Ops", mindprintId: "b", consentStatus: "authorized", createdAt: now, updatedAt: now },
    { id: "mc", name: "C", role: "Team", department: "Ops", mindprintId: "c", consentStatus: "revoked", createdAt: now, updatedAt: now },
  ], relationships: [
    { id: "ab", fromMemberId: "ma", toMemberId: "mb", type: "handoff", status: "confirmed", createdAt: now, updatedAt: now },
    { id: "ac", fromMemberId: "ma", toMemberId: "mc", type: "collaborates", status: "confirmed", createdAt: now, updatedAt: now },
  ] };
}
const link = (from = "p:a", to = "p:b"): Relationship => ({ id: "ab", fromId: from, toId: to, type: "knows", status: "confirmed", source: "private relationship note", createdAt: now, updatedAt: now });

describe("Mindprint visual evidence adapters", () => {
  it("retains unknown instead of plotting a default personality midpoint", () => {
    const p = buildVisualPeople([person()])[0];
    expect(p.quadrant).toBeNull();
    expect(p.areas.every(a => a.count === 0)).toBe(true);
    expect(p.records).toHaveLength(0);
  });
  it("builds a quadrant only when both actual communication axes are supported", () => {
    expect(buildVisualPeople([person("a", [{ ...evidence("e1", ["comm.data"]), rawExcerpt: "We reviewed the quarterly numbers together before the session started this morning at the office downtown." }])])[0].quadrant).toBeNull();
    expect(buildVisualPeople([person("a", [evidence()])])[0].quadrant).not.toBeNull();
  });
  it("recovers actual authored communication features without predefined keyword matches", () => {
    const mp = person();
    const body = "I completed the first review yesterday. We agreed to revisit the remaining items after our next meeting. I remember when I started this project many years ago. We delivered 20 projects.";
    mp.sources = [{ id: "writing", type: "linkedin_manual", name: "Writing sample", text: body, date: now, reliability: .9, observationType: "user_provided" }];
    const p = buildVisualPeople([mp])[0];
    expect(p.signals.communication.some(d => d.key === "length")).toBe(true);
    expect(p.signals.communication.some(d => d.key === "voice")).toBe(true);
    expect(p.quadrant).not.toBeNull();
    expect(p.records.every(e => body.includes(e.rawExcerpt))).toBe(true);
    expect(mp.evidence).toEqual([]);
  });
  it("preserves compiled professional evidence without claiming the biography is authored speech", () => {
    const mp = person();
    mp.sources = [{ id: "bio", type: "linkedin_manual", name: "Compiled profile", date: now, reliability: .8, observationType: "observed",
      text: "# Person A\n\n## About\n\nShe managed project delivery and coordination for her clients.\n\n## Employment History\n\n### Studio\n- **Description**: She became the sole owner of the company.\n\n## Skills\n\nDesign" }];
    const p = buildVisualPeople([mp])[0];
    expect(p.records.length).toBeGreaterThan(0);
    expect(p.signals.communication).toHaveLength(0);
    expect(p.quadrant).toBeNull();
  });
  it("deduplicates cited records repeated across claims", () => {
    const mp = person("a", [evidence()]);
    const p = buildVisualPeople([mp])[0];
    expect(p.records).toHaveLength(1);
    expect(p.sourceCount).toBe(1);
    expect(p.areas.find(a => a.key === "thinking")?.count).toBe(1);
    const c = buildModel(mp).thinking.find(d => d.key === "think.analytical")!.claim;
    expect(uniqueVisualEvidence([c, c])).toHaveLength(1);
  });
  it("requires a source label and real excerpt before drawing a signal", () => {
    const bad = { ...evidence(), rawExcerpt: "" };
    expect(buildVisualPeople([person("a", [bad])])[0].records).toHaveLength(0);
  });
  it("keeps observed, user-provided and inferred record counts distinct", () => {
    const records = [evidence(), { ...evidence("e2"), sourceId: "s2", rawExcerpt: "Provided summary of the technical data review", observationType: "user_provided" as const }, { ...evidence("e3"), sourceId: "s3", rawExcerpt: "An inferred hypothesis", observationType: "inferred" as const }];
    const p = buildVisualPeople([person("a", records)])[0];
    // Inferred records never render as evidence (facts-only); observed and provided stay distinct.
    expect([p.observed, p.provided, p.inferred]).toEqual([1, 1, 0]);
  });
  it("limits profiles, removes duplicate IDs and does not mutate saved data", () => {
    const a = person("a", [evidence()]), b = person("b");
    const input = [a, a, b, person("c"), person("d"), person("e")], before = JSON.stringify(input);
    expect(buildVisualPeople(input).map(p => p.id)).toEqual(["a", "b", "c", "d"]);
    expect(JSON.stringify(input)).toBe(before);
  });
  it("guards non-finite chart values", () => {
    expect(percent(NaN)).toBeNull(); expect(percent(Infinity)).toBeNull(); expect(percent("50")).toBeNull();
    expect(percent(-4)).toBe(0); expect(percent(104)).toBe(100); expect(percent(0)).toBe(0);
  });
  it("uses actual dated snapshots, never fills a missing historical period", () => {
    const mp = person();
    mp.snapshots = [{ id: "s", date: "2026-10-01T12:00:00Z", headline: "", role: "", company: "", topics: [], overall: 40, evidenceCount: 2, spectrum: {}, language: {} },
      { id: "bad", date: "not-a-date", headline: "", role: "", company: "", topics: [], overall: 50, evidenceCount: 2, spectrum: {}, language: {} }];
    const rows = visualHistory(mp, 70, 10);
    expect(rows).toHaveLength(2); expect(rows[0].evidence).toBe(2); expect(rows[1].current).toBe(true);
    expect(visualHistory(person(), 0, 0)).toHaveLength(1);
  });
});

describe("Mindprint relationship and company boundaries", () => {
  const profiles = buildVisualPeople([person("a", [evidence()]), person("b", [evidence()]), person("c")]);
  it("never creates relationships from shared company or matching traits", () => {
    expect(visualComparisons(profiles)[0].shared.length).toBeGreaterThan(0);
    expect(visualEdges(profiles, [])).toEqual([]);
  });
  it("uses only explicit selected person-to-person edges", () => {
    const edges = visualEdges(profiles, [link(), link("c:Example", "p:a"), link("p:a", "p:outsider"), link("p:a", "p:a")]);
    expect(edges).toHaveLength(1); expect(edges[0].label).toBe("knows");
  });
  it("intersects company selection with consent and does not fall back to personal edges", () => {
    const w = company();
    expect(authorizedCompanyScans(w, [person("a"), person("b"), person("c")]).map(p => p.id)).toEqual(["a", "b"]);
    expect(visualEdges(profiles, [link()], w, true).map(e => e.id)).toEqual(["ab"]);
    expect(visualEdges(profiles, [link()], undefined, true)).toEqual([]);
    w.deletedAt = now; expect(visualEdges(profiles, [link()], w, true)).toEqual([]);
  });
  it("omits revoked, deleted and unknown endpoint links", () => {
    const w = company(); w.relationships![0].deletedAt = now;
    expect(visualEdges(profiles, [], w, true)).toEqual([]);
  });
  it("preserves the existing four-profile selection and blocks unknown IDs", () => {
    expect(selectedScans("a,a,outsider,b", [person("a"), person("b")]).map(p => p.id)).toEqual(["a", "b"]);
  });
  it("exports no excerpts, private URLs, source names, or relationship notes", () => {
    const text = JSON.stringify(visualSummary(profiles));
    expect(text).not.toContain("PRIVATE EXCERPT"); expect(text).not.toContain("private.example.com");
    expect(text).not.toContain("Private meeting record"); expect(text).not.toContain("private relationship note");
    expect(text).toContain("Share only with permission");
  });
});

describe("Human-chosen decision bracket", () => {
  it("starts as eight approaches, never a fabricated automatic winner", () => {
    const rounds = buildDecisionRounds([], {});
    expect(rounds.map(r => r.matches.length)).toEqual([4, 2, 1]);
    expect(rounds[0].matches.every(m => !m.winner)).toBe(true);
    expect(rounds[0].matches[0].home.score).toBeNull();
    expect(rounds[1].matches[0].home.team).toBeNull();
  });
  it("advances only selected candidates", () => {
    const picks = { "decision-0-0": "summary", "decision-0-1": "pilot" };
    const rounds = buildDecisionRounds([], picks);
    expect(rounds[1].matches[0].home.team?.id).toBe("summary");
    expect(rounds[1].matches[0].away.team?.id).toBe("pilot");
    expect(rounds[2].matches[0].home.team).toBeNull();
  });
  it("invalidates downstream choices when a feeder changes, but preserves the other branch", () => {
    const previous = { "decision-0-0": "summary", "decision-1-0": "summary", "decision-1-1": "context", "decision-2-0": "summary" };
    const next = chooseDecision(previous, "decision-0-0", "detail");
    expect(next["decision-1-0"]).toBeUndefined(); expect(next["decision-2-0"]).toBeUndefined();
    expect(next["decision-1-1"]).toBe("context"); expect(previous["decision-0-0"]).toBe("summary");
  });
  it("rejects an unrelated winner injected into a matchup", () => {
    expect(buildDecisionRounds([], { "decision-0-0": "codesign" })[0].matches[0].winner).toBeUndefined();
    expect(chooseDecision({}, "bad-match", "summary")).toEqual({});
    expect(chooseDecision({}, "decision-0-0", "not-an-option")).toEqual({});
  });
});

describe("Visual integration contracts", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  it("integrates into the gated comparison route while retaining company consent filtering", () => {
    const route = read("src/routes/_app.compare.tsx");
    expect(route).toContain("<VisualIntelligence"); expect(route).toContain("authorizedCompanyScans(w, mps)");
    expect(route).toContain("privateEvidence={company !== undefined}");
    expect(read("src/routes/_app.tsx")).toContain("checkUnlocked");
  });
  it("includes responsive overflow containment, source tables and reduced motion", () => {
    const css = read("src/components/mp/visual-intelligence.css");
    expect(css).toContain("prefers-reduced-motion"); expect(css).toContain("@media print");
    expect(css).toContain("overflow-x:auto");
    expect(read("src/components/mp/visual-charts.tsx")).toContain("Read chart data");
  });
  it("adapts the uploaded bracket without sports samples or remote imagery", () => {
    const bracket = read("src/components/ui/knockout-bracket.tsx");
    expect(bracket).toContain("useReducedMotion"); expect(bracket).toContain("No comparisons available yet");
    expect(bracket).toContain("tabIndex={hidden ? -1 : 0}");
    expect(bracket).not.toContain("flagcdn.com"); expect(bracket).not.toContain("World Cup");
  });
});
