import { describe, expect, it } from "vitest";
import { normalizeGoldenPdfPages } from "../src/lib/mindprint/golden-pdf-reader";
import { runLeakReasoning } from "../src/lib/mindprint/leak-reasoning";
import type { Mindprint, CompanyGoldenReport } from "../src/lib/mindprint/types";
import { readFileSync } from "node:fs";

const sample = [
  "AETHERIS BUSINESS FORENSICS Forensic Audit Report Test Company",
  "Evidence Confidence Claims Evaluated 20",
  "CHAPTER 01\nThe Site Autopsy\nChapter annual allocation: $10,000 - $20,000\nVERDICT\nThe website has an unclear conversion path.\nWHAT WE FOUND\nThe contact form is missing on key service pages and the call to action is buried.\nWHY IT'S LEAKING\nVisitors lack a next step.\nWHAT TO DO\nMake the primary CTA prominent.",
  "CHAPTER 02\nSEO & Discoverability Leaks\nVERDICT\nSearch engine metadata does not describe the service.\nWHAT WE FOUND\nThe meta description is missing and structured data cannot be found in the pages reviewed.",
  "CHAPTER 03\nPipeline Forensics\nVERDICT\nLead handoffs have no confirmed owner.\nWHAT WE FOUND\nPotential clients enter forms but records have no accountable handoff owner.",
];

describe("native Golden Report PDF chapter parsing", () => {
  it("extracts actionable chapter names instead of page-fragment placeholders", () => {
    const result = normalizeGoldenPdfPages(sample);
    expect(result.findings.map(f => f.title)).toEqual([
      "The Site Autopsy", "SEO & Discoverability Leaks", "Pipeline Forensics",
    ]);
    expect(result.findings[0].summary).toMatch(/conversion path|contact form/i);
    expect(result.findings[0].verified).toBe(false);
    expect(result.leaks).toHaveLength(0);
  });

  it("routes extracted findings to tailored investigation steps", () => {
    const draft = normalizeGoldenPdfPages(sample);
    const report = { ...draft, id: "golden-1", format: "pdf", fileName: "example.pdf",
      companyName: "Test Company", matchedMindprintIds: ["mp-1"] } as CompanyGoldenReport;
    const mindprint = { id: "mp-1", subject: { company: "Test Company", name: "Subject" },
      evidence: [] } as unknown as Mindprint;
    const results = runLeakReasoning(mindprint, [report]);
    expect(results).toHaveLength(3);
    expect(results.every(r => !r.isUnstructuredPdfExcerpt)).toBe(true);
    expect(results.some(r => /sales conversion|customer/i.test(r.investigationFocus))).toBe(true);
    expect(results.every(r => r.assessment === "unconfirmed")).toBe(true);
  });

  it("refresh button explicitly synchronizes vault then rebuilds saved evidence", () => {
    const component = readFileSync(new URL("../src/components/mp/person-golden-report-connections.tsx", import.meta.url), "utf8");
    expect(component).toContain("await refreshStoreFromCloud()");
    expect(component).toContain("const latest = getState()");
    expect(component).toContain("Sync & Run Again");
    expect(component).toContain("lastSynced");
  });
});
