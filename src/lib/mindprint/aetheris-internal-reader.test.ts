import { describe, expect, it, vi } from "vitest";
import { eligibleDirectPage, isPublicAddress, readWithAetherisInternal, fetchPublicHtml } from "./aetheris-internal-reader.server";

const page = "https://publisher.example.org/interview";
const html = '<html><head><title>Professional Interview</title></head><body><nav>Subscribe</nav><main><article><h1>Professional Interview</h1><p>' +
  'A verified public conversation about project delivery, research practices and leadership. '.repeat(8) +
  '</p></article></main><footer>Subscribe</footer></body></html>';

describe("Aetheris secure built-in public reader", () => {
  it("accepts ordinary public hosts but never IP literal, social, private or token URLs", () => {
    expect(eligibleDirectPage(page)).toBe(page);
    for (const target of [
      "http://publisher.example.org/article",
      "https://127.0.0.1/admin",
      "https://10.1.2.3/secret",
      "https://169.254.169.254/latest/meta-data",
      "https://www.linkedin.com/in/profile",
      "https://metadata.google.internal/resource",
      "https://publisher.example.org:8443/page",
      "https://publisher.example.org/?access_token=hidden",
    ]) expect(eligibleDirectPage(target)).toBeNull();
  });
  it("validates public and private IPv4/IPv6 destinations", () => {
    expect(isPublicAddress("8.8.8.8")).toBe(true);
    expect(isPublicAddress("1.1.1.1")).toBe(true);
    for (const address of ["127.0.0.1", "0.0.0.0", "10.0.0.1", "192.168.1.2", "172.16.0.1",
      "100.64.0.1", "169.254.169.254", "192.0.2.1", "198.51.100.1", "203.0.113.1", "::1",
      "fe80::1", "fc00::1", "::ffff:127.0.0.1", "2001:db8::1"])
      expect(isPublicAddress(address)).toBe(false);
    expect(isPublicAddress("2606:4700:4700::1111")).toBe(true);
  });
  it("turns server-rendered HTML into quoted evidence text without needing a paid API", async () => {
    const network = vi.fn(async (_url: string) => html);
    const result = await readWithAetherisInternal(page, network);
    expect(network).toHaveBeenCalledOnce();
    expect(result?.title).toBe("Professional Interview");
    expect(result?.text).toContain("project delivery, research practices and leadership");
    expect(result?.text).not.toContain("Subscribe");
  });
  it("rejects login walls and never fetches invalid inputs", async () => {
    const network = vi.fn(async (_url: string) =>
      '<html><title>Sign in</title><body><h1>Sign in</h1>' + "Please log in to see the content. ".repeat(15) + '</body></html>');
    expect(await readWithAetherisInternal(page, network)).toBeNull();
    expect(await readWithAetherisInternal("https://10.0.0.1/page", network)).toBeNull();
    expect(network).toHaveBeenCalledOnce();
  });
  it("fetches real public HTML with Cloudflare-compatible fetch and never follows redirects", async () => {
    const request = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.method).toBe("GET");
      expect(init?.redirect).toBe("manual");
      expect(init?.signal).toBeDefined();
      return new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
    });
    const result = await fetchPublicHtml(page, request as typeof fetch);
    expect(result).toContain("Professional Interview");
    expect(request).toHaveBeenCalledOnce();
    const redirected = vi.fn(async () =>
      new Response(null, { status: 302, headers: { Location: "https://private.internal/" } }));
    expect(await fetchPublicHtml(page, redirected as typeof fetch)).toBeNull();
    expect(redirected).toHaveBeenCalledOnce();
  });

  it("rejects oversized streamed bodies and non-HTML content without importing Node sockets", async () => {
    const oversized = vi.fn(async () =>
      new Response("x".repeat(420000), { headers: { "content-type": "text/html" } }));
    expect(await fetchPublicHtml(page, oversized as typeof fetch)).toBeNull();
    const json = vi.fn(async () => Response.json({ text: "not a page" }));
    expect(await fetchPublicHtml(page, json as typeof fetch)).toBeNull();
  });

  it("does not promote oversized or empty provider responses", async () => {
    expect(await readWithAetherisInternal(page, async () => "x".repeat(410000))).toBeNull();
    expect(await readWithAetherisInternal(page, async () => null)).toBeNull();
  });
});
