import { describe, expect, it } from "vitest";
import { withRecoveredProfessionalFacts } from "./dossier-recovery";
import { regenerateReport } from "./reports";
import { SEED_STATE } from "./seed";
import type { Dossier } from "./dossier";
import type { AppState, Mindprint } from "./types";

const url = "https://www.linkedin.com/in/jane-example";
const profile = `# Jane Example
## Experience
### Director of Operations
Example Works
2019 - Present
## Education
### Example University
Master of Science, Operations
2013 - 2015`;
const at = "2026-10-01T00:00:00Z";
const person = (): Mindprint => ({
  id: "saved-person", subject: { name: "Jane Example", role: "", company: "", headline: "", linkedinUrl: url },
  sources: [{ id: "profile-source", type: "linkedin_manual", name: "Public LinkedIn profile", url,
    date: at, text: profile, observationType: "observed", reliability: 0.85 }],
  evidence: [], goal: "Understand", depth: "Deep Scan", createdAt: at, updatedAt: at,
  demo: false, favorite: true, pinned: false, tags: ["keep"], stakeholderRole: "Unassigned", snapshots: [], crmStatus: "not_synced",
});
const emptyDossier = (): Dossier => ({
  generatedAt: at, summary: "Previously supported professional summary.", location: "", education: [], career: [], businesses: [],
  links: [{ platform: "LinkedIn", url, note: "Provided" }], topics: ["operations"],
  psychology: { overview: "Existing cited analysis", motivators: [], workingStyle: [], decisionStyle: [], pressurePoints: [], howToEngage: [] },
  mbti: null, sources: [{ url, title: "Jane Example", kind: "linkedin" }], searchedPages: 1,
});

describe("saved education and career recovery", () => {
  it("fills an old empty dossier from already saved explicit profile sections", () => {
    const before = { ...person(), dossier: emptyDossier() };
    const saved = JSON.stringify(before);
    const after = withRecoveredProfessionalFacts(before);
    expect(after.dossier?.education).toContainEqual({ school: "Example University", detail: "Master of Science, Operations", years: "2013 - 2015", sourceUrl: url });
    expect(after.dossier?.career).toContainEqual({ organization: "Example Works", title: "Director of Operations", years: "2019 - Present", sourceUrl: url });
    expect(after.dossier?.summary).toBe(before.dossier.summary);
    expect(after.dossier?.psychology).toEqual(before.dossier.psychology);
    expect(after.dossier?.topics).toEqual(["operations"]);
    expect(after.sources).toBe(before.sources);
    expect(after.updatedAt).toBe(at);
    expect(JSON.stringify(before)).toBe(saved);
  });

  it("creates only a factual dossier when an old scan saved text without synthesis", () => {
    const after = withRecoveredProfessionalFacts(person());
    expect(after.dossier?.education).toHaveLength(1);
    expect(after.dossier?.career).toHaveLength(1);
    expect(after.dossier?.mbti).toBeNull();
    expect(after.dossier?.psychology.workingStyle).toEqual([]);
    expect(after.dossier?.generatedAt).toBe(at);
    expect(withRecoveredProfessionalFacts(after)).toEqual(after);
  });

  it("does not substitute a LinkedIn reference for missing captured content", () => {
    const before = { ...person(), sources: [], dossier: emptyDossier() };
    expect(withRecoveredProfessionalFacts(before)).toBe(before);
  });

  it.each([
    { type: "meeting_notes", observationType: "user_provided", url },
    { type: "linkedin_manual", observationType: "inferred", url },
    { type: "linkedin_manual", observationType: "observed", url: "https://www.linkedin.com/in/different-person" },
    { type: "profile_export", observationType: "user_provided", url: undefined },
    { type: "article", observationType: "observed", url: "https://example.org/jane-example-interview" },
    { type: "company_bio", observationType: "observed", url: "https://example.org/our-team" },
    { type: "website", observationType: "observed", url: "http://127.0.0.1/profile" },
  ] as const)("does not recover facts from excluded or mismatched source $type/$observationType/$url", fields => {
    const before = person();
    before.sources[0] = { ...before.sources[0], ...fields };
    expect(withRecoveredProfessionalFacts(before)).toBe(before);
  });

  it("regenerates the existing report and persists recovered fields without losing sources", () => {
    const mp = { ...person(), dossier: emptyDossier() };
    const before: AppState = { ...SEED_STATE, mindprints: [mp], reports: [{
      id: "saved-report", mindprintId: mp.id, version: 1, createdAt: at, overall: 0, evidenceCount: 0,
    }] };
    const serialized = JSON.stringify(before);
    const after = regenerateReport(before, "saved-report", "2026-11-04T21:00:00Z", "new-snapshot");
    expect(after.reports).toHaveLength(1);
    expect(after.reports[0]).toMatchObject({ id: "saved-report", mindprintId: mp.id, version: 2 });
    expect(after.mindprints[0].dossier?.education[0].school).toBe("Example University");
    expect(after.mindprints[0].dossier?.career[0].title).toBe("Director of Operations");
    expect(after.mindprints[0].sources).toEqual(mp.sources);
    expect(after.mindprints[0].favorite).toBe(true);
    expect(after.mindprints[0].tags).toEqual(["keep"]);
    expect(JSON.stringify(before)).toBe(serialized);
  });
});
