import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// Firecrawl-transport cases switch the free reader off (the removed
// PUBLIC_READER_FIRST flag used to do this); reader-first cases switch it on.
const readerMode = vi.hoisted(() => ({ off: true }));
const directMode = vi.hoisted(() => ({ page: null as null | { title: string; text: string } }));
vi.mock("./aetheris-internal-reader.server", () => ({ readWithAetherisInternal: vi.fn(async () => directMode.page) }));
vi.mock("./public-reader.server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./public-reader.server")>();
  return { ...actual, publicReaderEligible: (url: string) => !readerMode.off && actual.publicReaderEligible(url) };
});

import { exactProfileName } from "./linkedin-profile-evidence";
import {
  createPublicResearchProviderState, publicResearchProviderSummary, publicResearchSearchConfigured, publicResearchSearchAvailable,
  MAX_FIRECRAWL_SEARCH_REQUESTS_PER_SCAN,
  retrievePublicResearchPage, retrievePublicResearchText, retrievePublicResearchPhoto, searchPublicResearch,
  searchExactLinkedInIdentityFallback,
} from "./public-research-provider.server";

const profileUrl = "https://www.linkedin.com/in/jane-example";
const publicUrl = "https://example.org/team/jane-example";
const markdown = "# Jane Example\nJane Example leads operations and studied at Example University.\n" +
  "Documented professional career history and public published work. ".repeat(450);
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {
  status, headers: { "Content-Type": "application/json" },
});
const page = () => json({ success: true, data: { markdown, metadata: { title: "Jane Example | LinkedIn", statusCode: 200 } } });
const authorization = (init?: RequestInit) => new Headers(init?.headers).get("Authorization");

beforeEach(() => {
  vi.clearAllMocks();
  for (const name of ["FIRECRAWL_API_KEY", "FIRECRAWL_API_KEY_1", "FIRECRAWL_API_KEY_2", "firecrawl3", "SCRAPEDO_API_KEY", "LOVABLE_API_KEY", "PERPLEXITY_API_KEY", "AC_CRAWL_BASE_URL", "AC_API_KEY"]) vi.stubEnv(name, "");
  // Historical Firecrawl transport cases test only Firecrawl behavior.
  // Dedicated free-reader-first tests below verify production's default.
  readerMode.off = true;
  directMode.page = null;
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("Unexpected provider request"); }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("shared public research provider", () => {
  it("uses the first-party Aetheris reader in production with no crawler server or paid key", async () => {
    vi.stubEnv("NODE_ENV", "production");
    directMode.page = { title: "Jane Example interview", text: markdown };
    const state = createPublicResearchProviderState();
    const result = await retrievePublicResearchPage(publicUrl, state);
    expect(result?.markdown).toContain("Example University");
    expect(publicResearchProviderSummary(state).diagnostics).toMatchObject([
      { provider: "aetheris_internal", outcome: "success", operation: "scrape" },
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("falls through from the built-in reader to Firecrawl when a direct page is blocked", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("FIRECRAWL_API_KEY", "paid-test-key");
    const endpoints: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string) => {
      endpoints.push(endpoint); return page();
    }));
    const result = await retrievePublicResearchPage(publicUrl, createPublicResearchProviderState());
    expect(result?.markdown).toContain("Example University");
    expect(endpoints).toEqual(["https://api.firecrawl.dev/v2/scrape"]);
  });

  it("uses the free page reader before any Firecrawl credit for accessible public articles", async () => {
    readerMode.off = false;
    vi.stubEnv("FIRECRAWL_API_KEY", "paid-test-key");
    const mock = vi.fn(async (endpoint: string) => {
      expect(endpoint).toBe("https://r.jina.ai/" + publicUrl);
      return new Response(markdown, { status: 200, headers: { "Content-Type": "text/plain" } });
    });
    vi.stubGlobal("fetch", mock);
    const state = createPublicResearchProviderState();
    const result = await retrievePublicResearchPage(publicUrl, state);
    expect(result?.markdown).toBe(markdown.slice(0, 24000));
    expect(mock).toHaveBeenCalledOnce();
    expect(publicResearchProviderSummary(state)).toMatchObject({
      attempted: 1, succeeded: 1, diagnostics: [{ provider: "public_reader", operation: "scrape", outcome: "success" }],
    });
  });

  it("uses Aetheris Crawl after the free reader fails, without spending Firecrawl credits", async () => {
    readerMode.off = false;
    vi.stubEnv("AC_CRAWL_BASE_URL", "https://crawl.aetheris.example");
    vi.stubEnv("AC_API_KEY", "self-hosted-secret");
    vi.stubEnv("FIRECRAWL_API_KEY", "paid-test-key");
    const requested: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string, init?: RequestInit) => {
      requested.push(endpoint);
      if (endpoint.startsWith("https://r.jina.ai/"))
        return new Response("Read error", { status: 503 });
      expect(endpoint).toBe("https://crawl.aetheris.example/v1/scrape");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer self-hosted-secret");
      return json({ success: true, data: { markdown, metadata: { title: "Jane Example bio", statusCode: 200 } } });
    }));
    const state = createPublicResearchProviderState();
    const result = await retrievePublicResearchPage(publicUrl, state);
    expect(result?.markdown).toContain("Example University");
    expect(requested).toEqual(["https://r.jina.ai/" + publicUrl, "https://crawl.aetheris.example/v1/scrape"]);
    expect(publicResearchProviderSummary(state).diagnostics.map(d => d.provider))
      .toEqual(["public_reader", "aetheris_crawl"]);
    expect(JSON.stringify(publicResearchProviderSummary(state))).not.toContain("self-hosted-secret");
  });

  it("falls back from failed Aetheris Crawl to Firecrawl without suppressing the page", async () => {
    readerMode.off = false;
    vi.stubEnv("AC_CRAWL_BASE_URL", "https://crawl.aetheris.example");
    vi.stubEnv("FIRECRAWL_API_KEY", "paid-test-key");
    const endpoints: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string) => {
      endpoints.push(endpoint);
      if (endpoint.startsWith("https://r.jina.ai/")) return new Response("Not found", { status: 404 });
      if (endpoint.includes("crawl.aetheris.example")) return new Response("Unavailable", { status: 502 });
      return page();
    }));
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchText(publicUrl, state)).toContain("Example University");
    expect(endpoints).toEqual([
      "https://r.jina.ai/" + publicUrl, "https://crawl.aetheris.example/v1/scrape",
      "https://api.firecrawl.dev/v2/scrape",
    ]);
    expect(publicResearchProviderSummary(state).diagnostics.map(d => d.provider))
      .toEqual(["public_reader", "aetheris_crawl", "firecrawl"]);
  });

  it("never sends a LinkedIn URL to Aetheris Crawl even when enabled", async () => {
    readerMode.off = false;
    vi.stubEnv("AC_CRAWL_BASE_URL", "https://crawl.aetheris.example");
    vi.stubEnv("FIRECRAWL_API_KEY", "paid-test-key");
    const endpoints: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string) => { endpoints.push(endpoint); return page(); }));
    await retrievePublicResearchPage(profileUrl, createPublicResearchProviderState());
    expect(endpoints).toEqual(["https://api.firecrawl.dev/v2/scrape"]);
  });

  it("uses Firecrawl only when the free public reader fails", async () => {
    readerMode.off = false;
    vi.stubEnv("FIRECRAWL_API_KEY", "paid-test-key");
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string) => {
      urls.push(endpoint);
      return endpoint.startsWith("https://r.jina.ai/")
        ? new Response("403 Forbidden", { status: 403 })
        : page();
    }));
    const state = createPublicResearchProviderState();
    const result = await retrievePublicResearchPage(publicUrl, state);
    expect(result?.markdown).toContain("Example University");
    expect(urls).toEqual(["https://r.jina.ai/" + publicUrl, "https://api.firecrawl.dev/v2/scrape"]);
    expect(publicResearchProviderSummary(state).diagnostics.map(d => d.provider)).toEqual(["public_reader", "firecrawl"]);
  });

  it("can read a known public URL without any paid provider credentials, but cannot discover new URLs by itself", async () => {
    readerMode.off = false;
    const mock = vi.fn(async (endpoint: string) => {
      expect(endpoint).toBe("https://r.jina.ai/" + publicUrl);
      return new Response(markdown, { status: 200 });
    });
    vi.stubGlobal("fetch", mock);
    const state = createPublicResearchProviderState();
    expect(publicResearchSearchConfigured(state)).toBe(false);
    expect(await retrievePublicResearchText(publicUrl, state)).toContain("Example University");
    expect(await searchPublicResearch("Jane Example", state, 5, false)).toEqual([]);
    expect(mock).toHaveBeenCalledOnce();
  });

  it("never sends LinkedIn profile URLs to the free reader", async () => {
    readerMode.off = false;
    vi.stubEnv("FIRECRAWL_API_KEY", "paid-test-key");
    const requested: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string) => {
      requested.push(endpoint);
      expect(endpoint).toBe("https://api.firecrawl.dev/v2/scrape");
      return page();
    }));
    expect(await retrievePublicResearchPage(profileUrl, createPublicResearchProviderState())).not.toBeNull();
    expect(requested).toEqual(["https://api.firecrawl.dev/v2/scrape"]);
  });

  it("searches the exact LinkedIn profile once without enrichment, excluding other identities", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-identity-key");
    vi.stubEnv("LOVABLE_API_KEY", "test-lovable-key");
    vi.stubEnv("PERPLEXITY_API_KEY", "test-perplexity-key");
    const mock = vi.fn(async (endpoint: string, init?: RequestInit) => {
      expect(endpoint).toBe("https://api.firecrawl.dev/v2/search");
      const payload = JSON.parse(String(init?.body));
      expect(payload.query).toBe('site:linkedin.com/in/nidalhamida "nidalhamida"');
      expect(payload.limit).toBe(5);
      expect(payload.scrapeOptions).toBeUndefined();
      return json({ success: true, data: { web: [
        { url: "https://www.linkedin.com/in/someoneelse", title: "Different Person | LinkedIn" },
        { url: "https://www.linkedin.com/in/nidalhamida", title: "Nidal Hamida, AIA - Hamida Architects | LinkedIn" },
      ] } });
    });
    vi.stubGlobal("fetch", mock);
    const state = createPublicResearchProviderState();
    const result = await searchExactLinkedInIdentityFallback("nidalhamida", state);
    expect(result.requests).toBe(1);
    expect(result.hits).toHaveLength(1);
    expect(result.hits[0].url).toBe("https://www.linkedin.com/in/nidalhamida");
    expect(mock).toHaveBeenCalledOnce();
    expect(publicResearchProviderSummary(state)).toMatchObject({ succeeded: 1, diagnostics: [{ provider: "firecrawl", operation: "search", outcome: "success" }] });
  });

  it("recovers Andy Vanderpool by a readable-name search without accepting another LinkedIn profile", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "test-identity-key");
    const exact = "https://www.linkedin.com/in/andy-vanderpool-5641342bb";
    const queries: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string, init?: RequestInit) => {
      expect(endpoint).toBe("https://api.firecrawl.dev/v2/search");
      const body = JSON.parse(String(init?.body));
      queries.push(body.query);
      expect(body.scrapeOptions).toBeUndefined();
      return json({ success: true, data: { web: queries.length === 1
        ? [{ url: "https://www.linkedin.com/in/andy-vanderpool-other", title: "Andy Vanderpool | Different person" }]
        : [
          { url: exact, title: "Andy Vanderpool - Wells Fargo | LinkedIn",
            description: "Senior Mortgage Underwriter at Wells Fargo in Minnesota with extensive underwriting experience." },
          { url: "https://www.linkedin.com/in/andy-vanderpool-other", title: "Andy Vanderpool - Other Company" },
        ] } });
    }));
    const result = await searchExactLinkedInIdentityFallback("andy-vanderpool-5641342bb", createPublicResearchProviderState());
    expect(queries).toEqual([
      'site:linkedin.com/in/andy-vanderpool-5641342bb "andy-vanderpool-5641342bb"',
      'site:linkedin.com/in/ "andy vanderpool"',
    ]);
    expect(result.requests).toBe(2);
    expect(result.hits).toHaveLength(1);
    expect(result.hits[0].url).toBe(exact);
  });

  it("sends every configured search/scrape attempt only to Firecrawl, including the Lovable-managed route", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_2", "preferred-test-secret");
    vi.stubEnv("FIRECRAWL_API_KEY", "personal-test-secret");
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    const requested: string[] = [];
    const keys: Array<string | null> = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string, init?: RequestInit) => {
      requested.push(endpoint); keys.push(authorization(init));
      expect(new URL(endpoint).origin).toBe("https://api.firecrawl.dev");
      return json({ code: "INSUFFICIENT_CREDITS" }, 402);
    }));
    await retrievePublicResearchPage(profileUrl, createPublicResearchProviderState());
    await searchPublicResearch("Jane Example", createPublicResearchProviderState(), 5, true);
    expect(requested).toEqual([
      ...Array(3).fill("https://api.firecrawl.dev/v2/scrape"),
      ...Array(3).fill("https://api.firecrawl.dev/v2/search"),
    ]);
    expect(keys).toEqual(Array(2).fill(["Bearer preferred-test-secret", "Bearer personal-test-secret", "Bearer managed-test-secret"]).flat());
  });

  it("does not scrape search result pages when discovering professional sources", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    const fetchMock = vi.fn(async (endpoint: string, init?: RequestInit) => {
      expect(endpoint).toBe("https://api.firecrawl.dev/v2/search");
      const body = JSON.parse(String(init?.body));
      expect(body.timeout).toBe(45000);
      expect(body.scrapeOptions).toBeUndefined();
      return json({ success: true, data: { web: [{ url: publicUrl, title: "Jane Example biography",
        description: "Public biography of Jane Example, a professional leader." }] } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const results = await searchPublicResearch("Jane Example", createPublicResearchProviderState(), 5, true);
    expect(results).toHaveLength(1);
    expect(results[0].description).toContain("Public biography");
    expect(results[0].markdown).toBe("");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("uses Perplexity even for full-depth discovery and never bundles paid page scraping", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "personal-test-secret");
    vi.stubEnv("PERPLEXITY_API_KEY", "perplexity-test");
    vi.stubEnv("LOVABLE_API_KEY", "gateway-test");
    const fetchMock = vi.fn(async (endpoint: string, init?: RequestInit) => {
      expect(endpoint).toContain("perplexity");
      expect(JSON.parse(String(init?.body)).scrapeOptions).toBeUndefined();
      return json({ results: [{ url: publicUrl, title: "Jane Example biography", snippet: "Public biography" }] });
    });
    vi.stubGlobal("fetch", fetchMock);
    const results = await searchPublicResearch("Jane Example", createPublicResearchProviderState({ fullText: true }), 5, true);
    expect(results[0]?.url).toBe(publicUrl);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("shares one quick-pass scrape allowance across parallel requests and deduplicates identical URLs", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "personal-test-secret");
    const fetchMock = vi.fn(async () => page());
    vi.stubGlobal("fetch", fetchMock);
    const state = createPublicResearchProviderState({ quick: true });
    const results = await Promise.all([
      retrievePublicResearchPage(profileUrl, state),
      retrievePublicResearchPage(profileUrl, state),
      retrievePublicResearchPage("https://www.linkedin.com/in/another-example", state),
    ]);
    expect(results[0]).not.toBeNull();
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toBeNull();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("caps parallel Firecrawl searches even without Perplexity configured", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "personal-test-secret");
    const fetchMock = vi.fn(async (endpoint: string, init?: RequestInit) => {
      expect(endpoint).toBe("https://api.firecrawl.dev/v2/search");
      expect(JSON.parse(String(init?.body)).scrapeOptions).toBeUndefined();
      return json({ success: true, data: { web: [{ url: publicUrl, title: "Jane Example" }] } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const state = createPublicResearchProviderState();
    const queries = Array.from({ length: MAX_FIRECRAWL_SEARCH_REQUESTS_PER_SCAN + 10 },
      (_, index) => searchPublicResearch("Jane Example " + index, state, 5, true));
    const results = await Promise.all(queries);
    expect(fetchMock).toHaveBeenCalledTimes(MAX_FIRECRAWL_SEARCH_REQUESTS_PER_SCAN - 1);
    expect(results.filter(hits => hits.length > 0)).toHaveLength(MAX_FIRECRAWL_SEARCH_REQUESTS_PER_SCAN - 1);
    expect(publicResearchSearchAvailable(state)).toBe(false);
  });

  it("uses the Lovable-managed direct connection when no personal key exists", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    const fetchMock = vi.fn(async (endpoint: string, init?: RequestInit) => {
      expect(endpoint).toBe("https://api.firecrawl.dev/v2/scrape");
      expect(authorization(init)).toBe("Bearer managed-test-secret");
      expect(JSON.parse(String(init?.body)).url).toBe(profileUrl);
      expect(init?.signal).toBeDefined();
      return page();
    });
    vi.stubGlobal("fetch", fetchMock);
    const state = createPublicResearchProviderState();
    expect(publicResearchSearchConfigured(state)).toBe(true);
    const result = await retrievePublicResearchPage(profileUrl, state);
    expect(result?.markdown).toBe(markdown.slice(0, 24000));
    expect(publicResearchProviderSummary(state)).toMatchObject({ attempted: 1, succeeded: 1, routesUsed: ["lovable_managed"], failures: {} });
    expect(JSON.stringify(state)).not.toContain("managed-test-secret");
  });

  it.each([402, 429, 401])("falls back after personal status%s and skips that unavailable key for the rest of this scan", async status => {
    vi.stubEnv("FIRECRAWL_API_KEY", "personal-test-secret");
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    const calls: Array<string | null> = [];
    vi.stubGlobal("fetch", vi.fn(async (_endpoint: string, init?: RequestInit) => {
      const header = authorization(init); calls.push(header);
      return header === "Bearer personal-test-secret" ? json({ error: "Provider unavailable" }, status) : page();
    }));
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchText(profileUrl, state)).toContain("Example University");
    expect(await retrievePublicResearchText(publicUrl, state)).toContain("Example University");
    expect(calls).toEqual(["Bearer personal-test-secret", "Bearer managed-test-secret", "Bearer managed-test-secret"]);
    expect(publicResearchProviderSummary(state).routesUsed).toEqual(["personal", "lovable_managed"]);
  });

  it("keeps the preferred personal key first and avoids managed calls after a personal success", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_2", "preferred-test-secret");
    vi.stubEnv("FIRECRAWL_API_KEY", "personal-test-secret");
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    const fetchMock = vi.fn(async (_endpoint: string, init?: RequestInit) => {
      expect(authorization(init)).toBe("Bearer preferred-test-secret");
      return page();
    });
    vi.stubGlobal("fetch", fetchMock);
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchPage(profileUrl, state)).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(publicResearchProviderSummary(state).routesUsed).toEqual(["personal"]);
  });

  it("makes no retrieval request when neither Firecrawl credential route is configured", async () => {
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchText(profileUrl, state)).toBeNull();
    expect(await searchPublicResearch("Jane Example", state, 5, true)).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
    expect(publicResearchProviderSummary(state).attempted).toBe(0);
  });

  it("bounds a managed quota failure across later scrape and search attempts", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "No credits: managed-test-secret", code: "INSUFFICIENT_CREDITS" }, 402)));
    const state = createPublicResearchProviderState();
    expect(publicResearchSearchAvailable(state)).toBe(true);
    expect(await retrievePublicResearchPage(profileUrl, state)).toBeNull();
    expect(await retrievePublicResearchPage(publicUrl, state)).toBeNull();
    expect(await searchPublicResearch("Jane Example", state, 5, true)).toEqual([]);
    expect(fetch).toHaveBeenCalledOnce();
    expect(publicResearchSearchConfigured(state)).toBe(true);
    expect(publicResearchSearchAvailable(state)).toBe(false);
    const summary = publicResearchProviderSummary(state);
    expect(summary).toMatchObject({ attempted: 1, succeeded: 0, failures: { quota_exhausted: 1 } });
    expect(JSON.stringify(summary)).not.toContain("managed-test-secret");
  });

  it("returns exact-profile photo metadata from the same successful Firecrawl page scrape", async () => {
    const photoUrl = "https://media.licdn.com/dms/image/example/profile-displayphoto-shrink_800_800/0/123";
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    vi.stubGlobal("fetch", vi.fn(async () => json({ data: { markdown, metadata: { ogUrl: profileUrl, ogImage: photoUrl } } })));
    const result = await retrievePublicResearchPage(profileUrl, createPublicResearchProviderState());
    expect(result?.photoUrl).toBe(photoUrl);
    expect(result?.markdown).toBe(markdown.slice(0, 24000));
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("uses Firecrawl for explicit photo lookup even when the result has metadata without readable page text", async () => {
    const photoUrl = "https://media.licdn.com/dms/image/example/profile-displayphoto-shrink_800_800/0/123";
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    const fetchMock = vi.fn(async (endpoint: string, init?: RequestInit) => {
      expect(endpoint).toBe("https://api.firecrawl.dev/v2/scrape");
      expect(JSON.parse(String(init?.body)).url).toBe(profileUrl);
      return json({ data: { metadata: { "og:url": profileUrl, "og:image": photoUrl } } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchPhoto(profileUrl, state)).toBe(photoUrl);
    expect(await retrievePublicResearchPage(profileUrl, state)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    { "og:url": "https://www.linkedin.com/in/different-person", "og:image": "https://media.licdn.com/dms/image/example/profile-displayphoto/0/123" },
    { "og:url": profileUrl, "og:image": "https://127.0.0.1/private" },
    { "og:url": profileUrl, "og:image": "https://user:password@media.licdn.com/dms/image/example/profile-displayphoto/0/123" },
    { "og:url": profileUrl, "og:image": "https://media.licdn.com/dms/image/example/company-logo/0/123" },
    { "og:url": profileUrl, "og:image": "https://media.licdn.com/dms/image/example/profile-displayphoto/0/123", title: "LinkedIn Login, Sign in | LinkedIn" },
  ])("rejects mismatched, unsafe, logo or authwall photo metadata %#", async metadata => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    vi.stubGlobal("fetch", vi.fn(async () => json({ data: { metadata } })));
    expect(await retrievePublicResearchPhoto(profileUrl, createPublicResearchProviderState())).toBeNull();
  });

  it("does not disable a Firecrawl key when LinkedIn itself is unsupported", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string, init?: RequestInit) => {
      if (endpoint.endsWith("/search")) return json({ data: { web: [{ url: publicUrl, title: "Jane Example biography" }] } });
      const body = JSON.parse(String(init?.body));
      if (body.url === profileUrl) return json({ error: "We do not support this site for scraping" }, 403);
      return page();
    }));
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchPage(profileUrl, state)).toBeNull();
    expect(publicResearchSearchAvailable(state)).toBe(true);
    expect(await searchPublicResearch("Jane Example", state, 5, false)).toHaveLength(1);
    expect(await retrievePublicResearchPage(publicUrl, state)).not.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(publicResearchProviderSummary(state)).toMatchObject({ succeeded: 2, failures: { blocked: 1 } });
  });

  it("treats Firecrawl's third-party terms 403 on a LinkedIn profile as a profile block, not a broken key", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "personal-test-secret");
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    vi.stubGlobal("fetch", vi.fn(async (_endpoint: string, init?: RequestInit) => {
      if (JSON.parse(String(init?.body)).url === profileUrl) return json({ success: false, code: "THIRD_PARTY_DATA_TERMS_REQUIRED",
        error: "An organization admin must accept the datalegion provider's terms before this request can run." }, 403);
      return page();
    }));
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchPage(profileUrl, state)).toBeNull();
    expect(await retrievePublicResearchPage(publicUrl, state)).not.toBeNull();
    // One profile attempt (no retry on the second key), then the article read on the first key.
    expect(vi.mocked(fetch).mock.calls.map(([, init]) => authorization(init))).toEqual(["Bearer personal-test-secret", "Bearer personal-test-secret"]);
    expect(publicResearchProviderSummary(state).failures).toEqual({ profile_enrichment_disabled: 1 });
  });

  it("keeps the key usable when an ordinary website refuses a page read with a bare 403", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    const blockedUrl = "https://blocked.example.com/bio";
    vi.stubGlobal("fetch", vi.fn(async (_endpoint: string, init?: RequestInit) =>
      JSON.parse(String(init?.body)).url === blockedUrl ? json({ success: false, error: "Forbidden" }, 403) : page()));
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchPage(blockedUrl, state)).toBeNull();
    expect(await retrievePublicResearchPage(publicUrl, state)).not.toBeNull();
    expect(publicResearchProviderSummary(state).failures).toEqual({ blocked: 1 });
  });

  it.each(["structured", "plain text"])("does not disable a managed key after an enrichment-only403 (%s)", async format => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    const message = "Enrichment is not enabled for person profiles on this team";
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string, init?: RequestInit) => {
      if (endpoint.endsWith("/search")) return json({ data: { web: [{ url: publicUrl, title: "Jane Example biography" }] } });
      if (JSON.parse(String(init?.body)).url === profileUrl) return format === "structured"
        ? json({ success: false, error: { code: "ENRICHMENT_NOT_ENABLED", message } }, 403)
        : new Response(message, { status: 403 });
      return page();
    }));
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchPage(profileUrl, state)).toBeNull();
    expect(await searchPublicResearch("Jane Example", state, 5, false)).toHaveLength(1);
    expect(await retrievePublicResearchPage(publicUrl, state)).not.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(publicResearchProviderSummary(state)).toMatchObject({ succeeded: 2, failures: { profile_enrichment_disabled: 1 } });
  });

  it.each([301, 403, 404, 429, 500, 999])("rejects metadata target status%s without disabling unrelated requests", async statusCode => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string) => endpoint.endsWith("/scrape")
      ? json({ success: true, data: { markdown, metadata: { statusCode, provider: { id: "profile-enrichment", creditsCost: 1, steps: [] } } } })
      : json({ data: { web: [] } })));
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchPage(profileUrl, state)).toBeNull();
    expect(await searchPublicResearch("Jane Example", state, 5, true)).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(2);
    const summary = publicResearchProviderSummary(state);
    expect(summary.diagnostics[0]).toMatchObject({ outcome: "failure", status: statusCode, upstreamProvider: "profile-enrichment" });
    expect(summary.succeeded).toBe(1);
  });

  it("accepts readable cached304 content and retains only a safe nested provider id", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    vi.stubGlobal("fetch", vi.fn(async () => json({ data: { markdown, metadata: {
      title: "Jane Example - Director | LinkedIn", statusCode: 304,
      provider: { id: "profile-enrichment", creditsCost: 3, steps: [{ token: "private-provider-record" }] },
    } } })));
    const state = createPublicResearchProviderState();
    const result = await retrievePublicResearchPage(profileUrl, state);
    expect(result?.upstreamProvider).toBe("profile-enrichment");
    expect(result?.title).toBe("Jane Example - Director | LinkedIn — Provider record: profile-enrichment");
    expect(exactProfileName(result?.title, result?.markdown)).toBe("Jane Example");
    expect(result?.markdown).toBe(markdown.slice(0, 24000));
    const summary = publicResearchProviderSummary(state);
    expect(summary.succeeded).toBe(1);
    expect(JSON.stringify(summary)).not.toContain("private-provider-record");
    expect(JSON.stringify(summary)).not.toContain("creditsCost");
  });

  it("rejects a success:false body even when HTTP200 includes valid-looking markdown", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    vi.stubGlobal("fetch", vi.fn(async () => json({ success: false, code: "INSUFFICIENT_CREDITS", data: { markdown } })));
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchPage(profileUrl, state)).toBeNull();
    expect(await searchPublicResearch("Jane Example", state, 5, true)).toEqual([]);
    expect(fetch).toHaveBeenCalledOnce();
    expect(publicResearchProviderSummary(state).failures).toEqual({ quota_exhausted: 1 });
  });

  it("rejects authwall/error content carried only in a successful response's title", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    vi.stubGlobal("fetch", vi.fn(async () => json({ data: { markdown, metadata: { title: "Access Denied", statusCode: 200 } } })));
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchPage(profileUrl, state)).toBeNull();
    expect(publicResearchProviderSummary(state).failures).toEqual({ unreadable_content: 1 });
  });

  it("does not promote failed per-hit search scrape metadata into evidence", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    vi.stubGlobal("fetch", vi.fn(async () => json({ data: { web: [
      { url: profileUrl, title: "Jane Example | LinkedIn", markdown, metadata: { statusCode: 403 } },
      { url: publicUrl, title: "Jane Example biography", markdown, metadata: { statusCode: 200, provider: { id: "web-scrape" } } },
      { url: publicUrl + "/blocked", title: "Jane Example biography", markdown, metadata: { error: "Page could not be fetched", statusCode: 200 } },
    ] } })));
    const results = await searchPublicResearch("Jane Example", createPublicResearchProviderState(), 5, true);
    expect(results[0].markdown).toBe("");
    expect(results[1].markdown).toBe(markdown);
    expect(results[1].title).toBe("Jane Example biography — Provider record: web-scrape");
    expect(results[2].markdown).toBe("");
  });

  it("rejects metadata.error even when both HTTP and target status say200", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    vi.stubGlobal("fetch", vi.fn(async () => json({ data: { markdown, metadata: { statusCode: 200, error: "Page could not be fetched" } } })));
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchPage(profileUrl, state)).toBeNull();
    expect(publicResearchProviderSummary(state).succeeded).toBe(0);
  });

  it("does not spend on another key after a malformed page response", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "personal-test-secret");
    vi.stubEnv("FIRECRAWL_API_KEY_1", "managed-test-secret");
    vi.stubGlobal("fetch", vi.fn(async (_endpoint: string, init?: RequestInit) => authorization(init) === "Bearer personal-test-secret"
      ? new Response("not JSON") : page()));
    const state = createPublicResearchProviderState();
    expect(await retrievePublicResearchPage(profileUrl, state)).toBeNull();
    expect(publicResearchProviderSummary(state)).toMatchObject({ attempted: 1, succeeded: 0, failures: { invalid_response: 1 } });
  });

  it("rejects ineligible targets before any retrieval and does not treat an AI-only key as scraping", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "ai-only-test-secret");
    const state = createPublicResearchProviderState();
    expect(publicResearchSearchConfigured(state)).toBe(false);
    for (const url of ["http://example.org/profile", "https://localhost/profile", "https://127.0.0.1/profile", "https://user:password@example.org/profile"]) {
      expect(await retrievePublicResearchPage(url, state)).toBeNull();
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});


describe("Perplexity-only scanner regression", () => {
  it("keeps exact site: queries and never silently charges Firecrawl when Perplexity is selected", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "lovable-test");
    vi.stubEnv("PERPLEXITY_API_KEY", "perplexity-test");
    vi.stubEnv("FIRECRAWL_API_KEY", "paid-firecrawl-test");
    const routes: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      routes.push(url);
      const body = JSON.parse(String(init?.body));
      expect(body.query).toContain("site:linkedin.com/in/");
      return json({ results: [{ url: profileUrl, title: "Jane Example | LinkedIn", snippet: "Jane Example - Head of Operations" }] });
    }));
    const state = createPublicResearchProviderState();
    const matches = await searchPublicResearch('site:linkedin.com/in/ "jane-example"', state, 7, true);
    expect(matches[0].url).toBe(profileUrl);
    expect(matches[0].markdown).toBeUndefined();
    expect(routes).toEqual(["https://connector-gateway.lovable.dev/perplexity/search"]);
    expect(publicResearchProviderSummary(state).diagnostics[0].provider).toBe("perplexity");
  });

  it("reads public source bodies even if an obsolete reader-first flag is disabled", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "lovable-test");
    vi.stubEnv("PERPLEXITY_API_KEY", "perplexity-test");
    vi.stubEnv("FIRECRAWL_API_KEY", "paid-firecrawl-test");
    readerMode.off = false; // the reader always runs now; no flag can disable it
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      urls.push(url);
      return new Response(markdown, { status: 200, headers: { "Content-Type": "text/plain" } });
    }));
    const state = createPublicResearchProviderState();
    const page = await retrievePublicResearchPage(publicUrl, state);
    expect(page?.markdown).toContain("Example University");
    expect(urls).toEqual(["https://r.jina.ai/" + publicUrl]);
    expect(publicResearchProviderSummary(state).diagnostics[0].provider).toBe("public_reader");
  });

  it("does not fake successful research when managed search returns a malformed envelope", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "lovable-test");
    vi.stubEnv("PERPLEXITY_API_KEY", "perplexity-test");
    vi.stubGlobal("fetch", vi.fn(async () => json({ bogus: "not actual search results" })));
    const state = createPublicResearchProviderState();
    expect(await searchPublicResearch("Jane Example", state, 10, false)).toEqual([]);
    expect(publicResearchSearchAvailable(state)).toBe(false);
    expect(publicResearchProviderSummary(state).failures).toMatchObject({ invalid_response: 1 });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("stops spending Perplexity credits after 402 and discovers via Firecrawl search", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "lovable-test");
    vi.stubEnv("PERPLEXITY_API_KEY", "perplexity-test");
    vi.stubEnv("firecrawl3", "paid-firecrawl-test");
    const requests: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string, init?: RequestInit) => {
      requests.push(endpoint);
      if (endpoint.includes("perplexity")) return json({ error: "No credits" }, 402);
      expect(authorization(init)).toBe("Bearer paid-firecrawl-test");
      expect(JSON.parse(String(init?.body)).scrapeOptions).toBeUndefined();
      return json({ success: true, data: { web: [{ url: publicUrl, title: "Jane Example biography" }] } });
    }));
    const state = createPublicResearchProviderState();
    expect((await searchPublicResearch("Jane Example", state, 10, true))[0].url).toBe(publicUrl);
    expect((await searchPublicResearch("Jane Example career", state, 10, true))[0].url).toBe(publicUrl);
    expect(requests).toEqual([
      "https://connector-gateway.lovable.dev/perplexity/search",
      "https://api.firecrawl.dev/v2/search",
      "https://api.firecrawl.dev/v2/search",
    ]);
    expect(publicResearchSearchAvailable(state)).toBe(true);
    expect(publicResearchProviderSummary(state).failures).toMatchObject({ quota_exhausted: 1 });
    expect(JSON.stringify(publicResearchProviderSummary(state))).not.toContain("paid-firecrawl-test");
  });

  it.each([400, 403, 404, 429, 500])("falls back to Firecrawl search when Perplexity returns HTTP %s", async status => {
    vi.stubEnv("LOVABLE_API_KEY", "lovable-test");
    vi.stubEnv("PERPLEXITY_API_KEY", "perplexity-test");
    vi.stubEnv("firecrawl3", "firecrawl-fallback-test");
    const requests: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string, init?: RequestInit) => {
      requests.push(endpoint);
      if (endpoint.includes("perplexity")) return json({ error: "Provider unavailable" }, status);
      const body = JSON.parse(String(init?.body));
      expect(body.limit).toBeLessThanOrEqual(10);
      expect(body.scrapeOptions).toBeUndefined();
      return json({ data: { web: [{ url: publicUrl, title: "Jane Example public biography" }] } });
    }));
    const state = createPublicResearchProviderState();
    const hits = await searchPublicResearch('"Jane Example" site:linkedin.com', state, 20, true);
    expect(hits[0].url).toBe(publicUrl);
    expect(requests).toEqual([
      "https://connector-gateway.lovable.dev/perplexity/search",
      "https://api.firecrawl.dev/v2/search",
    ]);
    const summary = publicResearchProviderSummary(state);
    expect(summary.diagnostics).toMatchObject([
      { provider: "perplexity", operation: "search", outcome: "failure", status },
      { provider: "firecrawl", operation: "search", outcome: "success", status: 200, route: "personal" },
    ]);
  });

  it("uses one alternate-index search on explicit zero-evidence recovery even when Perplexity is healthy", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "lovable-test");
    vi.stubEnv("PERPLEXITY_API_KEY", "perplexity-test");
    vi.stubEnv("FIRECRAWL_API_KEY", "paid-test-key");
    const requests: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      requests.push(url);
      expect(JSON.parse(String(init?.body)).scrapeOptions).toBeUndefined();
      return url.includes("perplexity")
        ? json({ results: [{ url: profileUrl, title: "Jane Example" }] })
        : json({ data: { web: [{ url: publicUrl, title: "Jane Example interview" }] } });
    }));
    const state = createPublicResearchProviderState();
    await searchPublicResearch("Jane Example", state, 6, false);
    const result = await searchPublicResearch("Jane Example interview -site:linkedin.com", state, 6, false, true);
    expect(result[0]?.url).toBe(publicUrl);
    expect(requests.filter(url => url.includes("firecrawl.dev"))).toHaveLength(1);
    expect(requests.filter(url => url.includes("perplexity"))).toHaveLength(1);
  });

  it("keeps a healthy empty Perplexity search free of paid Firecrawl fallbacks", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "lovable-test");
    vi.stubEnv("PERPLEXITY_API_KEY", "perplexity-test");
    vi.stubEnv("firecrawl3", "paid-firecrawl-test");
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string) => {
      expect(endpoint).toBe("https://connector-gateway.lovable.dev/perplexity/search");
      return json({ results: [] }, 200);
    }));
    const state = createPublicResearchProviderState();
    expect(await searchPublicResearch("Unknown Professional", state, 5, true)).toEqual([]);
    expect(fetch).toHaveBeenCalledOnce();
    expect(publicResearchSearchAvailable(state)).toBe(true);
  });

  it("hard-caps Firecrawl search fallback to four requests per scan even with concurrent lanes", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "lovable-test");
    vi.stubEnv("PERPLEXITY_API_KEY", "perplexity-test");
    vi.stubEnv("firecrawl3", "firecrawl-test");
    const requests: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (endpoint: string) => {
      requests.push(endpoint);
      return endpoint.includes("perplexity") ? json({ error: "Daily limit" }, 429)
        : json({ data: { web: [{ url: publicUrl, title: "Jane Example biography" }] } });
    }));
    const state = createPublicResearchProviderState();
    await searchPublicResearch("Jane Example", state, 6, false);
    await Promise.all(Array.from({ length: 18 }, (_, i) =>
      searchPublicResearch("Jane Example history " + i, state, 6, false)));
    expect(requests.filter(x => x.startsWith("https://api.firecrawl.dev/v2/search"))).toHaveLength(4);
    expect(requests.filter(x => x.includes("perplexity"))).toHaveLength(1);
    expect(publicResearchSearchAvailable(state)).toBe(false);
  });

  it("fails closed with no Firecrawl key when Perplexity hits 429", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "lovable-test");
    vi.stubEnv("PERPLEXITY_API_KEY", "perplexity-test");
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "Daily limit" }, 429)));
    const state = createPublicResearchProviderState();
    expect(await searchPublicResearch("Jane Example", state, 10, true)).toEqual([]);
    expect(publicResearchSearchAvailable(state)).toBe(false);
    expect(fetch).toHaveBeenCalledOnce();
  });
});

describe("tandem page-read cascade", () => {
  it("uses Scrape.do before Firecrawl when the free reader cannot read a public page", async () => {
    vi.stubEnv("SCRAPEDO_API_KEY", "scrapedo-test");
    vi.stubEnv("FIRECRAWL_API_KEY", "paid-test-key");
    readerMode.off = false;
    const body = "<html><head><title>Meet Jane Example</title></head><body><p>" + "Jane Example leads local publishing and partnerships across the region. ".repeat(8) + "</p></body></html>";
    const fetchMock = vi.fn(async (url: string) => String(url).startsWith("https://api.scrape.do/")
      ? new Response(body, { status: 200 }) : new Response("blocked", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    const state = createPublicResearchProviderState();
    const page = await retrievePublicResearchPage("https://example.org/about-jane", state);
    expect(page?.title).toBe("Meet Jane Example");
    expect(page?.markdown).toContain("Jane Example leads local publishing");
    expect(state.diagnostics.at(-1)).toMatchObject({ provider: "scrapedo", outcome: "success" });
    expect(fetchMock.mock.calls.every(([url]) => !url.includes("api.firecrawl.dev"))).toBe(true);
  });
});
