import { describe, expect, it } from "vitest";
import { mergeDossierBackground, sameDossierSubject, type DossierMergeIdentity } from "./dossier-merge";
import { factualDossier } from "./professional-facts";
import type { Dossier } from "./dossier";

const profileUrl = "https://www.linkedin.com/in/jane-example";
const bioUrl = "https://example.com/jane-biography";
const identity: DossierMergeIdentity = {
  previousSubject: { name: "Jane Example", linkedinUrl: profileUrl },
  incomingSubject: { name: "Jane Example", linkedinUrl: profileUrl },
};
const dossier = (overrides: Partial<Dossier> = {}): Dossier => ({
  generatedAt: "2026-11-04T10:00:00Z", summary: "Current public research.", location: "",
  education: [], career: [], businesses: [], links: [], topics: [], mbti: null,
  sources: [{ url: profileUrl, title: "Public profile", kind: "linkedin" }], searchedPages: 1,
  psychology: { overview: "", motivators: [], workingStyle: [], decisionStyle: [], pressurePoints: [], howToEngage: [] },
  ...overrides,
});
const prior = () => dossier({
  education: [{ school: "Example University", detail: "BSc Operations", years: "2010–2014", sourceUrl: profileUrl }],
  career: [{ organization: "Example Company", title: "Director", years: "2018–2024", sourceUrl: profileUrl }],
  businesses: [{ name: "Example Venture", relationship: "Founder", description: "Operations software.", url: "https://venture.example.com/", sourceUrl: bioUrl }],
  sources: [{ url: profileUrl, title: "Public profile", kind: "linkedin" }, { url: bioUrl, title: "Professional biography", kind: "company_bio" }],
  searchedPages: 2,
});

describe("dossier background refresh", () => {
  it("retains previously cited schools, roles and businesses when refreshed arrays are empty", () => {
    const previous = prior();
    const incoming = dossier({ summary: "A newer professional summary.", sources: [] });
    const saved = JSON.stringify(previous);
    const merged = mergeDossierBackground(previous, incoming, identity)!;
    expect(merged.education).toEqual(previous.education);
    expect(merged.career).toEqual(previous.career);
    expect(merged.businesses).toEqual(previous.businesses);
    expect(merged.sources).toEqual(previous.sources);
    expect(merged.summary).toBe(incoming.summary);
    expect(JSON.stringify(previous)).toBe(saved);
  });

  it("enriches partial matching rows without replacing known values with blanks", () => {
    const previous = prior();
    previous.education[0].years = "";
    previous.career[0].years = "";
    previous.businesses[0].description = "";
    const incoming = dossier({
      education: [{ school: "Example University", detail: "", years: "2010–2014", sourceUrl: profileUrl }],
      career: [{ organization: "Example Company", title: "", years: "2018–2024", sourceUrl: profileUrl }],
      businesses: [{ name: "Example Venture", relationship: "", description: "Operations software.", url: "", sourceUrl: bioUrl }],
    });
    const merged = mergeDossierBackground(previous, incoming, identity)!;
    expect(merged.education).toEqual(prior().education);
    expect(merged.career).toEqual(prior().career);
    expect(merged.businesses).toEqual(prior().businesses);
  });

  it("keeps distinct degrees, roles, employment periods and business relationships", () => {
    const previous = prior();
    const incoming = dossier({
      education: [{ ...previous.education[0], detail: "MBA", years: "2016–2018" }],
      career: [
        { ...previous.career[0], title: "Advisor", years: "2024–present" },
        { ...previous.career[0], years: "2005–2007" },
      ],
      businesses: [{ ...previous.businesses[0], relationship: "Board member" }],
    });
    const merged = mergeDossierBackground(previous, incoming, identity)!;
    expect(merged.education).toHaveLength(2);
    expect(merged.career).toHaveLength(3);
    expect(merged.businesses).toHaveLength(2);
  });

  it("does not cite a new school-only page for a degree and date retained from an older page", () => {
    const previous = dossier({ education: [{ school: "Example University", detail: "MSc Physics", years: "2010", sourceUrl: profileUrl }] });
    const incoming = dossier({ education: [{ school: "Example University", detail: "", years: "", sourceUrl: bioUrl }] });
    const merged = mergeDossierBackground(previous, incoming, identity)!;
    expect(merged.education).toEqual(previous.education);
    expect(merged.education[0].sourceUrl).toBe(profileUrl);
  });

  it("uses a richer new citation when that page independently contains every retained field", () => {
    const previous = dossier({ education: [{ school: "Example University", detail: "", years: "", sourceUrl: profileUrl }] });
    const incoming = dossier({ education: [{ school: "Example University", detail: "MSc Physics", years: "2010", sourceUrl: bioUrl }] });
    const merged = mergeDossierBackground(previous, incoming, identity)!;
    expect(merged.education).toEqual(incoming.education);
    expect(merged.education[0].sourceUrl).toBe(bioUrl);
  });

  it("keeps complementary facts from different sources separately cited without duplication", () => {
    const previous = dossier({ education: [{ school: "Example University", detail: "MSc Physics", years: "", sourceUrl: profileUrl }] });
    const incoming = dossier({ education: [{ school: "Example University", detail: "", years: "2010", sourceUrl: bioUrl }] });
    const merged = mergeDossierBackground(previous, incoming, identity)!;
    expect(merged.education).toEqual([...previous.education, ...incoming.education]);
    expect(mergeDossierBackground(merged, incoming, identity)?.education).toEqual(merged.education);
    expect(merged.sources.map(source => source.url)).toContain(profileUrl);
    expect(merged.sources.map(source => source.url)).toContain(bioUrl);
  });

  it("deduplicates repeated refreshes and normalizes equivalent citation URLs", () => {
    const previous = prior();
    const incoming = dossier({
      education: [
        { ...previous.education[0], school: "EXAMPLE UNIVERSITY", sourceUrl: profileUrl + "/?utm_source=share#education" },
        { ...previous.education[0], sourceUrl: profileUrl + "/" },
      ],
      career: previous.career,
      businesses: previous.businesses,
      sources: [{ url: profileUrl + "/?utm_source=share", title: "Updated profile title", kind: "linkedin" }],
    });
    const first = mergeDossierBackground(previous, incoming, identity)!;
    const repeated = mergeDossierBackground(first, incoming, identity)!;
    expect(first.education).toHaveLength(1);
    expect(first.career).toHaveLength(1);
    expect(first.businesses).toHaveLength(1);
    expect(first.sources).toHaveLength(2);
    expect(first.education[0].sourceUrl).toBe(profileUrl);
    expect(repeated).toEqual(first);
  });

  it("preserves a cited legacy row even when its public URL was missing from the appendix", () => {
    const previous = prior();
    previous.sources = [];
    const merged = mergeDossierBackground(previous, dossier({ sources: [] }), identity)!;
    expect(merged.businesses).toEqual(previous.businesses);
    expect(merged.sources.map(source => source.url)).toContain(bioUrl);
    expect(merged.sources.map(source => source.url)).toContain(profileUrl);
  });

  it("does not preserve uncited facts or unsafe citation URLs during a refresh", () => {
    const previous = prior();
    previous.education.push({ school: "Unsupported school", detail: "", years: "", sourceUrl: "" });
    previous.career.push({ organization: "Unsupported company", title: "CEO", years: "", sourceUrl: "javascript:alert(1)" });
    previous.businesses.push({ ...previous.businesses[0], name: "Private URL", sourceUrl: "http://127.0.0.1/private" });
    const merged = mergeDossierBackground(previous, dossier(), identity)!;
    expect(merged.education).toEqual(prior().education);
    expect(merged.career).toEqual(prior().career);
    expect(merged.businesses).toEqual(prior().businesses);
  });

  it("preserves the same-person dossier unchanged when synthesis is unavailable", () => {
    const previous = prior();
    expect(mergeDossierBackground(previous, null, identity)).toBe(previous);
    expect(mergeDossierBackground(previous, undefined, identity)).toBe(previous);
    expect(mergeDossierBackground(undefined, dossier(), identity)).toEqual(dossier());
  });

  it("preserves existing analysis and its generation date when only factual extraction succeeds", () => {
    const previous = prior();
    previous.generatedAt = "2026-10-01T09:00:00Z";
    previous.summary = "Existing supported professional summary.";
    previous.location = "Example City";
    previous.topics = ["Operations"];
    previous.links = [{ platform: "Website", url: bioUrl, note: "Verified biography" }];
    const cited = { text: "I review documented results before deciding.", sourceUrl: bioUrl };
    previous.psychology = { ...previous.psychology, overview: "Existing supported analysis", workingStyle: [
      { label: "Reviews evidence", explanation: "Uses documented results.", confidence: 55, evidence: [cited] },
    ] };
    previous.mbti = { type: "INTJ", confidence: 30, letters: [], caveat: "Existing tentative estimate." };
    previous.inferences = [{ category: "Decision process", claim: "Reviews results", probability: 55, reasoning: "Explicitly stated.",
      chain: ["Reviews documented results"], supporting: [cited], contradicting: [], wouldChangeIf: "Contrary evidence", basis: "direct" }];
    previous.mindset = { coreBeliefs: ["Review evidence"], mentalModels: [], valuesHierarchy: [], vocabulary: [],
      communicationRules: [], decisionHeuristics: [], persuadedBy: [], turnedOffBy: [] };
    const incoming = factualDossier([{ url: profileUrl, text: "## Education\nSchool: Additional University\nDegree: MSc Operations\nYears: 2020–2022" }], "2026-11-04T12:00:00Z")!;
    expect(incoming.synthesisStatus).toBe("facts_only");
    const merged = mergeDossierBackground(previous, incoming, identity)!;
    expect(merged.education.some(row => row.school === "Additional University")).toBe(true);
    expect(merged.education.some(row => row.school === "Example University")).toBe(true);
    expect(merged.summary).toBe(previous.summary);
    expect(merged.location).toBe(previous.location);
    expect(merged.topics).toEqual(previous.topics);
    expect(merged.psychology).toEqual(previous.psychology);
    expect(merged.mbti).toEqual(previous.mbti);
    expect(merged.inferences).toEqual(previous.inferences);
    expect(merged.mindset).toEqual(previous.mindset);
    expect(merged.links).toEqual(expect.arrayContaining([...previous.links, ...incoming.links]));
    expect(merged.generatedAt).toBe(previous.generatedAt);
    expect(merged.synthesisStatus).toBeUndefined();
  });

  it("does not retain old analysis when an unmarked AI dossier is successfully refreshed", () => {
    const previous = dossier({ summary: "Previous analysis", generatedAt: "2026-10-01T09:00:00Z", topics: ["Old topic"] });
    previous.psychology.overview = "Previous interpretation";
    const incoming = dossier({ summary: "New analysis", generatedAt: "2026-11-04T12:00:00Z", topics: [] });
    const merged = mergeDossierBackground(previous, incoming, identity)!;
    expect(merged.summary).toBe(incoming.summary);
    expect(merged.psychology).toEqual(incoming.psychology);
    expect(merged.topics).toEqual([]);
    expect(merged.generatedAt).toBe(incoming.generatedAt);
    expect(merged.synthesisStatus).toBeUndefined();
  });

  it("retains the facts-only marker until a full synthesis replaces it", () => {
    const previous = dossier({ synthesisStatus: "facts_only", summary: "" });
    const incoming = dossier({ synthesisStatus: "facts_only", summary: "", education: prior().education });
    const merged = mergeDossierBackground(previous, incoming, identity)!;
    expect(merged.synthesisStatus).toBe("facts_only");
    expect(merged.education).toEqual(incoming.education);
    expect(mergeDossierBackground(merged, dossier(), identity)?.synthesisStatus).toBeUndefined();
    expect(mergeDossierBackground(undefined, incoming, identity)?.synthesisStatus).toBe("facts_only");
  });

  it("does not transfer prior facts to another explicit LinkedIn profile with the same name", () => {
    const changed = { ...identity, incomingSubject: { name: "Jane Example", linkedinUrl: "https://www.linkedin.com/in/another-jane" } };
    const incoming = dossier();
    expect(mergeDossierBackground(prior(), incoming, changed)).toBe(incoming);
    expect(mergeDossierBackground(prior(), null, changed)).toBeUndefined();
  });

  it("allows missing legacy background arrays to be filled by a cited refresh", () => {
    const legacy = dossier();
    delete (legacy as Partial<Dossier>).education;
    delete (legacy as Partial<Dossier>).career;
    delete (legacy as Partial<Dossier>).businesses;
    const merged = mergeDossierBackground(legacy, prior(), identity)!;
    expect(merged.education).toEqual(prior().education);
    expect(merged.career).toEqual(prior().career);
    expect(merged.businesses).toEqual(prior().businesses);
  });
});

describe("dossier subject compatibility", () => {
  it("matches normalized exact profile URLs even when names are blank or changed", () => {
    expect(sameDossierSubject({ name: "", linkedinUrl: profileUrl }, { name: "Updated Name", linkedinUrl: "https://linkedin.com/in/JANE-EXAMPLE/?utm_source=share" })).toBe(true);
  });

  it("requires the same full name when one or both profile URLs are absent", () => {
    const noUrl = { name: "  JANE   EXAMPLE " };
    expect(sameDossierSubject(identity.previousSubject, noUrl)).toBe(true);
    expect(sameDossierSubject(noUrl, identity.incomingSubject)).toBe(true);
    expect(sameDossierSubject(identity.previousSubject, { name: "Other Person" })).toBe(false);
    expect(sameDossierSubject({ name: "" }, { name: "" })).toBe(false);
    expect(sameDossierSubject({ name: "Profile holder" }, { name: "Profile holder" })).toBe(false);
    expect(sameDossierSubject({ name: "Jane" }, { name: "Jane" })).toBe(false);
  });

  it("allows recovery from the same saved subject reference without guessing an identity", () => {
    const unnamed = { name: "" };
    expect(sameDossierSubject(unnamed, unnamed)).toBe(true);
    const previous = prior();
    expect(mergeDossierBackground(previous, null, { previousSubject: unnamed, incomingSubject: unnamed })).toBe(previous);
  });
});
