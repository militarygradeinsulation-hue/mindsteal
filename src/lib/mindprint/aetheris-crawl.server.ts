import { publicResearchUrl } from "./research-attribution";

type CrawlOutput = {
  success?: boolean; markdown?: string; method?: string;
  cached?: boolean; cost_units?: number; error?: string;
};
/** Optional separately hosted Aetheris Crawl Python API.
 * Use server-side credentials only; do not expose service URLs or API keys to clients.
 * Aetheris Crawl enforces robots, caching and cheap HTTP-before-browser selection.
 */
export function aetherisCrawlConfigured(): boolean {
  const origin = process.env["AETHERIS_CRAWL_URL"];
  if (!origin) return false;
  try {
    const u = new URL(origin);
    return u.protocol === "https:" && !u.username && !u.password && !u.port &&
      u.hostname !== "localhost" && !/^(?:127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname);
  } catch { return false; }
}
export async function aetherisCrawlText(url: string): Promise<string | null> {
  if (!aetherisCrawlConfigured()) return null;
  const safe = publicResearchUrl(url);
  if (!safe || !safe.startsWith("https://")) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12500);
  try {
    const base = process.env["AETHERIS_CRAWL_URL"]!;
    const res = await fetch(new URL("/v1/scrape", base), {
      method: "POST", signal: controller.signal,
      headers: { "Content-Type": "application/json",
        ...(process.env["AETHERIS_CRAWL_API_KEY"] ? { Authorization: "Bearer " + process.env["AETHERIS_CRAWL_API_KEY"] } : {}) },
      body: JSON.stringify({ url: safe, include_html: false }),
    });
    if (!res.ok) return null;
    const result = await res.json() as CrawlOutput;
    if (!result.success || typeof result.markdown !== "string") return null;
    const text = result.markdown.trim();
    return text.length >= 120 ? text.slice(0, 24000) : null;
  } catch { return null; }
  finally { clearTimeout(timeout); }
}
