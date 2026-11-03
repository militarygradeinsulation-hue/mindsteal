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
    expect(component).toContain(name === "person-assistant" ? "max-h-[28%]" : "max-h-[42%]");
    expect(component).toContain("overflow-y-auto overscroll-contain");
    expect(component).toContain("councilExpanded");
    expect(component).toContain("council stays on");
    expect(component).toContain("disabled={busy}");
    expect(component).toContain("min-h-0 flex-1");
  });
  it("retains private-vault authorization and blocks paid-link access to saved people", () => {
    expect(source("./council-participants.server.ts")).toContain('.eq("id", owner)');
    expect(source("./report-chat.server.ts")).toContain('scope !== "vault" && personIds.length');
  });
  it("does not hydrate a different report with the previous report's chat", () => {
    expect(source("../../components/mp/report-assistant.tsx")).toContain("initial.identity !== identity");
  });
});

describe("Mobile reading-first Council", () => {
  const chat = source("../../components/mp/person-assistant.tsx");
  const workspace = source("../../components/mp/council-workspace.tsx");
  it("starts with member controls collapsed without disabling the council", () => {
    expect(chat).toContain("[councilExpanded, setCouncilExpanded] = useState(false)");
    expect(chat).toContain("[councilOpen, setCouncilOpen] = useState(defaultCouncil)");
    expect(chat).toContain("councilRoles: councilRef.current && !autoCouncilRef.current ? rolesRef.current : []");
    expect(chat).toContain("autoCouncil: councilRef.current && autoCouncilRef.current");
    expect(chat).toContain("hidden={readingExpanded || (!councilExpanded && !showMem)}");
  });
  it("expands the same mounted chat and supports keyboard and safe-area handling", () => {
    expect(chat).toContain("Expand AI reading area");
    expect(chat).toContain("Exit expanded reading");
    expect(chat).toContain("window.visualViewport");
    expect(chat).toContain("env(safe-area-inset-bottom)");
    expect(chat).toContain('event.key === "Escape"');
    expect(chat).toContain("document.body.style.overflow = previousBodyOverflow");
    expect(chat).toContain("previousFocus.focus({ preventScroll: true })");
    expect(chat).not.toContain("key={readingExpanded");
  });
  it("collapses controls on send while retaining the selected people", () => {
    const submit = chat.slice(chat.indexOf("onSubmit={({ text })"));
    expect(submit).toContain("setCouncilExpanded(false)");
    expect(submit).toContain("setShowMem(false)");
    expect(submit).not.toContain("setSelectedPeople([])");
    expect(submit).not.toContain("setRoles([])");
    expect(submit).toContain("textarea.current?.blur()");
  });
  it("gives replies more space instead of a large empty composer and introduction", () => {
    expect(chat).toContain("min-h-12 max-h-24");
    expect(chat).toContain('rows={1}');
    expect(chat).toContain("text-base leading-7");
    expect(chat).toContain('aria-label="Jump to latest response"');
    expect(workspace).toContain("h-[calc(100dvh-8rem)]");
    expect(workspace).not.toContain("100dvh-270px");
    expect(workspace).toContain("<details");
  });
});
