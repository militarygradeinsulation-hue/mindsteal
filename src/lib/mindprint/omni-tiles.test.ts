import { describe, expect, it } from "vitest";
import { displayText, tileFacts, type TileLive, type TileScreen } from "./omni-tiles";
import { omniCoverage, quoteBank } from "./omni-coverage";
import { citedQuote, provenanceGraph, type ProofGraph } from "./provenance";
import { sampleProfile } from "../../../tests/report-ui/intelligence-view-sample";
import type { Mindprint } from "./types";

// Synthetic fixture only (example.org sources, invented "Example" names). No real person.
const mp = sampleProfile as Mindprint;
const now = new Date("2026-12-16T00:00:00Z");
const SCREENS: TileScreen[] = ["lock", "brain", "rehearse", "arc", "print", "lab", "voice", "tide", "mirror"];

/** Minimal live payload: only the fields tileFacts reads. Values are invented counts, not a person. */
const live = {
  nodes: [{}, {}, {}, {}, {}],
  lock: { subjectLine: "Synthetic", kept: 3, cut: 2, blocked: 0, lock: "0.64", sources: [] },
  lab: { h: [{ code: "H1", key: "h1", short: "a", claim: "a", p: 72, out: "yes", test: "" }, { code: "H2", key: "h2", short: "b", claim: "b", p: 40, out: null, test: "" }] },
  print: { dims: [{ known: true }, { known: false }], calib: { conf: 1, total: 2 } },
  voice: { rules: [{}, {}] }, rehearsal: { seg: [{ k: "open", opts: [{ r: "g" }] }, { k: "ask", opts: [{ r: "a" }] }] },
  arc: { y0: 2019, y1: 2024, rec: [], eras: [] }, tide: null, mirror: null,
} as unknown as TileLive;

describe("displayText", () => {
  it("decodes numeric, hex and named entities for display", () => {
    expect(displayText("it&#x2019;s")).toBe("it’s");
    expect(displayText("don&#x27;t")).toBe("don't");
    expect(displayText("don&#39;t")).toBe("don't");
    expect(displayText("we&rsquo;re &amp; you&rsquo;re")).toBe("we’re & you’re");
    expect(displayText("double &amp;#x2019; encoded")).toBe("double ’ encoded");
  });
  it("leaves plain text, unknown entities and invalid code points unchanged", () => {
    expect(displayText("plain text, 18% & more")).toBe("plain text, 18% & more");
    expect(displayText("&bogus; &#xD800;")).toBe("&bogus; &#xD800;");
    expect(displayText(undefined)).toBe("");
  });
  it("never changes the stored string", () => {
    const stored = "it&#x2019;s";
    displayText(stored);
    expect(stored).toBe("it&#x2019;s");
  });
});

describe("citedQuote", () => {
  const g: ProofGraph = {
    sources: [{ id: "s1", host: "example.org", url: "https://example.org/a", name: "Example talk", type: "talk", date: "", quotes: 1 }],
    quotes: [{ id: "q1", text: "We ship small and often.", sourceId: "s1" }],
    claims: [{ id: "c1", key: "k1", code: "H1", kind: "hypothesis", category: "decision", claim: "Prefers small steps", p: 60, quoteIds: ["missing", "q1"], loop: { tried: 0, landed: 0, missed: 0, confirmed: 0, refuted: 0 } }],
    contradicted: 0,
  };
  it("returns the first bound quote with its source, verbatim", () => {
    expect(citedQuote(g, g.claims[0])).toEqual({ text: "We ship small and often.", host: "example.org", url: "https://example.org/a", name: "Example talk", code: "H1", claim: "Prefers small steps" });
  });
  it("returns null without a graph, claim or bound quote", () => {
    expect(citedQuote(null, g.claims[0])).toBeNull();
    expect(citedQuote(g, undefined)).toBeNull();
    expect(citedQuote(g, { ...g.claims[0], quoteIds: ["missing"] })).toBeNull();
  });
});

describe("tileFacts", () => {
  const coverage = omniCoverage(mp, null, [], now), bank = quoteBank(mp), proof = provenanceGraph(mp);
  const f = tileFacts({ mp, live, coverage, proof, bank });
  it("gives every tile three string readouts", () => {
    for (const s of SCREENS) {
      expect(f[s].stats).toHaveLength(3);
      for (const st of f[s].stats) expect(typeof st.value).toBe("string");
    }
  });
  it("reads counts straight from the saved records", () => {
    const v = (s: TileScreen, label: string) => f[s].stats.find(x => x.label === label)?.value;
    expect(v("lock", "Identity lock")).toBe("64%");
    expect(v("lock", "Sources kept")).toBe("3");
    expect(v("brain", "Records")).toBe("3");
    expect(v("brain", "Bound sources")).toBe(String(coverage.sources.bound));
    expect(v("lab", "Cited hypotheses")).toBe(String(coverage.hypotheses.cited));
    expect(v("lab", "Top probability")).toBe("72%");
    expect(v("lab", "Held / decided")).toBe("1/1");
    expect(v("rehearse", "Cited steps")).toBe("1/2");
    expect(v("print", "Predictions held")).toBe("1/2");
    expect(v("arc", "Span")).toBe("2019–24");
    expect(v("arc", "Undated")).toBe(String(coverage.trail.total - coverage.trail.dated));
    expect(v("tide", "Years")).toBe("—");
  });
  it("shows only quotes found word for word in a saved source, with that source", () => {
    const texts = mp.sources.map(s => s.text ?? "");
    const quotes = SCREENS.map(s => f[s].quote).filter(Boolean);
    expect(quotes.length).toBeGreaterThan(0);
    for (const q of quotes) {
      expect(texts.some(t => t.includes(q!.text))).toBe(true);
      expect(q!.host).toBeTruthy();
      expect(q!.url ?? "").not.toContain("incorrect.example");
    }
  });
  it("shows no quote rather than an unsourced one when nothing is saved", () => {
    const empty = { ...mp, sources: [], evidence: [] } as Mindprint;
    const g = tileFacts({ mp: empty, live, coverage: omniCoverage(empty, null, [], now), proof: null, bank: [] });
    for (const s of SCREENS) expect(g[s].quote).toBeNull();
  });
});
