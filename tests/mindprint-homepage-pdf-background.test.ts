import { describe, expect, it } from "vitest";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const source = (path: string) => readFileSync(new URL(path, root), "utf8");
const landing = source("src/routes/index.tsx");
const button = source("src/components/ui/liquid-metal-button.tsx");
const shaderModule = source("src/components/ui/liquid-metal-shader-utils/liquid-metal-shader.module.css");

describe("Mindprint: Golden Report links open the actual PDF", () => {
  const reports = ["stay-dry-roofing", "joe-degrandis", "joe-ciuni", "hamida-architects"];
  it.each(reports)("ships nonempty, valid PDF and cover for %s", (id) => {
    const pdfUrl = new URL(`public/golden-reports/${id}.pdf`, root);
    const coverUrl = new URL(`public/golden-reports/${id}-cover.jpg`, root);
    expect(statSync(fileURLToPath(pdfUrl)).size).toBeGreaterThan(20_000);
    expect(readFileSync(pdfUrl).subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(statSync(fileURLToPath(coverUrl)).size).toBeGreaterThan(5_000);
    expect(Array.from(readFileSync(coverUrl).subarray(0, 3))).toEqual([255, 216, 255]);
    expect(landing).toContain(`id: "${id}"`);
  });

  it("opens public files with browser-native PDF viewing without any scan, generation, or auth", () => {
    expect(landing).toContain('href={"/golden-reports/" + report.id + ".pdf"}');
    expect(landing).toContain('src={"/golden-reports/" + report.id + "-cover.jpg"}');
    expect(landing).toContain('target="_blank"');
    expect(landing).toContain('rel="noopener noreferrer"');
    expect(landing).not.toContain("fetchReportPdf");
  });
});

describe("Mindprint: a single moving color background belongs behind the entire page", () => {
  it("does not use component CSS to override the fixed or absolute positioning utilities", () => {
    const rootRule = shaderModule.match(/\.root\{([^}]*)\}/)?.[1] ?? "";
    expect(rootRule).not.toMatch(/\bposition\s*:/);
  });
  it("keeps one fixed full-viewport animation, behind the navigation and content", () => {
    expect(landing.match(/<LiquidMetalShader/g)).toHaveLength(1);
    expect(landing).toContain('className="mp-ambient-metal pointer-events-none fixed inset-0 z-0 h-[100dvh] w-full');
    expect(landing).toContain('className="mp-glass-header sticky top-0 z-40');
    expect(landing).toContain('<main className="relative z-10');
  });
  it("does not render independent animations or decorative thumbnails inside CTA buttons", () => {
    expect(button).not.toContain("<LiquidMetalShader");
    expect(button).toContain('href={href}');
    expect(button).toContain("focus-visible:outline");
  });
});
