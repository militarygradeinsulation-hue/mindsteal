import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { normalizeGoldenPdfPages } from "../src/lib/mindprint/golden-pdf-reader";
import { sanitizeGoldenReports } from "../src/lib/mindprint/golden-report";

describe("person Golden Report PDF import", () => {
  it("keeps source text and page numbers without inventing verified findings", () => {
    const report = normalizeGoldenPdfPages([
      "Golden Report: Example Company. Executive summary: sales handoffs are delayed. The CRM handoff is described in the company report.",
      "Chapter 1. Communication breakdown: repeated customer information requests create delays and duplicate review work for the operations team.",
    ]);
    expect(report.findings.length).toBeGreaterThan(0);
    expect(report.findings[0].title).toContain("Page 1");
    expect(report.findings.every(finding => finding.verified === false)).toBe(true);
    expect(report.leaks).toEqual([]);
    expect(report.findings[1].summary).toContain("customer information");
  });

  it("supports 500-page documents and retains sampled evidence from the last page", () => {
    const pages = Array.from({ length: 500 }, (_, i) =>
      "Page-specific operational research evidence for numbered page " + (i + 1) +
      ". Documented business dependencies and decisions are recorded for cross reference.");
    const report = normalizeGoldenPdfPages(pages);
    expect(report.findings.length).toBeGreaterThan(0);
    expect(report.findings.length).toBeLessThanOrEqual(40);
    expect(report.findings[0].title).toContain("Pages 1");
    expect(report.findings.at(-1)?.title).toContain("500");
    expect(report.findings.every(finding => finding.verified === false)).toBe(true);
  });

  it("configures PDF extraction for up to 500 pages with progress", () => {
    const reader = readFileSync(new URL("../src/lib/mindprint/golden-pdf-reader.ts", import.meta.url), "utf8");
    const uploader = readFileSync(new URL("../src/components/mp/person-golden-report-connections.tsx", import.meta.url), "utf8");
    expect(reader).toContain("MAX_PDF_PAGES = 500");
    expect(reader).toContain("onProgress?.(number, document.numPages)");
    expect(uploader).toContain("50 * 1024 * 1024");
    expect(uploader).toContain("attachGoldenReportToPerson(");
    expect(uploader).not.toContain("Set this person\'s company in the profile");
  });

  it("rejects a PDF without substantial extracted text", () => {
    expect(() => normalizeGoldenPdfPages([" ", "tiny"])).toThrow();
  });

  it("preserves person-specific attachment associations across vault normalization", () => {
    const report = {
      id: "golden-report-1",
      companyName: "Example Company",
      title: "Golden Report",
      executiveSummary: "Observed handoff issues documented by report sources.",
      findings: [{ title: "Handoffs", summary: "Observed example", verified: false, evidence: [], recommendations: [] }],
      leaks: [],
      fileName: "company.pdf",
      format: "pdf",
      version: 1,
      uploadedAt: "2026-11-06T15:00:00.000Z",
      matchedMindprintIds: ["person-1"],
      sourceScanId: "scan-1",
    };
    const saved = sanitizeGoldenReports([report]);
    expect(saved[0].format).toBe("pdf");
    expect(saved[0].matchedMindprintIds).toEqual(["person-1"]);
    expect(saved[0].sourceScanId).toBe("scan-1");
  });

  it("adds an anywhere-on-profile drop target and supports the same picker", () => {
    const profile = readFileSync(new URL("../src/routes/_app.mindprints.$id.tsx", import.meta.url), "utf8");
    const uploader = readFileSync(new URL("../src/components/mp/person-golden-report-connections.tsx", import.meta.url), "utf8");
    expect(profile).toContain('window.addEventListener("drop", onDrop)');
    expect(profile).toContain('window.removeEventListener("drop", onDrop)');
    expect(profile).toContain("Drop Golden Report here");
    expect(uploader).toContain('accept=".pdf,.json,.txt,.md,application/pdf"');
    expect(uploader).toContain('await readGoldenReportPdf(file,');
  });
});
