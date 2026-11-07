import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { AutofillResult } from "../src/lib/mindprint/autofill.functions";
import { mergePublicScanWriting, namesCompatibleForPublicScan } from "../src/lib/mindprint/public-scan-source-merge";
import { factualDossier } from "../src/lib/mindprint/professional-facts";
import { expandPublicMindprint } from "../src/lib/mindprint/public-expanded-intelligence";

const url = "https://www.linkedin.com/in/jane-example";
const common = {
  ok: true, searched: 1, name: "Jane Example", role: "Operations Director",
  company: "Example Manufacturing", headline: "Operations and execution",
  about: "", posts: [], photoUrl: null, dossier: null,
};
const research: AutofillResult = {
  ...common,
  sources: [{ kind: "company_bio", url: "https://example.org/team/jane-example",
    title: "Exact-profile-linked page: Jane Example",
    excerpts: ["Jane Example is Operations Director and led the implementation of the manufacturing quality review."] }],
  researchStats: { discovered: 3, attributed: 1, forReview: 0, analyzed: 1, queries: 2 },
};
const provided: AutofillResult = {
  ...common,
  role: "Not established", headline: "User-provided contact details",
  about: "I evaluate project ROI before approving work. I coordinate with the production and finance teams.",
  sources: [{ kind: "linkedin", url, title: "User-provided professional text (not independently retrieved)",
    excerpts: ["I evaluate project ROI before approving work. I coordinate with the production and finance teams."] }],
};

describe("public Mindprint scanner content integrity", () => {
  it("keeps user-authored work separate from independently retrieved sources", () => {
    const result = mergePublicScanWriting(research, provided);
    expect(result.sources).toHaveLength(2);
    expect(result.sources.map(x => x.title)).toEqual([research.sources[0].title, provided.sources[0].title]);
    expect(result.researchStats?.attributed).toBe(1);
    expect(result.dossier).toBeNull();
    expect(result.role).toBe("Operations Director");
  });

  it("rejects mismatched identities but accepts initials and harmless honorifics", () => {
    expect(namesCompatibleForPublicScan("Jane Example", "Jane Example")).toBe(true);
    expect(namesCompatibleForPublicScan("J. Example", "Dr. Jane Example")).toBe(true);
    expect(namesCompatibleForPublicScan("Jane Example", "Jane Different")).toBe(false);
    expect(namesCompatibleForPublicScan("Jane Example", "John Example")).toBe(false);
    expect(namesCompatibleForPublicScan("Joe Toney", "Joseph Toney")).toBe(true);
    expect(namesCompatibleForPublicScan("Jane Example", "Megan Example")).toBe(false);
  });

  it("preserves sourced career and education records in the expanded report", () => {
    const dossier = factualDossier([{
      url, title: "Professional profile",
      text: "Experience\nRole: Operations Director\nCompany: Example Manufacturing\nDates: 2020 - Present\nEducation\nSchool: Example University\nDegree: Master of Business Administration",
    }]);
    expect(dossier).not.toBeNull();
    const expanded = expandPublicMindprint(url, { ...research, dossier }, "2026-11-07T15:00:00Z");
    expect(expanded.background.career.some(x => x.organization === "Example Manufacturing")).toBe(true);
    expect(expanded.background.education.some(x => x.school === "Example University")).toBe(true);
    expect(expanded.background.career.every(x => x.sourceUrl?.startsWith("https://") === true)).toBe(true);
  });

  it("always renders actual scan findings despite CRM lead capture", () => {
    const ui = readFileSync(new URL("../src/components/mp/public-scan-funnel.tsx", import.meta.url), "utf8");
    expect(ui).toContain("setLeadSubmitted(Boolean(r.leadCaptured))");
    expect(ui).toContain("setPreview(r.preview)");
    expect(ui).toContain("setMap(r.map ?? null)");
    expect(ui).toContain("setIntelligence(r.intelligence ?? null)");
    expect(ui).toContain("<DeepMindprintReport data={intelligence} />");
    expect(ui).not.toContain("setPreview(null);\n        setMap(null);");
    expect(ui).toContain("leadSubmitted && preview?.unlockEligible");
  });

  it("performs public URL lookup with supplemental writing and gates namesakes", () => {
    const server = readFileSync(new URL("../src/lib/mindprint/public-funnel.server.ts", import.meta.url), "utf8");
    expect(server).toContain('const quotaMode: ScanMode = url ? "public_lookup" : "provided_text"');
    expect(server).toContain("if (url) {");
    expect(server).toContain("hasMatchingLinkedInSource(url, found)");
    expect(server).toContain("namesCompatibleForPublicScan(leadName, found.name)");
    expect(server).toContain("mergePublicScanWriting(found, provided)");
    expect(server).toContain("provided ?? referenceOnly(url)");
  });
});
