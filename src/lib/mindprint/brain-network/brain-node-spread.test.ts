import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { MindprintNode } from "./types";
import { spreadBrainNodePositions } from "./brain-node-spread";

function node(i: number): MindprintNode {
  return {
    id: "n:" + i, label: "Pattern " + i, category: "How they think",
    significance: i === 0 ? "Core" : "Medium",
    x: 0.25, y: 0.15, z: 0.65, description: "Cited pattern",
    citations: 1, connections: [],
  };
}

describe("expanded 3D Brain layout", () => {
  it("separates overlapping nodes without changing their content or identities", () => {
    const nodes = Array.from({ length: 18 }, (_, i) => node(i));
    const before = JSON.stringify(nodes);
    const spaced = spreadBrainNodePositions(nodes);
    expect(spaced.size).toBe(18);
    expect(JSON.stringify(nodes)).toBe(before);
    const points = [...spaced.values()];
    const xSpread = Math.max(...points.map(p => p.x)) - Math.min(...points.map(p => p.x));
    const zSpread = Math.max(...points.map(p => p.z)) - Math.min(...points.map(p => p.z));
    expect(xSpread).toBeGreaterThan(2.5);
    expect(zSpread).toBeGreaterThan(1.5);
    expect(points.filter(p => p.x < -0.3).length).toBeGreaterThan(4);
    expect(points.filter(p => p.x > 0.3).length).toBeGreaterThan(4);
    const first = spaced.get("n:0")!;
    expect(first.x).toBeCloseTo(0.25, 3);
    expect(first.y).toBeGreaterThan(0.5);
  });
  it("stays stable when input order changes", () => {
    const nodes = Array.from({ length: 24 }, (_, i) => node(i));
    const first = spreadBrainNodePositions(nodes);
    const second = spreadBrainNodePositions(nodes.reverse());
    for (const [id, pos] of first) {
      const other = second.get(id)!;
      expect(pos.distanceTo(other)).toBeLessThan(0.00001);
    }
  });
  it("allocates fullscreen display and responds to container resize", () => {
    const panel = readFileSync(new URL("../../../components/mp/brain-connection-path-panel.tsx", import.meta.url), "utf8");
    const canvas = readFileSync(new URL("../../../components/mp/brain-network/BrainCanvas.tsx", import.meta.url), "utf8");
    expect(panel).toContain('aria-label={expanded ? "Exit full-screen Brain" : "Expand Brain to full screen"}');
    expect(panel).toContain("h-[100dvh]");
    expect(panel).toContain("h-[min(74vh,840px)]");
    expect(canvas).toContain("spreadBrainNodePositions(profile.nodes)");
    expect(canvas).toContain("new ResizeObserver");
    expect(canvas).toContain("maxLabels");
    // The default view must look down on both Z-sign hemispheres.
    expect(canvas).toContain("camera.up.set(1, 0, 0)");
    expect(canvas).toContain("camera.position.set(0.05, initialDistance, 0.08)");
  });
  it("keeps brain descriptions direct rather than repeating scenario/test caveats", () => {
    const source = readFileSync(new URL("../thinking-graph.ts", import.meta.url), "utf8");
    expect(source).not.toContain("This is a scenario to test");
    expect(source).not.toContain("test competing explanations");
    expect(source).toContain("Select a node to see why and its source");
  });

  it("scatters public nodes across the anatomical silhouette instead of rows or a constant front plane", async () => {
    const { publicBrainIllustration } = await import("./public-illustration");
    const { brainSDF } = await import("./brainGeometry");
    const positions = [...spreadBrainNodePositions(publicBrainIllustration.nodes).values()];
    expect(positions).toHaveLength(48);
    expect(Math.max(...positions.map(p => p.x)) - Math.min(...positions.map(p => p.x))).toBeGreaterThan(3.1);
    expect(Math.max(...positions.map(p => p.y)) - Math.min(...positions.map(p => p.y))).toBeGreaterThan(0.35);
    expect(Math.max(...positions.map(p => p.z)) - Math.min(...positions.map(p => p.z))).toBeGreaterThan(2.0);
    expect(positions.filter(p => p.z < -0.25).length).toBeGreaterThanOrEqual(23);
    expect(positions.filter(p => p.z > 0.25).length).toBeGreaterThanOrEqual(23);
    // Each hemisphere separately covers the anterior/posterior length.
    for (const side of [-1, 1]) {
      const half = positions.filter(p => p.z * side > 0.25);
      expect(Math.max(...half.map(p => p.x)) - Math.min(...half.map(p => p.x))).toBeGreaterThan(2.7);
    }
    expect(new Set(positions.map(p => p.x.toFixed(2))).size).toBeGreaterThan(32);
    expect(new Set(positions.map(p => p.z.toFixed(2))).size).toBeGreaterThan(32);
    for (const point of positions) {
      expect(brainSDF(point.x, point.y, point.z, false)).toBeLessThan(0.12);
    }
  });
});
