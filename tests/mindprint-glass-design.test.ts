import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = (path: string) =>
  readFileSync(new URL("../" + path, import.meta.url), "utf8");

describe("Mindprint homepage-only glass styling and preserved site colors", () => {
  const css = source("src/styles.css");
  const home = source("src/routes/index.tsx");
  const scan = source("src/components/mp/public-scan-funnel.tsx");
  const shell = source("src/components/mp/shell.tsx");
  const shared = source("src/routes/shared-intel.$token.tsx");
  const report = source("src/routes/reports.$id.tsx");
  const brain = source("src/components/mp/homepage-brain.tsx");
  const scoped = css.slice(css.indexOf("/* MINDPRINT homepage-only graphite glass"));

  it("uses graphite glass and floating panels only in the homepage scope", () => {
    expect(scoped).toContain(".mp-glass-site {");
    expect(scoped).toContain("--bg: #000000;");
    expect(scoped).toContain("background: #000000 !important;");
    expect(scoped).not.toContain("background: radial-gradient(ellipse 65% 27%");
    expect(scoped).toContain("--glass-hairline: var(--accent-border);");
    expect(scoped).toContain("--glass-hairline-hover: var(--line-strong);");
    expect(scoped).toContain(".mp-glass-card");
    expect(scoped).toContain(".mp-glass-header");
    expect(scoped).toContain("backdrop-filter: blur(15px)");
    expect(scoped).toContain("translateY(-5px)");
    expect(scoped).toContain("--glass-hairline:");
    expect(scoped).toContain("--glass-surface:");
    expect(scoped).not.toMatch(/(?:^|\n)\s*:root\s*\{/);
  });

  it("preserves normal dashboard color tokens and the company Ledger palette", () => {
    expect(css).toContain("--accent-burnt: #c47543");
    expect(css).toContain("--accent-border: rgba(196, 117, 66, .43)");
    expect(css).toContain(".company-ledger {");
    expect(css).toContain("--amber: #F4A125");
    expect(scoped).toContain("--accent-border: rgba(196,117,66,.43);");
    expect(scoped).toContain("--accent-burnt: #c47543;");
    expect(scoped).not.toContain(".company-ledger {");
    expect(scoped).not.toContain(".ms-app-header {");
  });

  it("retains the original colors in workspace navigation and report readers", () => {
    expect(shell).toContain("border-white/70 bg-black");
    expect(shared).toContain("bg-[#16100c]");
    expect(shared).toContain("bg-[#e1a16f]");
    expect(report).toContain("bg-[#160e09]");
    expect(report).toContain("border-[#8b5026]");
  });

  it("maintains accessibility and disables forced motion", () => {
    expect(scoped).toContain("@media (prefers-reduced-motion:reduce)");
    expect(scoped).toContain("@media (prefers-reduced-transparency:reduce)");
    expect(scoped).toContain(":focus-visible");
  });

  it("removes brown homepage backgrounds without changing the offer CTAs", () => {
    expect(home).toContain("mp-glass-site");
    expect(home).toContain("mp-proof-hero");
    expect(home).toContain("mp-proof-hero-media");
    expect(home).toContain("mp-glass-primary");
    expect(home).toContain("mp-glass-card");
    expect(home).toContain('href="#try-mindprint"');
    expect(home).toContain('href="#public-examples-heading"');
    expect(home).not.toMatch(/#130e0b|#16100c|#0b0a09|#553b2c|#63422d|#8b5026/i);
  });

  it("uses the hosted promotional portrait as the top CTA and moves proof tiles below it", () => {
    const image = readFileSync(new URL("../public/mindprint-proof-hero.webp", import.meta.url));
    expect(image.byteLength).toBeGreaterThan(10000);
    expect(image.toString("ascii", 0, 4)).toBe("RIFF");
    expect(image.toString("ascii", 8, 12)).toBe("WEBP");
    expect(home).toContain('src="/mindprint-proof-hero.webp"');
    const video = readFileSync(new URL("../public/mindprint-proof-hero.mp4", import.meta.url));
    expect(video.byteLength).toBe(1385569); // 17.6-second HQ upload optimized for smooth delivery.
    expect(video.toString("ascii", 4, 8)).toBe("ftyp");
    expect(home).toContain('src="/mindprint-proof-hero.mp4"');
    expect(home).toContain('poster="/mindprint-proof-hero.webp"');
    expect(home).toContain("autoPlay");
    expect(home).toContain("muted");
    expect(home).toContain("loop");
    expect(home).toContain("playsInline");
    expect(home).toContain('preload="auto"');
    expect(home).toContain("video.loop = true");
    expect(home).toContain('document.addEventListener("visibilitychange", resumeWhenVisible)');
    expect(home).not.toContain("IntersectionObserver");
    expect(home).not.toContain("video.pause()");
    expect(home).toContain("setAllowHeroMotion(!reduceMotion && !saveData)");
    expect(home).toContain("onError={() => setHeroVideoFailed(true)}");
    expect(home).toContain('aria-label="Start with free proof. Go to the Mindprint scan form."');
    const heroPosition = home.indexOf('aria-label="Free proof offer"');
    const cardsPosition = home.indexOf('id="proof-steps-heading"');
    const brainPosition = home.indexOf("<HomepageBrain />");
    const examplesPosition = home.indexOf('aria-labelledby="public-examples-heading"');
    const scannerPosition = home.indexOf("<PublicScanFunnel />");
    expect(heroPosition).toBeGreaterThan(-1);
    expect(cardsPosition).toBeGreaterThan(heroPosition);
    expect(brainPosition).toBeGreaterThan(cardsPosition);
    expect(examplesPosition).toBeGreaterThan(brainPosition);
    expect(scannerPosition).toBeGreaterThan(examplesPosition);
    expect(home).toContain('className="mp-glass-card flex h-full flex-col');
  });

  it("keeps the interactive brain, four real featured portraits, and scan", () => {
    expect(home).toContain("<HomepageBrain />");
    expect(home).toContain("featuredReports.map(");
    expect(home).toContain("<img src={images[imageIndex]}");
    expect(home).toContain("<PublicScanFunnel />");
    expect(brain).toContain('visualStyle="bw-stencil"');
  });

  it("preserves scan permission, user input, validation and endpoints", () => {
    expect(scan).toContain("mp-glass-scan");
    expect(scan).toContain('const ENDPOINT = "/api/public/mindprint"');
    expect(scan).toContain("if(!permission)");
    expect(scan).toContain('type="email"');
    expect(scan).toContain('type="url"');
    expect(scan).not.toContain("#352319");
  });
});
