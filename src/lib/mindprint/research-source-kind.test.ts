import { describe, expect, it } from "vitest";
import { researchDocumentKind } from "./research-source-kind";
import type { ResearchDocument } from "./research-attribution";

const sample = (url: string, title: string, text: string, attribution: ResearchDocument["attribution"] = "name_and_url"): ResearchDocument => ({
  url, title, text, attribution, score: 70, evidenceClass: "page",
});
describe("Alex H source-family baselines", () => {
  it("preserves actual podcasts and video interviews without inventing transcripts", () => {
    expect(researchDocumentKind(sample("https://open.spotify.com/episode/abc", "The Game with Alex Hormozi", "Episode description about the guest and venture."))).toBe("website");
    expect(researchDocumentKind(sample("https://podchaser.com/creators/alex-hormozi", "Alex Hormozi podcast", "Show listing for the creator."))).toBe("website");
    expect(researchDocumentKind(sample("https://mixergy.com/interviews/alex-hormozi", "Alex Hormozi interview transcript", "Transcript: complete interview text."))).toBe("podcast_transcript");
    expect(researchDocumentKind(sample("https://youtube.com/watch?v=1234", "Alex Hormozi video transcript", "Transcript: discussed growth strategy."))).toBe("video_transcript");
  });
  it("keeps LinkedIn posts distinct from profile references and company biographies", () => {
    expect(researchDocumentKind(sample("https://linkedin.com/posts/alexhormozi_story-activity-123", "Alex Hormozi post", "A directly attributed public post.", "linkedin_post"))).toBe("linkedin_post");
    expect(researchDocumentKind(sample("https://linkedin.com/in/alexhormozi", "Alex Hormozi - LinkedIn", "Public profile text.", "exact_linkedin"))).toBe("linkedin");
    expect(researchDocumentKind(sample("https://acquisition.com/about", "Leadership biography", "An externally published company bio.", "name_and_company"))).toBe("company_bio");
  });
  it("preserves news articles and authored work when retrieved", () => {
    expect(researchDocumentKind(sample("https://press.example/alex-hormozi", "News interview with Alex Hormozi", "Profiled in the press."))).toBe("article");
    expect(researchDocumentKind(sample("https://www.example.com/blog/alex", "Published essay by Alex Hormozi", "Professional writing."))).toBe("article");
  });
});
