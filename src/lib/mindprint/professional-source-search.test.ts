import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const provider = vi.hoisted(() => ({ search: vi.fn(), available: vi.fn(), free: vi.fn() }));
vi.mock("./free-search-lanes.server", () => ({ freeDiscovery: provider.free }));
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
  provider.free.mockResolvedValue([]);
  vi.stubEnv("MINDPRINT_FREE_LANES", "off");
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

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
    for (const call of provider.search.mock.calls) expect(call.slice(1)).toEqual([ring, 10, false]);
  });

  it("preserves all twenty-three research lanes and requires a usable name", () => {
    const queries = discoveryQueries("Jane Example", "Example Works");
    expect(queries).toHaveLength(23);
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

  it("uses the first four lanes for independent types of professional evidence", () => {
    const first = discoveryQueries("Jane Breadth", "Example Works").slice(0, 4);
    expect(first[0]).toContain("interview");
    expect(first[1]).toContain("article publication author");
    expect(first[2]).toContain("professional experience");
    expect(first[3]).toContain("education university");
  });

  it("caches successful keyless searches without hiding a restored paid provider", async () => {
    vi.stubEnv("MINDPRINT_FREE_LANES", "on");
    const free = { url: "https://example.org/keyless-jane", title: "Jane Keyless interview" };
    provider.free.mockResolvedValue([free]);
    provider.available.mockReturnValue(false);
    const first = await discoverProfessionalSources("Jane Keyless", "Example Works", state());
    expect(first).toMatchObject({ hits: [free], requests: 0, provider: "none" });
    const cached = await discoverProfessionalSources("Jane Keyless", "Example Works", state());
    expect(cached.hits).toEqual(first.hits);
    expect(provider.free).toHaveBeenCalledTimes(1);
    provider.available.mockReturnValue(true);
    provider.search.mockResolvedValue([{ url: "https://example.org/paid-jane", title: "Jane Keyless article" }]);
    const restored = await discoverProfessionalSources("Jane Keyless", "Example Works", state());
    expect(restored.requests).toBe(23);
    expect(restored.hits).toHaveLength(2);
    await discoverProfessionalSources("Jane Keyless", "Example Works", state());
    expect(provider.free).toHaveBeenCalledTimes(2);
    expect(provider.search).toHaveBeenCalledTimes(23);
  });

  it("uses title disambiguation within the quick scan budget when employer is missing", async () => {
    await discoverProfessionalSources("Jane Role", "", state(), "Operations Director", 4);
    expect(provider.search.mock.calls[0][0]).toBe('"Jane Role" "Operations Director"');
    expect(provider.search).toHaveBeenCalledTimes(4);
  });

  it("does not cache a paid-provider outage as a successful discovery result", async () => {
    vi.stubEnv("MINDPRINT_FREE_LANES", "on");
    provider.free.mockResolvedValue([{ url: "https://example.org/keyless-outage" }]);
    const first = await discoverProfessionalSources("Jane Outage", "Example Works", state(), "", 4);
    expect(first.hits).toHaveLength(1);
    provider.search.mockResolvedValue([{ url: "https://example.org/paid-restored" }]);
    const second = await discoverProfessionalSources("Jane Outage", "Example Works", state(), "", 4);
    expect(second.hits).toHaveLength(2);
    expect(second.requests).toBe(4);
  });

  it("reserves candidate slots for independent keyless sources in a large paid result set", async () => {
    vi.stubEnv("MINDPRINT_FREE_LANES", "on");
    const free = { url: "https://example.org/keyless-candidate", title: "Jane Mixed podcast" };
    provider.free.mockResolvedValue([free]);
    let round = 0;
    provider.search.mockImplementation(async () => {
      const lane = round++;
      return Array.from({ length: 10 }, (_, i) => ({ url: `https://example.org/mixed/${lane}/${i}` }));
    });
    const result = await discoverProfessionalSources("Jane Mixed", "Example Works", state());
    expect(result.hits).toHaveLength(131);
    expect(result.hits).toContainEqual(expect.objectContaining(free));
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
    expect(result).toMatchObject({ requests: 23, provider: "firecrawl" });
    expect(result.hits).toHaveLength(1);
    expect(peak).toBe(4);
    for (const call of provider.search.mock.calls) expect(call.slice(1)).toEqual([ring, 10, false]);
  });

  it("returns a bounded initial research pass without contaminating the full-depth cache", async () => {
    provider.search.mockResolvedValue([
      { url: "https://publisher.example.org/interviews/jane-boundary", title: "Jane Boundary interview" },
    ]);
    const first = await discoverProfessionalSources("Jane Boundary", "Example Works", state(), "", 4);
    expect(first.requests).toBe(4);
    expect(first.hits).toHaveLength(1);
    const deep = await discoverProfessionalSources("Jane Boundary", "Example Works", state());
    expect(deep.requests).toBe(23);
    const footFirst = await discoverLinkedInFootprint("jane-boundary", state(), 2);
    expect(footFirst.requests).toBe(2);
    const footDeep = await discoverLinkedInFootprint("jane-boundary", state());
    expect(footDeep.requests).toBe(6);
    expect(provider.search).toHaveBeenCalledTimes(35);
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
    expect(provider.search).toHaveBeenCalledTimes(23);
    vi.setSystemTime(Date.now() + 16 * 60 * 1000);
    expect((await discoverProfessionalSources("Jane Cache", "Example Works", state())).requests).toBe(23);
  });

  it("does not cache an empty result or let a single failed lane abort successful lanes", async () => {
    expect((await discoverProfessionalSources("Jane Retry", "Example Works", state())).hits).toEqual([]);
    provider.search.mockRejectedValueOnce(new Error("temporary upstream failure"));
    provider.search.mockResolvedValue([{ url: "https://example.org/jane-retry", title: "Jane Retry" }]);
    const retry = await discoverProfessionalSources("Jane Retry", "Example Works", state());
    expect(retry.requests).toBe(23);
    expect(retry.hits).toHaveLength(1);
    expect(provider.search).toHaveBeenCalledTimes(46);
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
    expect(result.requests).toBe(23);
  });
});
