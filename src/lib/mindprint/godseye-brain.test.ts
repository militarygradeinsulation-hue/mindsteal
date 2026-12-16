import { describe, expect, it } from "vitest";
import { godsEyeBrain } from "./godseye-brain";
import { buildIntelligenceScene } from "./intelligence-view";
import { sampleProfile } from "../../../tests/report-ui/intelligence-view-sample";
import type { Mindprint } from "./types";
const mindprint = sampleProfile as unknown as Mindprint;

describe("Omni View brain live data", () => {
  it("uses only the Mindprint's own source-traceable records, placed in zones", () => {
    const live = godsEyeBrain(mindprint, new Date("2026-12-15T12:00:00Z"));
    const scene = buildIntelligenceScene(mindprint, []);
    expect(live.nodes[0].id).toBe("core");
    expect(live.nodes.length - 2).toBe(Math.min(46, scene.records.filter((r) => r.provenance !== "synthetic demo").length));
    expect(live.subject).toBe(mindprint.subject.name.toUpperCase());
    expect(live.nodes[1].id).toBe("intake");
    for (const n of live.nodes.slice(2)) {
      expect(scene.records.some((r) => r.id === n.id)).toBe(true);
      expect(n.read).toMatch(/Lit by/);
      expect(Math.abs(n.p[0])).toBeLessThan(1.2);
    }
    const ids = new Set(live.nodes.map((n) => n.id));
    expect(live.links.every(([a, b]) => ids.has(a) && ids.has(b))).toBe(true);
    expect(JSON.stringify(live)).not.toMatch(/Dana Whitfield|Northline Freight|Keystone 3PL/);
  });
});
it("writes the sample's live payload for the browser check", async () => {
  const { writeFileSync } = await import("node:fs");
  if (process.env.GEV_DUMP) writeFileSync(process.env.GEV_DUMP, JSON.stringify({ ...godsEyeBrain(mindprint), name: mindprint.subject.name, maxYear: 2026, back: "/" }));
});
