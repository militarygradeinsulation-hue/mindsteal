/**
 * Optional server-only Aetheris Crawl transport.
 *
 * This is the same /v1/scrape and /v1/crawl contract used by the Aetheris
 * Website Golden Report edge function. The crawl server itself is NOT a
 * search engine or a behavioral-analysis provider. Its page text must still
 * pass Mindprint's independent identity and evidence checks.
 */
import { validPublicPageText } from "./public-page-validation";
import { publicReaderEligible } from "./public-reader.server";
import { publicResearchUrl } from "./research-attribution";

export type AetherisCrawlFailure =
  "authentication" | "quota_exhausted" | "rate_limited" | "blocked" |
  "upstream_error" | "invalid_response" | "unreadable_content" | "timeout";

export type AetherisCrawlRead =
  | { ok: true; title?: string; text: string; status: number }
  | { ok: false; reason: AetherisCrawlFailure; status?: number };

export type AetherisCrawlPage = { url: string; title?: string; markdown?: string };

const MAX_RESPONSE_CHARS = 500_000;
const MAX_MARKDOWN_CHARS = 24_000;
const PRIVATE_HOST = /^(?:localhost|127(?:\.\d{1,3}){3}|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|169\.254(?:\.\d{1,3}){2}|0(?:\.\d{1,3}){3}|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|\[?::1\]?)$/i;

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

function valueText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** In production only a public HTTPS origin is accepted. Local HTTP exists
 * solely for running the user's documented localhost:8080 service in development.
 * Never accept an arbitrary browser-supplied base URL or credentials. */
export function aetherisCrawlBaseUrl(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const raw = env.AC_CRAWL_BASE_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    const hostname = parsed.hostname.toLowerCase();
    const local = hostname === "localhost" || hostname === "127.0.0.1";
    if (parsed.username || parsed.password || parsed.search || parsed.hash ||
        parsed.pathname !== "/" || hostname.endsWith(".local") ||
        hostname.endsWith(".internal")) return null;
    if (local && parsed.protocol === "http:" && env.NODE_ENV !== "production")
      return parsed.origin;
    if (parsed.protocol !== "https:" || PRIVATE_HOST.test(hostname) ||
        hostname.startsWith("fc00:") || hostname.startsWith("fe80:")) return null;
    return parsed.origin;
  } catch { return null; }
}

export function aetherisCrawlConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return aetherisCrawlBaseUrl(env) !== null;
}

function errorReason(status: number): AetherisCrawlFailure {
  if (status === 401 || status === 403) return "authentication";
  if (status === 402) return "quota_exhausted";
  if (status === 429) return "rate_limited";
  if (status === 404 || status === 451) return "blocked";
  return "upstream_error";
}

async function postAetheris(
  path: "/v1/scrape" | "/v1/crawl",
  body: Record<string, unknown>,
  fetcher: typeof fetch,
  env: Record<string, string | undefined>,
): Promise<{ status: number; payload: Record<string, unknown> } | AetherisCrawlRead | null> {
  const base = aetherisCrawlBaseUrl(env);
  if (!base) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetcher(base + path, {
      method: "POST",
      signal: controller.signal,
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        ...(env.AC_API_KEY?.trim() ? { Authorization: "Bearer " + env.AC_API_KEY.trim() } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) return { ok: false, reason: errorReason(response.status), status: response.status };
    if (Number(response.headers.get("content-length") || 0) > MAX_RESPONSE_CHARS)
      return { ok: false, reason: "invalid_response", status: response.status };
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS)
      return { ok: false, reason: "invalid_response", status: response.status };
    let payload: Record<string, unknown> | null = null;
    try { payload = object(JSON.parse(raw)); } catch { /* not valid JSON */ }
    if (!payload || payload.success === false || payload.error ||
        object(payload.data)?.success === false || object(payload.data)?.error)
      return { ok: false, reason: "invalid_response", status: response.status };
    return { status: response.status, payload };
  } catch {
    return { ok: false, reason: controller.signal.aborted ? "timeout" : "upstream_error" };
  } finally { clearTimeout(timer); }
}

/** Reads one already-discovered public web URL. Does not scrape LinkedIn or
 * other social networks, logins, private hosts or URLs containing access tokens. */
export async function readWithAetherisCrawl(
  input: string,
  fetcher: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
): Promise<AetherisCrawlRead | null> {
  if (!aetherisCrawlConfigured(env)) return null;
  if (!publicReaderEligible(input)) return { ok: false, reason: "blocked" };
  const url = publicResearchUrl(input)!;
  const result = await postAetheris("/v1/scrape",
    { url, force: false, include_html: false }, fetcher, env);
  if (!result || "ok" in result) return result;
  const data = object(result.payload.data) ?? result.payload;
  const text = valueText(data.markdown ?? data.content ?? data.text);
  const metadata = object(data.metadata) ?? object(result.payload.metadata);
  const status = metadata?.statusCode;
  if (typeof status === "number" && (status < 200 || status >= 300))
    return { ok: false, reason: errorReason(status), status };
  const title = valueText(metadata?.title ?? data.title).slice(0, 170);
  if (!validPublicPageText(text, 120))
    return { ok: false, reason: "unreadable_content", status: result.status };
  return { ok: true, text: text.slice(0, MAX_MARKDOWN_CHARS), status: result.status,
    ...(title ? { title } : {}) };
}

/** Bounded same-site crawl for an explicitly requested company web target.
 * No background crawling or unlimited retries. Returns only candidate public
 * links; callers must separately retrieve and attribute their content.
 * Aetheris Website's Golden Report engine already uses this endpoint directly. */
export async function crawlAetherisWebsite(
  input: string,
  fetcher: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
): Promise<string[]> {
  if (!aetherisCrawlConfigured(env) || !publicReaderEligible(input)) return [];
  const url = publicResearchUrl(input)!;
  const response = await postAetheris("/v1/crawl",
    { url, limit: 8, max_depth: 1, use_sitemap: true }, fetcher, env);
  if (!response || "ok" in response) return [];
  const data = object(response.payload.data) ?? response.payload;
  const pages = Array.isArray(data.pages) ? data.pages
    : Array.isArray(data.results) ? data.results
      : Array.isArray(data.documents) ? data.documents : [];
  const urls = [
    ...(Array.isArray(data.links) ? data.links : []),
    ...pages.map(item => object(item)?.url),
  ];
  const root = new URL(url);
  const found = new Set<string>();
  for (const candidate of urls) {
    if (typeof candidate !== "string" || !publicReaderEligible(candidate)) continue;
    const safe = publicResearchUrl(candidate);
    if (!safe) continue;
    const link = new URL(safe);
    if (link.hostname !== root.hostname || link.protocol !== root.protocol) continue;
    found.add(safe);
    if (found.size >= 8) break;
  }
  return [...found];
}
