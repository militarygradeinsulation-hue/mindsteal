import { publicResearchUrl } from "./research-attribution";
import { publicPageEligible, validPublicPageText } from "./public-page-validation";

/**
 * Credential-free reader for already-public article, biography and podcast
 * pages. Calls a fixed HTTPS reader endpoint (r.jina.ai, ~20 requests/minute
 * without a key); no Firecrawl or Lovable API credits are charged. Social
 * login and LinkedIn pages are excluded; no access controls are bypassed.
 */
export function publicReaderEligible(input: string): boolean {
  if (!publicPageEligible(input)) return false;
  try { return !/(^|\.)linkedin\.com$/i.test(new URL(publicResearchUrl(input)!).hostname); }
  catch { return false; }
}

export type PublicReaderReason = "rate_limited" | "blocked" | "timeout" | "unreadable_content" | "upstream_error";
export type PublicReaderResult =
  | { ok: true; text: string; status: number }
  | { ok: false; reason: PublicReaderReason; status?: number };

// The unauthenticated reader allows ~20 requests/minute. Triage used to fire
// four reads at once, so the burst was refused and every refusal was shown as
// an "unreadable" page. Allow up to four reads in flight per server instance
// with a shorter timeout and retry delay so scans don't stall for 60s+.
const MAX_IN_FLIGHT = 4;
let inFlight = 0;
const waiting: Array<() => void> = [];
async function acquire() {
  if (inFlight < MAX_IN_FLIGHT) { inFlight++; return; }
  await new Promise<void>(resolve => waiting.push(resolve));
  inFlight++;
}
function release() {
  inFlight--;
  waiting.shift()?.();
}

/** Reader responses can be HTTP 200 while reporting that the target refused. */
const TARGET_ERROR = /Warning:\s*Target URL returned error\s*(\d{3})/i;

export async function readPublicPageDetailed(
  input: string, fetcher: typeof fetch = fetch, retryDelayMs = 1200,
): Promise<PublicReaderResult> {
  if (!publicReaderEligible(input)) return { ok: false, reason: "blocked" };
  const safe = publicResearchUrl(input)!;
  for (let attempt = 0; attempt < 2; attempt++) {
    await acquire();
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 6500);
    let result: PublicReaderResult;
    try {
      const response = await fetcher("https://r.jina.ai/" + safe, {
        signal: abort.signal,
        headers: { Accept: "text/plain", "X-Return-Format": "markdown" },
      });
      if (response.status === 429) result = { ok: false, reason: "rate_limited", status: 429 };
      else if (!response.ok) result = { ok: false, reason: response.status >= 500 ? "upstream_error" : "blocked", status: response.status };
      else {
        const text = (await response.text()).slice(0, 40000);
        const target = TARGET_ERROR.exec(text.slice(0, 1500));
        if (target && Number(target[1]) >= 400) result = { ok: false, reason: "blocked", status: Number(target[1]) };
        else result = validPublicPageText(text)
          ? { ok: true, text: text.slice(0, 24000), status: response.status }
          : { ok: false, reason: "unreadable_content", status: response.status };
      }
    } catch {
      result = { ok: false, reason: abort.signal.aborted ? "timeout" : "upstream_error" };
    } finally {
      clearTimeout(timeout);
      release();
    }
    // One paced retry for the reader's own rate limit only.
    if (!result.ok && result.reason === "rate_limited" && attempt === 0) {
      await new Promise(resolve => setTimeout(resolve, retryDelayMs));
      continue;
    }
    return result;
  }
  return { ok: false, reason: "rate_limited", status: 429 };
}

export async function readPublicPageFallback(input: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  const result = await readPublicPageDetailed(input, fetcher);
  return result.ok ? result.text : null;
}
