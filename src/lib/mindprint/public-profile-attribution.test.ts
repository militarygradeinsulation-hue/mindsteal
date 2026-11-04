import { describe, expect, it } from "vitest";
import { hasMatchingLinkedInSource } from "./public-report";
import { citesExactLinkedInProfile } from "./public-source-discovery";
import { classifyResearchHit, fallbackResearchExcerpt } from "./research-attribution";
import type { AutofillSource } from "./autofill.functions";

const profile = "https://www.linkedin.com/in/jane-example";
const biography = (title: string, text: string): AutofillSource => ({
  kind: "website", url: "https://example.org/team/jane-example", title,
  excerpts: [text],
});

describe("public profile attribution regressions", () => {
  it("retains an exact-profile-linked biography produced by the current enrichment pipeline", () => {
    const source = biography("Exact-profile-linked page: Jane Example biography",
      "Jane Example leads the operations team. Her professional profile is https://www.linkedin.com/in/jane-example.");
    expect(hasMatchingLinkedInSource(profile, { sources: [source] })).toBe(true);
  });

  it("checks the actual profile reference independently of a display title", () => {
    const source = biography("Jane Example — professional biography",
      "Jane Example leads the operations team. LinkedIn: https://www.linkedin.com/in/jane-example.");
    expect(hasMatchingLinkedInSource(profile, { sources: [source] })).toBe(true);
    expect(hasMatchingLinkedInSource(profile, { sources: [{ ...source,
      title: "Public website linked to this profile: Jane Example",
      excerpts: ["Jane Example works for Example Operations. This page does not identify her LinkedIn profile."],
    }] })).toBe(false);
  });

  it("continues rejecting namesakes and similarly prefixed profile handles", () => {
    for (const other of ["jane-example-2", "another-jane-example"]) {
      expect(hasMatchingLinkedInSource(profile, { sources: [biography(
        "Exact-profile-linked page: Jane Example", "Professional profile: https://www.linkedin.com/in/" + other,
      )] })).toBe(false);
    }
  });

  it("does not treat a lookalike host or another URL's path as an exact LinkedIn link", () => {
    for (const value of [
      "https://notlinkedin.com/in/jane-example",
      "https://evil.example/linkedin.com/in/jane-example",
      "https://evil.example/@linkedin.com/in/jane-example",
      "https://www.linkedin.com/in/jane-example%2Dother",
      "https://www.linkedin.com/in/jane-example/another-profile",
      "https://linkedin.com/in/jane-example@evil.example",
    ]) expect(citesExactLinkedInProfile("Profile: " + value, profile)).toBe(false);
  });

  it("matches the same exact profile with case and tracking differences", () => {
    expect(hasMatchingLinkedInSource(profile, { sources: [{
      ...biography("Jane Example", "Jane Example is an operations director with professional experience."),
      kind: "linkedin", url: "https://linkedin.com/in/Jane-Example/?utm_source=share",
    }] })).toBe(true);
  });

  it("keeps retrieved education and career sections beyond the former 16,000-character cutoff", () => {
    const text = "Jane Example's professional work and project history. ".repeat(340) +
      "\nEducation: Master of Science, Example University, 2012.\nCareer: Operations Director, 2014–2026.";
    expect(text.length).toBeGreaterThan(16000);
    expect(text.length).toBeLessThan(24000);
    const doc = classifyResearchHit({ url: profile, title: "Jane Example | LinkedIn", markdown: text }, profile, "Jane Example", "");
    expect(doc).not.toBeNull();
    expect(fallbackResearchExcerpt(doc!)).toContain("Master of Science, Example University, 2012");
    expect(fallbackResearchExcerpt(doc!)).toContain("Operations Director, 2014–2026");
  });
});
