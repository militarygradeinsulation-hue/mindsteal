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
  it("rejects successful HTTP responses whose content is a LinkedIn login or authwall page", async () => {
    const login = "Title: LinkedIn Login, Sign in | LinkedIn\nURL Source: https://www.linkedin.com/authwall\nMarkdown Content:\n" +
      "Sign in with your email or phone. Enter your password. Join LinkedIn to see this person's profile. ".repeat(5);
    expect(validReaderText(login)).toBe(false);
    expect(validReaderText("# Sign in\n" + login)).toBe(false);
    globalThis.fetch = vi.fn(async () => ({ ok: true, headers: new Headers(), text: async () => login })) as unknown as typeof fetch;
    expect(await readPublicPageFallback("https://www.linkedin.com/in/jane-example")).toBeNull();
  });
  it("does not let neutral metadata hide the actual login-page heading", () => {
    const fields = "Email or phone. Password. Forgot password? New to LinkedIn? Join now. ".repeat(5);
    const metadata = "Title: LinkedIn\nURL Source: https://www.linkedin.com/in/jane-example\nMarkdown Content:\n";
    expect(validReaderText(metadata + "# Sign in\n" + fields)).toBe(false);
    expect(validReaderText(metadata + "Sign in\n=======\n" + fields)).toBe(false);
    expect(validReaderText("Sign in\n=======\n" + fields)).toBe(false);
  });
  it("rejects upstream error titles even when the reader returns HTTP 200", () => {
    const explanation = "This request cannot be completed right now. Please retry later. ".repeat(6);
    for (const title of ["Access Denied", "Just a moment", "Too Many Requests", "Service Unavailable", "Page Not Found", "Internal Server Error"]) {
      expect(validReaderText("Title: " + title + "\nURL Source: https://www.linkedin.com/in/jane-example\n" + explanation, 120)).toBe(false);
    }
    expect(validReaderText("Title: LinkedIn\nWarning: Target URL returned error 999: Unknown Status Code\n" + explanation)).toBe(false);
  });
  it("retains a public profile with incidental LinkedIn join/sign-in navigation", () => {
    const profile = "Title: Jane Example - Operations Director | LinkedIn\nURL Source: https://www.linkedin.com/in/jane-example\n" +
      "Markdown Content:\nJoin now · Sign in\n# Jane Example\n" +
      "Jane Example leads operations and studied at Example University. ".repeat(6);
    expect(validReaderText(profile)).toBe(true);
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
