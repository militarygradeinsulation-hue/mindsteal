import { describe, expect, it } from "vitest";
import { createPublicReport, fromEnrichment, normalizeLinkedIn, hasMatchingLinkedInSource, escapeHtml, PRICE_CENTS } from "../src/lib/mindprint/public-report";
import { recencyWeight } from "../src/lib/mindprint/scoring";
import { parseContactPaste } from "../src/lib/mindprint/contact-paste";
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
    expect(PRICE_CENTS).toBe(4900);
  });
  it("refuses a similarly named profile as source support", () => {
    expect(hasMatchingLinkedInSource(profile, sample)).toBe(true);
    expect(hasMatchingLinkedInSource(profile, { sources:[{...sample.sources[0],url:"https://www.linkedin.com/in/another-person"}] })).toBe(false);
    expect(hasMatchingLinkedInSource(profile, { sources:[{...sample.sources[0],kind:"company_bio"}] })).toBe(true); // Verified URL beats a source-kind misclassification
    expect(hasMatchingLinkedInSource(profile, { sources:[] })).toBe(false);
    expect(hasMatchingLinkedInSource(profile, { sources:[{...sample.sources[0],url:"https://example.com/about",kind:"website",title:"Public website linked to this profile: founder bio",excerpts:["LinkedIn: https://www.linkedin.com/in/jane-example. My professional work includes strategy and automation."]}] })).toBe(true);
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
  it("returns a diverse evidence-grounded public preview while keeping paid content private", () => {
    const r = createPublicReport("order-123",profile,sample,at);
    expect(r.preview.highlights.length).toBeLessThanOrEqual(6);
    expect(r.preview.sourceCount).toBe(1);
    expect(r.preview.evidenceCount).toBeGreaterThan(0);
    expect(r.preview.distinctPassages).toBeGreaterThan(0);
    expect(r.preview.analyzedWords).toBeGreaterThan(0);
    expect(r.preview.highlights.length).toBeGreaterThan(0);
    expect(new Set(r.preview.highlights.map(h=>h.evidence)).size).toBe(r.preview.highlights.length);
    expect(r.preview.highlights.every(h=>h.observation.length>0 && h.evidence.length>0)).toBe(true);
    expect(JSON.stringify(r.preview)).not.toContain("report_html");
    expect(r.html).toContain("Executive perspective");
    expect(r.html).toContain("Source record");
    expect(r.html).toContain("Triangulated professional hypotheses");
    expect(r.html).toContain("Research limitations");
  });
  it("never presents the same sentence twice as two independent findings", () => {
    const oneQuote = { ...sample, sources: [{
      ...sample.sources[0],
      excerpts: ["I spent 12 years as Co-CEO of two companies, overseeing branding, sales, AI tools and financial results."]
    }] };
    const preview = createPublicReport("limited",profile,oneQuote,at).preview;
    expect(preview.unlockEligible).toBe(false);
    expect(preview.distinctPassages).toBeLessThanOrEqual(1);
    expect(preview.highlights).toHaveLength(1);
    expect(preview.highlights[0].label).not.toBe("Analytical");
    expect(preview.highlights[0].observation).not.toMatch(/appear in 1 evidence records/i);
  });
  it("offers purchase eligibility only after multiple independent supported passages", () => {
    const long = [
      "I use metrics and data to assess each project before our team commits resources to implementation.",
      "In our last business review, I measured results and verified the return on investment across operating teams.",
      "Our company follows a documented process to evaluate risk and explain decisions before a pilot launch.",
      "We use evidence from customer conversations to test whether our project improvements are working.",
      "Operations leaders align with finance and marketing to resolve workflow bottlenecks and reduce recurring costs.",
      "I lead those reviews with clear milestones, documented outcomes, and a record of what the team has learned.",
      "The team uses lessons from prior implementations when planning and evaluating new automation projects.",
      "We analyze operational handoffs to identify the cost of delays and prioritize the improvements that have the strongest evidence.",
      "My professional work focuses on connecting marketing, finance and operations while making the reasoning behind decisions visible.",
      "After evaluating initial results, we use stakeholder feedback and quantitative data to refine our next implementation milestones.",
      "These projects have taught us that outcomes improve when teams understand their responsibilities and document the handoff process.",
      "We continue measuring effectiveness and revising the workflow until the investment has produced independently verifiable benefits.",
    ];
    const data: AutofillResult = { ...sample, sources: [
      {...sample.sources[0], excerpts: long.slice(0, 4)},
      { ...sample.sources[0],kind:"website",url:"https://example.com/jane",title:"Professional site linking to Jane",excerpts:long.slice(4) },
    ]};
    const preview = createPublicReport("supported",profile,data,at).preview;
    expect(preview.sourceCount).toBe(2);
    expect(preview.analyzedWords).toBeGreaterThan(100);
    expect(preview.distinctPassages).toBeGreaterThanOrEqual(3);
    expect(preview.unlockEligible).toBe(true);
    expect(preview.coverage).toBe("report_ready");
    expect(preview.highlights.length).toBeLessThanOrEqual(6);
    expect(preview.highlights.length).toBeGreaterThanOrEqual(3);
    expect(new Set(preview.highlights.map(x=>x.sourceUrl || x.source)).size).toBeGreaterThanOrEqual(2);
    expect(new Set(preview.highlights.map(x=>x.evidence)).size).toBe(preview.highlights.length);
  });

  it("renders a limited but useful free preview with only one evidence signal", () => {
    const sparse = { ...sample, sources: [{
      ...sample.sources[0],
      excerpts: ["Our team supports other departments with important projects and shared professional work."]
    }] };
    const result = createPublicReport("order-sparse",profile,sparse,at);
    expect(result.preview.sourceCount).toBe(1);
    expect(result.preview.coverage).toBe("limited");
    expect(result.preview.unlockEligible).toBe(false);
    expect(result.preview.nextStep).toMatch(/Add your About section/i);
    expect(result.preview.highlights.length).toBeGreaterThan(0);
    expect(result.preview.highlights[0].evidence).toContain("Our team");
  });
  it("keeps uncategorized but attributable text visible as a free source excerpt", () => {
    const generic = { ...sample, sources: [{
      ...sample.sources[0],
      excerpts: ["This is a general professional background paragraph describing various responsibilities across several independent projects and assignments."]
    }] };
    const result = createPublicReport("order-generic",profile,generic,at);
    expect(result.preview.coverage).toBe("limited");
    expect(result.preview.unlockEligible).toBe(false);
    expect(result.preview.sourceCount).toBe(1);
    expect(result.preview.highlights[0].label).toBe("Professional source found");
    expect(result.preview.highlights[0].evidence).toContain("general professional background");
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
    expect(r.preview.coverage).toBe("not_retrieved");
    expect(r.preview.unlockEligible).toBe(false);
    expect(r.preview.nextStep).toMatch(/Paste your About section/i);
  });
});

describe("short LinkedIn contact paste", () => {
  it("recognizes a simple name, job title and company without requiring a URL", () => {
    const result = parseContactPaste("Jane Smith\nOperations Director at Acme Manufacturing\nIndianapolis, Indiana");
    expect(result.valid).toBe(true);
    expect(result.linkedinUrl).toBeNull();
    expect(result.name).toBe("Jane Smith");
    expect(result.role).toBe("Operations Director");
    expect(result.company).toBe("Acme Manufacturing");
  });
  it("supports the shortest unlabeled three-line contact paste", () => {
    const result = parseContactPaste("Jane Smith\nDirector of Marketing\nAcme Technologies");
    expect(result.valid).toBe(true);
    expect(result.name).toBe("Jane Smith");
    expect(result.role).toBe("Director of Marketing");
    expect(result.company).toBe("Acme Technologies");
  });
  it("extracts a LinkedIn URL when it is part of pasted contact information", () => {
    const result = parseContactPaste("Name: Jane Smith\nTitle: Operations Director\nCompany: Acme\nlinkedin.com/in/jane-example");
    expect(result.valid).toBe(true);
    expect(result.linkedinUrl).toBe("https://www.linkedin.com/in/jane-example");
    expect(result.name).toBe("Jane Smith");
  });
  it("does not mistake an unrelated URL or a single short name for a profile", () => {
    expect(parseContactPaste("Jane").valid).toBe(false);
    expect(parseContactPaste("Name: Jane Smith\nWebsite: https://fake-linkedin.example.org").linkedinUrl).toBeNull();
  });
});
