import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { reportSectionLinks } from "../../../components/mp/web-report-navigator";

const route = readFileSync(new URL("../../../routes/reports.$id.tsx", import.meta.url), "utf8");
const scan = readFileSync(new URL("../../../routes/_app.scan.tsx", import.meta.url), "utf8");
const person = readFileSync(new URL("../../../routes/_app.mindprints.$id.tsx", import.meta.url), "utf8");

describe("Brain connection paths in every saved Mindprint", () => {
  it("automatically opens each saved scan in the unified research intelligence workspace", () => {
    expect(scan).toContain('navigate({ to: "/mindprints/$id", params: { id: pending.id }, search: { view: resumeAfterSave ? "resume" : "intelligence" } })');
    expect(person).toContain('view === "brain" ? "brain" : "model"');
    expect(person).toContain('openRequest={view==="intelligence"?1:0}');
    expect(person).toContain('<BrainConnectionPathPanel mp={mp} model={m} />');
  });
  it("renders distinct 2D Mind Map and 3D Brain views, never nested inside one another", () => {
    const panel = readFileSync(new URL("../../../components/mp/brain-connection-path-panel.tsx", import.meta.url), "utf8");
    expect(panel).not.toContain("<ThinkingGraphPanel");
    expect(panel).not.toContain("Open the complete 2D evidence connection graph");
    expect(person).toContain('<ThinkingGraphPanel mp={mp} model={m} />');
    expect(person).toContain('<TabsContent value="mindmap"');
    expect(person).toContain('<TabsContent value="brain"');
    expect(route).toContain('<ThinkingGraphPanel mp={mp} model={m} expanded={!shared} />');
    expect(route).toContain('connectionView === "mindmap"');
    expect(route).toContain('connectionView === "brain"');
  });
  it("defaults to the original white anatomical brain while retaining the evidence map", () => {
    const panel=readFileSync(new URL("../../../components/mp/brain-connection-path-panel.tsx",import.meta.url),"utf8");
    expect(panel).toContain('useState<"evidence"|"webgl">("webgl")');
    expect(panel).toContain('useState<"bw-stencil" | "adobe-glow" | "light-stencil">("bw-stencil")');
    expect(panel).toContain('<BrainCanvas profile={displayProfile}');
    expect(panel).toContain('resetCameraTrigger={cameraTick} fitViewport');
    expect(panel).not.toContain("threeReady");
    expect(panel).not.toContain('getContext("webgl2")');
    const brain=readFileSync(new URL("../../../components/mp/brain-network/BrainCanvas.tsx",import.meta.url),"utf8");
    const software=readFileSync(new URL("../../../components/mp/brain-network/AnatomicalCanvas2D.tsx",import.meta.url),"utf8");
    expect(brain).toContain("<AnatomicalCanvas2D {...props}/>");
    expect(brain).toContain('webglcontextlost');
    expect(software).toContain("generateAnatomicalBrainNetwork(1)");
    expect(software).toContain("spreadBrainNodePositions(profile.nodes)");
    expect(software).toContain("net.coreLinePositions");
    expect(software).not.toContain("EvidenceBrain");
    expect(panel).toContain('<BrainGraphicsBoundary');
    expect(panel).toContain('<EvidenceBrain nodes={visualNodes} edges={visualEdges}');
  });
  it("shows source-scoped 3D connection paths in full and intel report bodies", () => {
    expect(route).toContain('id="mp-report-connection-views"');
    expect(route).toContain('<BrainConnectionPathPanel mp={mp} model={m} />');
    expect(route).not.toContain('id="mp-report-brain-paths"');
    expect(person).not.toContain('<TabsContent value="core"');
    // Keep the three-page Quick report short; 3D scene is not printable.
    expect(route).toContain('className="ms-report-section no-print"');
    expect(route).toContain('{quick ?');
    for(const isIntel of [false, true]) {
      expect(reportSectionLinks(isIntel, false, true, true).some(s => s.id === "mp-report-connection-views")).toBe(true);
    }
    expect(reportSectionLinks(false, true, true, true).some(s => s.id === "mp-report-connection-views")).toBe(false);
  });
});
