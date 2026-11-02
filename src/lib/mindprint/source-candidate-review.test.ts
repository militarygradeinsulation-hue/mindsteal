import { describe, expect, it } from "vitest";
import { addReviewedSource, hasVerifiedText, reviewSourceType, samePublicUrl } from "./source-candidate-review";

const candidate = {
  url: "https://www.facebook.com/example?utm_source=search",
  title: "Example Name | Professional article",
  snippet: "A result snippet", provider: "firecrawl", platform: "Facebook",
};

describe("public candidate review flow", () => {
  it("does not add an empty or short search snippet as evidence", () => {
    const sources: { type: "website"; name: string; url: string; text: string }[] = [];
    expect(addReviewedSource(sources, candidate, "", "website")).toBe(sources);
    expect(addReviewedSource(sources, candidate, candidate.snippet, "website")).toBe(sources);
    expect(hasVerifiedText("A".repeat(30))).toBe(true);
  });
  it("adds reviewed text with its provenance URL and source type", () => {
    const text = "This is the actual text I verified from a public source.";
    const next = addReviewedSource([], candidate, text, "article");
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ type: "article", url: candidate.url, text });
  });
  it("updates the existing source rather than adding a duplicate and normalizes tracking URLs", () => {
    const old = [{
      type: "website" as const, name: "Earlier review",
      url: "https://www.facebook.com/example", text: "Older text",
    }];
    const next = addReviewedSource(old, candidate, "A new verified excerpt about professional decisions.", "website");
    expect(samePublicUrl(old[0].url, candidate.url)).toBe(true);
    expect(next).toHaveLength(1);
    expect(next[0].text).toContain("new verified");
  });
  it("maps YouTube and X sources to supported adapters", () => {
    expect(reviewSourceType("YouTube")).toBe("video_transcript");
    expect(reviewSourceType("X")).toBe("x_post");
    expect(reviewSourceType("Facebook")).toBe("website");
  });
  it("rejects unsafe protocols", () => {
    const malicious = { ...candidate, url: "javascript:alert(1)" };
    expect(addReviewedSource([], malicious, "An actually long enough verified excerpt from a source.", "website")).toEqual([]);
  });
});
