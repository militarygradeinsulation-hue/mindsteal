import { describe, expect, it } from "vitest";
import { mergeAutofillResearch } from "./autofill-result-merge";
import type { AutofillResult } from "./autofill.functions";

const url = "https://publisher.example.org/interviews/morgan";
const preview = { url, kind: "article" as const, title: "Search result corroboration: Morgan Example",
  evidenceClass: "search_excerpt" as const, excerpts: ["A publisher search description about Morgan Example."] };
const page = { url, kind: "article" as const, title: "Interview with Morgan Example",
  evidenceClass: "page" as const, excerpts: ["Morgan Example described how the team changed the procurement process and delivered the project."] };
const fixture = (sources: AutofillResult["sources"]): AutofillResult => ({
  ok: true, name: "Morgan Example", role: "", company: "", headline: "", about: "", posts: [],
  sources, searched: sources.length, dossier: null, photoUrl: null,
  researchStats: { discovered: sources.length, attributed: sources.length, forReview: 0,
    analyzed: 0, queries: 4, analysisStatus: "source_only" },
});
describe("full-research stage preserves earlier capture", () => {
  it("promotes a preview to a full retrieved publisher page", () => {
    const result = mergeAutofillResearch(fixture([preview]), {
      ...fixture([page]), researchStats: {
        discovered: 1, attributed: 1, forReview: 0, analyzed: 1, queries: 22, analysisStatus: "complete",
      },
    });
    expect(result.sources).toEqual([page]);
    expect(result.researchStats?.analysisStatus).toBe("complete");
    expect(result.researchStats?.queries).toBe(26);
  });

  it("keeps earlier full pages when later scan returns unrelated results or blocked previews", () => {
    const otherPage = { ...page, url: "https://other.example.net/morgan", title: "Other interview" };
    const result = mergeAutofillResearch(fixture([page]), fixture([preview, otherPage]));
    expect(result.sources).toHaveLength(2);
    expect(result.sources.find(x => x.url === url)).toEqual(page);
    expect(result.sources.some(x => x.url === otherPage.url)).toBe(true);
  });

  it("never merges a different person's results into the same scan", () => {
    const first = fixture([page]);
    const different = { ...fixture([preview]), name: "Different Person" };
    expect(mergeAutofillResearch(first, different)).toBe(first);
  });

  it("keeps verified quotes from both passes without doubling a cited passage", () => {
    const fact = {
      sourceUrl: url, sourceTitle: "Interview with Morgan", kind: "communication" as const,
      quote: "Morgan described a documented change to a public project.", basis: "source_quote" as const,
    };
    const first = { ...fixture([page]),
      graphEvidence: { engine: "local" as const, pages: 1, facts: [fact] } };
    const deep = { ...fixture([preview]),
      graphEvidence: { engine: "local" as const, pages: 1,
        facts: [fact, { ...fact, quote: "Morgan described the outcome of a second project." }] } };
    const result = mergeAutofillResearch(first, deep);
    expect(result.graphEvidence?.facts).toHaveLength(2);
    expect(result.graphEvidence?.pages).toBe(1);
  });
});
