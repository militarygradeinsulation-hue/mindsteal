import { publicResearchUrl, usableProfessionalName } from "./research-attribution";
import {
  publicResearchSearchAvailable, searchPublicResearch,
  type PublicResearchHit, type PublicResearchProviderState,
} from "./public-research-provider.server";
import { freeDiscovery } from "./free-search-lanes.server";

/** Keyless lanes run beside paid search. Off in unit tests (they mock fetch) or by env. */
const freeLanesEnabled = () => process.env.MINDPRINT_FREE_LANES !== "off" && (process.env.NODE_ENV !== "test" || process.env.MINDPRINT_FREE_LANES === "on");

/** Discovery is not evidence. Only later content retrieval and independent
 * identity corroboration may promote a search result into a Mindprint. */
const clean = (value: string) => value.replace(/["<>\\]/g, " ").trim().slice(0, 120);
export function discoveryQueries(name: string, company: string): string[] {
  if (!usableProfessionalName(name)) return [];
  const person = '"' + clean(name) + '"';
  const org = company && !/not provided|unknown/i.test(company) ? ' "' + clean(company) + '"' : "";
  return [
    // A quick scan has only four lanes. Prioritize readable speech, authored
    // work, career and education before spending the allowance on variants.
    person + org + " (interview OR podcast OR biography OR article) -site:linkedin.com",
    person + org + " article publication author project",
    person + org + " professional experience employment work history",
    person + org + " education university school degree alumni",
    person + org + " biography profile leadership team",
    person + org + " interview podcast speaking",
    person + org + " newsletter blog essay personal website",
    person + " news interview press company history",
    person + org + " site:linkedin.com/posts",
    person + org + " (site:youtube.com OR site:instagram.com OR site:x.com OR site:twitter.com)",
    person + org + " (site:medium.com OR site:substack.com)",
    person + org + " (site:podcasts.apple.com OR site:open.spotify.com OR site:podchaser.com)",
    person + " published articles essays writing research",
    person + " speaking conferences podcasts transcript",
    person + org + " authored interview transcript podcast episode",
    person + org + " professional career company",
    person + " school university alumni career background",
    person + " nonprofit board advisor leadership projects",
    person + org + " news press release announcement media",
    person + " books publications lectures presentations",
    person + org + " conference event speaker keynote webinar panel",
    person + org + " training course workshop store product book",
    person + org + " (site:tiktok.com OR site:github.com)",
  ];
}

/** Name + LinkedIn headline title lanes, used when no employer is known so
 * the indexed title still narrows results to the right person. */
export function titleQueries(name: string, company: string, title: string): string[] {
  const role = clean(title).slice(0, 80);
  if (!usableProfessionalName(name) || !role || role.length < 3 || (company && !/not provided|unknown/i.test(company))) return [];
  const person = '"' + clean(name) + '"';
  return [person + ' "' + role + '"', person + ' "' + role + '" interview OR podcast OR article'];
}

export function linkedInFootprintQueries(slug: string): string[] {
  const handle = clean(slug);
  if (!handle) return [];
  const canonical = "https://www.linkedin.com/in/" + handle;
  return [
    '"' + canonical + '"',
    'site:linkedin.com/in/ "' + handle + '"',
    'site:linkedin.com/posts/ "' + handle + '"',
    '"linkedin.com/in/' + handle + '" -site:linkedin.com',
    '"' + handle + '" LinkedIn',
    '"' + handle + '" interview OR podcast OR article OR company',
  ];
}

const safeHit = (raw: PublicResearchHit): PublicResearchHit | null => {
  const url = publicResearchUrl(raw.url);
  if (!url || !url.startsWith("https://")) return null;
  return { ...raw, url, title: (raw.title ?? "").slice(0, 170),
    description: (raw.description ?? "").slice(0, 480),
    ...(raw.markdown ? { markdown: raw.markdown.slice(0, 24000) } : {}) };
};
const cache = new Map<string, { time: number; hits: PublicResearchHit[] }>();
const footprintCache = new Map<string, { time: number; hits: PublicResearchHit[] }>();


export async function discoverLinkedInFootprint(
  slug: string, state: PublicResearchProviderState, maxQueries = 100,
): Promise<{ hits: PublicResearchHit[]; requests: number; provider: "firecrawl" | "none" }> {
  const queries = linkedInFootprintQueries(slug).slice(0, Math.max(1, maxQueries));
  if (!queries.length || !publicResearchSearchAvailable(state)) return { hits: [], requests: 0, provider: "none" };
  const cacheKey = slug.toLowerCase().trim() + "|" + maxQueries;
  const saved = footprintCache.get(cacheKey);
  if (saved && Date.now() - saved.time < 10 * 60 * 1000) {
    return { hits: saved.hits.map(hit => ({ ...hit })), requests: 0, provider: "firecrawl" };
  }

  const rounds: PublicResearchHit[][] = new Array(queries.length);
  let next = 0, requests = 0;
  await Promise.all(Array.from({ length: Math.min(3, queries.length) }, async () => {
    for (;;) {
      if (!publicResearchSearchAvailable(state)) return;
      const index = next++;
      if (index >= queries.length) return;
      requests++;
      try { rounds[index] = await searchPublicResearch(queries[index], state, 10, false); }
      catch { rounds[index] = []; }
    }
  }));

  const found = new Map<string, PublicResearchHit>();
  for (const hit of rounds.flatMap(hits => hits ?? [])) {
    const safe = safeHit(hit);
    if (!safe) continue;
    const previous = found.get(safe.url);
    if (!previous || (safe.markdown?.length ?? 0) > (previous.markdown?.length ?? 0) ||
      (safe.description?.length ?? 0) > (previous.description?.length ?? 0)) {
      found.set(safe.url, safe);
    }
  }
  const hits = [...found.values()].slice(0, 60);
  if (hits.length) footprintCache.set(cacheKey, { time: Date.now(), hits: hits.map(hit => ({ ...hit })) });
  if (footprintCache.size > 100) footprintCache.delete(footprintCache.keys().next().value!);
  return { hits, requests, provider: "firecrawl" };
}

/** Keep every professional research lane on the shared Firecrawl/Lovable
 * credential chain. Search finds candidates; triage retrieves relevant pages. */
export async function discoverProfessionalSources(
  name: string, company: string, state: PublicResearchProviderState, title = "", maxQueries = 100,
): Promise<{ hits: PublicResearchHit[]; requests: number; provider: "firecrawl" | "none" }> {
  const general = discoveryQueries(name, company);
  const titleLanes = titleQueries(name, company, title);
  // Title disambiguation must occur before the initial-pass cap, not after all 23 lanes.
  const queries = [ ...titleLanes.slice(0, 1), ...general.slice(0, 4), ...titleLanes.slice(1), ...general.slice(4) ]
    .slice(0, Math.max(1, maxQueries));
  if (!queries.length) return { hits: [], requests: 0, provider: "none" };
  const paidAvailable = publicResearchSearchAvailable(state);
  const freeEnabled = freeLanesEnabled();
  const cacheKey = name.toLowerCase().trim() + "|" + company.toLowerCase().trim() + "|" + title.toLowerCase().trim() + "|" + maxQueries + "|" + paidAvailable + "|" + freeEnabled;
  const saved = cache.get(cacheKey);
  if (saved && Date.now() - saved.time < 15 * 60 * 1000) {
    return { hits: saved.hits.map(hit => ({ ...hit })), requests: 0, provider: paidAvailable ? "firecrawl" : "none" };
  }
  // Start network requests only after a cache miss. Keep free-only results
  // separate so a later scan with working paid search can expand coverage.
  const freePromise = freeEnabled ? freeDiscovery(name, company).catch(() => []) : Promise.resolve([]);
  if (!paidAvailable) {
    const free = (await freePromise).map(safeHit).filter((h): h is PublicResearchHit => !!h);
    if (free.length) cache.set(cacheKey, { time: Date.now(), hits: free.map(hit => ({ ...hit })) });
    if (cache.size > 100) cache.delete(cache.keys().next().value!);
    return { hits: free, requests: 0, provider: "none" };
  }

  const rounds: PublicResearchHit[][] = new Array(queries.length);
  let next = 0, requests = 0;
  await Promise.all(Array.from({ length: Math.min(4, queries.length) }, async () => {
    for (;;) {
      // A failed allowance/authentication is remembered by the shared state.
      // Stop scheduling queries once every permitted credential is unavailable.
      if (!publicResearchSearchAvailable(state)) return;
      const index = next++;
      if (index >= queries.length) return;
      requests++;
      try { rounds[index] = await searchPublicResearch(queries[index], state, 10, false); }
      catch { rounds[index] = []; }
    }
  }));

  const found = new Map<string, PublicResearchHit>();
  const free = await freePromise;
  const paidUrls = new Set<string>();
  const freeUrls = new Set<string>();
  for (const [rows, urls] of [[rounds.flatMap(hits => hits ?? []), paidUrls], [free, freeUrls]] as const) {
    for (const hit of rows) {
      const safe = safeHit(hit);
      if (!safe) continue;
      urls.add(safe.url);
      const previous = found.get(safe.url);
      if (!previous || (safe.markdown?.length ?? 0) > (previous.markdown?.length ?? 0)) found.set(safe.url, safe);
    }
  }
  // Preserve independent keyless candidates even if paid lanes already return
  // more than 130 URLs. Deduplication still retains the richest saved body.
  const selected = [...paidUrls].slice(0, 130);
  const selectedSet = new Set(selected);
  selected.push(...[...freeUrls].filter(url => !selectedSet.has(url)).slice(0, Math.max(30, 130 - selected.length)));
  const hits = selected.map(url => found.get(url)!);
  // Do not turn an upstream outage or empty response into a cached blank scan.
  if (paidUrls.size && hits.length) cache.set(cacheKey, { time: Date.now(), hits: hits.map(hit => ({ ...hit })) });
  if (cache.size > 100) cache.delete(cache.keys().next().value!);
  return { hits, requests, provider: "firecrawl" };
}
