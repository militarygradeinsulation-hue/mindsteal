import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const homepage = readFileSync(new URL("../src/routes/index.tsx", import.meta.url), "utf8");
const xray = readFileSync(new URL("../src/components/mp/business-xray-demo.tsx", import.meta.url), "utf8");

describe("Mindprint homepage Business X-Ray integration", () => {
  it("places the Business X-Ray within the homepage below the Mindprint public scan", () => {
    expect(homepage).toContain('import { BusinessXrayDemo }');
    expect(homepage).toContain("<PublicScanFunnel />\n        <BusinessXrayDemo />");
    expect(homepage).toContain('href="#business-xray-demo"');
  });

  it("opens the fictional report in-page instead of sending visitors to another tab", () => {
    expect(xray).toContain("View the fictional X-Ray report");
    expect(xray).toContain('xray?demo=true&embedded=true');
    expect(xray).toContain('view === "fictional" ? FICTIONAL_XRAY_REPORT_URL : LIVE_XRAY_URL');
    expect(xray).toContain('title={view === "fictional"');
    expect(xray).toContain('sandbox="allow-scripts allow-forms allow-same-origin"');
    expect(xray).not.toContain('target="_blank"');
    expect(xray).not.toContain("Open full report in a new tab");
  });

  it("also supports running the real X-Ray within the same on-page viewer", () => {
    expect(xray).toContain('xray?embedded=true');
    expect(xray).toContain("Run a real Business X-Ray");
    expect(xray).toContain('view === "real"');
    expect(xray).toContain('onClick={() => setView(null)}');
  });

  it("labels example numbers as fictional rather than real measured results", () => {
    expect(xray).toContain("Fictional examples, not real scan results");
    expect(xray).toContain("This is a fictional illustration");
  });
});
