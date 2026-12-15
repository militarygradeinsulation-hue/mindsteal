import { describe, expect, it } from "vitest";
import { mindprintResearchFootprint, professionalFootprintChannel } from "./research-footprint";
import type { Mindprint, SourceDocument } from "./types";

const source = (id: string, url: string, name: string, type: SourceDocument["type"] = "website"): SourceDocument => ({
  id, url, name, type, date: "2026-11-18", observationType: "observed",
  reliability: 0.8, text: "This is a public professional article about the verified person's work and relevant history. ".repeat(5),
});
const profile = (sources: SourceDocument[]): Mindprint => ({
  id: "test", subject: { name: "Morgan Example", company: "Example Co", role: "Founder", headline: "" },
  sources, evidence: [], goal: "Understand", depth: "Full Intelligence",
  createdAt: "2026-11-18", updatedAt: "2026-11-18",
  demo: false, favorite: false, pinned: false, tags: [], stakeholderRole: "Unassigned",
  snapshots: [], crmStatus: "not_synced",
});

describe("research footprint publishing-channel evidence", () => {
  it("does not classify generic research source labels as books or publications", () => {
    expect(professionalFootprintChannel("https://example.org/people/morgan", "Research source: Morgan Example"))
      .toBe("Other professional web");
    expect(professionalFootprintChannel("https://example.org/news/morgan", "Research on Morgan", "article"))
      .toBe("News & articles");
    expect(professionalFootprintChannel("https://podcasts.apple.com/us/podcast/episode-46", "Research: Morgan"))
      .toBe("Podcasts & interviews");
    expect(professionalFootprintChannel("https://publisher.example.org/books/morgan", "Morgan's book"))
      .toBe("Books & publications");
    expect(professionalFootprintChannel("https://example.org/morgan-career", "Interview with Morgan", "website"))
      .toBe("News & articles");
  });

  it("retains actual captured texts, plus graph-verified source citations that were not saved as full pages", () => {
    const mp = profile([
      source("one", "https://publisher.example.org/interviews/morgan", "Research notes: Morgan", "article"),
    ]);
    mp.researchGraph = {
      engine: "local", pages: 2,
      facts: [{
        sourceUrl: "https://podcast.example.net/episodes/morgan",
        sourceTitle: "Morgan Example interview episode", kind: "communication",
        quote: "Morgan described the strategy in this independent public interview.",
        basis: "source_quote",
      }, {
        sourceUrl: "https://publisher.example.org/interviews/morgan",
        sourceTitle: "Research notes: Morgan", kind: "business",
        quote: "Morgan discussed new professional initiatives and projects.",
        basis: "source_quote",
      }],
    };
    const result = mindprintResearchFootprint(mp);
    expect(result.savedTexts).toBe(1);
    expect(result.citedPages).toBe(1);
    expect(result.substantive).toBe(1);
    expect(result.independentDomains).toBe(1);
    expect(result.channels.find(x => x.name === "News & articles")?.savedTexts).toBe(1);
    expect(result.channels.find(x => x.name === "Podcasts & interviews")?.count).toBe(1);
    expect(result.channels.find(x => x.name === "Books & publications")?.count).toBe(0);
  });

  it("does not count old search previews as captured full-page texts", () => {
    const mp = profile([{
      ...source("preview", "https://publisher.example.org/morgan", "Search result corroboration: Morgan Example"),
      text: "Only a short search result, not the original publisher page.",
    }]);
    const result = mindprintResearchFootprint(mp);
    expect(result.savedTexts).toBe(0);
    expect(result.substantive).toBe(0);
    expect(result.independentDomains).toBe(0);
    expect(result.channels.every(channel => channel.savedTexts === 0)).toBe(true);
  });

  it("does not count cited links as independently retrieved publisher domains", () => {
    const mp = profile([]);
    mp.researchGraph = {
      engine: "local", pages: 1,
      facts: [{ sourceUrl: "https://publisher.example.org/morgan", sourceTitle: "Interview with Morgan",
        kind: "communication", quote: "Morgan explained a verifiable decision in an interview.",
        basis: "source_quote" }],
    };
    const result = mindprintResearchFootprint(mp);
    expect(result.citedPages).toBe(1);
    expect(result.savedTexts).toBe(0);
    expect(result.independentDomains).toBe(0);
  });
});
