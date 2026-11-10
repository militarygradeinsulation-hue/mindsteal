import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const read = (path: string) => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");
const homepage = read("routes/index.tsx");
const footer = read("components/ui/halftone-wordmark-footer.tsx");
const shader = read("components/ui/liquid-metal-shader.tsx");
const button = read("components/ui/liquid-metal-button.tsx");
const styles = read("styles.css");

describe("premium homepage effects integration", () => {
  it("uses three shared UI primitives and retains working qualification links", () => {
    expect(homepage).toContain("HalftoneWordmarkFooter");
    expect(homepage).toContain("<LiquidMetalButton");
    expect(homepage).toContain("<LiquidMetalShader");
    expect(homepage).toContain('href="#qualification-rules-heading"');
    expect(homepage).toContain("<QualificationCheck />");
    expect(homepage).toContain("<HomepageBrain />");
    expect(homepage).toContain("featuredReports.map");
    expect(homepage).toContain("goldenReportExamples.map");
  });
  it("has real destination links rather than placeholder actions", () => {
    expect(footer).toContain("https://aetheris.technology/");
    expect(footer).toContain("https://askintros.vip/");
    expect(footer).toContain("https://josephtoneymsbaibm.com/");
    expect(footer).toContain("Back to top");
    expect(button).toContain("href={href}");
  });
  it("supports pointer interaction, reduced motion and graphics fallbacks", () => {
    expect(footer).toContain("prefers-reduced-motion: reduce");
    expect(footer).toContain("ResizeObserver");
    expect(footer).toContain("IntersectionObserver");
    expect(shader).toContain("webgl");
    expect(shader).toContain("webglcontextlost");
    expect(shader).toContain("prefers-reduced-motion: reduce");
    expect(styles).toContain(".mp-glass-site .lmb-control");
    expect(button).toContain('aria-label');
  });
  it("pins the shader behind the entire viewport instead of allowing a framed thumbnail", () => {
    expect(homepage).toContain('className="mp-ambient-metal pointer-events-none fixed inset-0');
    expect(homepage).toContain('h-[100dvh] w-full');
    expect(styles).toContain(".mp-glass-site > .mp-ambient-metal {");
    expect(styles).toContain("position: fixed !important;");
    expect(styles).toContain("height: 100dvh !important;");
    expect(styles).toContain("border-radius: 0 !important;");
    expect(styles).toContain("pointer-events: none !important;");
  });
  it("keeps the style effects scoped to the homepage and component classes", () => {
    expect(homepage).toContain('className="mp-glass-site');
    expect(footer).toContain(".hwf-root");
    expect(shader).toContain("liquid-metal-shader.module.css");
  });
});
