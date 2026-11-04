import type { PublicSearchHit } from "./public-source-discovery";

type GoogleResponse = {
  items?: Array<{ link?: string; title?: string; snippet?: string }>;
};

export function googleSourceSearchConfigured(): boolean {
  return !!(process.env["GOOGLE_SEARCH_API_KEY"] && process.env["GOOGLE_SEARCH_ENGINE_ID"]);
}

const clean = (value: string) => value.replace(/["<>\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);

async function googleQuery(query: string, limit = 8): Promise<PublicSearchHit[]> {
  const key = process.env["GOOGLE_SEARCH_API_KEY"];
  const cx = process.env["GOOGLE_SEARCH_ENGINE_ID"];
  if (!key || !cx || !query.trim()) return [];
  const url = new URL("https://www.googleapis.com/customsearch/v1");
  url.searchParams.set("key", key);
  url.searchParams.set("cx", cx);
  url.searchParams.set("q", query);
  url.searchParams.set("num", String(Math.min(Math.max(1, limit), 10)));
  url.searchParams.set("safe", "active");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url.toString(), {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error("Google public search unavailable (" + response.status + ")");
    const data = await response.json() as GoogleResponse;
    return (data.items ?? []).flatMap(item =>
      item.link && /^https:\/\//i.test(item.link)
        ? [{ url: item.link, title: item.title || "", description: item.snippet || "" }]
        : []);
  } finally {
    clearTimeout(timeout);
  }
}

function dedupe(hits: PublicSearchHit[], max = 80): PublicSearchHit[] {
  const out = new Map<string, PublicSearchHit>();
  for (const hit of hits) {
    try {
      const u = new URL(hit.url);
      u.hash = "";
      const key = u.toString();
      const previous = out.get(key);
      if (!previous || (hit.description?.length ?? 0) > (previous.description?.length ?? 0)) out.set(key, { ...hit, url: key });
    } catch { /* ignore malformed result */ }
    if (out.size >= max) break;
  }
  return [...out.values()];
}

/**
 * Google is discovery only. It supplies public result URLs/titles/snippets.
 * Firecrawl/Lovable remains responsible for page retrieval and Mindprint
 * attribution decides whether a result may become evidence.
 */
export async function googleProfessionalSearch(
  name: string,
  company: string,
  linkedInSlug: string,
): Promise<{ hits: PublicSearchHit[]; requests: number }> {
  if (!googleSourceSearchConfigured()) return { hits: [], requests: 0 };
  const slug = clean(linkedInSlug);
  const person = clean(name);
  const org = clean(company);
  if (!slug && !person) return { hits: [], requests: 0 };

  const exactUrl = slug ? "https://www.linkedin.com/in/" + slug : "";
  const identity = person && person.split(" ").length >= 2 ? '"' + person + '"' : slug ? '"' + slug + '"' : "";
  const co = org ? ' "' + org + '"' : "";

  const queries = [
    ...(slug ? [
      '"' + exactUrl + '"',
      'site:linkedin.com/in/ "' + slug + '"',
      'site:linkedin.com/posts/ "' + slug + '"',
      '"linkedin.com/in/' + slug + '" -site:linkedin.com',
    ] : []),
    ...(identity ? [
      identity + co + " biography OR about OR team OR profile",
      identity + co + " interview OR podcast OR keynote OR speaking",
      identity + co + " article OR publication OR author OR newsletter",
      identity + co + " founder OR board OR advisor OR investor OR company",
      identity + co + " university OR alumni OR education OR career",
      identity + co + " (site:youtube.com OR site:medium.com OR site:substack.com OR site:instagram.com OR site:x.com)",
    ] : []),
  ];

  const results = await Promise.allSettled(queries.map(q => googleQuery(q, 8)));
  const hits: PublicSearchHit[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") hits.push(...result.value);
    else console.warn("[public research] optional Google discovery unavailable:", String(result.reason).slice(0, 120));
  }
  return { hits: dedupe(hits), requests: queries.length };
}
