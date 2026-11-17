import { describe, expect, it } from "vitest";
import { isUsableScanExpansion, readyAutofillSources } from "./scan-evidence-bridge";
import type { AutofillSource } from "./autofill.functions";
import type { ResearchGraphResult } from "./scrapegraph-evidence";

const pageUrl = "https://podcasts.apple.com/us/podcast/episode-46-person-example/id123456";
const preview: AutofillSource = {
  kind: "linkedin", title: "Search result corroboration: Person Example",
  url: "https://www.linkedin.com/in/person-example",
  excerpts: ["Person Example, project coordinator. LinkedIn search result snippet."],
  evidenceClass: "search_excerpt",
};
const article: AutofillSource = {
  kind: "article", title: "Name + company corroborated: Interview with Person Example",
  url: "https://publisher.example.com/interviews/person-example",
  excerpts: ["Person Example led the project and explained the organization's design choices in an interview."],
  evidenceClass: "page",
};
const graph: ResearchGraphResult = {
  engine: "local", pages: 1, facts: [
    { kind: "organization", quote: "Our guest Person Example joins this episode to discuss working together on a major public project.",
      basis: "source_quote", sourceTitle: "Person Example project interview", sourceUrl: pageUrl },
    { kind: "business", quote: "The team improved internal coordination and planned the new project with several independent departments.",
      basis: "source_quote", sourceTitle: "Person Example project interview", sourceUrl: pageUrl },
    { kind: "other", quote: "![Image](https://podcasts.apple.com/assets/artwork.gif) ![](https://example.org/image.png) Example",
      basis: "source_quote", sourceTitle: "Person Example project interview", sourceUrl: pageUrl },
  ],
};

describe("Scan graph-to-evidence handoff", () => {
  it("lets an identity-verified research graph supply quoted context when only search preview sources remain", () => {
    const results = readyAutofillSources([preview], graph);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      url: pageUrl, auto: true, type: "podcast_transcript",
    });
    expect(results[0].name).toContain("Verified quoted excerpts:");
    expect(results[0].text).toContain("Our guest Person Example");
    expect(results[0].text).toContain("team improved internal coordination");
    expect(results[0].text).not.toContain("artwork.gif");
    expect(isUsableScanExpansion(results[0])).toBe(true);
  });

  it("prefers full original publisher text and does not append duplicate graph quotes to it", () => {
    const samePage = { ...article, url: pageUrl };
    const results = readyAutofillSources([preview, samePage], graph);
    expect(results).toHaveLength(1);
    expect(results[0].text).toBe(samePage.excerpts[0]);
    expect(results[0].name).not.toContain("Verified quoted excerpts:");
  });

  it("never enables analysis from search snippets or unsupported graph details alone", () => {
    expect(readyAutofillSources([preview])).toEqual([]);
    expect(readyAutofillSources([preview], { ...graph, pages: 0 })).toEqual([]);
    expect(readyAutofillSources([preview], { ...graph, facts: [] })).toEqual([]);
    expect(isUsableScanExpansion({ name: "Search result corroboration: Person Example", text: preview.excerpts[0], auto: true })).toBe(false);
  });

  it("requires literal source-quoted facts from public URLs and a retrieved page", () => {
    const malformed: ResearchGraphResult = {
      ...graph, facts: [
        { ...graph.facts[0], basis: "source_quote", sourceUrl: "http://10.1.2.3/private" },
        { ...graph.facts[0], sourceUrl: "https://publisher.example.com/?token=secret" },
        { ...graph.facts[0], quote: "Short" },
        { ...graph.facts[0], quote: "Only six unsupported words entered without verification.", basis: "source_quote" },
      ],
    };
    // A quote with a valid page and quote provenance can be used; malformed
    // or private sources are never allowed through.
    expect(readyAutofillSources([], malformed)).toHaveLength(1);
    const allBad = { ...malformed, facts: malformed.facts.slice(0, 3) };
    expect(readyAutofillSources([], allBad)).toEqual([]);
  });

  it("keeps separate full pages without importing preview-only pages", () => {
    const reports = readyAutofillSources([
      preview,
      { ...article, evidenceClass: "page" },
      { ...article, title: "Search result corroboration: Interview", evidenceClass: "search_excerpt" },
    ]);
    expect(reports).toHaveLength(1);
    expect(reports[0].text).toBe(article.excerpts[0]);
  });
});
