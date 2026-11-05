import { publicResearchUrl } from "./research-attribution";
import { publicReaderEligible } from "./public-reader.server";
import { validPublicPageText } from "./public-page-validation";

/** Short-lived, process-local cache; never store credentials or private pages. */
const pages = new Map<string, { text: string; expires: number }>();
const pending = new Map<string, Promise<string | null>>();
const TTL = 6 * 60 * 60 * 1000;
const MAX = 200;
export function cachedPublicText(url: string): string | null {
  const record = pages.get(url);
  if (!record) return null;
  if (record.expires < Date.now()) { pages.delete(url); return null; }
  return record.text;
}
export function rememberPublicText(url: string, text: string): void {
  if (!validPublicPageText(text, 120)) return;
  if (pages.size >= MAX) pages.delete(pages.keys().next().value!);
  pages.set(url, { text: text.slice(0, 24000), expires: Date.now() + TTL });
}
async function directRead(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetch(url, { signal: controller.signal, redirect: "error", headers: { Accept: "text/html, text/plain" } });
    if (!response.ok || !/text\\/(?:html|plain)/i.test(response.headers.get("content-type") || "")) return null;
    const raw = (await response.text()).slice(0, 250000);
    const text = raw.replace(/<script\\b[^>]*>[\\s\\S]*?<\\/script>/gi, " ")
      .replace(/<style\\b[^>]*>[\\s\\S]*?<\\/style>/gi, " ")
      .replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&")
      .replace(/\\s+/g, " ").trim();
    return validPublicPageText(text, 120) ? text.slice(0, 24000) : null;
  } catch { return null; } finally { clearTimeout(timeout); }
}
async function scrapeDo(url: string): Promise<string | null> {
  const key = process.env.SCRAPE_DO_API_KEY?.trim();
  if (!key || process.env.MINDPRINT_ENABLE_SCRAPE_DO !== "true") return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14000);
  try {
    const endpoint = new URL("https://api.scrape.do/");
    endpoint.searchParams.set("token", key);
    endpoint.searchParams.set("url", url);
    const response = await fetch(endpoint.toString(), { signal: controller.signal });
    if (!response.ok) return null;
    const raw = (await response.text()).slice(0, 250000);
    const text = raw.replace(/<script\\b[^>]*>[\\s\\S]*?<\\/script>/gi, " ")
      .replace(/<style\\b[^>]*>[\\s\\S]*?<\\/style>/gi, " ")
      .replace(/<[^>]*>/g, " ").replace(/\\s+/g, " ").trim();
    return validPublicPageText(text, 120) ? text.slice(0, 24000) : null;
  } catch { return null; } finally { clearTimeout(timeout); }
}
/** Public pages only. Paid fallback is explicitly opt-in; no login bypass. */
export async function freeFirstPublicText(input: string): Promise<string | null> {
  const url = publicResearchUrl(input);
  if (!url || !url.startsWith("https:") || !publicReaderEligible(url)) return null;
  const hit = cachedPublicText(url);
  if (hit) return hit;
  const existing = pending.get(url);
  if (existing) return existing;
  const task = (async () => {
    const direct = await directRead(url);
    const text = direct || await scrapeDo(url);
    if (text) rememberPublicText(url, text);
    return text;
  })();
  pending.set(url, task);
  try { return await task; } finally { pending.delete(url); }
}
