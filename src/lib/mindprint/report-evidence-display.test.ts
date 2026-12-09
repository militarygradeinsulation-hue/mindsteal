import { describe, expect, it } from "vitest";
import { readableReportEvidence, readableReportIndicator } from "./report-evidence-display";

describe("report evidence formatting (never mutates saved records)", () => {
  it("removes oversized markdown image links and tracking while preserving the meaningful statement", () => {
    const url = "https://assets.example.com/" + "a".repeat(2500) + ".png";
    const original = 'My team completed the launch. ![Avatar](' + url + ') Growth increased 20% this quarter.';
    const readable = readableReportEvidence(original);
    expect(readable).toContain("My team completed the launch.");
    expect(readable).toContain("Growth increased 20% this quarter.");
    expect(readable).not.toContain("assets.example.com");
    expect(readable.length).toBeLessThan(100);
    expect(original).toContain("assets.example.com"); // no mutation
  });
  it("keeps source link labels but strips tracking-heavy markdown URLs", () => {
    const original = 'See [Client Acquisition Engine](https://www.skool.com/revenvy-growth-engine/about?utm_source=skooldotcom&utm_medium=website) for proof of $30k+ MRR.';
    const result = readableReportEvidence(original);
    expect(result).toContain("Client Acquisition Engine");
    expect(result).toContain("$30k+ MRR");
    expect(result).not.toContain("utm_source=");
  });
  it("bounds long appendix excerpts at a word break and keeps indicators shorter", () => {
    const original = Array.from({ length: 80 }, (_, i) => `Decision ${i} history was documented and confirmed during interview number ${i}. `).join("");
    expect(readableReportEvidence(original).length).toBeLessThanOrEqual(901);
    expect(readableReportEvidence(original).endsWith("…")).toBe(true);
    expect(readableReportIndicator(original).length).toBeLessThanOrEqual(461);
  });
  it("handles empty/navigation-only website artifacts honestly", () => {
    expect(readableReportEvidence("")).toBe("");
    expect(readableReportEvidence("![Profile](https://example.com/img.png)")).toContain("embedded links");
  });
});
