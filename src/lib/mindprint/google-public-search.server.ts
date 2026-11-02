/**
 * Optional Google-backed professional footprint discovery.
 * Google Custom Search JSON API is only usable by existing customers and
 * is scheduled for discontinuation 2027-01-01. Keep provider optional.
 *
 * Results are unverified identity CANDIDATES, never automatically behavioral
 * evidence. Other search providers can be substituted without schema changes.
 */
import type { PublicSearchHit } from "./public-source-discovery";

export type SearchCandidate = {
  url: string; title: string; snippet: string; platform: string;
  provider: "google" | "firecrawl"; identityStatus: "unverified";
};
type GoogleResponse = {
  items?: Array<{ link?: string; title?: string; snippet?: string }>;
};
const social = new Map([
  ["facebook.com", "Facebook"], ["instagram.com", "Instagram"], ["youtube.com", "YouTube"],
  ["x.com", "X"], ["twitter.com", "X"], ["tiktok.com", "TikTok"],
  ["github.com", "GitHub"], ["medium.com", "Medium"], ["substack.com", "Substack"],
]);
export function platformForPublicUrl(value: string): string | null {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    for (const [domain, platform] of social) if (host === domain || host.endsWith("." + domain)) return platform;
    return null;
  } catch { return null; }
}
export function toPublicResearchCandidates(
  hits: Array<PublicSearchHit & { provider?: "google" | "firecrawl" }>, limit = 12,
): SearchCandidate[] {
  const output: SearchCandidate[] = [], seen = new Set<string>();
  for (const hit of hits) {
    const platform = platformForPublicUrl(hit.url);
    if (!platform || seen.has(hit.url)) continue;
    const summary = (hit.description || "").replace(/\s+/g, " ").trim().slice(0, 300);
    const title = (hit.title || platform + " public profile").slice(0, 160);
    seen.add(hit.url);
    output.push({
      url: hit.url, title, snippet: summary, platform,
      provider: hit.provider ?? "firecrawl", identityStatus: "unverified",
    });
    if (output.length >= limit) break;
  }
  return output;
}
export function googleSourceSearchConfigured() {
  return !!(process.env["GOOGLE_SEARCH_API_KEY"] && process.env["GOOGLE_SEARCH_ENGINE_ID"]);
}
export async function googleProfessionalSearch(name: string, company: string, linkedInSlug: string): Promise<PublicSearchHit[]> {
  const key = process.env["GOOGLE_SEARCH_API_KEY"], cx = process.env["GOOGLE_SEARCH_ENGINE_ID"];
  if (!key || !cx || !linkedInSlug || linkedInSlug.length > 120) return [];
  const identity = name && !/profile holder|profile identity/i.test(name) ? '"' + name.slice(0, 90) + '"' : '"' + linkedInSlug + '"';
  const co = company && company.length < 90 ? '"' + company.replace(/"/g, "") + '"' : "";
  const queries = [
    "site:linkedin.com/in/ " + linkedInSlug,
    '"linkedin.com/in/' + linkedInSlug + '" -site:linkedin.com',
    identity + " " + co + " (site:facebook.com OR site:instagram.com OR site:youtube.com OR site:x.com)",
    identity + " " + co + " (site:github.com OR site:medium.com OR site:substack.com OR site:tiktok.com)",
  ];
  const hits: PublicSearchHit[] = [];
  const results = await Promise.allSettled(queries.map(async q => {
    const url = new URL("https://www.googleapis.com/customsearch/v1");
    url.searchParams.set("key", key);
    url.searchParams.set("cx", cx);
    url.searchParams.set("q", q);
    url.searchParams.set("num", "6");
    url.searchParams.set("safe", "active");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch(url.toString(), { signal: controller.signal, headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Google public search unavailable (" + response.status + ")");
      const data = await response.json() as GoogleResponse;
      return (data.items ?? []).flatMap(item => item.link && /^https:\/\//.test(item.link)
        ? [{ url: item.link, title: item.title || "", description: item.snippet || "" }]
        : []);
    } finally { clearTimeout(timeout); }
  }));
  for (const result of results) if (result.status === "fulfilled") hits.push(...result.value);
  else console.warn("[public research] optional Google discovery unavailable:", String(result.reason).slice(0, 120));
  return hits;
}
