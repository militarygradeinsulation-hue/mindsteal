/**
 * Read-only, owner-triggered network checks for the exact three page retrieval
 * providers used by the Mindprint scanner.
 *
 * Never returns API keys, provider response bodies, personal URLs, or headers.
 * Checks are NOT run on page load because Firecrawl and Scrape.do may bill.
 */
import { htmlToReadableText } from "./scrapedo-reader.server";
import { aetherisCrawlConfigured, readWithAetherisCrawl } from "./aetheris-crawl.server";
import { readWithAetherisInternal } from "./aetheris-internal-reader.server";

export type ScannerService = "web_reader" | "aetheris_internal" | "aetheris_crawl" | "firecrawl" | "scrapedo";
export type ScannerProbe = {
  service: ScannerService;
  configured: boolean;
  healthy: boolean;
  status: number | null;
  readableCharacters: number;
  failure: "not_configured" | "http_error" | "unreadable" | "timeout_or_network" | null;
};

const TEST_URL = "https://www.iana.org/domains/reserved";
const MAX_RESPONSE = 75000;
const contentLooksRight = (text: string) =>
  text.length >= 170 && /IANA|reserved domains|special-use domain/i.test(text);
const key = (env: Record<string, string | undefined>, name: string) => env[name]?.trim() ?? "";
export function scannerProviderConfigured(env: Record<string, string | undefined>): Record<ScannerService, boolean> {
  return {
    web_reader: true, // public Jina reader; does not use a server credential
    aetheris_internal: true, // built-in, private server-to-public-page HTTPS reader
    aetheris_crawl: aetherisCrawlConfigured(env),
    firecrawl: Boolean(
      key(env, "firecrawl3") || key(env, "FIRECRAWL_API_KEY_2") ||
      key(env, "FIRECRAWL_API_KEY") || key(env, "FIRECRAWL_API_KEY_1")
    ),
    scrapedo: Boolean(key(env, "SCRAPEDO_API_KEY")),
  };
}
function selectFirecrawlKey(env: Record<string, string | undefined>) {
  return key(env, "firecrawl3") || key(env, "FIRECRAWL_API_KEY_2") ||
    key(env, "FIRECRAWL_API_KEY") || key(env, "FIRECRAWL_API_KEY_1");
}

async function requestWithTimeout(
  fetcher: typeof fetch, url: string, init: RequestInit = {},
): Promise<{ status: number; text: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetcher(url, { ...init, signal: controller.signal });
    const text = (await response.text()).slice(0, MAX_RESPONSE);
    return { status: response.status, text };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkScannerConnections(
  fetcher: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
  nativeReader: typeof readWithAetherisInternal = readWithAetherisInternal,
): Promise<{ checkedAt: string; services: ScannerProbe[] }> {
  const configured = scannerProviderConfigured(env);
  const missing = (service: ScannerService): ScannerProbe => ({
    service, configured: false, healthy: false, status: null,
    readableCharacters: 0, failure: "not_configured",
  });
  const check = async (
    service: ScannerService, url: string, init: RequestInit,
    extract: (text: string) => string,
  ): Promise<ScannerProbe> => {
    if (!configured[service]) return missing(service);
    const result = await requestWithTimeout(fetcher, url, init);
    if (!result) return {
      service, configured: true, healthy: false, status: null,
      readableCharacters: 0, failure: "timeout_or_network",
    };
    if (result.status !== 200) return {
      service, configured: true, healthy: false, status: result.status,
      readableCharacters: 0, failure: "http_error",
    };
    let text = "";
    try { text = extract(result.text); } catch { /* provider returned invalid content */ }
    const healthy = contentLooksRight(text);
    return { service, configured: true, healthy, status: result.status,
      readableCharacters: text.length, failure: healthy ? null : "unreadable" };
  };

  const firecrawlApiKey = selectFirecrawlKey(env);
  const scrapeDoApiKey = key(env, "SCRAPEDO_API_KEY");
  // Exactly one request per provider. Never silently rotate or expend multiple
  // provider credentials on a manual health check.
  const services = await Promise.all([
    check("web_reader", "https://r.jina.ai/" + TEST_URL, {
      headers: { Accept: "text/plain", "X-Return-Format": "markdown" },
    }, text => text),
    (async (): Promise<ScannerProbe> => {
      const read = await nativeReader(TEST_URL);
      const healthy = !!read && contentLooksRight(read.text);
      return {
        service: "aetheris_internal", configured: true, healthy,
        status: read ? 200 : null, readableCharacters: read?.text.length ?? 0,
        failure: healthy ? null : "unreadable",
      };
    })(),
    (async (): Promise<ScannerProbe> => {
      if (!configured.aetheris_crawl) return missing("aetheris_crawl");
      const result = await readWithAetherisCrawl(TEST_URL, fetcher, env);
      if (!result) return missing("aetheris_crawl");
      return {
        service: "aetheris_crawl", configured: true, healthy: result.ok &&
          contentLooksRight(result.text),
        status: result.status ?? null,
        readableCharacters: result.ok ? result.text.length : 0,
        failure: !result.ok ? (result.reason === "timeout" || result.reason === "upstream_error" ?
          "timeout_or_network" : result.reason === "unreadable_content" ? "unreadable" : "http_error")
          : contentLooksRight(result.text) ? null : "unreadable",
      };
    })(),
    check("firecrawl", "https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { Authorization: "Bearer " + firecrawlApiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ url: TEST_URL, formats: ["markdown"], onlyMainContent: true, timeout: 9000 }),
    }, text => {
      const data = JSON.parse(text) as { data?: { markdown?: unknown }; markdown?: unknown };
      const markdown = data.data?.markdown ?? data.markdown;
      return typeof markdown === "string" ? markdown : "";
    }),
    check("scrapedo", "https://api.scrape.do/?token=" + encodeURIComponent(scrapeDoApiKey) +
      "&url=" + encodeURIComponent(TEST_URL), {}, text => htmlToReadableText(text).text),
  ]);
  return { checkedAt: new Date().toISOString(), services };
}
