import { describe, expect, it } from "vitest";
import { identityNameUsable, resultMentionsFullName, platformForPublicUrl, toPublicResearchCandidates } from "./public-search-candidates";

describe("public profile candidates", () => {
  it("recognizes public social sites but not lookalike hostnames or unsafe URLs", () => {
    expect(platformForPublicUrl("https://www.facebook.com/example")).toBe("Facebook");
    expect(platformForPublicUrl("https://m.facebook.com/example")).toBe("Facebook");
    expect(platformForPublicUrl("https://github.com/example")).toBe("GitHub");
    expect(platformForPublicUrl("https://www.linkedin.com/posts/claytontcwhite_example")).toBe("LinkedIn");
    expect(platformForPublicUrl("https://facebook.com.evil.example/path")).toBeNull();
    expect(platformForPublicUrl("http://facebook.com/example")).toBeNull();
    expect(platformForPublicUrl("javascript:alert(1)")).toBeNull();
  });
  it("never promotes a search result into verified subject evidence", () => {
    const candidates = toPublicResearchCandidates([
      { url: "https://facebook.com/example", title: "Someone with a similar name", description: "Possible profile", provider: "google" },
      { url: "https://facebook.com/example", title: "Duplicate", description: "Duplicate" },
      { url: "https://unrelated.example.com", title: "Unrelated", description: "Other page" },
    ]);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      provider: "google", platform: "Facebook", identityStatus: "unverified",
    });
    expect(candidates[0]).not.toHaveProperty("verified");
  });
  it("labels new provider-neutral hits as Firecrawl while preserving legacy saved labels", () => {
    const candidates = toPublicResearchCandidates([
      { url: "https://github.com/jane-example", title: "Jane Example", description: "Professional projects" },
    ]);
    expect(candidates[0]).toMatchObject({ provider: "firecrawl", identityStatus: "unverified" });
  });
  it("hides generic profile-holder search noise and unrelated product posts", () => {
    expect(identityNameUsable("Profile holder")).toBe(false);

    expect(resultMentionsFullName({ title: "Low Profile Ketch Board Holder", description: "For kayaking" }, "Jane Example")).toBe(false);
    const hits = [
      { url: "https://youtube.com/watch?v=1", title: "Low Profile Ketch Board Holder", description: "Fishing and kayaking" },
      { url: "https://facebook.com/products", title: "Someone needs a profile holder", description: "Using headset" },
      { url: "https://instagram.com/jane", title: "Jane Example | Project update", description: "A professional post" },
    ];
    expect(toPublicResearchCandidates(hits, 12, "Profile holder")).toEqual([]);
    const candidates = toPublicResearchCandidates(hits, 12, "Jane Example");
    expect(candidates).toHaveLength(1);
    expect(candidates[0].platform).toBe("Instagram");
    expect(candidates[0].identityStatus).toBe("unverified");
  });
  it("treats punctuated and compact professional initials as the same identity", () => {
    expect(resultMentionsFullName(
      { title: "mfr.io Information", description: "Clayton TC White Co-Founder - Head of Partnerships" },
      "Clayton T.C. White",
    )).toBe(true);
  });
  it("requires an exact full-name token match rather than partial names", () => {
    expect(resultMentionsFullName({ title: "Jane Example - Innovation", description: "" }, "Jane Example")).toBe(true);
    expect(resultMentionsFullName({ title: "Janet Example - Innovator", description: "" }, "Jane Example")).toBe(false);
    expect(resultMentionsFullName({ title: "Jane Exampel - Innovator", description: "" }, "Jane Example")).toBe(false);
  });

});
