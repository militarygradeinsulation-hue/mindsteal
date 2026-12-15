/**
 * Server-only direct HTML fallback for Mindprint public research.
 *
 * Lovable's Nitro deployment targets Cloudflare workers. Node's https/dns/net
 * socket modules are not supported there; use the runtime-standard fetch API.
 * This reader never runs a crawler over unknown links or bypasses authentication.
 * Retrieved text remains untrusted until Mindprint verifies the person's identity
 * and extracts source-backed evidence.
 */
import { publicReaderEligible } from "./public-reader.server";
import { publicResearchUrl } from "./research-attribution";
import { htmlToReadableText } from "./scrapedo-reader.server";
import { validPublicPageText } from "./public-page-validation";

const MAX_HTML_BYTES = 400_000;
const TIMEOUT_MS = 5_500;
const DISALLOWED_HOST_SUFFIX = /\.(?:local|localhost|internal|test|invalid|onion)$/i;

/** Defensive literal-address classification; direct reads never accept IP hosts. */
export function isPublicAddress(ip: string): boolean {
  const parts = ip.split(".");
  if (parts.length === 4 && parts.every(p => /^\d{1,3}$/.test(p) && Number(p) <= 255)) {
    const [a, b, c] = parts.map(Number);
    if ([0, 10, 127].includes(a) || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) return false;
    if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    return true;
  }
  if (ip.includes(":")) {
    return /^[23][0-9a-f]{0,3}:/i.test(ip) &&
      !ip.toLowerCase().startsWith("2001:db8:") &&
      !ip.toLowerCase().startsWith("64:ff9b:");
  }
  return false;
}

/**
 * Browser/browser-worker redirects, private addresses, token-bearing URLs,
 * credentials and user-controlled ports are never forwarded to this reader.
 * Cloudflare's outbound fetch layer additionally blocks private-network egress.
 */
export function eligibleDirectPage(input: string): string | null {
  if (!publicReaderEligible(input)) return null;
  const safe = publicResearchUrl(input);
  if (!safe) return null;
  try {
    const target = new URL(safe);
    const host = target.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
    if (target.protocol !== "https:" || target.port || target.username || target.password ||
        !host.includes(".") || /^\d+(?:\.\d+)*$/.test(host) || host.includes(":") ||
        DISALLOWED_HOST_SUFFIX.test(host) ||
        host === "metadata.google.internal" || host === "host.docker.internal" ||
        [...target.searchParams.keys()].some(key =>
          /(?:token|auth|secret|session|signature|api[_-]?key|access[_-]?key)/i.test(key)))
      return null;
    return safe;
  } catch { return null; }
}

export async function fetchPublicHtml(safe: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetcher(safe, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        Accept: "text/html,text/plain,application/xhtml+xml",
        "Accept-Encoding": "identity",
      },
    });
    const type = (response.headers.get("content-type") ?? "").toLowerCase();
    const sizeHeader = Number(response.headers.get("content-length") || 0);
    if (response.status !== 200 ||
        (type && !/^(?:text\/(?:html|plain)|application\/xhtml\+xml)/.test(type)) ||
        (sizeHeader > MAX_HTML_BYTES)) return null;

    const stream = response.body;
    if (!stream) return null;
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_HTML_BYTES) {
        await reader.cancel().catch(() => {});
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function readWithAetherisInternal(
  input: string,
  fetchHtml: (url: string) => Promise<string | null> = fetchPublicHtml,
): Promise<{ title?: string; text: string } | null> {
  const safe = eligibleDirectPage(input);
  if (!safe) return null;
  try {
    const html = await fetchHtml(safe);
    if (!html || html.length > MAX_HTML_BYTES) return null;
    const page = htmlToReadableText(html);
    if (!validPublicPageText(page.text, 170)) return null;
    return { ...page, text: page.text.slice(0, 24_000) };
  } catch { return null; }
}
