import { publicResearchUrl } from "./research-attribution";
import { linkedInProfileSlug } from "./public-source-discovery";

/**
 * Independent, bounded fallback for public professional articles and bios.
 * Jina Reader converts already-public HTML pages to markdown over HTTPS.
 * We never send a person's pasted profile text, cookies, passwords or tokens.
 * LinkedIn and login-only/social-network pages are deliberately excluded;
 * the fallback does not attempt to defeat access restrictions.
 */
const blockedHosts = [
  "facebook.com", "instagram.com", "tiktok.com",
  "x.com", "twitter.com", "accounts.google.com", "login.microsoftonline.com",
];
export function publicReaderEligible(input: string): boolean {
  const safe = publicResearchUrl(input);
  if (!safe) return false;
  try {
    const url = new URL(safe);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    const hostname = url.hostname.toLowerCase();
    // Public LinkedIn /in/ profiles are permitted through the read-only public
    // reader, never login, search, messaging, authenticated or private pages.
    if ((hostname === "linkedin.com" || hostname === "www.linkedin.com") && !linkedInProfileSlug(safe)) return false;
    if (blockedHosts.some(h => hostname === h || hostname.endsWith("." + h))) return false;
    // Avoid forwarding sensitive query tokens to any third-party reader.
    if ([...url.searchParams.keys()].some(k => /^(?:token|auth|key|secret|session|signature|code|access_token)$/i.test(k))) return false;
    return true;
  } catch { return false; }
}
export function validReaderText(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 170) return false;
  // Authentication walls, crawl failures and reader error pages are not evidence.
  const prefix = trimmed.slice(0, 500).toLowerCase();
  if (/^(?:error|403 forbidden|404 not found|429 too many requests|access denied|just a moment)/i.test(prefix)) return false;
  if (/(?:status code:\s*(?:401|403|404|429|500)|captcha verification|javascript is required to sign in|could not fetch|source is not accessible)/i.test(prefix)) return false;
  // LinkedIn's own authwall/login-prompt page is often long and clean enough to otherwise
  // pass as readable text; it is not profile content.
  if (/sign in to linkedin|join linkedin|log in to linkedin|new to linkedin\?|authwall|checkpoint\/challenge/i.test(prefix)) return false;
  return true;
}

export async function readPublicPageFallback(input: string): Promise<string | null> {
  if (!publicReaderEligible(input)) return null;
  const safe = publicResearchUrl(input)!;
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 9500);
  try {
    // Fixed upstream, no arbitrary direct backend fetch or credentials.
    const endpoint = "https://r.jina.ai/" + safe;
    const response = await fetch(endpoint, {
      signal: abort.signal,
      redirect: "error",
      headers: { Accept: "text/plain", "X-Return-Format": "markdown" },
    });
    if (!response.ok || (Number(response.headers.get("content-length")) || 0) > 400000) return null;
    const text = (await response.text()).slice(0, 40000);
    return validReaderText(text) ? text.slice(0, 14000) : null;
  } catch {
    return null;
  } finally { clearTimeout(timeout); }
}
