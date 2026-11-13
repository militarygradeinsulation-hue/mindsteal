import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const provider = vi.hoisted(() => ({ search: vi.fn(), available: vi.fn() }));
vi.mock("./public-research-provider.server", () => ({
  searchPublicResearch: provider.search, publicResearchSearchAvailable: provider.available,
}));
import { discoveryQueries, discoverLinkedInFootprint, discoverProfessionalSources, linkedInFootprintQueries } from "./professional-source-search.server";
import type { PublicResearchProviderState } from "./public-research-provider.server";

const state = (): PublicResearchProviderState => ({ diagnostics: [] });
beforeEach(() => {
  vi.resetAllMocks();
  provider.available.mockReturnValue(true);
  provider.search.mockResolvedValue([]);
});
afterEach(() => { vi.useRealTimers(); });

describe("Firecrawl and Lovable professional discovery", () => {
  it("searches the exact LinkedIn URL, profile handle, posts, backlinks and handle footprint", () => {
    const queries = linkedInFootprintQueries("claytontcwhite");
    expect(queries).toHaveLength(6);
    expect(queries).toContain('"https://www.linkedin.com/in/claytontcwhite"');
    expect(queries).toContain('site:linkedin.com/in/ "claytontcwhite"');
    expect(queries).toContain('site:linkedin.com/posts/ "claytontcwhite"');
    expect(queries.some(query => query.includes('"linkedin.com/in/claytontcwhite" -site:linkedin.com'))).toBe(true);
    expect(queries.some(query => query.includes('"claytontcwhite" LinkedIn'))).toBe(true);
  });

  it("uses the same Lovable/Firecrawl state for LinkedIn footprint discovery", async () => {
    provider.search.mockResolvedValue([
      { url: "https://www.linkedin.com/in/claytontcwhite", title: "Clayton T.C. White - Mfr.io | LinkedIn" },
      { url: "https://www.linkedin.com/posts/claytontcwhite_example-activity-123", title: "Clayton T.C. White posted" },
    ]);
    const ring = state();
    const result = await discoverLinkedInFootprint("claytontcwhite", ring);
    expect(result).toMatchObject({ requests: 6, provider: "firecrawl" });
    expect(result.hits.some(hit => hit.url.includes("/in/claytontcwhite"))).toBe(true);
    expect(result.hits.some(hit => hit.url.includes("/posts/claytontcwhite_"))).toBe(true);
    for (const call of provider.search.mock.calls) expect(call.slice(1)).toEqual([ring, 10, true]);
  });

  it("spreads early searches across career, education, and authored work", () => {
    const queries = discoveryQueries("Jane Coverage", "Example Works");
    expect(queries.slice(0, 10).some(query => query.includes("professional experience"))).toBe(true);
    expect(queries.slice(0, 10).some(query => query.includes("education university"))).toBe(true);
    expect(queries.slice(0, 10).some(query => query.includes("article publication author"))).toBe(true);
    expect(queries.slice(0, 10).some(query => query.includes("published articles"))).toBe(true);
    expect(queries.slice(0, 10).some(query => query.includes("site:linkedin.com/posts"))).toBe(true);
  });

  it("conserves fallback searches when primary search fails during the LinkedIn footprint", async () => {
    let outage = false;
    provider.search.mockImplementation(async () => {
      outage = true;
      return [];
    });
    const ring = state();
    // The mock state records the provider failure, as the real shared provider does.
    provider.search.mockImplementation(async (_query: string, scan: PublicResearchProviderState) => {
      if (!outage) {
        outage = true;
        scan.diagnostics.push({ provider: "perplexity", route: "lovable_managed", operation: "search", outcome: "failure", reason: "rate_limited" });
      }
      return [];
    });
    const result = await discoverLinkedInFootprint("jane-fallback-coverage", ring);
    expect(result.requests).toBe(3);
    expect(provider.search).toHaveBeenCalledTimes(3);
    expect(provider.search.mock.calls.every(call => call[1] === ring)).toBe(true);
  });

  it("preserves all twenty-two research lanes and requires a usable name", () => {
    const queries = discoveryQueries("Jane Example", "Example Works");
    expect(queries).toHaveLength(22);
    expect(queries.every(query => query.includes('"Jane Example"'))).toBe(true);
    expect(queries.some(query => query.includes("education university"))).toBe(true);
    expect(queries.some(query => query.includes("professional experience"))).toBe(true);
    expect(queries.some(query => query.includes("interview podcast"))).toBe(true);
    expect(queries.some(query => query.includes("books publications"))).toBe(true);
    expect(queries.some(query => query.includes("site:linkedin.com/posts"))).toBe(true);
    expect(queries.some(query => query.includes("site:youtube.com") && query.includes("site:instagram.com"))).toBe(true);
    expect(queries.some(query => query.includes("site:tiktok.com") && query.includes("site:github.com"))).toBe(true);
    expect(queries.some(query => query.includes("site:medium.com") && query.includes("site:substack.com"))).toBe(true);
    expect(queries.some(query => query.includes("site:podcasts.apple.com") && query.includes("site:open.spotify.com") && query.includes("site:podchaser.com"))).toBe(true);
    expect(queries.some(query => query.includes("conference event speaker keynote webinar panel"))).toBe(true);
    expect(queries.some(query => query.includes("training course workshop store product book"))).toBe(true);
    expect(queries.some(query => query.includes("news press release announcement media"))).toBe(true);
    expect(queries.some(query => query.includes("newsletter blog essay personal website"))).toBe(true);
    expect(discoveryQueries("Profile holder", "Example Works")).toEqual([]);
  });

  it("uses the shared scan state for every query with at most four concurrent requests", async () => {
    let active = 0, peak = 0;
    provider.search.mockImplementation(async () => {
      active++; peak = Math.max(peak, active);
      await Promise.resolve();
      active--;
      return [{ url: "https://example.org/jane-concurrency", title: "Jane Concurrency" }];
    });
    const ring = state();
    const result = await discoverProfessionalSources("Jane Concurrency", "Example Works", ring);
    expect(result).toMatchObject({ requests: 22, provider: "firecrawl" });
    expect(result.hits).toHaveLength(1);
    expect(peak).toBe(4);
    for (const call of provider.search.mock.calls) expect(call.slice(1)).toEqual([ring, 10, true]);
  });

  it("keeps the richest bounded body and provider provenance while discarding unsafe URLs", async () => {
    const markdown = "Retrieved professional history. ".repeat(720) + "\n## Education\nExample University";
    provider.search.mockResolvedValueOnce([
      { url: "https://example.org/jane-preservation", title: "Jane Preservation", markdown: "Short preview" },
      { url: "http://127.0.0.1/private", title: "Private" },
      { url: "https://user:password@example.org/private", title: "Credentials" },
      { url: "http://example.org/insecure", title: "Insecure" },
    ]).mockResolvedValueOnce([
      { url: "https://example.org/jane-preservation", title: "Jane Preservation — Provider record: enrichment", markdown,
        upstreamProvider: "enrichment" },
    ]);
    const result = await discoverProfessionalSources("Jane Preservation", "Example Works", state());
    expect(result.hits).toHaveLength(1);
    expect(result.hits[0]).toMatchObject({ markdown, upstreamProvider: "enrichment" });
    expect(result.hits[0].markdown).toContain("Example University");
  });

  it("caches successful discovery briefly without sharing mutable result objects", async () => {
    vi.useFakeTimers();
    provider.search.mockResolvedValue([{ url: "https://example.org/jane-cache", title: "Jane Cache" }]);
    const first = await discoverProfessionalSources("Jane Cache", "Example Works", state());
    first.hits[0].title = "Changed by caller";
    const cached = await discoverProfessionalSources("Jane Cache", "Example Works", state());
    expect(cached.requests).toBe(0);
    expect(cached.hits[0].title).toBe("Jane Cache");
    expect(provider.search).toHaveBeenCalledTimes(22);
    vi.setSystemTime(Date.now() + 16 * 60 * 1000);
    expect((await discoverProfessionalSources("Jane Cache", "Example Works", state())).requests).toBe(22);
  });

  it("does not cache an empty result or let a single failed lane abort successful lanes", async () => {
    expect((await discoverProfessionalSources("Jane Retry", "Example Works", state())).hits).toEqual([]);
    provider.search.mockRejectedValueOnce(new Error("temporary upstream failure"));
    provider.search.mockResolvedValue([{ url: "https://example.org/jane-retry", title: "Jane Retry" }]);
    const retry = await discoverProfessionalSources("Jane Retry", "Example Works", state());
    expect(retry.requests).toBe(22);
    expect(retry.hits).toHaveLength(1);
    expect(provider.search).toHaveBeenCalledTimes(44);
  });

  it("stops scheduling additional lanes after the allowed credentials become unavailable", async () => {
    provider.search.mockImplementation(async () => {
      await Promise.resolve();
      provider.available.mockReturnValue(false);
      return [];
    });
    const result = await discoverProfessionalSources("Jane Allowance", "Example Works", state());
    expect(result.requests).toBe(4);
    expect(provider.search).toHaveBeenCalledTimes(4);
    expect(result.hits).toEqual([]);
  });

  it("makes no search calls without an allowed credential or usable identity", async () => {
    provider.available.mockReturnValue(false);
    expect(await discoverProfessionalSources("Jane Missing", "Example Works", state()))
      .toEqual({ hits: [], requests: 0, provider: "none" });
    provider.available.mockReturnValue(true);
    expect(await discoverProfessionalSources("Unknown", "Example Works", state()))
      .toEqual({ hits: [], requests: 0, provider: "none" });
    expect(provider.search).not.toHaveBeenCalled();
  });

  it("bounds broad discovery at 130 distinct candidate URLs", async () => {
    let round = 0;
    provider.search.mockImplementation(async () => {
      const lane = round++;
      return Array.from({ length: 10 }, (_, index) => ({ url: `https://example.org/jane-breadth/${lane}/${index}` }));
    });
    const result = await discoverProfessionalSources("Jane Breadth", "Example Works", state());
    expect(result.hits).toHaveLength(130);
    expect(result.requests).toBe(22);
  });
});
