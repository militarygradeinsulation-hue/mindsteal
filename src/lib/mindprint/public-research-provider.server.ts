import { fetchDataFuelPage } from "./datafuel-reader.server";
import { validPublicPageText, publicPageEligible } from "./public-page-validation";
import { publicReaderEligible } from "./public-reader.server";
import { readWithAetherisInternal } from "./aetheris-internal-reader.server";
import { aetherisCrawlConfigured, readWithAetherisCrawl } from "./aetheris-crawl.server";
import { publicResearchUrl } from "./research-attribution";
import { linkedInProfileSlug } from "./public-source-discovery";
import { isValidLinkedInPhotoUrl } from "./photo";

export type PublicResearchHit = {
  url: string; title?: string; description?: string; markdown?: string;
  /** Safe provider identifier returned by Firecrawl, never an authorship claim. */
  upstreamProvider?: string;
  /** Validated exact-profile portrait metadata, never a separate page request. */
  photoUrl?: string;
};
export type PublicResearchRoute = "personal" | "lovable_managed";
export type PublicResearchFailureReason =
  | "profile_enrichment_disabled" | "profile_not_found" | "quota_exhausted"
  | "rate_limited" | "authentication" | "blocked" | "upstream_error"
  | "invalid_response" | "unreadable_content" | "timeout";
export type PublicResearchDiagnostic = {
  provider: "firecrawl" | "perplexity" | "public_reader" | "aetheris_internal" | "aetheris_crawl" | "scrapedo" | "datafuel"; route: PublicResearchRoute; operation: "search" | "scrape";
  outcome: "success" | "failure"; status?: number; reason?: PublicResearchFailureReason;
  upstreamProvider?: string;
};
export type PublicResearchProviderState = { diagnostics: PublicResearchDiagnostic[] };
export type PublicResearchProviderSummary = {
  /** Firecrawl transport attempts; scan retrieval stats count the requested pages. */
  attempted: number; succeeded: number; routesUsed: PublicResearchRoute[];
  failures: Partial<Record<PublicResearchFailureReason, number>>;
  diagnostics: PublicResearchDiagnostic[];
};
type ConfiguredKey = { secret: string; route: PublicResearchRoute; unavailable: boolean };
// Public state is safe to summarize/serialize. Credentials never enter it.
const credentials = new WeakMap<PublicResearchProviderState, ConfiguredKey[]>();
// Only explicitly requested, unlocked person research uses full-text discovery.
const fullTextScans = new WeakSet<PublicResearchProviderState>();
const quickScans = new WeakSet<PublicResearchProviderState>();
export function fullTextResearchEnabled(state: PublicResearchProviderState): boolean { return fullTextScans.has(state); }
const FIRECRAWL = "https://api.firecrawl.dev/v2";

export function createPublicResearchProviderState(options: { fullText?: boolean; quick?: boolean } = {}): PublicResearchProviderState {
  const state: PublicResearchProviderState = { diagnostics: [] };
  if (options.fullText) fullTextScans.add(state);
  if (options.quick) quickScans.add(state);
  const seen = new Set<string>();
  // This project's Lovable connection uses legacy DIRECT mode, with its
  // managed Firecrawl credential in _1. It is not the Lovable AI gateway.
  // Perplexity is the preferred discovery engine. If it fails or rate-limits,
  // Firecrawl's existing /v2/search endpoint becomes a bounded fallback.
  // The zero-credit public reader still precedes paid page scraping.
  const configured: Array<[string | undefined, PublicResearchRoute]> = [
    // firecrawl3 ran out of credits; try it last so working keys go first.
    [process.env.FIRECRAWL_API_KEY_2, "personal"],
    [process.env.FIRECRAWL_API_KEY, "personal"],
    [process.env.FIRECRAWL_API_KEY_1, "lovable_managed"],
    [process.env.firecrawl3, "personal"],
  ];
  credentials.set(state, configured.flatMap(([raw, route]) => {
    const secret = raw?.trim();
    if (!secret || seen.has(secret)) return [];
    seen.add(secret);
    return [{ secret, route, unavailable: false }];
  }));
  return state;
}

function perplexityConfigured(): boolean {
  return !!process.env.PERPLEXITY_API_KEY?.trim() && !!process.env.LOVABLE_API_KEY?.trim();
}
const perplexityDown = new WeakSet<PublicResearchProviderState>();
const publicReaderRateLimited = new WeakSet<PublicResearchProviderState>();
const aetherisCrawlUnavailable = new WeakSet<PublicResearchProviderState>();
const datafuelUnavailable = new WeakSet<PublicResearchProviderState>();
const datafuelRequests = new WeakMap<PublicResearchProviderState, number>();
const MAX_DATAFUEL_PAGES_PER_SCAN = 4;
// A hard per-scan ceiling stops a Perplexity outage from turning dozens of
// career and footprint queries into unbounded paid Firecrawl searches.
// The counter is per provider state (one scan), not shared across accounts.
const MAX_FIRECRAWL_SEARCH_FALLBACK_REQUESTS = 4;
const firecrawlFallbackRequests = new WeakMap<PublicResearchProviderState, number>();
// Account protection applies even when Perplexity is not configured.
// All Firecrawl search paths (identity rescue, discovery and competitors) use
// this shared per-scan state, so parallel lanes cannot exceed the ceiling.
export const MAX_FIRECRAWL_SEARCH_REQUESTS_PER_SCAN = 6;
export const MAX_FIRECRAWL_SCRAPE_REQUESTS_PER_SCAN = 3;
const firecrawlScrapeRequests = new WeakMap<PublicResearchProviderState, number>();
const scrapeDoRequests = new WeakMap<PublicResearchProviderState, number>();
const hostedCrawlRequests = new WeakMap<PublicResearchProviderState, number>();
const pageRequests = new WeakMap<PublicResearchProviderState, Map<string, Promise<PublicResearchHit | null>>>();
const searchRequests = new WeakMap<PublicResearchProviderState, Map<string, Promise<PublicResearchHit[]>>>();
// Reuse successful public search listings across the quick/deep passes in the same worker.
const publicSearchMemo = new Map<string, { expiresAt: number; hits: PublicResearchHit[] }>();
const firecrawlSearchRequests = new WeakMap<PublicResearchProviderState, number>();
const searchCap = (state: PublicResearchProviderState) => quickScans.has(state) ? 3 : MAX_FIRECRAWL_SEARCH_REQUESTS_PER_SCAN;
const scrapeCap = (state: PublicResearchProviderState) => quickScans.has(state) ? 1 : MAX_FIRECRAWL_SCRAPE_REQUESTS_PER_SCAN;

export function publicResearchSearchConfigured(state: PublicResearchProviderState): boolean {
  return perplexityConfigured() || !!credentials.get(state)?.length;
}
export function publicResearchSearchAvailable(state: PublicResearchProviderState): boolean {
  if (perplexityConfigured() && !perplexityDown.has(state)) return true;
  if ((firecrawlSearchRequests.get(state) ?? 0) >= Math.max(1, searchCap(state) - 1)) return false;
  if (perplexityConfigured() &&
      (firecrawlFallbackRequests.get(state) ?? 0) >= MAX_FIRECRAWL_SEARCH_FALLBACK_REQUESTS) return false;
  return !!credentials.get(state)?.some(key => !key.unavailable);
}

async function searchPerplexity(query: string, state: PublicResearchProviderState, limit: number): Promise<PublicResearchHit[] | null> {
  if (!perplexityConfigured() || perplexityDown.has(state)) return null;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 10000);
  try {
    const response = await fetch("https://connector-gateway.lovable.dev/perplexity/search", {
      method: "POST", signal: abort.signal,
      headers: {
        Authorization: "Bearer " + process.env.LOVABLE_API_KEY,
        "X-Connection-Api-Key": process.env.PERPLEXITY_API_KEY!,
        "Content-Type": "application/json",
      },
      // Preserve exact LinkedIn URLs and site-scoped queries. Removing site: silently
      // degraded the identity and authored-post research lanes.
      body: JSON.stringify({ query: query.replace(/\s+/g, " ").trim().slice(0, 400), max_results: Math.min(Math.max(limit, 1), 20) }),
    });
    const text = await response.text();
    if (!response.ok) {
      const reason: PublicResearchFailureReason = response.status === 402 ? "quota_exhausted"
        : response.status === 429 ? "rate_limited" : [401, 403].includes(response.status) ? "authentication" : "upstream_error";
      console.error("[research] perplexity search failed", response.status);
      state.diagnostics.push({ provider: "perplexity", route: "lovable_managed", operation: "search", outcome: "failure", reason, status: response.status });
      // Do not send every remaining discovery lane to a failing or unbillable connection.
      perplexityDown.add(state);
      return [];
    }
    const payload = object(JSON.parse(text));
    const nested = object(payload?.data);
    // Lovable connector and direct search responses may wrap results differently.
    const results = Array.isArray(payload?.results) ? payload.results
      : Array.isArray(nested?.results) ? nested.results
      : Array.isArray(nested?.web) ? nested.web
      : Array.isArray(payload?.web) ? payload.web
      : Array.isArray(payload?.data) ? payload.data : null;
    if (!results) {
      state.diagnostics.push({ provider: "perplexity", route: "lovable_managed", operation: "search", outcome: "failure", reason: "invalid_response", status: response.status });
      perplexityDown.add(state);
      return [];
    }
    const hits: PublicResearchHit[] = results.flatMap(raw => {
      const item = object(raw);
      if (!item || typeof item.url !== "string" || !publicResearchUrl(item.url)) return [];
      return [{ url: item.url, title: string(item.title), description: (string(item.snippet) || string(item.description)).slice(0, 1200) }];
    });
    state.diagnostics.push({ provider: "perplexity", route: "lovable_managed", operation: "search", outcome: "success", status: response.status });
    return hits;
  } catch {
    state.diagnostics.push({ provider: "perplexity", route: "lovable_managed", operation: "search", outcome: "failure", reason: abort.signal.aborted ? "timeout" : "upstream_error" });
    perplexityDown.add(state);
    return [];
  } finally { clearTimeout(timer); }
}

async function readWithPublicReader(url: string, state: PublicResearchProviderState): Promise<PublicResearchHit | null> {
  const { readPublicPageDetailed } = await import("./public-reader.server");
  const read = await readPublicPageDetailed(url);
  const text = read.ok ? read.text : "";
  const page: PublicResearchHit = { url, markdown: text.trim() };
  if (!read.ok || !readableResearchPage(page)) {
    if (!read.ok && read.reason === "rate_limited") publicReaderRateLimited.add(state);
    state.diagnostics.push({ provider: "public_reader", route: "lovable_managed", operation: "scrape", outcome: "failure",
      reason: read.ok ? "unreadable_content" : read.reason, ...(read.status ? { status: read.status } : {}) });
    return null;
  }
  const title = /^Title:\s*(.+)$/m.exec(text)?.[1]?.trim().slice(0, 170);
  state.diagnostics.push({ provider: "public_reader", route: "lovable_managed", operation: "scrape", outcome: "success", status: 200 });
  return { ...page, ...(title ? { title } : {}), markdown: page.markdown!.slice(0, 24000) };
}

export function publicResearchProviderSummary(state: PublicResearchProviderState): PublicResearchProviderSummary {
  const diagnostics = state.diagnostics.map(item => ({ ...item }));
  const failures: PublicResearchProviderSummary["failures"] = {};
  for (const item of diagnostics) if (item.reason) failures[item.reason] = (failures[item.reason] ?? 0) + 1;
  return {
    attempted: diagnostics.length,
    succeeded: diagnostics.filter(item => item.outcome === "success").length,
    routesUsed: [...new Set(diagnostics.map(item => item.route))], failures, diagnostics,
  };
}

export const readableResearchPage = (hit: PublicResearchHit): boolean =>
  !!hit.markdown && validPublicPageText(hit.markdown, 120) &&
  validPublicPageText((hit.title ? "Title: " + hit.title + "\n" : "") + hit.markdown, 120);

type JsonObject = Record<string, unknown>;
const object = (value: unknown): JsonObject | null => value !== null && typeof value === "object" && !Array.isArray(value)
  ? value as JsonObject : null;
const string = (value: unknown): string => typeof value === "string" ? value : "";
function metadataOf(payload: unknown): JsonObject | null {
  const root = object(payload);
  return object(object(root?.data)?.metadata) ?? object(root?.metadata);
}
function providerId(payload: unknown): string | undefined {
  const provider = metadataOf(payload)?.provider;
  const value = object(provider)?.id ?? provider;
  return typeof value === "string" && /^[a-z0-9_.:-]{1,80}$/i.test(value) ? value : undefined;
}
function provenanceTitle(title: string | undefined, provider: string | undefined): string | undefined {
  if (!provider) return title;
  const label = "Provider record: " + provider;
  // Triage retains170 title characters. Keep the provenance label inside that
  // bound while preserving the displayed person's name at the beginning.
  return title?.trim() ? title.trim().slice(0, 170 - label.length - 3) + " — " + label : label;
}
function pageStatus(payload: unknown): number | undefined {
  const value = metadataOf(payload)?.statusCode;
  const parsed = typeof value === "number" ? value : typeof value === "string" && /^\d{3}$/.test(value) ? Number(value) : NaN;
  return Number.isInteger(parsed) && parsed >= 100 && parsed <= 999 ? parsed : undefined;
}
const validPageStatus = (status: number) => (status >= 200 && status < 300) || status === 304;
function explicitFailure(payload: unknown): boolean {
  const root = object(payload);
  return root?.success === false || object(root?.data)?.success === false;
}
const metadataFailure = (payload: unknown): boolean => !!metadataOf(payload)?.error;
function profilePhoto(payload: unknown, profileUrl: string): string | undefined {
  const target = linkedInProfileSlug(profileUrl);
  if (!target || explicitFailure(payload) || metadataFailure(payload)) return undefined;
  const status = pageStatus(payload);
  if (status !== undefined && !validPageStatus(status)) return undefined;
  const metadata = metadataOf(payload);
  const declaredUrl = string(metadata?.ogUrl ?? metadata?.["og:url"]).trim();
  if (declaredUrl && linkedInProfileSlug(declaredUrl) !== target) return undefined;
  const root = object(payload);
  const body = string(object(root?.data)?.markdown ?? root?.markdown);
  const title = string(metadata?.title);
  if (!validPublicPageText((title ? "Title: " + title + "\n" : "") + body, 0)) return undefined;
  const image = publicResearchUrl(string(metadata?.ogImage ?? metadata?.["og:image"]));
  return image && isValidLinkedInPhotoUrl(image) ? image : undefined;
}
/** Inspect provider failure fields only. Never store or return their raw text. */
function errorText(payload: unknown): string {
  if (typeof payload === "string") return payload.slice(0, 4000);
  const root = object(payload);
  const nested = object(root?.error);
  return [root?.code, root?.error, root?.message, nested?.code, nested?.message,
    object(root?.data)?.code, object(root?.data)?.error, object(root?.data)?.message]
    .filter((value): value is string => typeof value === "string")
    .join(" ").slice(0, 4000).replace(/[_-]+/g, " ").toLowerCase();
}
function failureReason(status: number, payload: unknown, profile: boolean, targetStatus: boolean, operation: "search" | "scrape" = "search"): PublicResearchFailureReason {
  const details = errorText(payload);
  if (/enrichment.*(?:not enabled|disabled|not available|not allowed|unavailable|not supported)/i.test(details)) return "profile_enrichment_disabled";
  // Firecrawl routes LinkedIn person profiles through optional third-party
  // enrichment providers that require separate terms. That blocks only the
  // profile page, never the key's ordinary web search and page reads.
  if (/third party data terms|accept (?:the )?.*terms|terms required|datalegion|requires? action/.test(details)) return "profile_enrichment_disabled";
  if (profile && (status === 404 || /profile not found|person not found/.test(details))) return "profile_not_found";
  if (status === 402 || /payment required|credit limit|(?:insufficient|exhausted|out of|no remaining).*(?:credits?|quota)|(?:credits?|quota).*(?:exhausted|exceeded)/.test(details)) return "quota_exhausted";
  if (status === 429 || /rate limit|too many requests/.test(details)) return "rate_limited";
  if (status === 401 || /invalid (?:api key|token)|unauthori[sz]ed|authentication/.test(details)) return "authentication";
  if (status === 403) {
    const targetBlocked = targetStatus ||
      /robots|blocked|forbidden url|url not allowed|unsupported site|site not supported|do not support this site|does not support this site|not supported for (?:this )?site|cannot scrape|cannot crawl|linkedin/.test(details);
    // A bad key is reported as 401. A page read refused with 403 is a
    // site-level block unless the provider explicitly blames the key.
    const keyBlamed = /api key|token|unauthori[sz]ed|authentication/.test(details);
    return targetBlocked || (operation === "scrape" && !keyBlamed) ? "blocked" : "authentication";
  }
  if (status === 999) return "blocked";
  return "upstream_error";
}
function recordFailure(
  state: PublicResearchProviderState, key: ConfiguredKey, operation: "search" | "scrape",
  reason: PublicResearchFailureReason, status?: number, upstreamProvider?: string, keyFailure = false,
) {
  state.diagnostics.push({ provider: "firecrawl", route: key.route, operation, outcome: "failure",
    reason, ...(status ? { status } : {}), ...(upstreamProvider ? { upstreamProvider } : {}) });
  if (keyFailure && ["authentication", "quota_exhausted", "rate_limited"].includes(reason)) key.unavailable = true;
}

const PAGE_LEVEL_FAILURES: PublicResearchFailureReason[] = ["blocked", "profile_enrichment_disabled", "profile_not_found"];
function pageLevelFailure(state: PublicResearchProviderState): boolean {
  const last = state.diagnostics[state.diagnostics.length - 1];
  return !!last && last.outcome === "failure" && !!last.reason && PAGE_LEVEL_FAILURES.includes(last.reason);
}

async function firecrawlRequest(
  state: PublicResearchProviderState, key: ConfiguredKey, operation: "search" | "scrape",
  body: JsonObject, profile: boolean, identityRescue = false,
): Promise<{ payload: unknown; status: number; upstreamProvider?: string } | null> {
  if (operation === "search") {
    const used = firecrawlSearchRequests.get(state) ?? 0;
    if (used >= (identityRescue ? searchCap(state) : Math.max(1, searchCap(state) - 1))) return null;
    // Reserve synchronously, before parallel search workers can dispatch.
    firecrawlSearchRequests.set(state, used + 1);
  } else {
    const used = firecrawlScrapeRequests.get(state) ?? 0;
    if (used >= scrapeCap(state)) return null;
    firecrawlScrapeRequests.set(state, used + 1);
  }
  const abort = new AbortController();
  // Firecrawl's own page timeout is 15s; bound client abort so stalled requests fail over faster.
  const timer = setTimeout(() => abort.abort(), operation === "search" ? 20000 : 12000);
  try {
    const response = await fetch(FIRECRAWL + "/" + operation, {
      method: "POST", signal: abort.signal,
      headers: { Authorization: "Bearer " + key.secret, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    // Error APIs sometimes return plain text instead of the documented JSON.
    const text = await response.text();
    let payload: unknown;
    try { payload = JSON.parse(text); }
    catch {
      if (!response.ok) {
        recordFailure(state, key, operation, failureReason(response.status, text, profile, false, operation), response.status, undefined, true);
      } else recordFailure(state, key, operation, "invalid_response", response.status);
      return null;
    }
    const upstreamProvider = providerId(payload);
    const target = pageStatus(payload);
    if (!response.ok || explicitFailure(payload)) {
      recordFailure(state, key, operation, failureReason(response.status, payload, profile, false, operation), response.status, upstreamProvider, true);
      return null;
    }
    // Firecrawl can return HTTP200 while reporting a blocked, missing or
    // redirected target in metadata. Cached304 content still needs validation.
    if (metadataFailure(payload) || (target !== undefined && !validPageStatus(target))) {
      const status = target ?? response.status;
      recordFailure(state, key, operation, failureReason(status, metadataFailure(payload) ? metadataOf(payload) : payload, profile, true, operation), status, upstreamProvider);
      return null;
    }
    return { payload, status: response.status, upstreamProvider };
  } catch {
    recordFailure(state, key, operation, abort.signal.aborted ? "timeout" : "upstream_error");
    return null;
  } finally { clearTimeout(timer); }
}

function normalizedHit(raw: unknown): PublicResearchHit | null {
  const value = object(raw);
  if (!value || typeof value.url !== "string") return null;
  const target = pageStatus(value);
  const hit: PublicResearchHit = {
    url: value.url, title: string(value.title), description: string(value.description),
    markdown: explicitFailure(value) || metadataFailure(value) || (target !== undefined && !validPageStatus(target)) ? "" : string(value.markdown),
    ...(providerId(value) ? { upstreamProvider: providerId(value) } : {}),
    ...(profilePhoto(value, value.url) ? { photoUrl: profilePhoto(value, value.url) } : {}),
  };
  if (hit.markdown && !readableResearchPage(hit)) hit.markdown = "";
  hit.title = provenanceTitle(hit.title, hit.upstreamProvider);
  return hit;
}

export function searchPublicResearch(query: string, state: PublicResearchProviderState, limit: number, _scrape: boolean, preferFirecrawl = false): Promise<PublicResearchHit[]> {
  let memo = searchRequests.get(state);
  if (!memo) { memo = new Map(); searchRequests.set(state, memo); }
  const key = query.trim().replace(/\s+/g, " ") + "|" + limit + "|" + preferFirecrawl;
  const prior = memo.get(key);
  if (prior) return prior;
  const cached = process.env.NODE_ENV !== "test" ? publicSearchMemo.get(key) : undefined;
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.hits.map(hit => ({ ...hit })));
  const request = searchPublicResearchUncached(query, state, limit, preferFirecrawl).then(hits => {
    if (hits.length && process.env.NODE_ENV !== "test") {
      publicSearchMemo.set(key, { expiresAt: Date.now() + 15 * 60_000, hits: hits.map(hit => ({ ...hit })) });
      if (publicSearchMemo.size > 150) publicSearchMemo.delete(publicSearchMemo.keys().next().value!);
    }
    return hits;
  });
  memo.set(key, request);
  return request;
}

async function searchPublicResearchUncached(query: string, state: PublicResearchProviderState, limit: number, preferFirecrawl: boolean): Promise<PublicResearchHit[]> {
  // Full-text retrieval is a separate step, never bundled into paid discovery.
  const viaLovable = await searchPerplexity(query, state, limit);
  // A healthy 200 with zero hits is NOT a provider failure: do not purchase
  // Firecrawl searches for a legitimate empty result. 402/429/5xx, malformed
  // payloads and network timeouts mark Perplexity down for this scan instead.
  const fallback = perplexityConfigured() && (perplexityDown.has(state) || (preferFirecrawl && !viaLovable?.length));
  if (perplexityConfigured() && !fallback) return viaLovable ?? [];

  for (const key of credentials.get(state) ?? []) {
    if ((firecrawlSearchRequests.get(state) ?? 0) >= Math.max(1, searchCap(state) - 1)) break;
    if (key.unavailable) continue;
    if (fallback) {
      const used = firecrawlFallbackRequests.get(state) ?? 0;
      if (used >= MAX_FIRECRAWL_SEARCH_FALLBACK_REQUESTS) return [];
      // Reserve BEFORE awaiting: parallel research lanes share the same cap.
      firecrawlFallbackRequests.set(state, used + 1);
    }
    const result = await firecrawlRequest(state, key, "search", {
      query, limit: Math.min(Math.max(limit, 1), 10), timeout: 45000,
      // Search results only. Select and retrieve relevant pages separately.
    }, false);
    if (!result) { if (key.unavailable) continue; return []; }
    const root = object(result.payload);
    const raw = object(root?.data)?.web ?? root?.data;
    if (!Array.isArray(raw)) {
      recordFailure(state, key, "search", "invalid_response", result.status, result.upstreamProvider);
      continue;
    }
    const hits = raw.map(normalizedHit).filter((hit): hit is PublicResearchHit => hit !== null);
    state.diagnostics.push({ provider: "firecrawl", route: key.route, operation: "search", outcome: "success", status: result.status,
      ...(result.upstreamProvider ? { upstreamProvider: result.upstreamProvider } : {}) });
    return hits;
  }
  return [];
}

/**
 * One narrowly scoped rescue search when a healthy Perplexity response does
 * not index the exact LinkedIn profile. Ordinary searchPublicResearch() does
 * not fall back after 200/empty, which is correct for broad searches but was
 * blocking legitimate, searchable identities such as /in/nidalhamida.
 *
 * This makes at most two successful targeted Firecrawl search requests,
 * asks for snippets only (not profile enrichment), and accepts ONLY the
 * literal profile URL supplied by the user. No namesakes are promoted.
 */
export async function searchExactLinkedInIdentityFallback(
  slug: string, state: PublicResearchProviderState,
): Promise<{ hits: PublicResearchHit[]; requests: number }> {
  if (!/^[a-z0-9][a-z0-9._-]{2,100}$/i.test(slug)) return { hits: [], requests: 0 };
  const canonicalSlug = slug.toLowerCase();
  // Indexed profiles often contain a readable name but not their opaque URL
  // suffix in searchable text. If the exact-handle query is empty, try the
  // human-readable name from a hyphenated slug. The returned URL must STILL
  // match the supplied profile exactly: a namesake is never an identity.
  const tokens = canonicalSlug.replace(/-[0-9a-f]{5,}$/i, "").split(/[-_.]+/g).filter(Boolean);
  const name = tokens.length >= 2 && tokens.length <= 4 && tokens.every(token => /^[a-z]{2,}$/.test(token))
    ? tokens.join(" ") : "";
  const queries = [
    'site:linkedin.com/in/' + canonicalSlug + ' "' + canonicalSlug + '"',
    ...(name ? ['site:linkedin.com/in/ "' + name + '"'] : []),
  ];
  let requests = 0;
  for (const query of queries) {
    for (const key of credentials.get(state) ?? []) {
      if ((firecrawlSearchRequests.get(state) ?? 0) >= searchCap(state)) break;
      if (key.unavailable) continue;
      requests++;
      const result = await firecrawlRequest(state, key, "search", {
        query, limit: 5, timeout: 30000,
        // Search listings only: no LinkedIn profile enrichment or paid scrape.
      }, false, true);
      if (!result) continue;
      const root = object(result.payload);
      const raw = object(root?.data)?.web ?? root?.data;
      if (!Array.isArray(raw)) {
        recordFailure(state, key, "search", "invalid_response", result.status, result.upstreamProvider);
        continue;
      }
      const hits = raw.map(normalizedHit)
        .filter((hit): hit is PublicResearchHit => hit !== null && linkedInProfileSlug(hit.url) === canonicalSlug);
      state.diagnostics.push({ provider: "firecrawl", route: key.route, operation: "search", outcome: "success", status: result.status,
        ...(result.upstreamProvider ? { upstreamProvider: result.upstreamProvider } : {}) });
      if (hits.length) return { hits, requests };
      // A valid empty result is a search-query issue, not a broken key.
      // Try the readable-name query without switching credentials.
      break;
    }
  }
  return { hits: [], requests };
}

export function retrievePublicResearchPage(url: string, state: PublicResearchProviderState): Promise<PublicResearchHit | null> {
  const safe = publicResearchUrl(url);
  if (!safe || new URL(safe).protocol !== "https:") return Promise.resolve(null);
  let memo = pageRequests.get(state);
  if (!memo) { memo = new Map(); pageRequests.set(state, memo); }
  const prior = memo.get(safe);
  if (prior) return prior;
  const request = retrievePublicResearchPageUncached(safe, state);
  memo.set(safe, request);
  return request;
}

async function retrievePublicResearchPageUncached(safe: string, state: PublicResearchProviderState): Promise<PublicResearchHit | null> {
  const url = safe;
  // The zero-Firecrawl-credit reader is the first retrieval path for public
  // professional articles, interviews and biographies, regardless of which
  // search provider discovered the URL. Never attempt restricted LinkedIn
  // pages through this reader; those remain provider-dependent.
  // Perplexity only discovers URLs; it does not retrieve complete pages.
  const hasPaidScraperFallback =
    Boolean(credentials.get(state)?.some(key => !key.unavailable)) || Boolean(process.env.SCRAPEDO_API_KEY?.trim()) || aetherisCrawlConfigured() || Boolean(process.env.DATAFUEL_API_KEY?.trim());
  if (publicReaderEligible(safe) && (!publicReaderRateLimited.has(state) || !hasPaidScraperFallback)) {
    const freePage = await readWithPublicReader(safe, state);
    if (freePage) return freePage;
  }
  // Reuse the same self-hosted Aetheris Crawl backend as the Aetheris
  // Website Golden Report scanner. It returns real page text for the
  // existing identity/evidence pipeline, not new unverified conclusions.
  // Free reader stays first; paid Firecrawl and Scrape.do remain fallbacks.
  // Production has a secure in-process reader even without AC_CRAWL_BASE_URL.
  // Unit tests use isolated mocked providers, not live network requests.
  if (publicReaderEligible(safe) && process.env.NODE_ENV !== "test") {
    const direct = await readWithAetherisInternal(safe);
    if (direct) {
      state.diagnostics.push({ provider: "aetheris_internal", route: "personal",
        operation: "scrape", outcome: "success", status: 200 });
      return { url: safe, ...(direct.title ? { title: direct.title } : {}), markdown: direct.text };
    }
    state.diagnostics.push({ provider: "aetheris_internal", route: "personal",
      operation: "scrape", outcome: "failure", reason: "unreadable_content" });
  }
  if (publicReaderEligible(safe) && aetherisCrawlConfigured() && !aetherisCrawlUnavailable.has(state) && (hostedCrawlRequests.get(state) ?? 0) < 8) {
    hostedCrawlRequests.set(state, (hostedCrawlRequests.get(state) ?? 0) + 1);
    const read = await readWithAetherisCrawl(safe);
    if (read) {
      if (read.ok) {
        state.diagnostics.push({
          provider: "aetheris_crawl", route: "personal", operation: "scrape",
          outcome: "success", status: read.status,
        });
        return { url: safe, ...(read.title ? { title: read.title } : {}), markdown: read.text };
      }
      state.diagnostics.push({
        provider: "aetheris_crawl", route: "personal", operation: "scrape",
        outcome: "failure", reason: read.reason,
        ...(read.status ? { status: read.status } : {}),
      });
      // A site block is not a disabled service. Bad auth or exhausted quota
      // should not burn calls on every subsequent URL in the same scan.
      if (["authentication", "quota_exhausted", "rate_limited"].includes(read.reason))
        aetherisCrawlUnavailable.add(state);
    }
  }
  // Share the remaining public-page work between alternate providers.
  // Choose a stable first provider per URL, never call both after a success.
  const alternateReaders = [
    async (): Promise<PublicResearchHit | null> => {
      if (!publicReaderEligible(safe) || !process.env.SCRAPEDO_API_KEY?.trim() || (scrapeDoRequests.get(state) ?? 0) >= 8) return null;
      scrapeDoRequests.set(state, (scrapeDoRequests.get(state) ?? 0) + 1);
      const { readWithScrapeDo } = await import("./scrapedo-reader.server");
      const html = await readWithScrapeDo(safe);
      if (html) {
        const page: PublicResearchHit = { url, title: html.title, markdown: html.text };
        if (readableResearchPage(page)) {
          state.diagnostics.push({ provider: "scrapedo", route: "personal", operation: "scrape", outcome: "success", status: 200 });
          return { ...page, markdown: page.markdown!.slice(0, 24000) };
        }
      }
      state.diagnostics.push({ provider: "scrapedo", route: "personal", operation: "scrape", outcome: "failure", reason: html ? "unreadable_content" : "blocked" });
      return null;
    },
    async (): Promise<PublicResearchHit | null> => {
      const key = process.env.DATAFUEL_API_KEY?.trim();
      const used = datafuelRequests.get(state) ?? 0;
      if (!key || !publicReaderEligible(safe) || datafuelUnavailable.has(state) || used >= MAX_DATAFUEL_PAGES_PER_SCAN) return null;
      datafuelRequests.set(state, used + 1);
      const result = await fetchDataFuelPage(safe, key);
      if (result.ok) {
        const page: PublicResearchHit = { url: safe, markdown: result.text, upstreamProvider: "datafuel" };
        if (readableResearchPage(page)) {
          state.diagnostics.push({ provider: "datafuel", route: "personal", operation: "scrape", outcome: "success", status: result.status });
          return page;
        }
        state.diagnostics.push({ provider: "datafuel", route: "personal", operation: "scrape", outcome: "failure", reason: "unreadable_content" });
      } else {
        state.diagnostics.push({ provider: "datafuel", route: "personal", operation: "scrape", outcome: "failure", reason: result.reason, status: result.status });
        if (["authentication", "quota_exhausted", "rate_limited", "timeout"].includes(result.reason)) datafuelUnavailable.add(state);
      }
      return null;
    },
  ];
  const alternateFirst = Array.from(safe).reduce((hash, c) => (hash * 31 + c.charCodeAt(0)) >>> 0, 0) % alternateReaders.length;
  for (let i = 0; i < alternateReaders.length; i++) {
    const hit = await alternateReaders[(alternateFirst + i) % alternateReaders.length]();
    if (hit) return hit;
  }
  // Firecrawl is the last resort, with a hard per-pass request ceiling.
  // Do not route unrelated social/login pages through paid crawlers.
  if (!publicPageEligible(safe) && !linkedInProfileSlug(safe)) return null;
  return retrieveWithFirecrawl(url, safe, state);
}

async function retrieveWithFirecrawl(url: string, safe: string, state: PublicResearchProviderState): Promise<PublicResearchHit | null> {
  for (const key of credentials.get(state) ?? []) {
    if ((firecrawlScrapeRequests.get(state) ?? 0) >= scrapeCap(state)) break;
    if (key.unavailable) continue;
    const result = await firecrawlRequest(state, key, "scrape", {
      url: safe, formats: ["markdown"], onlyMainContent: true, timeout: 15000,
    }, !!linkedInProfileSlug(safe));
    if (!result) {
      // Retry on another account only for a credential/quota failure.
      if (pageLevelFailure(state) || !key.unavailable) return null;
      continue;
    }
    const root = object(result.payload);
    const data = object(root?.data) ?? root;
    if (!data || typeof data.markdown !== "string") {
      recordFailure(state, key, "scrape", "invalid_response", result.status, result.upstreamProvider);
      return null;
    }
    const page: PublicResearchHit = { url, title: string(metadataOf(root)?.title), markdown: data.markdown.trim(),
      ...(result.upstreamProvider ? { upstreamProvider: result.upstreamProvider } : {}),
      ...(profilePhoto(root, safe) ? { photoUrl: profilePhoto(root, safe) } : {}) };
    if (!readableResearchPage(page)) {
      recordFailure(state, key, "scrape", "unreadable_content", result.status, result.upstreamProvider);
      return null;
    }
    state.diagnostics.push({ provider: "firecrawl", route: key.route, operation: "scrape", outcome: "success", status: result.status,
      ...(result.upstreamProvider ? { upstreamProvider: result.upstreamProvider } : {}) });
    return { ...page, title: provenanceTitle(page.title, page.upstreamProvider), markdown: page.markdown!.slice(0, 24000) };
  }
  return null;
}

export async function retrievePublicResearchText(url: string, state: PublicResearchProviderState): Promise<string | null> {
  return (await retrievePublicResearchPage(url, state))?.markdown ?? null;
}

/** Explicit portrait lookup uses the same Firecrawl transports. Metadata-only
 * success is allowed here without promoting a thin page into text evidence. */
export async function retrievePublicResearchPhoto(url: string, state: PublicResearchProviderState): Promise<string | null> {
  const safe = publicResearchUrl(url);
  if (!safe || !safe.startsWith("https:") || !linkedInProfileSlug(safe)) return null;
  for (const key of credentials.get(state) ?? []) {
    if ((firecrawlScrapeRequests.get(state) ?? 0) >= scrapeCap(state)) break;
    if (key.unavailable) continue;
    const result = await firecrawlRequest(state, key, "scrape", {
      url: safe, formats: ["markdown"], onlyMainContent: true, timeout: 15000,
    }, true);
    if (!result) continue;
    const photoUrl = profilePhoto(result.payload, safe);
    if (!photoUrl) {
      recordFailure(state, key, "scrape", "unreadable_content", result.status, result.upstreamProvider);
      return null;
    }
    state.diagnostics.push({ provider: "firecrawl", route: key.route, operation: "scrape", outcome: "success", status: result.status,
      ...(result.upstreamProvider ? { upstreamProvider: result.upstreamProvider } : {}) });
    return photoUrl;
  }
  return null;
}
