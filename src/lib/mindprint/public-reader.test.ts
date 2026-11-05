import { describe, expect, it, vi } from "vitest";
import { publicReaderEligible, readPublicPageFallback } from "./public-reader.server";

const article = "# Interview\n\n" + "He explains how he builds offers and teams. ".repeat(10);

describe("restored free public reader", () => {
  it("reads ordinary public articles", async () => {
    const f = vi.fn(async () => new Response(article, { status: 200 }));
    expect(await readPublicPageFallback("https://example.com/interview", f as unknown as typeof fetch)).toContain("Interview");
    expect(f).toHaveBeenCalledWith("https://r.jina.ai/https://example.com/interview", expect.anything());
  });
  it("never reads LinkedIn or social networks", () => {
    expect(publicReaderEligible("https://www.linkedin.com/in/someone")).toBe(false);
    expect(publicReaderEligible("https://www.instagram.com/someone")).toBe(false);
  });
  it("rejects error pages", async () => {
    const f = vi.fn(async () => new Response("403 Forbidden", { status: 200 }));
    expect(await readPublicPageFallback("https://example.com/x", f as unknown as typeof fetch)).toBeNull();
  });
});
