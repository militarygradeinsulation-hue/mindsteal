import { describe, expect, it, vi, afterEach } from "vitest";
import { publicReaderEligible, validReaderText, readPublicPageFallback } from "./public-reader.server";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

describe("independent public article reader", () => {
  it("permits public professional pages but not private networks, auth links or social login pages", () => {
    expect(publicReaderEligible("https://example.org/team/lisa-broderick")).toBe(true);
    expect(publicReaderEligible("https://www.linkedin.com/in/lisa-a-broderick/")).toBe(true);
    expect(publicReaderEligible("https://www.linkedin.com/login")).toBe(false);
    expect(publicReaderEligible("https://www.linkedin.com/search/results/people")).toBe(false);
    for (const url of [
      "http://example.org/about", "https://127.0.0.1/private", "https://localhost/private",
      "https://facebook.com/person",
      "https://example.org/?access_token=private", "https://user:pass@example.org/",
    ]) expect(publicReaderEligible(url)).toBe(false);
  });
  it("rejects reader errors and thin pages", () => {
    expect(validReaderText("403 Forbidden " + "cannot access page ".repeat(30))).toBe(false);
    expect(validReaderText("A professional biography with career and education information. ".repeat(8))).toBe(true);
  });
  it("rejects LinkedIn's own authwall/login-prompt copy even when it is long and otherwise clean", () => {
    expect(validReaderText("Sign in to LinkedIn to view this profile. " + "Join LinkedIn today to connect with professionals. ".repeat(6))).toBe(false);
    expect(validReaderText("New to LinkedIn? Join now. " + "Welcome back, log in to continue. ".repeat(6))).toBe(false);
  });
  it("fetches only via a fixed upstream and returns readable extracted markdown", async () => {
    const mock = vi.fn(async (url: string | URL) => {
      expect(String(url)).toBe("https://r.jina.ai/https://example.org/team/lisa-broderick");
      return { ok: true, headers: new Headers(), text: async () => "Lisa Broderick's biography describes her professional career and education. ".repeat(5) };
    });
    globalThis.fetch = mock as unknown as typeof fetch;
    const result = await readPublicPageFallback("https://example.org/team/lisa-broderick");
    expect(result).toContain("professional career");
    expect(mock).toHaveBeenCalledTimes(1);
    expect(await readPublicPageFallback("https://www.linkedin.com/login")).toBeNull();
    expect(mock).toHaveBeenCalledTimes(1);
  });
  it("discards upstream error responses", async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 403, headers: new Headers() })) as unknown as typeof fetch;
    expect(await readPublicPageFallback("https://example.org/about")).toBeNull();
  });
});
