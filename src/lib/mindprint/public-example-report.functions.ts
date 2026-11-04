import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { aetherisCrawlText } from "./aetheris-crawl.server";
import { getPublicExample } from "./public-examples";
import { fromEnrichment } from "./public-report";
import { buildModel } from "./model";
import type { ReportVersion, Mindprint } from "./types";
import { runPublicSourceEnrichment, type AutofillSource, type AutofillResult } from "./autofill.functions";

type SourceSpec = { url: string; title: string; kind: AutofillSource["kind"] };
const SOURCE_SETS: Record<string, SourceSpec[]> = {
  "alex-hormozi": [
    { url: "https://www.acquisition.com/about-alex-hormozi-acquisition", title: "Alex Hormozi — official career timeline", kind: "company_bio" },
    { url: "https://www.acquisition.com/bio-alex", title: "Alex Hormozi — Acquisition.com biography", kind: "company_bio" },
    { url: "https://www.acquisition.com/books", title: "Alex Hormozi — published works", kind: "website" },
  ],
  "codie-sanchez": [
    { url: "https://codiesanchez.com/about/", title: "Codie Sanchez — official biography", kind: "company_bio" },
    { url: "https://www.contrarianthinking.co/press", title: "Codie Sanchez — press biography", kind: "company_bio" },
    { url: "https://www.entrepreneur.com/author/codie-sanchez", title: "Codie Sanchez — authored work", kind: "article" },
  ],
  "gary-vaynerchuk": [
    { url: "https://garyvaynerchuk.com/biography/", title: "Gary Vaynerchuk — official biography", kind: "company_bio" },
    { url: "https://garyvaynerchuk.com/author/gary-vaynerchuk/", title: "Gary Vaynerchuk — authored article index", kind: "article" },
    { url: "https://garyvaynerchuk.com/blog/", title: "Gary Vaynerchuk — public writing archive", kind: "article" },
  ],
  "justin-welsh": [
    { url: "https://learn.justinwelsh.me/about", title: "Justin Welsh — official biography", kind: "company_bio" },
    { url: "https://learn.justinwelsh.me/blog", title: "Justin Welsh — Saturday Solopreneur archive", kind: "article" },
    { url: "https://www.indiehackers.com/post/surviving-solopreneurship-an-interview-with-justin-welsh-135k-mo-cdde66ca92", title: "Justin Welsh — interview", kind: "article" },
  ],
};

export type PublicExampleReport = {
  mp: Mindprint;
  report: ReportVersion;
  retrieved: number;
  attempted: number;
  limitations: string[];
};

const CACHE_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, { expires: number; result: PublicExampleReport | null }>();

/** Fetch only pre-approved HTTPS URLs: never scrape an arbitrary browser-supplied target. */
async function fetchSource(spec: SourceSpec): Promise<AutofillSource | null> {
  let text = await aetherisCrawlText(spec.url);
  if (!text && process.env.FIRECRAWL_API_KEY) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12500);
    try {
      const response = await fetch("https://api.firecrawl.dev/v2/scrape", {
        method: "POST",
        signal: ctrl.signal,
        headers: { Authorization: "Bearer " + process.env.FIRECRAWL_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ url: spec.url, formats: ["markdown"], onlyMainContent: true }),
      });
      if (response.ok) {
        const result = await response.json() as { data?: { markdown?: string }; markdown?: string };
        text = result.data?.markdown ?? result.markdown ?? null;
      }
    } catch { /* inaccessible public pages are explicitly omitted */ }
    finally { clearTimeout(timer); }
  }
  const readable = (text ?? "").replace(/\r\n?/g, "\n").trim();
  if (readable.length < 250) return null;
  return { url: spec.url, title: spec.title, kind: spec.kind, excerpts: [readable.slice(0, 14000)] };
}

async function buildExample(slug: string): Promise<PublicExampleReport | null> {
  const profile = getPublicExample(slug);
  const specs = SOURCE_SETS[slug];
  if (!profile || !specs) return null;
  const [discovery, fetched] = await Promise.all([
    runPublicSourceEnrichment("", { name: profile.name, company: profile.company }).catch(() => null),
    Promise.allSettled(specs.map(spec => fetchSource(spec))),
  ]);
  const direct = fetched.flatMap(result => result.status === "fulfilled" && result.value ? [result.value] : []);
  const sourceSet = new Map<string, AutofillSource>();
  // Public discovery can find authored interviews and articles beyond the small
  // editorial seed list, while every included item retains its source URL.
  for (const source of [...(discovery?.sources ?? []), ...direct]) {
    if (!source.excerpts.some(x => x.trim().length > 30)) continue;
    sourceSet.set(source.url, source);
  }
  const sources = [...sourceSet.values()].slice(0, 22);
  const now = new Date().toISOString();
  const enrichment: AutofillResult = {
    ok: true, name: profile.name, role: profile.headline, company: profile.company,
    headline: profile.headline, about: "", posts: [], sources, searched: specs.length,
    dossier: discovery?.dossier ?? null, photoUrl: profile.portrait,
  };
  const mp = fromEnrichment("", enrichment, now);
  // The public report is generated with the actual same extraction and scoring
  // pipeline as other Mindprints, not the former editorial example lens text.
  mp.id = "example_" + slug;
  mp.subject.photoUrl = profile.portrait;
  mp.depth = "Full Intelligence";
  mp.goal = "Understand";
  mp.folder = "Public examples";
  mp.tags = ["public-sources", "independent-example"];
  const model = buildModel(mp);
  const report: ReportVersion = {
    id: "example_report_" + slug, mindprintId: mp.id,
    version: 1, createdAt: now, format: "intel",
    overall: model.overall.score, evidenceCount: model.evidenceCount,
  };
  return {
    mp, report, retrieved: sources.length, attempted: Math.max(sources.length, specs.length + (discovery?.searched ?? 0)),
    limitations: [
      ...(discovery?.dossier ? [] : ["The detailed investigative dossier could not be generated from public sources; the report uses the verified text signal model."]),
      ...(sources.length === 0 ? ["No readable page text was retrieved; the full report cannot yet be generated."] : []),
      ...(sources.length < specs.length ? [String(specs.length - sources.length) + " of the selected public pages were inaccessible."] : []),
      "This is a public-source professional communication analysis, not a private psychological assessment or an endorsement.",
      "Company biographies and editorial descriptions are not necessarily the subject's own words.",
      "Scores describe the coverage and patterns of the available text, not a verified personality or certainty about future behavior.",
    ],
  };
}

/** Read-only public reports never read from or modify the owner's private vault. */
export const readPublicExampleMindprint = createServerFn({ method: "GET" })
  .inputValidator((input: { slug: string }) => z.object({ slug: z.enum(["alex-hormozi", "codie-sanchez", "gary-vaynerchuk", "justin-welsh"]) }).parse(input))
  .handler(async ({ data }) => {
    const saved = cache.get(data.slug);
    if (saved && saved.expires > Date.now()) return saved.result;
    const result = await buildExample(data.slug);
    cache.set(data.slug, { result, expires: Date.now() + (result?.retrieved ? CACHE_MS : 60_000) });
    return result;
  });
