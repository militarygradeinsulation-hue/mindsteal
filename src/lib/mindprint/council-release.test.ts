import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rankSavedCouncilPeople } from "./council-matching";
import { validCouncilRoles } from "./council-roles";
import type { Mindprint, EvidenceRecord } from "./types";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
function person(id: string, role: string, excerpt = ""): Mindprint {
  const evidence: EvidenceRecord[] = excerpt ? [{
    id: "e-" + id, sourceId: "s-" + id, sourceType: "linkedin_manual",
    sourceName: "Saved professional text", rawExcerpt: excerpt, normalizedSignal: "",
    signals: [], category: "communication", date: "2026-11-01",
    weight: 1, recencyWeight: 1, confidence: 50,
    observationType: "observed", sourceReliability: 0.5,
  }] : [];
  return {
    id, subject: { name: id, headline: "", role, company: "Example" },
    goal: "Understand", depth: "Quick Scan", sources: [], evidence,
    createdAt: "2026-11-01", updatedAt: "2026-11-01", demo: false,
    favorite: false, pinned: false, tags: [], stakeholderRole: "Unassigned",
    snapshots: [], crmStatus: "not_synced",
  };
}

describe("Council release matching", () => {
  it.each(["Marketer", "CMO", "Digital marketing consultant"])("finds the professional title %s", title => {
    const [match] = rankSavedCouncilPeople([person("a", title)], ["marketing"]);
    expect(match.matchedRoles).toContain("marketing");
    expect(match.score).toBeGreaterThan(0);
  });
  it("counts one source excerpt only once across selected roles and duplicates", () => {
    const p = person("a", "Advisor", "I work in marketing and sales");
    p.evidence.push({ ...p.evidence[0], id: "copy" });
    const [match] = rankSavedCouncilPeople([p], ["marketing", "sales"]);
    expect(match.evidenceCount).toBe(1);
  });
  it("does not inflate relevance from duplicate roles or duplicate profiles", () => {
    const p = person("a", "Marketer", "I develop marketing campaigns");
    const once = rankSavedCouncilPeople([p], ["marketing"]);
    const twice = rankSavedCouncilPeople([p, p], ["marketing", "marketing"]);
    expect(twice).toEqual(once);
  });
  it("keeps inferred evidence out of profile recommendations", () => {
    const p = person("a", "Advisor", "marketing and sales");
    p.evidence[0].observationType = "inferred";
    expect(rankSavedCouncilPeople([p], ["marketing"])[0].score).toBe(0);
  });
  it("caps and deduplicates the specialist roster", () => {
    expect(validCouncilRoles(["marketing", "marketing", "invalid", null])).toEqual(["marketing"]);
    expect(validCouncilRoles(["marketing", "sales", "ceo", "finance", "growth", "brand"])).toHaveLength(5);
  });
});

describe("Council release interface contracts", () => {
  it("keeps selected people independently removable outside search results", () => {
    const picker = source("./council-people-picker.tsx");
    expect(picker).toContain('aria-label="Selected council people"');
    expect(picker).toContain("selectedIds.map(id");
    expect(picker).toContain("selectedIds.filter(x => x !== id)");
    expect(picker).toContain("Clear saved people");
    expect(picker).toContain('aria-label="Professional expertise to find"');
  });
  it.each(["person-assistant", "report-assistant"])("bounds %s controls without hiding the composer", name => {
    const component = source("../../components/mp/" + name + ".tsx");
    expect(component).toContain("max-h-[42%]");
    expect(component).toContain("overflow-y-auto overscroll-contain");
    expect(component).toContain("councilExpanded");
    expect(component).toContain("council stays on");
    expect(component).toContain("disabled={busy}");
    expect(component).toContain("min-h-0 flex-1");
  });
  it("retains private-vault authorization and blocks paid-link access to saved people", () => {
    expect(source("./council-participants.server.ts")).toContain('.eq("id", owner)');
    expect(source("./report-chat.server.ts")).toContain('scope === "paid" && personIds.length');
  });
  it("does not hydrate a different report with the previous report's chat", () => {
    expect(source("../../components/mp/report-assistant.tsx")).toContain("initial.identity !== identity");
  });
});
