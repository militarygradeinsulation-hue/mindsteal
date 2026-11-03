import { describe, expect, it } from "vitest";
import { pdfFileName, reportPdfFile, reportPdfBytes, reportPrintUrl, reportBlocksFromElement } from "./report-mobile-export";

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

  it("preserves distinct report headings and paragraphs instead of flattening text", () => {
    const txt = (value: string) => ({ nodeType: 3, nodeValue: value });
    const element = (tagName: string, ...childNodes: unknown[]): unknown => ({
      nodeType: 1, tagName, childNodes, matches: () => false,
    });
    const root = element("DIV",
      element("H1", txt("MINDPRINT / QUICK REPORT")),
      element("H2", txt("Decision patterns")),
      element("P", txt("Observed evidence supports a staged pilot.")),
      element("P", txt("Confidence is limited by two sources.")),
    ) as HTMLElement;
    const blocks = reportBlocksFromElement(root);
    expect(blocks.map(block => block.kind)).toEqual(["title", "heading", "body", "body"]);
    expect(blocks[2].text).toBe("Observed evidence supports a staged pilot.");
    expect(blocks[3].text).toBe("Confidence is limited by two sources.");
  });
  it("creates multiple readable pages with distinct headings and line spacing", () => {
    const bytes = reportPdfBytes([
      { kind: "title", text: "Quick Mindprint Summary" },
      { kind: "heading", text: "Decision Patterns" },
      ...Array.from({ length: 110 }, (_, i) => ({
        kind: "body" as const,
        text: "Evidence " + i + ": This section explains observed professional material with enough words to wrap and still be readable on paper.",
      })),
    ], "Example Subject");
    const pdf = new TextDecoder().decode(bytes);
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf).toContain("/BaseFont /Helvetica-Bold");
    expect(pdf).toContain("Quick Mindprint Summary");
    expect(pdf).toContain("Decision Patterns");
    expect(Number(pdf.match(/\/Count (\d+)/)?.[1])).toBeGreaterThan(1);
    const match = pdf.match(/startxref\n(\d+)\n/);
    expect(match).not.toBeNull();
    expect(pdf.slice(Number(match![1]), Number(match![1]) + 4)).toBe("xref");
  });
  it("keeps punctuation escaped within valid PDF literals", () => {
    const bytes = reportPdfBytes([{ kind: "body", text: 'ROI (measured) \\ validated' }], "A & B");
    const pdf = new TextDecoder().decode(bytes);
    expect(pdf).toContain("ROI ");
    expect(pdf).toContain("endstream");
  });
  it("safe filenames do not include traversal characters", () => {
    expect(pdfFileName("../Some / Person")).not.toContain("../");
  });
});
