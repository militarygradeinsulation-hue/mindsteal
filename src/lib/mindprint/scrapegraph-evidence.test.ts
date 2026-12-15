import { describe, expect, it } from "vitest";
import { localResearchGraph, mergeResearchGraph, verifiedGraphFacts } from "./scrapegraph-evidence";

const page = {
  url: "https://example.org/team/jane-example",
  title: "Jane Example | Example Manufacturing",
  text: [
    "Jane Example is the operations director at Example Manufacturing and oversees the production team.",
    "The company launched a new customer support process that improved its handoff practices.",
    "Her published interview discusses how their sales and operations teams coordinate work.",
    "Example Manufacturing provides engineering services across the national market.",
  ].join("\n\n"),
  evidenceClass: "page" as const,
};
describe("additive research graph", () => {
  it("extracts only literal, cited source text without calling other providers", () => {
    const result = localResearchGraph([page]);
    expect(result.engine).toBe("local");
    expect(result.pages).toBe(1);
    expect(result.facts.length).toBeGreaterThan(0);
    expect(result.facts.every(f => f.basis === "source_quote")).toBe(true);
    expect(result.facts.every(f => f.sourceUrl === page.url)).toBe(true);
    expect(result.facts.every(f => page.text.includes(f.quote))).toBe(true);
  });
  it("rejects invented facts, misattributed sources, and rewritten quotes", () => {
    const candidates = [
      { sourceUrl: page.url, kind: "priority", quote: "Jane Example has secret psychological motives and a guaranteed 100% conversion rate." },
      { sourceUrl: "https://example.org/other", kind: "role", quote: page.text.split("\n")[0] },
      { sourceUrl: page.url, kind: "role", quote: page.text.split("\n")[0] },
    ];
    const found = verifiedGraphFacts(candidates, [page]);
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe("role");
  });
  it("never promotes search snippets to verified first-party evidence", () => {
    const found = localResearchGraph([{ ...page, evidenceClass: "search_excerpt" }]);
    expect(found.facts).toHaveLength(0);
    expect(found.pages).toBe(0);
  });
  it("accepts only exact quotes from optional open-source ScrapeGraphAI output", () => {
    const local = localResearchGraph([page]);
    const result = mergeResearchGraph(local, [
      { sourceUrl: page.url, quote: page.text.split("\n")[2], kind: "communication" },
      { sourceUrl: page.url, quote: "This statement was invented by a model and cannot be cited.", kind: "priority" },
    ], [page]);
    expect(result.engine).toBe("scrapegraphai");
    expect(result.facts.some(f => f.kind === "communication")).toBe(true);
    expect(result.facts.every(f => page.text.includes(f.quote))).toBe(true);
  });
});
