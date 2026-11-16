/**
 * First-party fallback adapted from Aetheris Website's internal crawler.
 *
 * Unlike the optional Chromium/Aetheris Crawl service, this reads ordinary
 * server-rendered HTML. It needs no separate worker, URL or API key. All
 * responses remain untrusted text until Mindprint's existing attribution and
 * evidence checks accept them.
 *
 * Public DNS is validated inside the TLS socket's lookup callback, pinning
 * the approved address for the connection. Redirects are NEVER followed.
 */
import { lookup } from "node:dns";
import { request } from "node:https";
import { isIP } from "node:net";
import { publicReaderEligible } from "./public-reader.server";
import { publicResearchUrl } from "./research-attribution";
import { htmlToReadableText } from "./scrapedo-reader.server";
import { validPublicPageText } from "./public-page-validation";

const MAX_HTML_BYTES = 400_000;
const TIMEOUT_MS = 5_500;
const DISALLOWED_HOST_SUFFIX = /\.(?:local|localhost|internal|test|invalid|onion)$/i;

export function isPublicAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b, c] = ip.split(".").map(Number);
    if ([0, 10, 127].includes(a) || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) return false;
    if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    return true;
  }
  if (isIP(ip) === 6) {
    // Permit ordinary global-unicast only: block ULA, IPv4 mapped, local,
    // link local, documentation and NAT64 networks.
    return /^[23][0-9a-f]{0,3}:/i.test(ip) &&
      !ip.toLowerCase().startsWith("2001:db8:") &&
      !ip.toLowerCase().startsWith("64:ff9b:");
  }
  return false;
}

export function eligibleDirectPage(input: string): string | null {
  if (!publicReaderEligible(input)) return null;
  const safe = publicResearchUrl(input);
  if (!safe) return null;
  try {
    const target = new URL(safe);
    const host = target.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
    if (target.protocol !== "https:" || target.port || target.username || target.password ||
        !host.includes(".") || isIP(host) || DISALLOWED_HOST_SUFFIX.test(host) ||
        host === "metadata.google.internal" || host === "host.docker.internal")
      return null;
    return safe;
  } catch { return null; }
}

async function fetchPublicHtml(safe: string): Promise<string | null> {
  const url = new URL(safe);
  return new Promise(resolve => {
    let finished = false;
    const settle = (value: string | null) => {
      if (finished) return;
      finished = true;
      resolve(value);
    };
    const req = request(url, {
      method: "GET",
      headers: {
        Accept: "text/html,text/plain,application/xhtml+xml",
        "Accept-Encoding": "identity",
        "User-Agent": "AetherisMindprintResearch/1.0 (+public-page-reader)",
      },
      // DNS validation and connect happen together. Never validate one IP and
      // then let a second resolver choose a private IP on the actual request.
      autoSelectFamily: false,
      lookup: ((hostname: string, _options: unknown, callback: unknown) => {
        // The lookup is pinned for this socket; auto family selection is off.
        const done = callback as (error: NodeJS.ErrnoException | null, address: string, family: number) => void;
        lookup(hostname, { all: true }, (error, addresses) => {
          if (error || !addresses.length || addresses.some(entry => !isPublicAddress(entry.address))) {
            done(error || Object.assign(new Error("Non-public destination blocked"), { code: "EACCES" }), "", 4);
            return;
          }
          const chosen = addresses[0];
          done(null, chosen.address, chosen.family);
        });
      }) as typeof lookup,
    }, response => {
      const status = response.statusCode ?? 0;
      const type = String(response.headers["content-type"] ?? "").toLowerCase();
      const encoding = String(response.headers["content-encoding"] ?? "identity").toLowerCase();
      if (status !== 200 || (type && !/^(?:text\/(?:html|plain)|application\/xhtml\+xml)/.test(type)) ||
          !["identity", ""].includes(encoding)) {
        response.resume();
        settle(null);
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_HTML_BYTES) {
          response.destroy();
          settle(null);
        } else chunks.push(chunk);
      });
      response.on("end", () => settle(Buffer.concat(chunks).toString("utf8")));
      response.on("error", () => settle(null));
    });
    // A socket timeout alone does not cover a stalled DNS lookup. Apply a
    // full request deadline, including DNS and TLS negotiation.
    const watchdog = setTimeout(() => req.destroy(new Error("Timed out")), TIMEOUT_MS);
    req.on("close", () => clearTimeout(watchdog));
    req.on("error", () => settle(null));
    req.end();
  });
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
