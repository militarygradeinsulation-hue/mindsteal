import { expect, it } from "vitest";
import {
  sampleProfile,
  linkedReports,
} from "../../../tests/report-ui/intelligence-view-sample";
import {
  buildIntelligenceScene,
  defaultSceneFilter,
} from "./intelligence-view";
import { buildSpatialScene } from "./spatial-investigation";
import {
  arrange,
  blend,
  focusOrbit,
  sceneQuestion,
  yearBands,
} from "./scene-layout";
const rows = buildIntelligenceScene(sampleProfile, linkedReports).records;
const scene = buildSpatialScene(rows, defaultSceneFilter(), 0, null);
it("changes the projection without manufacturing relationships", () => {
  for (const mode of ["Orbit", "Layers", "By year"] as const) {
    const layout = arrange(scene, rows, mode, 1);
    expect(layout.edges).toEqual(scene.edges);
    expect(layout.nodes.map((n) => n.id)).toEqual(scene.nodes.map((n) => n.id));
    expect(
      layout.nodes.every((n) => Object.values(n.point).every(Number.isFinite)),
    ).toBe(true);
  }
});
it("interpolates in three dimensions and preserves endpoints", () => {
  const start = { x: 0, y: 2, z: 3 },
    end = { x: 100, y: 0, z: -3 };
  expect(blend(start, end, 0)).toEqual(start);
  expect(blend(start, end, 0.5)).toEqual({ x: 50, y: 1, z: 0 });
  expect(blend(start, end, 1)).toEqual(end);
});
it("centers the selected record and separates its source", () => {
  const link = scene.edges.find((e) => e.kind === "capture")!;
  const focused = focusOrbit(scene, link.a, [link.a, link.b], 1);
  expect(focused.nodes.find((n) => n.id === link.a)?.point).toEqual({
    x: 0,
    y: 0,
    z: 0,
  });
  expect(focused.nodes.find((n) => n.id === link.b)?.point.x).toBeLessThan(
    -0.5,
  );
  expect(focused.edges).toEqual(scene.edges);
});
it("includes only professional evidence in assistant drafts", () => {
  const question = sceneQuestion(rows);
  expect(question).toContain("Example");
  expect(question).not.toContain("invented an unsupported");
  expect(question.length).toBeLessThan(2300);
  expect(
    sceneQuestion(
      rows.filter((r) => ["business", "review", "sources"].includes(r.layer)),
    ),
  ).toBe("");
  expect(
    sceneQuestion(rows.map((r) => ({ ...r, provenance: "synthetic demo" }))),
  ).toBe("");
});
it("preserves the count of dated records when split by layer", () => {
  const bands = yearBands(rows);
  expect([...bands.values()].reduce((n, b) => n + b.total, 0)).toBe(
    rows.filter((r) => r.year !== null).length,
  );
  expect(bands.get(2020)?.description).toContain("Career");
  expect(bands.get(2020)?.background).toContain("linear-gradient");
});

it("keeps the coordinates of existing nodes through inspection, filtering and paging", () => {
  const focus = rows.find((r) => r.layer === "decisions")!;
  const records = [
    ...rows,
    ...Array.from({ length: 20 }, (_, i) => ({
      ...focus,
      id: "extra" + i,
      year: 2001 + i,
    })),
  ];
  const filter = defaultSceneFilter();
  const before = buildSpatialScene(records, filter, 0, null, [], true);
  const selected = buildSpatialScene(
    records,
    { ...filter, focus: "decisions" },
    1,
    "extra10",
    [],
    true,
  );
  const filtered = buildSpatialScene(
    records.filter((r) => r.layer === "decisions"),
    { ...filter, layers: ["decisions"] },
    0,
    null,
    [],
    true,
  );
  for (const mode of ["Orbit", "Layers", "By year"] as const) {
    const a = arrange(before, records, mode, 1.2);
    for (const graph of [selected, filtered]) {
      const b = arrange(graph, records, mode, 1.2);
      const common = a.nodes.filter((n) =>
        b.nodes.some((other) => other.id === n.id),
      );
      expect(common.length).toBeGreaterThan(1);
      for (const node of common)
        expect(b.nodes.find((n) => n.id === node.id)?.point).toEqual(
          node.point,
        );
    }
  }
});
