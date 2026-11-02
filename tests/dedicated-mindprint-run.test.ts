import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PublicMindprintEmbed } from "../src/components/mp/public-mindprint-embed";

describe("dedicated embeddable Mindprint runner", () => {
  it("renders only the real scanner, without the public landing page or illustrative report", () => {
    const html = renderToStaticMarkup(createElement(PublicMindprintEmbed, {
      standalone: true, initialMode: "paste",
    }));
    expect(html).toContain("MINDPRINT / SCAN &amp; REPORT");
    expect(html).toContain("Build My Quick Mindprint");
    expect(html).toContain("Quick Paste");
    expect(html).toContain("LinkedIn URL");
    expect(html).toContain("public-embed-text");
    expect(html).not.toContain("Report preview / illustration");
    expect(html).not.toContain("Explore Mindprint");
    expect(html).not.toContain("Get full report");
    expect(html).not.toContain('src="https://aetheris.technology"');
    expect(html).not.toContain("<iframe");
  });

  it("allows direct LinkedIn input while retaining explicit consent and quota errors", () => {
    const html = renderToStaticMarkup(createElement(PublicMindprintEmbed, {
      standalone: true, initialMode: "url",
    }));
    expect(html).toContain('id="public-embed-linkedin"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("I own this profile or have permission");
    const source = readFileSync(resolve(process.cwd(), "src/components/mp/public-mindprint-embed.tsx"), "utf8");
    expect(source).toContain('/api/public/mindprint?action=scan');
    expect(source).toContain('result.code === "FREE_SCAN_LIMIT"');
    expect(source).toContain('setPasteOpen(true)');
    expect(source).toContain('type: "aetheris:mindprint-completed"');
    expect(source).toContain('"https://aetheris-research.lovable.app"');
  });

  it("prepopulates only a valid LinkedIn URL and never starts analysis without consent", () => {
    const html = renderToStaticMarkup(createElement(PublicMindprintEmbed, {
      standalone: true, initialMode: "url", initialUrl: "https://www.linkedin.com/in/sample-user",
    }));
    expect(html).toContain("https://www.linkedin.com/in/sample-user");
    expect(html).toContain('type="checkbox"');
    const source = readFileSync(resolve(process.cwd(), "src/components/mp/public-mindprint-embed.tsx"), "utf8");
    expect(source).toContain("initialUrl =");
    expect(source).toContain("if (!consent)");
    const route = readFileSync(resolve(process.cwd(), "src/routes/mindprint.run.tsx"), "utf8");
    expect(route).toContain('initialUrl={url || ""}');
  });

  it("registers the direct-run route without resolving guessable private report IDs", () => {
    const route = readFileSync(resolve(process.cwd(), "src/routes/mindprint.run.tsx"), "utf8");
    expect(route).toContain('createFileRoute("/mindprint/run")');
    expect(route).toContain('search["embed"]');
    expect(route).toContain('search["mode"] === "url"');
    expect(route).toContain("standalone={Boolean(embed)}");
    expect(route).not.toContain("getPaidReport");
    expect(route).not.toContain("loadVault");
    expect(route).not.toContain("service_role");
  });
  it("puts expanded intelligence before the legacy quick summary and scrolls to results", () => {
    const source = readFileSync(resolve(process.cwd(),"src/components/mp/public-mindprint-embed.tsx"),"utf8");
    const report = source.slice(source.lastIndexOf('{preview && <div id="mindprint-report"'));
    expect(report.indexOf("<DeepMindprintReport data={intelligence}/>"))
      .toBeGreaterThanOrEqual(0);
    expect(report.indexOf("<DeepMindprintReport data={intelligence}/>"))
      .toBeLessThan(report.indexOf("View original six-lens Quick Report"));
    expect(report).toContain("View original six-lens Quick Report");
    expect(source).toContain('document.getElementById("mindprint-report")');
    expect(source).toContain('window.scrollTo({ top: Math.max(0, target), behavior: "smooth" })');
  });

});
