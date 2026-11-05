import { describe, expect, it, vi } from "vitest";
import { parseHeadlineRoleCompany } from "./linkedin-headline";
import { readPublicPageDetailed } from "./public-reader.server";
import { researchProviderNotices } from "./public-research-notices";
import type { AutofillResult } from "./autofill.functions";

const body = "# Jane Example\nJane Example leads operations at Example Co and writes about public work. ".repeat(40);

describe("LinkedIn headline employer parsing", () => {
  it("reads the employer from a tilde headline (Joseph's live title)", () => {
    expect(parseHeadlineRoleCompany("CEO ~ Aetheris is a research & forensics ..."))
      .toEqual({ role: "CEO", company: "Aetheris" });
  });
  it("keeps 'Founder of' and 'at' headlines", () => {
    expect(parseHeadlineRoleCompany("Founder of North Pinellas Neighbors").company).toBe("North Pinellas Neighbors");
    expect(parseHeadlineRoleCompany("Legal Secretary at Pillsbury Winthrop Shaw Pittman").company).toBe("Pillsbury Winthrop Shaw Pittman");
  });
  it("never invents an employer from a role-only headline", () => {
    expect(parseHeadlineRoleCompany("Business Development Associate")).toEqual({ role: "Business Development Associate", company: "" });
  });
});

describe("free public reader statuses", () => {
  it("retries once after the reader's 429 and then reads the page", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response("slow down", { status: 429 }))
      .mockResolvedValueOnce(new Response(body, { status: 200 }));
    const result = await readPublicPageDetailed("https://example.org/about-jane", fetcher as unknown as typeof fetch, 1);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(result.ok).toBe(true);
  });
  it("reports a target 403 hidden inside an HTTP 200 reader reply as blocked", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("Title: x\nWarning: Target URL returned error 403: Forbidden\n" + body, { status: 200 }));
    const result = await readPublicPageDetailed("https://example.org/about-jane", fetcher as unknown as typeof fetch, 1);
    expect(result).toEqual({ ok: false, reason: "blocked", status: 403 });
  });
  it("never sends LinkedIn pages to the free reader", async () => {
    const fetcher = vi.fn();
    const result = await readPublicPageDetailed("https://www.linkedin.com/in/jane-example", fetcher as unknown as typeof fetch, 1);
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
  });
});

describe("unreadable page notice", () => {
  it("counts pages unreadable after all readers, not first-tier misses a later reader fixed", () => {
    const r = {
      sources: [],
      researchStats: {
        discovered: 3, attributed: 0, forReview: 0, analyzed: 0, queries: 1, inaccessible: 0,
        providerSummary: { attempted: 2, succeeded: 1, routesUsed: ["lovable_managed"], failures: { blocked: 1 }, diagnostics: [
          { provider: "public_reader", route: "lovable_managed", operation: "scrape", outcome: "failure", reason: "blocked" },
          { provider: "firecrawl", route: "personal", operation: "scrape", outcome: "success", status: 200 },
        ] },
      },
    } as unknown as Pick<AutofillResult, "sources" | "researchStats">;
    expect(researchProviderNotices(r).join(" ")).not.toContain("could not be fully read");
  });
});
