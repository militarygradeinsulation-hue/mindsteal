import { describe, expect, it } from "vitest";
import {
  linkedInProfileSlug,
  citesExactLinkedInProfile,
  linkedProfileWebSources,
  distinctEvidencePassages,
  normalizedPassage,
} from "../src/lib/mindprint/public-source-discovery";

const profile = "https://www.linkedin.com/in/thejosephtoney";

describe("public professional source discovery", () => {
  it("canonicalizes the exact LinkedIn profile and rejects impersonator hosts", () => {
    expect(linkedInProfileSlug(profile + "/?utm_source=x")).toBe("thejosephtoney");
    expect(linkedInProfileSlug("linkedin.com/in/thejosephtoney")).toBe("thejosephtoney");
    expect(linkedInProfileSlug("https://linkedin.com.evil.example/in/thejosephtoney")).toBe(null);
    expect(linkedInProfileSlug("javascript:alert(1)")).toBe(null);
    expect(linkedInProfileSlug("https://linkedin.com/company/aetheris")).toBe(null);
  });
  it("requires an exact published LinkedIn URL, not just the name or a namesake", () => {
    expect(citesExactLinkedInProfile("Joseph Toney is a business owner.", profile)).toBe(false);
    expect(citesExactLinkedInProfile("LinkedIn: linkedin.com/in/thejosephtoney.", profile)).toBe(true);
    expect(citesExactLinkedInProfile('<a href="https://www.linkedin.com/in/thejosephtoney/">Profile</a>', profile)).toBe(true);
    expect(citesExactLinkedInProfile("LinkedIn: linkedin.com/in/thejosephtoney-2", profile)).toBe(false);
    expect(citesExactLinkedInProfile("LinkedIn: linkedin.com/in/joseph-toney", profile)).toBe(false);
  });
  it("adds pages explicitly linked to the exact profile, never generic name-only search hits", () => {
    const text = "Joseph Toney is the founder of Aetheris Technology and builds business systems for professional teams. " +
      "His public work includes organizational diagnostics, operations, and technology modernization. " +
      "Professional LinkedIn profile: https://www.linkedin.com/in/thejosephtoney. " +
      "The team works across operational handoffs and decision mapping.";
    const sources = linkedProfileWebSources([
      { url:"https://example.org/about",title:"About Joseph",markdown:text },
      { url:"https://example.org/about",title:"Duplicate",markdown:text },
      { url:"https://another.example/team",title:"Wrong person",markdown:
        "Joseph Toney provides operations advice. Find Joseph at linkedin.com/in/another-joseph-profile. " + "Other text ".repeat(30) },
      { url:"https://example.org/no-link",title:"Name only",markdown:
        "Joseph Toney provides operations advice, but this site does not reference a LinkedIn profile. ".repeat(3) },
    ],profile);
    expect(sources).toHaveLength(1);
    expect(sources[0].url).toBe("https://example.org/about");
    expect(sources[0].title).toContain("Public website linked to this profile:");
    expect(sources[0].excerpts[0]).toContain("organizational diagnostics");
  });
  it("deduplicates mirrored and partially overlapping passages", () => {
    const sentences = [
      "I led my team through an implementation and measured the results.",
      "I led my team through an implementation and measured the results.",
      "I led my team through an implementation and measured the results. More work followed.",
      "Our operations team tests changes before deploying them across the company.",
    ];
    expect(distinctEvidencePassages(sentences)).toHaveLength(2);
    expect(normalizedPassage("Straightforward — Evidence!")).toBe("straightforward evidence");
  });
});
