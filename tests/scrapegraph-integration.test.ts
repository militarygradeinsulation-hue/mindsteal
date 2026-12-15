import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const src = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

describe("additive ScrapeGraphAI integration", () => {
  it("leaves Perplexity, the free reader, Firecrawl and Scrape.do in place", () => {
    const provider = src("src/lib/mindprint/public-research-provider.server.ts");
    expect(provider).toContain('searchPerplexity(');
    expect(provider).toContain('retrievePublicResearchPage(');
    expect(provider).toContain('readWithScrapeDo(');
    expect(provider).toContain('readWithPublicReader(');
    expect(provider).toContain('"https://api.firecrawl.dev/v2"');
  });

  it("adds verified graph evidence without replacing the existing dossier", () => {
    const fn = src("src/lib/mindprint/autofill.functions.ts");
    expect(fn).toContain("const graphEvidence = await extractResearchGraph(");
    expect(fn).toContain("const x = await extract(docs, data.url, aiKey)");
    expect(fn).toContain("graphEvidence, researchStats:");
    expect(fn).toContain("const cached = await cachedPublicPage(cacheOwner, safe)");
    expect(fn).toContain("await savePublicPage(cacheOwner, safe, text)");
  });

  it("offers explicit refresh and persists graph citations with the Mindprint", () => {
    const scan = src("src/routes/_app.scan.tsx");
    const detail = src("src/routes/_app.mindprints.$id.tsx");
    expect(scan).toContain("Sync & Research Again");
    expect(scan).toContain("Verified research graph");
    expect(scan).toContain("researchGraph: filled?.graphEvidence");
    expect(detail).toContain("forceRefresh: true");
    expect(detail).toContain("researchGraph: result.graphEvidence ?? current.researchGraph");
    expect(detail).toContain("<ResearchGraphPanel graph={mp.researchGraph} />");
  });

  it("connects source-verified graph quotes to the actual scan readiness and save inputs", () => {
    const scan = src("src/routes/_app.scan.tsx");
    const autofill = src("src/lib/mindprint/autofill.functions.ts");
    expect(scan).toContain("readyAutofillSources(result.sources, result.graphEvidence)");
    expect(scan).toContain("const readyExpansions = expansions.filter(isUsableScanExpansion)");
    expect(scan).toContain("readyExpansions.map((e) => ADAPTERS[6].ingest");
    expect(scan).toContain('disabled={running || filling || (!hasContent && !pendingScan.current)}');
    expect(autofill).toContain('attributed.evidenceClass !== "page"');
  });

  it("keeps the external Python worker strictly optional and local", () => {
    const bridge = src("src/lib/mindprint/scrapegraph-bridge.server.ts");
    const python = src("tools/scrapegraphai_worker.py");
    expect(bridge).toContain('SCRAPEGRAPHAI_ENABLED !== "on"');
    expect(bridge).toContain("localOllama()");
    expect(bridge).toContain('extractResearchGraph(');
    expect(bridge).toContain('mergeResearchGraph(baseline, candidates, documents)');
    expect(bridge).toContain("MAX_TIMEOUT = 15_000");
    expect(python).toContain("from scrapegraphai.graphs import SmartScraperGraph");
    expect(python).toContain("source=str(source)");
  });

  it("stores cache only through a service-role backend with RLS enabled", () => {
    const migration = src("supabase/migrations/20261111140000_mindprint_research_cache.sql");
    expect(migration).toContain("enable row level security");
    expect(migration).toContain("revoke all on public.mindprint_research_cache from anon, authenticated");
    expect(migration).toContain("grant select, insert, update, delete on public.mindprint_research_cache to service_role");
  });
});
