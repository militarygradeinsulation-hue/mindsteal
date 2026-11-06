import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { reportSectionLinks } from "../../../components/mp/web-report-navigator";

const route = readFileSync(new URL("../../../routes/reports.$id.tsx", import.meta.url), "utf8");
const scan = readFileSync(new URL("../../../routes/_app.scan.tsx", import.meta.url), "utf8");
const person = readFileSync(new URL("../../../routes/_app.mindprints.$id.tsx", import.meta.url), "utf8");

describe("Brain connection paths in every saved Mindprint", () => {
  it("automatically opens each new scan on its own person's brain view", () => {
    expect(scan).toContain('navigate({ to: "/mindprints/$id", params: { id }, search: { view: "brain" } })');
    expect(person).toContain('view === "brain" ? "brain" : "model"');
    expect(person).toContain('<BrainConnectionPathPanel mp={mp} model={m} />');
  });
  it("renders the 2D Thinking Core Graph only in the dedicated view, not nested inside the Brain panel", () => {
    const panel = readFileSync(new URL("../../../components/mp/brain-connection-path-panel.tsx", import.meta.url), "utf8");
    expect(panel).not.toContain("<ThinkingGraphPanel");
    expect(panel).not.toContain("Open the complete 2D evidence connection graph");
    expect(person).toContain('<ThinkingGraphPanel mp={mp} model={m} />');
    expect(route).toContain('<ThinkingGraphPanel mp={mp} model={m} expanded={intel} />');
  });
  it("shows source-scoped 3D connection paths in full and intel report bodies", () => {
    expect(route).toContain('id="mp-report-brain-paths"');
    expect(route).toContain('<BrainConnectionPathPanel mp={mp} model={m} />');
    expect(route).not.toContain('id="mp-report-thinking-graph"');
    expect(person).not.toContain('<TabsContent value="core"');
    // Keep the three-page Quick report short; 3D scene is not printable.
    expect(route).toContain('className="ms-report-section no-print"');
    expect(route).toContain('{quick ?');
    for(const isIntel of [false, true]) {
      expect(reportSectionLinks(isIntel, false, true, true).some(s => s.id === "mp-report-brain-paths")).toBe(true);
    }
    expect(reportSectionLinks(false, true, true, true).some(s => s.id === "mp-report-brain-paths")).toBe(false);
  });
});
