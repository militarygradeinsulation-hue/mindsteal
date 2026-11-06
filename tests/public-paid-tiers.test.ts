import { describe, expect, it } from "vitest";
import {
  paidTierPrice, packPaidReports, unpackPaidReport, tierForPaidStripeSession,
  renderIntelAppendix,
} from "../src/lib/mindprint/public-paid-tiers";

describe("paid Mindprint pricing and fulfillment", () => {
  it("keeps the Full and Intel prices tied to verified Stripe totals", () => {
    expect(paidTierPrice("full")).toBe(4900);
    expect(paidTierPrice("intel")).toBe(9900);
    expect(tierForPaidStripeSession("full", 4900)).toBe("full");
    expect(tierForPaidStripeSession("intel", 9900)).toBe("intel");
    expect(tierForPaidStripeSession("intel", 4900)).toBeNull();
    expect(tierForPaidStripeSession("full", 9900)).toBeNull();
    expect(tierForPaidStripeSession(undefined, 4900)).toBeNull();
  });
  it("allows only an exact old $20 session to complete as legacy Full", () => {
    expect(tierForPaidStripeSession(undefined, 2000)).toBe("legacy");
    expect(tierForPaidStripeSession("full", 2000)).toBeNull();
    expect(tierForPaidStripeSession("intel", 2000)).toBeNull();
    expect(tierForPaidStripeSession(undefined, 9900)).toBeNull();
  });
  it("delivers a different HTML document for each purchased tier", () => {
    const saved = packPaidReports("<p>Full evidence</p>", "<p>Full evidence</p><p>Intel appendix</p>");
    expect(unpackPaidReport(saved, "full")).toBe("<p>Full evidence</p>");
    expect(unpackPaidReport(saved, "intel")).toContain("Intel appendix");
    expect(unpackPaidReport("<p>Old report</p>", "legacy")).toBe("<p>Old report</p>");
    expect(unpackPaidReport("<p>Old report</p>", "intel")).toBeNull();
    expect(unpackPaidReport("MINDPRINT_PAID_V2:not-json", "full")).toBeNull();
  });
  it("escapes excerpts from external sources in the Intel appendix", () => {
    const item = { label: "<script>alert(1)</script>", finding: "Backed by public text", citations: [{ excerpt: "<img src=x onerror=alert(1)>", source: "Professional interview", sourceUrl: "https://example.com" }] };
    const intel = {
      thinking: [item], decisions: [], trust: [], leadership: [], proof: [],
      friction: [], observedSamples: [], questions: [], caveat: "Research, not a diagnosis",
    } as unknown as Parameters<typeof renderIntelAppendix>[0];
    const html = renderIntelAppendix(intel);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;img");
  });
});
