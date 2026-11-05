import { publicReaderEligible } from "./public-reader.server";
import { publicResearchUrl } from "./research-attribution";

/** Plain-text extraction from raw HTML. No DOM in workerd, so regex-based. */
export function htmlToReadableText(html: string): { title?: string; text: string } {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.replace(/\s+/g, " ").trim().slice(0, 170);
  const body = html
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/section|\/article|\/tr)\s*\/?>/gi, "\n")
    .replace(/<h([1-6])[^>]*>/gi, (_, n) => "\n" + "#".repeat(Number(n)) + " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#\d+;|&[a-z]+;/gi, " ")
    .split("\n").map(line => line.replace(/[ \t]+/g, " ").trim()).filter(line => line.length > 1)
    .join("\n");
  return { ...(title ? { title } : {}), text: body.slice(0, 40000) };
}

/** Scrape.do proxy fetch for public pages that block plain readers. Never LinkedIn/social. */
export async function readWithScrapeDo(input: string, fetcher: typeof fetch = fetch): Promise<{ title?: string; text: string } | null> {
  const token = process.env.SCRAPEDO_API_KEY?.trim();
  if (!token || !publicReaderEligible(input)) return null;
  const safe = publicResearchUrl(input)!;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 15000);
  try {
    const response = await fetcher("https://api.scrape.do/?token=" + encodeURIComponent(token) + "&url=" + encodeURIComponent(safe), { signal: abort.signal });
    if (!response.ok) return null;
    const html = (await response.text()).slice(0, 600000);
    const page = htmlToReadableText(html);
    return page.text.length >= 170 ? page : null;
  } catch { return null; }
  finally { clearTimeout(timer); }
}
