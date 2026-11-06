import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { spreadBrainNodePositions } from "./brain-node-layout";

describe("Mindprint Brain workspace and node spacing", () => {
  it("spreads overlapping markers without changing the input or the thinking core", () => {
    const input = [
      { id: "core", x: -0.45, y: -0.03, z: 0.48 },
      ...Array.from({ length: 18 }, (_, i) => ({
        id: "thinking:" + i, x: -0.4 + (i % 3) * 0.02,
        y: 0.0 + (i % 5) * 0.01, z: 0.7,
      })),
    ];
    const original = JSON.parse(JSON.stringify(input));
    const first = spreadBrainNodePositions(input);
    expect(input).toEqual(original);
    expect(spreadBrainNodePositions(input)).toEqual(first);
    expect(first[0]).toEqual(input[0]);
    expect(new Set(first.slice(1).map(n => n.x.toFixed(2) + "," + n.y.toFixed(2))).size).toBeGreaterThan(15);
    for (const node of first) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
      expect(node.x).toBeGreaterThanOrEqual(-1.95);
      expect(node.x).toBeLessThanOrEqual(1.95);
      expect(node.z).toBe(input.find(item => item.id === node.id)?.z);
    }
  });
  it("provides expanded view, readable label spacing and resize awareness", () => {
    const panel = readFileSync(new URL("../../../components/mp/brain-connection-path-panel.tsx", import.meta.url), "utf8");
    const canvas = readFileSync(new URL("../../../components/mp/brain-network/BrainCanvas.tsx", import.meta.url), "utf8");
    expect(panel).toContain('setExpandedView(x => !x)');
    expect(panel).toContain("xl:h-[76vh]");
    expect(panel).toContain("Why · Source");
    expect(canvas).toContain("new ResizeObserver(handleResize)");
    expect(canvas).toContain("showAllLabelsRef.current");
    expect(canvas).toContain("Spaced labels");
    expect(canvas).toContain("visible.has(label.id)");
  });
});
