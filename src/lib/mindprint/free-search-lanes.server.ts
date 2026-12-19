import type { PublicResearchHit } from "./public-research-provider.server";
import { nameVariants, personDataBrokerUrl } from "./identity-resolution";
import { companyAliases, usableCompany } from "./research-attribution";
import { linkedInProfileSlug } from "./public-source-discovery";

/**
 * Keyless discovery lanes. They cost no API credits and cover channels the paid
 * index misses: podcast guest episodes, Bluesky, GitHub, academic authorship,
 * SEC filings, Wikipedia and a DuckDuckGo HTML lane for YouTube, Substack,
 * Medium and X. Every lane is bounded, time-limited and fails silently.
 * Results are discovery only; the shared triage still retrieves and attributes pages.
 */

const UA = "Mozilla/5.0 (compatible; AetherisMindprint/1.0; +https://mindsteal.lovable.app)";
const TIMEOUT_MS = 3500;
/** Hard cap for all keyless lanes together. A scan must never wait on them. */
export const FREE_LANES_DEADLINE_MS = 6000;
export const FREE_EXACT_DEADLINE_MS = 5000;

export function withDeadline<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p.catch(() => fallback), new Promise<T>(r => { timer = setTimeout(() => r(fallback), ms); })]).finally(() => clearTimeout(timer));
}

/** Circuit breaker: an engine that blocks or times out is skipped for 10 minutes. */
const engineDownUntil = new Map<string, number>();
const engineUp = (e: string) => (engineDownUntil.get(e) ?? 0) < Date.now();
const engineDown = (e: string) => { if (process.env.NODE_ENV !== "test") engineDownUntil.set(e, Date.now() + 10 * 60_000); };
export const FREE_LANE_NAMES = ["duckduckgo", "itunes_podcasts", "bluesky", "github", "openalex", "sec_edgar", "wikipedia"] as const;
export type FreeLane = typeof FREE_LANE_NAMES[number];
export type FreeLaneHit = PublicResearchHit & { lane: FreeLane };

type Fetcher = typeof fetch;

async function get(fetcher: Fetcher, url: string, init: RequestInit = {}): Promise<Response | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetcher(url, { ...init, signal: abort.signal, headers: { "User-Agent": UA, Accept: "application/json,text/html;q=0.9", ...(init.headers ?? {}) } });
    return res.ok ? res : null;
  } catch { return null; } finally { clearTimeout(timer); }
}
const json = async <T,>(r: Response | null): Promise<T | null> => { try { return r ? await r.json() as T : null; } catch { return null; } };
const clip = (s: unknown, n = 480) => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

export function mentionsPerson(text: string, name: string): boolean {
  const flat = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  return nameVariants(name).some(v => flat.includes(` ${v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `));
}
function mentionsCompany(text: string, company: string): boolean {
  if (!usableCompany(company)) return false;
  const flat = ` ${text.toLowerCase().replace(/[^a-z0-9.]+/g, " ")} `;
  return companyAliases(company).some(a => flat.includes(` ${a.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim()} `));
}

/** DuckDuckGo HTML results page parser. Exported for tests. */
export function parseDuckDuckGoHtml(html: string): PublicResearchHit[] {
  const hits: PublicResearchHit[] = [];
  const blocks = html.split(/<div[^>]+class="[^"]*\bresult\b[^"]*"/i).slice(1);
  for (const block of blocks) {
    const a = /<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (!a) continue;
    let href = decode(a[1]!);
    const uddg = /[?&]uddg=([^&]+)/.exec(href);
    if (uddg) { try { href = decodeURIComponent(uddg[1]!); } catch { continue; } }
    if (href.startsWith("//")) href = "https:" + href;
    if (!/^https:\/\//.test(href) || /duckduckgo\.com\/y\.js|ad_domain=/.test(href)) continue;
    const snip = /class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|td)>/i.exec(block);
    hits.push({ url: href, title: decode(clip(a[2], 170)), description: decode(clip(snip?.[1])) });
  }
  return hits;
}

/** Bing HTML results page parser. Exported for tests. */
export function parseBingHtml(html: string): PublicResearchHit[] {
  const hits: PublicResearchHit[] = [];
  for (const block of html.split(/<li class="b_algo"/i).slice(1)) {
    const a = /<h2[^>]*>\s*<a[^>]+href="(https:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (!a) continue;
    const p = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(block);
    hits.push({ url: decode(a[1]!), title: decode(clip(a[2], 170)), description: decode(clip(p?.[1])) });
  }
  return hits;
}

async function webSearch(f: Fetcher, q: string): Promise<PublicResearchHit[]> {
  if (engineUp("ddg")) {
    const ddg = await get(f, "https://html.duckduckgo.com/html/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "q=" + encodeURIComponent(q) });
    const html = ddg ? await ddg.text().catch(() => "") : "";
    const hits = parseDuckDuckGoHtml(html);
    if (hits.length) return hits;
    if (!ddg || /anomaly|challenge/i.test(html.slice(0, 4000))) engineDown("ddg");
  }
  if (engineUp("bing")) {
    const bing = await get(f, "https://www.bing.com/search?setlang=en&q=" + encodeURIComponent(q));
    const hits = bing ? parseBingHtml(await bing.text().catch(() => "")) : [];
    if (hits.length) return hits;
    if (!bing) engineDown("bing");
  }
  return [];
}

/**
 * Free exact-profile lookup. The indexed LinkedIn title ("Name - Role - Company | LinkedIn")
 * is the cheapest identity anchor there is; without it, common names merge namesakes.
 * Regional hosts (au.linkedin.com) are normalized to the canonical profile URL.
 */
export async function freeExactLinkedInListing(slug: string, fetcher: Fetcher = fetch): Promise<PublicResearchHit | null> {
  if (!/^[a-z0-9][a-z0-9._-]{2,100}$/i.test(slug)) return null;
  const run = async () => {
    for (const q of [`"linkedin.com/in/${slug}"`, `site:linkedin.com/in/${slug}`]) {
      const hit = (await webSearch(fetcher, q).catch(() => [])).find(h => linkedInProfileSlug(h.url) === slug.toLowerCase());
      if (hit?.title) return { ...hit, url: `https://www.linkedin.com/in/${slug.toLowerCase()}` };
    }
    return null;
  };
  return withDeadline(run(), FREE_EXACT_DEADLINE_MS, null);
}

export function freeLaneQueries(name: string, company: string): string[] {
  const p = `"${name.replace(/"/g, "")}"`;
  const org = usableCompany(company) ? ` "${company.replace(/"/g, "")}"` : "";
  return [
    `${p}${org}`,
    `${p}${org} interview OR podcast OR keynote OR webinar`,
    `${p}${org} site:youtube.com`,
    `${p}${org} (site:substack.com OR site:medium.com OR site:beehiiv.com)`,
    `${p}${org} (site:x.com OR site:twitter.com OR site:bsky.app OR site:threads.net)`,
  ];
}

async function duckduckgo(f: Fetcher, name: string, company: string): Promise<FreeLaneHit[]> {
  const out: FreeLaneHit[] = [];
  // Sequential and capped: both engines throttle bursts. Stop after two empty pages.
  let empty = 0;
  // Two queries at most: broad name + employer, then interviews/podcasts.
  for (const q of freeLaneQueries(name, company).slice(0, 2)) {
    const hits = await webSearch(f, q).catch(() => []);
    if (!hits.length && ++empty >= 2) break;
    for (const h of hits.slice(0, 10)) out.push({ ...h, lane: "duckduckgo" });
  }
  return out;
}

async function itunesPodcasts(f: Fetcher, name: string, company: string): Promise<FreeLaneHit[]> {
  type R = { results?: { trackName?: string; trackViewUrl?: string; description?: string; collectionName?: string; releaseDate?: string }[] };
  const data = await json<R>(await get(f, `https://itunes.apple.com/search?media=podcast&entity=podcastEpisode&limit=30&term=${encodeURIComponent(name)}`));
  return (data?.results ?? []).flatMap(r => {
    const text = `${r.trackName ?? ""} ${r.description ?? ""}`;
    // Episode text must name the person; with a known employer, require it too.
    if (!r.trackViewUrl?.startsWith("https://") || !mentionsPerson(text, name) || (usableCompany(company) && !mentionsCompany(text, company) && !mentionsPerson(r.trackName ?? "", name))) return [];
    return [{ url: r.trackViewUrl, title: clip(`${r.trackName} · ${r.collectionName ?? "Podcast"}`, 170), description: clip(`${r.releaseDate?.slice(0, 10) ?? ""} ${r.description ?? ""}`), lane: "itunes_podcasts" as const }];
  }).slice(0, 8);
}

async function bluesky(f: Fetcher, name: string): Promise<FreeLaneHit[]> {
  type R = { actors?: { handle: string; displayName?: string; description?: string }[] };
  const data = await json<R>(await get(f, `https://public.api.bsky.app/xrpc/app.bsky.actor.searchActors?limit=10&q=${encodeURIComponent(name)}`));
  return (data?.actors ?? []).filter(a => mentionsPerson(a.displayName ?? "", name)).slice(0, 3)
    .map(a => ({ url: `https://bsky.app/profile/${a.handle}`, title: clip(`${a.displayName} (@${a.handle}) · Bluesky`, 170), description: clip(a.description), lane: "bluesky" as const }));
}

async function github(f: Fetcher, name: string): Promise<FreeLaneHit[]> {
  type S = { items?: { login: string }[] };
  type U = { login: string; name?: string; bio?: string; company?: string; blog?: string; location?: string; html_url: string };
  const s = await json<S>(await get(f, `https://api.github.com/search/users?per_page=3&q=${encodeURIComponent(`${name} in:name`)}`, { headers: { Accept: "application/vnd.github+json" } }));
  const users = await Promise.all((s?.items ?? []).slice(0, 3).map(async i => json<U>(await get(f, `https://api.github.com/users/${encodeURIComponent(i.login)}`, { headers: { Accept: "application/vnd.github+json" } }))));
  return users.flatMap(u => u && mentionsPerson(u.name ?? "", name) ? [{ url: u.html_url, title: clip(`${u.name} (${u.login}) · GitHub`, 170), description: clip([u.bio, u.company, u.location, u.blog].filter(Boolean).join(" · ")), lane: "github" as const }] : []);
}

async function openalex(f: Fetcher, name: string): Promise<FreeLaneHit[]> {
  type R = { results?: { id: string; display_name: string; works_count?: number; last_known_institutions?: { display_name?: string }[]; topics?: { display_name?: string }[] }[] };
  const data = await json<R>(await get(f, `https://api.openalex.org/authors?per-page=5&search=${encodeURIComponent(name)}`));
  return (data?.results ?? []).filter(a => mentionsPerson(a.display_name, name) && (a.works_count ?? 0) > 0).slice(0, 2).map(a => ({
    url: a.id.replace(/^https:\/\/openalex\.org\//, "https://openalex.org/authors/"), title: clip(`${a.display_name} · OpenAlex author`, 170),
    description: clip(`${a.works_count} works · ${(a.last_known_institutions ?? []).map(i => i.display_name).join(", ")} · ${(a.topics ?? []).slice(0, 5).map(t => t.display_name).join(", ")}`),
    lane: "openalex" as const,
  }));
}

async function secEdgar(f: Fetcher, name: string, company: string): Promise<FreeLaneHit[]> {
  if (!usableCompany(company)) return [];
  type R = { hits?: { hits?: { _id: string; _source?: { display_names?: string[]; file_date?: string; form?: string; ciks?: string[] } }[] } };
  const data = await json<R>(await get(f, `https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(`"${name}"`)}`));
  return (data?.hits?.hits ?? []).flatMap(h => {
    const src = h._source; const names = (src?.display_names ?? []).join(" ");
    if (!src?.ciks?.[0] || !mentionsCompany(names, company)) return [];
    const [acc, file] = h._id.split(":");
    if (!acc || !file) return [];
    return [{ url: `https://www.sec.gov/Archives/edgar/data/${src.ciks[0]}/${acc.replace(/-/g, "")}/${file}`, title: clip(`${src.form} · ${names}`, 170), description: clip(`SEC filing ${src.file_date ?? ""} naming ${name}`), lane: "sec_edgar" as const }];
  }).slice(0, 3);
}

async function wikipedia(f: Fetcher, name: string, company: string): Promise<FreeLaneHit[]> {
  type R = { query?: { search?: { title: string; snippet: string }[] } };
  const q = usableCompany(company) ? `"${name}" "${company}"` : `"${name}"`;
  const data = await json<R>(await get(f, `https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=3&srsearch=${encodeURIComponent(q)}`));
  return (data?.query?.search ?? []).filter(r => mentionsPerson(r.title, name)).slice(0, 1)
    .map(r => ({ url: `https://en.wikipedia.org/wiki/${encodeURIComponent(r.title.replace(/ /g, "_"))}`, title: clip(`${r.title} · Wikipedia`, 170), description: clip(r.snippet), lane: "wikipedia" as const }));
}

/** Runs every keyless lane in parallel. Never throws. */
export async function freeDiscovery(name: string, company: string, fetcher: Fetcher = fetch): Promise<FreeLaneHit[]> {
  if (!name.trim() || name.trim().split(/\s+/).length < 2) return [];
  // Each lane is cut at the shared deadline; whatever finished in time is used.
  const lanes = await Promise.all([
    duckduckgo(fetcher, name, company), itunesPodcasts(fetcher, name, company), bluesky(fetcher, name),
    github(fetcher, name), openalex(fetcher, name), secEdgar(fetcher, name, company), wikipedia(fetcher, name, company),
  ].map(p => withDeadline(p, FREE_LANES_DEADLINE_MS, [] as FreeLaneHit[])));
  const seen = new Map<string, FreeLaneHit>();
  for (const hit of lanes.flat()) {
    // Discovery hits must at least name the person (title or snippet) to enter triage.
    if (!mentionsPerson(`${hit.title} ${hit.description}`, name) && hit.lane === "duckduckgo") continue;
    // Profile lanes return every namesake. With a known employer, keep only profiles that name it,
    // so namesakes never spend page reads.
    if (["bluesky", "github", "openalex"].includes(hit.lane) && usableCompany(company) && !mentionsCompany(hit.description ?? "", company)) continue;
    if (personDataBrokerUrl(hit.url)) continue;
    if (!seen.has(hit.url)) seen.set(hit.url, hit);
  }
  return [...seen.values()].slice(0, 60);
}
