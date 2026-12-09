import { afterEach, describe, expect, it, vi } from "vitest";
import {
  aetherisCrawlBaseUrl, aetherisCrawlConfigured, readWithAetherisCrawl,
  crawlAetherisWebsite,
} from "./aetheris-crawl.server";

const pageText = "# IANA Reserved Domains\n" +
  "Official IANA reserved domains information, examples, documentation and guidance. ".repeat(8);
const target = "https://www.iana.org/domains/reserved";
const env = {
  NODE_ENV: "production",
  AC_CRAWL_BASE_URL: "https://crawl.aetheris.example",
  AC_API_KEY: "server-private-key",
};
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("self-hosted Aetheris Crawl integration", () => {
  it("does not allow local or private HTTP hosts in production or browser-supplied addresses", () => {
    expect(aetherisCrawlConfigured({ NODE_ENV: "production", AC_CRAWL_BASE_URL: "http://localhost:8080" })).toBe(false);
    expect(aetherisCrawlConfigured({ NODE_ENV: "production", AC_CRAWL_BASE_URL: "https://192.168.1.20" })).toBe(false);
    expect(aetherisCrawlConfigured({ NODE_ENV: "production", AC_CRAWL_BASE_URL: "http://crawl.example.com" })).toBe(false);
    expect(aetherisCrawlConfigured({ NODE_ENV: "production", AC_CRAWL_BASE_URL: "https://crawl.example.com/path" })).toBe(false);
    expect(aetherisCrawlBaseUrl({ NODE_ENV: "development", AC_CRAWL_BASE_URL: "http://localhost:8080/" })).toBe("http://localhost:8080");
    expect(aetherisCrawlBaseUrl(env)).toBe("https://crawl.aetheris.example");
  });

  it("sends the documented /v1/scrape request and keeps the secret on the server", async () => {
    const request = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe("https://crawl.aetheris.example/v1/scrape");
      expect(init?.method).toBe("POST");
      expect(init?.redirect).toBe("error");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer server-private-key");
      expect(JSON.parse(String(init?.body))).toEqual({
        url: target, force: false, include_html: false,
      });
      return Response.json({
        success: true, data: { markdown: pageText, metadata: { title: "Reserved Domains", statusCode: 200 } },
      });
    });
    const result = await readWithAetherisCrawl(target, request as typeof fetch, env);
    expect(result).toMatchObject({ ok: true, title: "Reserved Domains", text: pageText.trim(), status: 200 });
    expect(request).toHaveBeenCalledOnce();
    expect(JSON.stringify(result)).not.toContain("server-private-key");
  });

  it("accepts the text/content envelope used by Aetheris Website but rejects auth walls and bogus success", async () => {
    const source = vi.fn(async () => Response.json({ data: { content: pageText } }));
    expect((await readWithAetherisCrawl(target, source as typeof fetch, env))?.ok).toBe(true);
    const denied = vi.fn(async () => Response.json({
      data: { markdown: "Access denied. Please sign in. ".repeat(15) },
    }));
    expect((await readWithAetherisCrawl(target, denied as typeof fetch, env))?.ok).toBe(false);
    const invalid = vi.fn(async () => Response.json({
      success: true, data: { markdown: pageText, metadata: { statusCode: 403 } },
    }));
    expect(await readWithAetherisCrawl(target, invalid as typeof fetch, env)).toMatchObject({
      ok: false, status: 403,
    });
  });

  it("does not send social profiles or private and token-bearing URLs to the crawler", async () => {
    const request = vi.fn();
    for (const url of [
      "https://www.linkedin.com/in/jane-example",
      "https://www.facebook.com/example",
      "https://10.0.0.2/account",
      "https://example.com/profile?access_token=private",
    ]) {
      expect((await readWithAetherisCrawl(url, request as typeof fetch, env))?.ok).toBe(false);
    }
    expect(request).not.toHaveBeenCalled();
  });

  it("falls back safely after 429 and service connection failures", async () => {
    const limited = vi.fn(async () => Response.json({ error: "Rate limit" }, { status: 429 }));
    expect(await readWithAetherisCrawl(target, limited as typeof fetch, env))
      .toMatchObject({ ok: false, reason: "rate_limited", status: 429 });
    const offline = vi.fn(async () => { throw new Error("connection refused"); });
    expect(await readWithAetherisCrawl(target, offline as typeof fetch, env))
      .toMatchObject({ ok: false, reason: "upstream_error" });
  });

  it("uses /v1/crawl only for bounded same-site public links", async () => {
    const request = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe("https://crawl.aetheris.example/v1/crawl");
      expect(JSON.parse(String(init?.body))).toEqual({
        url: target, limit: 8, max_depth: 1, use_sitemap: true,
      });
      return Response.json({ data: {
        pages: [{ url: "https://www.iana.org/about" }, { url: "https://elsewhere.example.com/article" }],
        links: [
          "https://www.iana.org/domains/reserved",
          "https://www.iana.org/domains/example",
          "https://www.iana.org/domains/example",
          "https://www.iana.org/domains/overview?access_token=private",
          "https://private.internal/item",
        ],
      } });
    });
    const links = await crawlAetherisWebsite(target, request as typeof fetch, env);
    expect(links).toEqual([
      target, "https://www.iana.org/domains/example", "https://www.iana.org/about",
    ]);
    expect(request).toHaveBeenCalledOnce();
  });
});
