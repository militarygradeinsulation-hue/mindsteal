import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { googleProfessionalSearch, googleSourceSearchConfigured } from "./google-public-search.server";

beforeEach(() => {
  vi.stubEnv("GOOGLE_SEARCH_API_KEY", "");
  vi.stubEnv("GOOGLE_SEARCH_ENGINE_ID", "");
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("unexpected"); }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("Google professional discovery", () => {
  it("is optional and performs no request when legacy Google search is not configured", async () => {
    expect(googleSourceSearchConfigured()).toBe(false);
    expect(await googleProfessionalSearch("Clayton T.C. White", "mfr.io", "claytontcwhite")).toEqual({ hits: [], requests: 0 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("searches the exact LinkedIn URL, LinkedIn posts, and wider professional footprint", async () => {
    vi.stubEnv("GOOGLE_SEARCH_API_KEY", "test-key");
    vi.stubEnv("GOOGLE_SEARCH_ENGINE_ID", "test-cx");
    const queries: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string) => {
      const url = new URL(input);
      expect(url.origin + url.pathname).toBe("https://www.googleapis.com/customsearch/v1");
      expect(url.searchParams.get("key")).toBe("test-key");
      expect(url.searchParams.get("cx")).toBe("test-cx");
      const q = url.searchParams.get("q") || "";
      queries.push(q);
      return new Response(JSON.stringify({ items: [
        { link: "https://www.linkedin.com/in/claytontcwhite", title: "Clayton T.C. White - Mfr.io | LinkedIn", snippet: "Co-founder of MFR." },
        { link: "https://www.linkedin.com/posts/claytontcwhite_manufacturing-ai-activity-123", title: "Clayton T.C. White posted", snippet: "Manufacturing and partnerships." },
        { link: "https://mfr.io/team/clayton-white", title: "Clayton T.C. White | MFR", snippet: "Co-Founder & Head of Partnerships." },
      ] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    const result = await googleProfessionalSearch("Clayton T.C. White", "mfr.io", "claytontcwhite");
    expect(result.requests).toBeGreaterThanOrEqual(8);
    expect(queries).toContain('"https://www.linkedin.com/in/claytontcwhite"');
    expect(queries.some(q => q.includes("site:linkedin.com/posts/") && q.includes("claytontcwhite"))).toBe(true);
    expect(queries.some(q => q.includes('"Clayton T.C. White"') && q.includes('"mfr.io"'))).toBe(true);
    expect(result.hits.some(hit => hit.url.includes("/in/claytontcwhite"))).toBe(true);
    expect(result.hits.some(hit => hit.url.includes("/posts/claytontcwhite_"))).toBe(true);
    expect(result.hits.some(hit => hit.url.includes("mfr.io/team"))).toBe(true);
  });
});
