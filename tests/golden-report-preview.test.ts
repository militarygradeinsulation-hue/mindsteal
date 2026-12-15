import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url));
const home = read("src/routes/index.tsx").toString("utf8");
const viewer = read("src/routes/golden-preview.$slug.tsx").toString("utf8");
const sourceFiles = [
  ["stay-dry-roofing", 21],
  ["joe-degrandis", 22],
  ["joe-ciuni", 24],
  ["hamida-architects", 71],
] as const;

describe("Original Golden Report PDF gallery", () => {
  it("links real cover thumbnails directly to the actual PDFs", () => {
    expect(home).toContain('href={"/golden-reports/" + report.id + ".pdf"}');
    expect(home).toContain('src={"/golden-reports/" + report.id + "-cover.jpg"}');
    expect(home).toContain("Open original PDF");
    expect(home).toContain("goldenReportExamples.map");
    expect(home).not.toContain("goldenReportExamples.map((report, index) => <details");
  });

  it.each(sourceFiles)("ships a real PDF and corresponding JPEG cover for %s", (slug) => {
    const pdf = read("public/golden-reports/" + slug + ".pdf");
    const cover = read("public/golden-reports/" + slug + "-cover.jpg");
    expect(pdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(100_000);
    expect(cover[0]).toBe(0xff);
    expect(cover[1]).toBe(0xd8);
    expect(cover.length).toBeGreaterThan(5_000);
  });

  it("retains a route that can embed the original and fallback to extracted text", () => {
    expect(viewer).toContain('src={originalPdfUrl + "#toolbar=1"}');
    expect(viewer).toContain("Open original PDF");
    expect(viewer).toContain('content-type');
    expect(viewer).toContain('setMode("text")');
    expect(viewer).toContain('aria-label="Report page navigation"');
  });
});
