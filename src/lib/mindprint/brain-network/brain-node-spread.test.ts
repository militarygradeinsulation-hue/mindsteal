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
    expect(first.y).toBeCloseTo(0.15, 3);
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
    // Restore the original rotating side/three-quarter camera, not top down.
    expect(canvas).toContain("camera.up.set(0, 1, 0)");
    expect(canvas).toContain("camera.position.set(-0.25, 0.15, initialDistance)");
    expect(canvas).toContain("brainRootRef.current.rotation.y += delta * 0.14");
    expect(canvas).toContain("autoRotateRef.current && !reducedMotionRef.current");
  });
  it("keeps brain descriptions direct rather than repeating scenario/test caveats", () => {
    const source = readFileSync(new URL("../thinking-graph.ts", import.meta.url), "utf8");
    expect(source).not.toContain("This is a scenario to test");
    expect(source).not.toContain("test competing explanations");
    expect(source).toContain("Select a node to see why and its source");
  });

  it("embeds the public nodes at varied depths inside both actual brain hemispheres", async () => {
    const { publicBrainIllustration } = await import("./public-illustration");
    const { brainSDF } = await import("./brainGeometry");
    const positions = [...spreadBrainNodePositions(publicBrainIllustration.nodes).values()];
    expect(positions).toHaveLength(48);
    expect(Math.max(...positions.map(p => p.x)) - Math.min(...positions.map(p => p.x))).toBeGreaterThan(3.1);
    expect(Math.max(...positions.map(p => p.y)) - Math.min(...positions.map(p => p.y))).toBeGreaterThan(1.25);
    expect(Math.max(...positions.map(p => p.z)) - Math.min(...positions.map(p => p.z))).toBeGreaterThan(2.0);
    // Medial nodes near the midline still belong to a real hemisphere.
    expect(positions.filter(p => p.z < 0).length).toBeGreaterThanOrEqual(23);
    expect(positions.filter(p => p.z > 0).length).toBeGreaterThanOrEqual(23);
    // Each hemisphere separately covers the anterior/posterior length.
    for (const side of [-1, 1]) {
      const half = positions.filter(p => p.z * side > 0.25);
      expect(Math.max(...half.map(p => p.x)) - Math.min(...half.map(p => p.x))).toBeGreaterThan(2.7);
    }
    expect(new Set(positions.map(p => p.x.toFixed(2))).size).toBeGreaterThan(32);
    expect(new Set(positions.map(p => p.z.toFixed(2))).size).toBeGreaterThan(32);
    const depths = positions.slice(1).map(p => -brainSDF(p.x, p.y, p.z, false));
    // Test the real anatomical signed distance, not a fake exterior offset.
    expect(depths.every(d => d > 0.04)).toBe(true);
    expect(depths.filter(d => d >= 0.34).length).toBeGreaterThanOrEqual(7);
    expect(depths.filter(d => d >= 0.18 && d < 0.34).length).toBeGreaterThanOrEqual(7);
    expect(depths.filter(d => d < 0.18).length).toBeGreaterThanOrEqual(7);
    for (const point of positions) {
      expect(brainSDF(point.x, point.y, point.z, false)).toBeLessThan(0.035);
    }
  });
});
