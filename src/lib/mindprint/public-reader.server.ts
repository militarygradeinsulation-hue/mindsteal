import { publicResearchUrl } from "./research-attribution";
import { publicPageEligible, validPublicPageText } from "./public-page-validation";

/**
 * Credential-free reader for already-public article, biography and podcast
 * pages. Calls a fixed HTTPS reader endpoint (which may impose its own rate
 * limits); no Firecrawl or Lovable API credits are charged for this request.
 * Runs before Firecrawl for eligible pages. Social login and LinkedIn pages
 * are excluded; no authentication or access controls are bypassed.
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
