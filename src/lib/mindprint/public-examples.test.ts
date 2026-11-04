import { describe, expect, it } from "vitest";
import { getPublicExample, PUBLIC_EXAMPLES } from "./public-examples";

describe("public example Mindprints", () => {
  it("offers four unique clickable public examples", () => {
    expect(PUBLIC_EXAMPLES).toHaveLength(4);
    expect(new Set(PUBLIC_EXAMPLES.map(p => p.slug)).size).toBe(4);
    expect(PUBLIC_EXAMPLES.map(p => p.name)).toEqual([
      "Alex Hormozi", "Codie Sanchez", "Gary Vaynerchuk", "Justin Welsh"
    ]);
  });
  it("includes portraits, cited careers, and six distinct lenses", () => {
    for (const example of PUBLIC_EXAMPLES) {
      expect(getPublicExample(example.slug)?.name).toBe(example.name);
      expect(example.portrait.startsWith("https://")).toBe(true);
      expect(example.experience.length).toBeGreaterThan(0);
      expect(example.sources.length).toBeGreaterThan(0);
      expect(example.sources.every(s => s.url.startsWith("https://"))).toBe(true);
      expect(example.lenses.map(l => l.lens)).toEqual([
        "Language", "Communication", "Decisions", "Trust", "Priorities", "Contradictions"
      ]);
    }
  });
  it("does not invent missing education", () => {
    expect(getPublicExample("gary-vaynerchuk")?.education).toEqual([]);
    expect(getPublicExample("justin-welsh")?.education).toEqual([]);
    expect(getPublicExample("unknown")).toBeUndefined();
  });
});
