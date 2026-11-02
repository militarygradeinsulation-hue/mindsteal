import { describe, expect, it } from "vitest";
import { platformForPublicUrl, toPublicResearchCandidates } from "./google-public-search.server";

describe("Google public profile candidates", () => {
  it("recognizes public social sites but not lookalike hostnames or unsafe URLs", () => {
    expect(platformForPublicUrl("https://www.facebook.com/example")).toBe("Facebook");
    expect(platformForPublicUrl("https://m.facebook.com/example")).toBe("Facebook");
    expect(platformForPublicUrl("https://github.com/example")).toBe("GitHub");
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
});
