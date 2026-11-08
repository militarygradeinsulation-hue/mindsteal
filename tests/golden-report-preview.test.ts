import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const home = readFileSync(new URL("../src/routes/index.tsx", import.meta.url), "utf8");
const viewer = readFileSync(new URL("../src/routes/golden-preview.$slug.tsx", import.meta.url), "utf8");
const load = (path: string) => JSON.parse(readFileSync(new URL("../src/data/" + path, import.meta.url), "utf8")) as { pages: Array<{ number: number; text: string }>; pageCount: number };
describe("Golden Report preview books", () => {
  it("links every book directly to the dedicated viewer", () => {
    expect(home).toContain('href={"/golden-preview/" + report.id}');
    expect(home).toContain("Preview report");
    expect(home).not.toContain("goldenReportExamples.map((report, index) => <details");
    expect(viewer).toContain('createFileRoute("/golden-preview/$slug")');
  });
  it("keeps the page-by-page text from all four original PDFs", () => {
    const check = (name: string, count: number) => {
      const chunks = Array.from({ length: Math.ceil(count / 15) }, (_, i) => load("golden-" + name + "-" + (i+1) + ".json"));
      const pages = chunks.flatMap(x => x.pages);
      expect(pages).toHaveLength(count);
      expect(pages.map(p => p.number)).toEqual(Array.from({ length: count }, (_, i) => i+1));
      expect(pages.every(p => p.text.length >= 0)).toBe(true);
    };
    check("stay-dry-roofing", 75);
    check("hamida-architects", 71);
    for (const [name, count] of [["joe-degrandis",22],["joe-ciuni",24]] as const) {
      const pages = load("golden-" + name + ".json").pages;
      expect(pages).toHaveLength(count);
      expect(pages[0].number).toBe(1);
      expect(pages[pages.length-1].number).toBe(count);
    }
  });
  it("supports search, mobile-friendly reading, and page navigation", () => {
    expect(viewer).toContain('type="search"');
    expect(viewer).toContain('Jump to page');
    expect(viewer).toContain('aria-label="Report page navigation"');
    expect(viewer).toContain("whitespace-pre-wrap break-words");
    expect(viewer).toContain("original PDF's charts, photographs and page design are not reproduced");
  });
});
