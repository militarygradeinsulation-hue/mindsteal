import { describe, expect, it } from "vitest";
import { INFER_MIN, inferDates, inferHypotheses, inferLabel, inferLayers, inferMindprint, inferSpan, inferTraits, layersOf, traitKeyOf, type InferUnit } from "./omni-infer";

// Synthetic, non-personal sentences only (example.org). No real person, company or quote.
const now = new Date("2026-12-16T00:00:00Z");
const u = (id: string, text: string, extra: Partial<InferUnit> = {}): InferUnit => ({ id, text, host: "example.org", url: "https://example.org/" + id, name: "Example " + id, ...extra });

describe("layersOf / inferLayers", () => {
  it("puts one text into every layer its wording fits", () => {
    const l = layersOf("As founder I decided to launch the platform because clients asked for it.");
    expect(l).toEqual(expect.arrayContaining(["history", "decisions", "work", "business"]));
  });
  it("returns nothing for neutral text", () => {
    expect(layersOf("The weather was mild.")).toEqual([]);
    expect(inferLayers([u("x", "The weather was mild.")])).toEqual({});
  });
  it("counts units per layer with a probability over the threshold and verbatim cites", () => {
    const units = [u("a", "I spoke on a podcast about our launch."), u("b", "She wrote a newsletter post on pricing."), u("c", "Plain text.")];
    const r = inferLayers(units);
    expect(r.communication?.value).toBe(2);
    expect(r.communication?.ids).toEqual(expect.arrayContaining(["a", "b"]));
    expect(r.communication!.p).toBeGreaterThanOrEqual(INFER_MIN);
    for (const c of r.communication!.cites) expect(units.map(x => x.text)).toContain(c.text);
  });
  it("skips units already confirmed in that layer", () => {
    const units = [u("a", "I spoke on a podcast."), u("b", "She wrote a blog post.")];
    expect(inferLayers(units, (x, layer) => x.id === "a" && layer === "communication").communication?.value).toBe(1);
  });
});

describe("inferHypotheses", () => {
  const units = [
    u("a", "We grew revenue 30% for our clients.", { voice: true }),
    u("b", "Customers saw a 2x lift in one quarter.", { voice: true }),
    u("c", "The weather was mild."),
  ];
  it("needs at least two quotes per pattern and cites them verbatim", () => {
    const h = inferHypotheses(units);
    expect(h.length).toBeGreaterThan(0);
    for (const x of h) {
      expect(x.cites.length).toBeGreaterThanOrEqual(2);
      expect(x.p).toBeGreaterThanOrEqual(INFER_MIN);
      expect(x.code).toMatch(/^IH\d+$/);
      expect(x.key.startsWith("inf:")).toBe(true);
      for (const c of x.cites) expect(units.map(y => y.text)).toContain(c.text);
    }
    expect(h.find(x => x.key === "inf:numbers")).toBeTruthy();
  });
  it("drafts nothing from a single quote", () => {
    expect(inferHypotheses([units[0]])).toEqual([]);
  });
});

describe("inferDates / inferSpan", () => {
  it("prefers stated phrasing, then bare years, tenure and publication year", () => {
    const d = inferDates([
      u("a", "Since 2012 the team has grown."),
      u("b", "A turning point came in 2018 for the shop."),
      u("c", "After 5 years of building tools.", { year: 2020 }),
      u("d", "No year here.", { year: 2023 }),
      u("e", "No year and no source date."),
    ], now);
    const by = Object.fromEntries(d.map(x => [x.unit.id, x]));
    expect(by.a).toMatchObject({ value: 2012, kind: "stated", p: 80 });
    expect(by.b).toMatchObject({ value: 2018, kind: "stated" });
    expect(by.c).toMatchObject({ value: 2015, kind: "tenure" });
    expect(by.d).toMatchObject({ value: 2023, kind: "published" });
    expect(by.e).toBeUndefined();
    expect(d.map(x => x.value)).toEqual([...d.map(x => x.value)].sort((a, b) => a - b));
    expect(inferSpan(d)?.value).toEqual([2012, 2023]);
  });
  it("ignores future years", () => {
    expect(inferDates([u("a", "Since 2099 we plan to grow.")], now)).toEqual([]);
  });
});

describe("inferTraits", () => {
  it("places traits from quoted language", () => {
    const t = inferTraits([
      u("a", "We will ship it. Our team must deliver.", { voice: true }),
      u("b", "We always measure 20% gains. Our data proves it.", { voice: true }),
      u("c", "We never wait. Our team decided now.", { voice: true }),
    ]);
    expect(t.voice!.value).toBeGreaterThan(50);
    expect(t.directness!.value).toBeLessThan(50);
    expect(t.length!.value).toBeLessThan(50);
    for (const x of Object.values(t)) expect(x!.p).toBeGreaterThanOrEqual(INFER_MIN);
  });
  it("returns nothing for too little language", () => {
    expect(inferTraits([u("a", "Hello.")])).toEqual({});
  });
  it("maps PRINT row labels to trait keys", () => {
    expect(traitKeyOf("DIRECT")).toBe("directness");
    expect(traitKeyOf("NOPE")).toBeUndefined();
  });
});

describe("inferMindprint", () => {
  it("is deterministic and does not mutate its input", () => {
    const units = [u("a", "Since 2016 we help clients grow with data."), u("b", "Our customers grew 25% in 2021."), u("c", "We built tools our team trusts.")];
    const copy = JSON.stringify(units);
    expect(JSON.stringify(inferMindprint(units, now))).toBe(JSON.stringify(inferMindprint(units, now)));
    expect(JSON.stringify(units)).toBe(copy);
  });
  it("formats the label", () => {
    expect(inferLabel(71.6)).toBe("INFERRED · 72%");
  });
});
