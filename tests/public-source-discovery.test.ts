import { describe, expect, it } from "vitest";
import {
  linkedInProfileSlug,
  linkedInPostBelongsToProfile,
  citesExactLinkedInProfile,
  linkedProfileWebSources,
  distinctEvidencePassages,
  normalizedPassage,
} from "../src/lib/mindprint/public-source-discovery";

const profile = "https://www.linkedin.com/in/compacthandle";

describe("public professional source discovery", () => {
  it("canonicalizes the exact LinkedIn profile and rejects impersonator hosts", () => {
    expect(linkedInProfileSlug(profile + "/?utm_source=x")).toBe("compacthandle");
    expect(linkedInProfileSlug("linkedin.com/in/compacthandle")).toBe("compacthandle");
    expect(linkedInProfileSlug("https://linkedin.com.evil.example/in/compacthandle")).toBe(null);
    expect(linkedInProfileSlug("javascript:alert(1)")).toBe(null);
    expect(linkedInProfileSlug("https://linkedin.com/company/aetheris")).toBe(null);
  });
  it("recognizes posts authored from the exact submitted LinkedIn profile slug", () => {
    expect(linkedInPostBelongsToProfile(
      "https://www.linkedin.com/posts/compacthandle_manufacturing-ai-activity-123",
      profile,
    )).toBe(true);
    expect(linkedInPostBelongsToProfile(
      "https://www.linkedin.com/posts/anotherhandle_manufacturing-ai-activity-123",
      profile,
    )).toBe(false);
  });
  it("requires an exact published LinkedIn URL, not just the name or a namesake", () => {
    expect(citesExactLinkedInProfile("Jane Example is a business owner.", profile)).toBe(false);
    expect(citesExactLinkedInProfile("LinkedIn: linkedin.com/in/compacthandle.", profile)).toBe(true);
    expect(citesExactLinkedInProfile('<a href="https://www.linkedin.com/in/compacthandle/">Profile</a>', profile)).toBe(true);
    expect(citesExactLinkedInProfile("LinkedIn: linkedin.com/in/compacthandle-2", profile)).toBe(false);
    expect(citesExactLinkedInProfile("LinkedIn: linkedin.com/in/jane-example", profile)).toBe(false);
  });
  it("adds pages explicitly linked to the exact profile, never generic name-only search hits", () => {
    const text = "Jane Example is the founder of Aetheris Technology and builds business systems for professional teams. " +
      "His public work includes organizational diagnostics, operations, and technology modernization. " +
      "Professional LinkedIn profile: https://www.linkedin.com/in/compacthandle. " +
      "The team works across operational handoffs and decision mapping.";
    const sources = linkedProfileWebSources([
      { url:"https://example.org/about",title:"About Jane",markdown:text },
      { url:"https://example.org/about",title:"Duplicate",markdown:text },
      { url:"https://another.example/team",title:"Wrong person",markdown:
        "Jane Example provides operations advice. Find Joseph at linkedin.com/in/another-jane-profile. " + "Other text ".repeat(30) },
      { url:"https://example.org/no-link",title:"Name only",markdown:
        "Jane Example provides operations advice, but this site does not reference a LinkedIn profile. ".repeat(3) },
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
