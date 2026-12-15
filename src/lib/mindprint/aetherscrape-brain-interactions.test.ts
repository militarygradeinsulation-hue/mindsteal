import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { aetherScrapeWidgetFrame, AETHERSCRAPE_WIDGET_BASE } from "./aetherscrape-widget";
import { brainWheelDistance } from "./brain-network/brain-wheel";

describe("AetherScrape optional research companion", () => {
  it("uses the provided widget but does not load it until explicitly opened", () => {
    const html = aetherScrapeWidgetFrame("Demis Hassabis");
    expect(html).toContain(AETHERSCRAPE_WIDGET_BASE + "/api/widget.js");
    expect(html).toContain('data-container="aetherscrape-mount"');
    expect(html).toContain("window.AetherScrape.openModal(selectedPerson)");
    expect(html).toContain('var selectedPerson = "Demis Hassabis"');
    expect(html).toContain("Google AI Studio sign-in");
    const component = readFileSync(new URL("../../components/mp/aetherscrape-research.tsx", import.meta.url), "utf8");
    expect(component).toContain("sandbox=\"allow-scripts allow-forms allow-popups allow-modals\"");
    expect(component).toContain("srcDoc={frame}");
    expect(component).toContain("{open && <iframe");
    expect(component).not.toContain("allow-same-origin");
    expect(component).toContain("Open AetherScrape in a new tab");
    expect(component).toContain('rel="noopener noreferrer"');
    const profile = readFileSync(new URL("../../routes/_app.mindprints.$id.tsx", import.meta.url), "utf8");
    // The main button runs integrated research; the external widget still loads only when opened.
    expect(profile).toContain("<AetherScrapeResearch personName={mp.subject.name} mindprintId={mp.id} onResearch={rescan} researching={researching} />");
  });

  it("escapes names so untrusted text cannot break out of the isolated script", () => {
    const html = aetherScrapeWidgetFrame('</script><img src=x onerror=alert(1)>');
    expect(html).not.toContain("</script><img");
    expect(html).toContain("\\u003c/script\\u003e");
    expect(html).toContain("window.aetherWidgetFailed");
  });
});

describe("3D Brain wheel behavior", () => {
  it("zooms only within the safe camera bounds for mouse and trackpad inputs", () => {
    expect(brainWheelDistance(6, -120, 0)).toBeLessThan(6);
    expect(brainWheelDistance(6, 120, 0)).toBeGreaterThan(6);
    expect(brainWheelDistance(2.4, -1000, 0)).toBe(2.4);
    expect(brainWheelDistance(12, 1000, 0)).toBe(12);
    expect(brainWheelDistance(6, -5, 1)).toBeLessThan(6);
  });
  it("cancels native scrolling over 3D canvas and labels without passive listeners", () => {
    const canvas = readFileSync(new URL("../../components/mp/brain-network/BrainCanvas.tsx", import.meta.url), "utf8");
    expect(canvas).toContain("wheelSurface?.addEventListener('wheel', handleSceneWheel, { passive: false, capture: true })");
    expect(canvas).toContain("event.preventDefault()");
    expect(canvas).toContain("event.stopPropagation()");
    expect(canvas).toContain("wheelSurface?.removeEventListener('wheel', handleSceneWheel, true)");
  });
});
