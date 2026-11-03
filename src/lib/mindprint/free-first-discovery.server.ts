import type { PublicSearchHit } from "./public-source-discovery";
import { publicResearchUrl, usableProfessionalName } from "./research-attribution";

/** Discovery is not evidence. Only later content retrieval and independent
 * identity corroboration may promote a search result into a Mindprint. */
const clean = (x: string) => x.replace(/["<>\\]/g, " ").trim().slice(0, 120);
export function discoveryQueries(name: string, company: string): string[] {
  if (!usableProfessionalName(name)) return [];
  const person = '"' + clean(name) + '"';
  const org = company && !/not provided|unknown/i.test(company) ? ' "' + clean(company) + '"' : "";
  return [
    person + org + " biography profile leadership team",
    person + org + " interview podcast speaking",
    person + org + " article publication author project",
    person + org + " professional career company",
  ];
}
type Hit = PublicSearchHit & { provider?: "brave" | "google" };
const safeHit = (raw: Hit): Hit | null => {
  const url = publicResearchUrl(raw.url);
  if (!url || !url.startsWith("https://")) return null;
  return { url, title: (raw.title ?? "").slice(0, 170), description: (raw.description ?? "").slice(0, 480), provider: raw.provider };
};
const cache = new Map<string, { time: number; hits: Hit[] }>();
export function freeDiscoveryConfigured(): boolean {
  return !!process.env["BRAVE_SEARCH_API_KEY"] ||
    !!(process.env["GOOGLE_SEARCH_API_KEY"] && process.env["GOOGLE_SEARCH_ENGINE_ID"]);
}
async function brave(query: string): Promise<Hit[]> {
  const key = process.env["BRAVE_SEARCH_API_KEY"];
  if (!key) return [];
  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  url.searchParams.set("q", query);
  url.searchParams.set("count", "10");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8500);
  try {
    const r = await fetch(url, {
      headers: { "X-Subscription-Token": key, Accept: "application/json" },
      signal: ctrl.signal,
    });
    if (!r.ok) return [];
    const parsed = await r.json() as { web?: { results?: { url: string; title?: string; description?: string }[] } };
    return (parsed.web?.results ?? []).map(h => ({ ...h, provider: "brave" as const }));
  } catch { return []; }
  finally { clearTimeout(timer); }
}
/** Google is optional, intended only for existing API customers. */
async function google(query: string): Promise<Hit[]> {
  const key = process.env["GOOGLE_SEARCH_API_KEY"], cx = process.env["GOOGLE_SEARCH_ENGINE_ID"];
  if (!key || !cx) return [];
  const url = new URL("https://www.googleapis.com/customsearch/v1");
  url.searchParams.set("key", key);
  url.searchParams.set("cx", cx);
  url.searchParams.set("q", query);
  url.searchParams.set("num", "8");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8500);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) return [];
    const parsed = await r.json() as { items?: { link?: string; title?: string; snippet?: string }[] };
    return (parsed.items ?? []).filter(h => !!h.link)
      .map(h => ({ url: h.link!, title: h.title, description: h.snippet, provider: "google" as const }));
  } catch { return []; }
  finally { clearTimeout(timer); }
}
/** Four general web searches, Brave first and Google only if necessary. */
export async function discoverFreeProfessionalSources(name: string, company: string): Promise<{
  hits: Hit[]; requests: number; provider: "brave" | "google" | "none";
}> {
  const queries = discoveryQueries(name, company);
  if (!queries.length) return { hits: [], requests: 0, provider: "none" };
  const key = name.toLowerCase().trim() + "|" + company.toLowerCase().trim();
  const saved = cache.get(key);
  if (saved && Date.now() - saved.time < 24 * 60 * 60 * 1000) {
    return { hits: saved.hits, requests: 0, provider: saved.hits[0]?.provider ?? "none" };
  }
  const isBrave = !!process.env["BRAVE_SEARCH_API_KEY"];
  const isGoogle = !!(process.env["GOOGLE_SEARCH_API_KEY"] && process.env["GOOGLE_SEARCH_ENGINE_ID"]);
  const provider = isBrave ? "brave" : isGoogle ? "google" : "none";
  if (provider === "none") return { hits: [], requests: 0, provider };
  const rounds = await Promise.all(queries.map(q => isBrave ? brave(q) : google(q)));
  const found = new Map<string, Hit>();
  for (const hit of rounds.flat()) {
    const safe = safeHit(hit);
    if (safe && !found.has(safe.url)) found.set(safe.url, safe);
  }
  const hits = [...found.values()].slice(0, 35);
  cache.set(key, { time: Date.now(), hits });
  if (cache.size > 100) cache.delete(cache.keys().next().value!);
  return { hits, requests: queries.length, provider };
}
