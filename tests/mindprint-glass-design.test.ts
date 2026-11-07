import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = (path: string) =>
  readFileSync(new URL("../" + path, import.meta.url), "utf8");

describe("Mindprint graphite glass design contract", () => {
  const css = source("src/styles.css");
  const home = source("src/routes/index.tsx");
  const scan = source("src/components/mp/public-scan-funnel.tsx");
  const shell = source("src/components/mp/shell.tsx");
  const brain = source("src/components/mp/homepage-brain.tsx");

  it("uses neutral graphite glass theme with floating panels and translucent navigation", () => {
    expect(css).toContain("MINDPRINT glass depth system");
    expect(css).toContain(".mp-glass-card");
    expect(css).toContain(".mp-glass-header");
    expect(css).toContain("backdrop-filter: blur(18px)");
    expect(css).toContain("translateY(-5px)");
    expect(css).toContain("--glass-hairline:");
    expect(css).toContain("--glass-surface:");
  });

  it("preserves accessibility and avoids forced motion", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("@media (prefers-reduced-transparency: reduce)");
    expect(css).toContain(":focus-visible");
  });

  it("replaces brown homepage surfaces without changing proof CTA targets", () => {
    expect(home).toContain("mp-glass-hero");
    expect(home).toContain("mp-glass-headline");
    expect(home).toContain("mp-glass-card");
    expect(home).toContain('href="#try-mindprint"');
    expect(home).toContain('href="#public-examples-heading"');
    expect(home).not.toMatch(/#130e0b|#16100c|#0b0a09|#553b2c|#63422d|#8b5026/i);
  });

  it("keeps the interactive brain, all four featured portraits, and the public scan", () => {
    expect(home).toContain("<HomepageBrain />");
    expect(home).toContain("featuredReports.map(");
    expect(home).toContain("<img src={images[imageIndex]}");
    expect(home).toContain("<PublicScanFunnel />");
    expect(brain).toContain('visualStyle="bw-stencil"');
  });

  it("preserves scan requests, authorization, validation and readable forms", () => {
    expect(scan).toContain("mp-glass-scan");
    expect(scan).toContain('const ENDPOINT = "/api/public/mindprint"');
    expect(scan).toContain("if(!permission)");
    expect(scan).toContain('type="email"');
    expect(scan).toContain('type="url"');
    expect(scan).not.toContain("#352319");
  });

  it("applies neutral navigation to the authenticated workspace", () => {
    expect(shell).toContain("bg-[#0a0e17]/90");
    expect(shell).toContain("ms-app-header");
    expect(shell).toContain("<main");
  });
});
