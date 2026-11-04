import { publicResearchUrl } from "./research-attribution";
import { linkedInProfileSlug } from "./public-source-discovery";

/**
 * Independent, bounded fallback for public professional articles and bios.
 * Jina Reader converts already-public HTML pages to markdown over HTTPS.
 * We never send a person's pasted profile text, cookies, passwords or tokens.
 * Only public LinkedIn profiles are eligible; login-only/social-network pages
 * are excluded and the fallback does not attempt to defeat access restrictions.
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
export function validReaderText(text: string, minimumLength = 170): boolean {
  const trimmed = text.trim();
  if (trimmed.length < minimumLength) return false;
  // Authentication walls, crawl failures and reader error pages are not evidence.
  const prefix = trimmed.slice(0, 1200).toLowerCase();
  if (/^(?:error|403 forbidden|404 not found|429 too many requests|access denied|just a moment)/i.test(prefix)) return false;
  if (/(?:status code:\s*(?:401|403|404|429|5\d\d|999)|captcha verification|javascript is required to sign in|could not fetch|source is not accessible)/i.test(prefix)) return false;
  // Readers can return HTTP 200 with a rendered sign-in page. Such a page
  // must not stop escalation to another provider or become profile evidence.
  const headings = [
    /^title:\s*(.+)$/im.exec(prefix)?.[1],
    /^#{1,6}\s+(.+)$/m.exec(prefix)?.[1],
    /^([^\n]+)\n[=-]{3,}\s*$/m.exec(prefix)?.[1],
  ].filter((value): value is string => !!value);
  if (headings.some(title => /^(?:error\b|access denied\b|just a moment\b|too many requests\b|service unavailable\b|temporarily unavailable\b|internal server error\b|bad gateway\b|gateway timeout\b|(?:page|profile) not found\b|forbidden\b|(?:401|403|404|429|5\d\d|999)\b)/i.test(title))) return false;
  if (headings.some(title => /^(?:(?:log[ -]?in|sign[ -]?(?:in|up)|join now|join linkedin|security verification)\b|linkedin\b.*\b(?:log[ -]?in|sign[ -]?(?:in|up)|join now|authwall)\b)/i.test(title))) return false;
  if (/^(?:warning|error):[^\n]*\b(?:401|403|404|429|5\d\d|999)\b/im.test(prefix)) return false;
  if (/^url source:\s*https?:\/\/(?:www\.)?linkedin\.com\/(?:authwall|login|uas\/login|checkpoint|signup)(?:[/?#]|$)/im.test(prefix)) return false;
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
    return validReaderText(text) ? text.slice(0, 24000) : null;
  } catch {
    return null;
  } finally { clearTimeout(timeout); }
}
