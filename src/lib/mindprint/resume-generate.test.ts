import { describe, it, expect } from "vitest";
import { resumeInput, validateResume, resumeText, draftFromGenerated, numbersIn } from "./resume-generate";
import { sanitizeResumeDraft } from "./resume-draft";
import { publicSharePerson } from "./report-share-policy";
import type { Mindprint } from "./types";

const profileText =
  "Riley Stone, Operations Director at Harbor Logistics.\nI spent 9 years at Harbor Logistics and cut dock dwell time by 18% across 3 sites.\nSkills: lean operations, cost per load, vendor negotiation\nMBA, Purdue University, 2014\nCertified Supply Chain Professional (CSCP)";
const mp = {
  id: "mp_riley",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  subject: { name: "Riley Stone", role: "Operations Director", company: "Harbor Logistics", linkedinUrl: "https://www.linkedin.com/in/rileystone" },
  evidence: [],
  sources: [
    { id: "a", type: "linkedin_manual", observationType: "user_provided", name: "Pasted profile", url: "https://www.linkedin.com/in/rileystone", date: "2026-01-01", reliability: 0.8, text: profileText },
    { id: "b", type: "meeting_notes", observationType: "user_provided", name: "Private meeting", date: "2026-01-02", reliability: 0.9, text: "Riley mentioned a private health matter during the meeting and a new baby at home." },
    { id: "c", type: "website", observationType: "observed", name: "Listing", url: "https://www.licensed.contractors/in/riley", date: "2026-01-02", reliability: 0.6, text: "Riley Stone Harbor Logistics contractor listing ".repeat(20) },
  ],
} as unknown as Mindprint;

describe("one-click résumé", () => {
  it("uses identity-bound professional text and never private meeting notes or listings", () => {
    const input = resumeInput(mp);
    expect(input.sources.map((s) => s.name)).toEqual(["Pasted profile"]);
    expect(JSON.stringify(input)).not.toMatch(/health matter|baby|contractor listing/);
  });
  it("keeps cited facts, removes invented figures, unknown employers and sensitive details", () => {
    const input = resumeInput(mp);
    const r = validateResume(
      {
        headline: "Operations Director",
        summary: "Operations leader who cut dock dwell time by 18%. INFJ with a 140 IQ.",
        links: ["https://evil.example.com/x"],
        skills: [{ group: "Operations", items: ["lean operations", "cost per load", "quantum computing"] }],
        experience: [
          {
            title: "Operations Director", organization: "Harbor Logistics", dates: "2015–2024", refs: ["S1"],
            bullets: [
              { text: "Cut dock dwell time by 18% across 3 sites.", refs: ["S1"] },
              { text: "Saved $2M in freight costs.", refs: ["S1"] },
            ],
          },
          { title: "VP", organization: "Acme Freight", dates: "", refs: ["S1"], bullets: [] },
        ],
        education: [{ credential: "MBA", school: "Purdue University", dates: "2014", refs: ["S1"] }],
        certifications: [{ name: "Certified Supply Chain Professional (CSCP)", issuer: "", dates: "", refs: ["S1"] }, { name: "PMP", issuer: "", dates: "", refs: [] }],
        achievements: [],
        projects: [],
        checks: [],
      },
      input,
    );
    expect(r.experience).toHaveLength(1);
    expect(r.experience[0].bullets.map((b) => b.text)).toEqual(["Cut dock dwell time by 18% across 3 sites."]);
    expect(r.experience[0].dates).toBe("");
    expect(r.summary).toBe("Operations leader who cut dock dwell time by 18%.");
    expect(r.skills[0].items).toEqual(["lean operations", "cost per load"]);
    expect(r.links).toEqual(["https://www.linkedin.com/in/rileystone"]);
    expect(r.education[0]).toMatchObject({ credential: "MBA", school: "Purdue University", dates: "2014" });
    expect(r.certifications.map((c) => c.name)).toEqual(["Certified Supply Chain Professional (CSCP)"]);
    expect(r.checks.join(" ")).toMatch(/\$2M|Acme Freight|dates for Operations Director/);
    const text = resumeText("Riley Stone", r);
    expect(text.split("\n")[0]).toBe("Riley Stone");
    expect(text).toContain("PROFESSIONAL EXPERIENCE\nOperations Director · Harbor Logistics\n• Cut dock dwell time");
    expect(text).not.toMatch(/INFJ|IQ|2M|Acme|quantum/);
    const draft = draftFromGenerated("Riley Stone", input, r, "2026-12-15T12:00:00Z");
    expect(draft).toMatchObject({ origin: "generated", updatedAt: "2026-12-15T12:00:00Z" });
    expect(draft.refs.map((x) => x.sourceName)).toEqual(["Pasted profile"]);
  });
  it("keeps more than fourteen identity-bound source documents within the character budget", () => {
    const many = {
      ...mp,
      sources: Array.from({ length: 16 }, (_, i) => ({
        id: "source_" + i,
        type: "linkedin_manual" as const,
        observationType: "user_provided" as const,
        name: "Profile capture " + i,
        url: "https://www.linkedin.com/in/rileystone",
        date: "2026-01-01",
        reliability: 0.9,
        text: ("Riley Stone documented professional work and operational responsibilities, source number " + i + ". ").repeat(8),
      })),
    } as unknown as Mindprint;
    expect(resumeInput(many).sources.length).toBe(16);
  });
  it("attaches verified dossier roles and education to their original source refs", () => {
    const profile = {
      ...mp,
      sources: [{
        id: "professional_profile",
        type: "linkedin_manual",
        observationType: "user_provided",
        name: "Riley profile",
        url: "https://www.linkedin.com/in/rileystone",
        date: "2026-01-01",
        reliability: 0.9,
        text: "Riley Stone, Senior Operations Director at Harbor Logistics. Education: MBA, Purdue University.",
      }],
      dossier: {
        generatedAt: "2026-01-02",
        summary: "Professional operations leader.",
        location: "",
        career: [{ title: "Senior Operations Director", organization: "Harbor Logistics", years: "2020-2026", sourceUrl: "https://www.linkedin.com/in/rileystone" }],
        education: [{ school: "Purdue University", detail: "MBA", years: "2014", sourceUrl: "https://www.linkedin.com/in/rileystone" }],
        businesses: [], links: [], topics: [], sources: [], searchedPages: 1,
        psychology: { overview: "", motivators: [], workingStyle: [], decisionStyle: [], pressurePoints: [], howToEngage: [] },
        mbti: null,
      },
    } as unknown as Mindprint;
    const input = resumeInput(profile);
    expect(input.knownRoles).toHaveLength(1);
    expect(input.knownEducation).toHaveLength(1);
    expect(input.knownRoles[0].ref).toBe(input.sources[0].ref);
    expect(input.knownEducation[0].ref).toBe(input.sources[0].ref);
  });
  it("normalizes figures for comparison", () => {
    expect(numbersIn("$5.3M, 1,200 loads, 300+ systems, 18%")).toEqual(["5.3", "1200", "300", "18"]);
  });
  it("validates saved drafts and keeps them out of public shares", () => {
    expect(sanitizeResumeDraft({ text: "", updatedAt: "2026-01-01T00:00:00Z" })).toBeUndefined();
    const ok = sanitizeResumeDraft({ text: "Riley Stone", updatedAt: "2026-01-01T00:00:00Z", origin: "generated", checks: ["x"], refs: [{ sourceName: "A", url: "javascript:alert(1)", detail: "S1" }] });
    expect(ok?.refs[0].url).toBeUndefined();
    const shared = publicSharePerson({ ...mp, resumeDraft: ok } as Mindprint);
    expect(shared.resumeDraft).toBeUndefined();
  });
});
