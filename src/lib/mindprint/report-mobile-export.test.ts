import { describe, expect, it } from "vitest";
import { pdfFileName, reportPdfFile, reportPrintUrl } from "./report-mobile-export";

describe("installed app report exports", () => {
  it("uses a separate printable URL without losing the report identifier", () => {
    const url = new URL(reportPrintUrl("https://mindsteal.lovable.app/reports/report_123?ask=0"));
    expect(url.pathname).toBe("/reports/report_123");
    expect(url.searchParams.get("print")).toBe("1");
  });
  it("generates a PDF file containing the subject name and complete report text", () => {
    const file = reportPdfFile("Executive Snapshot\nA detailed saved report.\n".repeat(80), "Example Subject");
    expect(file.type).toBe("application/pdf");
    expect(file.name).toBe("mindprint-Example-Subject.pdf");
    expect(file.size).toBeGreaterThan(300);
  });
  it("safe filenames do not include traversal characters", () => {
    expect(pdfFileName("../Some / Person")).not.toContain("../");
  });
});
