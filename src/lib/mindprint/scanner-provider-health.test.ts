import { describe, expect, it, vi } from "vitest";
import { checkScannerConnections, scannerProviderConfigured } from "./scanner-provider-health.server";

const mockNative = async (_url: string) => ({ title: "IANA Reserved Domains", text: "IANA Reserved Domains " + "Official reserved domains information. ".repeat(12) });

const html = '<html><head><title>IANA Reserved Domains</title></head><body><main><h1>Reserved Domains</h1><p>Example domains are maintained by IANA for testing. These domains are not available to register. Documentation and reserved domain listings help illustrate how registration works.</p></main></body></html>';

describe("scanner provider health / no secret exposure", () => {
  it("recognizes firecrawl3 and optional Scrape.do without requiring Social Fetch", () => {
    expect(scannerProviderConfigured({ firecrawl3: "dummy-key", SCRAPEDO_API_KEY: "dummy-scrape" })).toEqual({
      web_reader: true, aetheris_internal: true, aetheris_crawl: false, firecrawl: true, scrapedo: true,
    });
    expect(scannerProviderConfigured({})).toEqual({
      web_reader: true, aetheris_internal: true, aetheris_crawl: false, firecrawl: false, scrapedo: false,
    });
  });

  it("tests one safe page per provider and never emits keys in the response", async () => {
    const request = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith("https://r.jina.ai/")) return new Response("IANA Reserved Domains — " + "Official reserved domains information. ".repeat(12), { status: 200 });
      if (url.startsWith("https://api.firecrawl.dev/")) {
        expect(init?.method).toBe("POST");
        expect((init?.headers as Record<string,string>).Authorization).toBe("Bearer secret-fire");
        return Response.json({ data: { markdown: "IANA Reserved Domains — " + "Official reserved domains information. ".repeat(12) } });
      }
      if (url.startsWith("https://api.scrape.do/")) return new Response(html, { status: 200 });
      throw Error("Unknown provider");
    });
    const result = await checkScannerConnections(request as typeof fetch, { firecrawl3: "secret-fire", SCRAPEDO_API_KEY: "secret-scrape" }, mockNative);
    expect(request).toHaveBeenCalledTimes(3);
    expect(result.services.filter(x => x.configured).every(x => x.healthy)).toBe(true);
    expect(result.services.filter(x => x.configured).every(x => x.status === 200)).toBe(true);
    expect(JSON.stringify(result)).not.toMatch(/secret-fire|secret-scrape|token/);
  });

  it("tests configured Aetheris Crawl once without exposing its API key", async () => {
    const request = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("r.jina.ai")) return new Response("IANA Reserved Domains " +
        "Official reserved domains information. ".repeat(12), { status: 200 });
      expect(url).toBe("https://crawl.aetheris.example/v1/scrape");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer private-crawl-key");
      return Response.json({
        data: { markdown: "IANA Reserved Domains " + "Official reserved domains information. ".repeat(12) },
      });
    });
    const result = await checkScannerConnections(request as typeof fetch, {
      NODE_ENV: "production",
      AC_CRAWL_BASE_URL: "https://crawl.aetheris.example",
      AC_API_KEY: "private-crawl-key",
    }, mockNative);
    expect(request).toHaveBeenCalledTimes(2);
    expect(result.services.find(x => x.service === "aetheris_crawl")).toMatchObject({
      configured: true, healthy: true, status: 200, failure: null,
    });
    expect(JSON.stringify(result)).not.toContain("private-crawl-key");
  });

  it("skips disabled providers instead of making network calls", async () => {
    const request = vi.fn(async () => new Response("IANA Reserved Domains — " + "Official reserved domains information. ".repeat(12)));
    const result = await checkScannerConnections(request as typeof fetch, {}, mockNative);
    expect(request).toHaveBeenCalledTimes(1);
    expect(result.services.filter(x => x.failure === "not_configured")).toHaveLength(3);
  });

  it("separates expired credentials and unreadable results from healthy providers", async () => {
    const request = vi.fn(async (url: string) => {
      if (url.includes("firecrawl.dev")) return new Response("payment required", { status: 402 });
      if (url.includes("scrape.do")) return new Response("<html><body>blocked</body></html>", { status: 200 });
      return new Response("IANA Reserved Domains — " + "Official reserved domains information. ".repeat(12), { status: 200 });
    });
    const result = await checkScannerConnections(request as typeof fetch, { FIRECRAWL_API_KEY: "bad-key", SCRAPEDO_API_KEY: "test" }, mockNative);
    expect(result.services.map(x => x.failure)).toEqual([null, null, "not_configured", "http_error", "unreadable"]);
    expect(result.services[3].status).toBe(402);
  });
});