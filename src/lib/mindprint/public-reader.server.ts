import { publicResearchUrl } from "./research-attribution";
import { publicPageEligible, validPublicPageText } from "./public-page-validation";

/**
 * Restored free reader (used by the Nov 1–3 scans that produced rich reports).
 * Converts already-public article/bio/podcast pages to markdown over HTTPS
 * without spending Firecrawl credits. Only used after Firecrawl could not read
 * a page. LinkedIn and social networks are excluded; no access controls are bypassed.
 */
export function publicReaderEligible(input: string): boolean {
  if (!publicPageEligible(input)) return false;
  try { return !/(^|\.)linkedin\.com$/i.test(new URL(publicResearchUrl(input)!).hostname); }
  catch { return false; }
}

export async function readPublicPageFallback(input: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  if (!publicReaderEligible(input)) return null;
  const safe = publicResearchUrl(input)!;
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 9500);
  try {
    const response = await fetcher("https://r.jina.ai/" + safe, {
      signal: abort.signal,
      headers: { Accept: "text/plain", "X-Return-Format": "markdown" },
    });
    if (!response.ok) return null;
    const text = (await response.text()).slice(0, 40000);
    return validPublicPageText(text) ? text.slice(0, 24000) : null;
  } catch {
    return null;
  } finally { clearTimeout(timeout); }
}
