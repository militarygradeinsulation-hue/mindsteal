import { describe, expect, it } from "vitest";
import { createPublicReport, fromEnrichment, normalizeLinkedIn, hasMatchingLinkedInSource, escapeHtml, PRICE_CENTS } from "../src/lib/mindprint/public-report";
import { recencyWeight } from "../src/lib/mindprint/scoring";
import type { AutofillResult } from "../src/lib/mindprint/autofill.functions";

const profile = "https://www.linkedin.com/in/jane-example";
const at = "2026-10-30T15:00:00.000Z";
const sample: AutofillResult = {
  ok: true, name: "Jane Example", company: "Example Manufacturing", role: "Operations Director", headline: "",
  about: "", posts: [], photoUrl: null, searched: 1, dossier: null,
  sources: [{
    kind: "linkedin", url: profile, title: "Jane Example | LinkedIn", excerpts: [
      "Our team tracks ROI and operational results before committing to changes. We test small pilots before rolling out a new process.",
      "I use data and evidence when reviewing automation projects. My focus is reducing bottlenecks through measurable outcomes."
    ],
  }],
};
describe("public Mindprint storefront", () => {
  it("recognizes exact LinkedIn personal profiles, not lookalike hosts or other URL schemes", () => {
    expect(normalizeLinkedIn("linkedin.com/in/jane-example?utm_source=test")).toBe(profile);
    expect(normalizeLinkedIn("http://linkedin.com/in/jane-example")).toBe(profile);
    expect(normalizeLinkedIn("https://linkedin.com.evil.com/in/jane-example")).toBeNull();
    expect(normalizeLinkedIn("https://www.linkedin.com/company/foo")).toBeNull();
    expect(normalizeLinkedIn("javascript:alert(1)")).toBeNull();
    expect(normalizeLinkedIn("https://john:secret@linkedin.com/in/jane-example")).toBeNull();
    expect(normalizeLinkedIn("https://linkedin.com:1234/in/jane-example")).toBeNull();
    expect(PRICE_CENTS).toBe(2000);
  });
  it("refuses a similarly named profile as source support", () => {
    expect(hasMatchingLinkedInSource(profile, sample)).toBe(true);
    expect(hasMatchingLinkedInSource(profile, { sources:[{...sample.sources[0],url:"https://www.linkedin.com/in/another-person"}] })).toBe(false);
    expect(hasMatchingLinkedInSource(profile, { sources:[{...sample.sources[0],kind:"company_bio"}] })).toBe(false);
    expect(hasMatchingLinkedInSource(profile, { sources:[] })).toBe(false);
  });
  it("never claims the original source was published when the scan was run", () => {
    const mp = fromEnrichment(profile,sample,at);
    expect(mp.sources[0].date).toBe("");
    expect(mp.sources[0].observationType).toBe("observed");
    expect(recencyWeight("")).toBe(0.5);
  });
  it("marks pasted material as user provided, not as scraped LinkedIn data", () => {
    const mp = fromEnrichment(profile, { ...sample, sources: [{ ...sample.sources[0], title: "User-provided profile text (not independently retrieved)" }] },at);
    expect(mp.sources[0].observationType).toBe("user_provided");
  });
  it("returns two evidence-grounded public highlights while keeping paid content private", () => {
    const r = createPublicReport("order-123",profile,sample,at);
    expect(r.preview.highlights.length).toBeLessThanOrEqual(2);
    expect(r.preview.sourceCount).toBe(1);
    expect(r.preview.evidenceCount).toBeGreaterThan(0);
    expect(r.preview.highlights.every(h=>h.observation.length>0 && h.evidence.length>0)).toBe(true);
    expect(JSON.stringify(r.preview)).not.toContain("report_html");
    expect(r.html).toContain("Executive perspective");
    expect(r.html).toContain("Source record");
    expect(r.html).toContain("Triangulated professional hypotheses");
    expect(r.html).toContain("Research limitations");
  });
  it("escapes arbitrary public-source text before adding it to purchased HTML", () => {
    const value = '<img src=x onerror="alert(1)"> & "quoted"';
    expect(escapeHtml(value)).toBe('&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &quot;quoted&quot;');
    const r = createPublicReport("order-123",profile,{...sample,name:value},at);
    expect(r.html).not.toContain(value);
    expect(r.html).toContain("&lt;img");
  });
  it("does not invent evidence for a URL-only profile", () => {
    const r = createPublicReport("order-123",profile,{...sample,sources:[]},at);
    expect(r.preview.evidenceCount).toBe(0);
    expect(r.preview.sourceCount).toBe(0);
    expect(r.preview.confidence).toBe("Insufficient evidence");
  });
});
