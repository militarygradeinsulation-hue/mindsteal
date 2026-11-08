import { companyAliases, publicResearchUrl, usableCompany } from "./research-attribution";
import type { PublicResearchHit } from "./public-research-provider.server";

/** Optional public locations are intentionally absent until independently indexed. */
export type CompanyLinks = { websiteUrl?: string; linkedInUrl?: string };

const EXCLUDED_WEBSITES = new Set([
  "linkedin.com", "facebook.com", "instagram.com", "x.com", "twitter.com",
  "crunchbase.com", "zoominfo.com", "rocketreach.co", "apollo.io", "glassdoor.com",
  "indeed.com", "wikipedia.org", "bloomberg.com", "pitchbook.com", "yelp.com",
  "clutch.co", "g2.com", "capterra.com", "trustpilot.com", "youtube.com",
  "reddit.com", "medium.com", "google.com", "bing.com", "perplexity.ai",
]);
const STOPWORDS = new Set([
  "the", "and", "a", "an", "of", "at", "for", "in", "on", "co", "company",
  "inc", "llc", "ltd", "corp", "corporation", "group", "holdings", "international",
]);
const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const flat = (value: string) => norm(value).replace(/ /g, "");
const companyTokens = (value: string) => norm(value).split(" ").filter(v => v.length >= 3 && !STOPWORDS.has(v));
function hostLabel(host: string): string {
  const segments = host.replace(/^www\./, "").split(".");
  const size = segments.length;
  return (size >= 3 && ["co", "com", "org", "net"].includes(segments[size - 2]) && segments[size - 1].length === 2
    ? segments[size - 3] : segments[size - 2]) || "";
}
function excluded(host: string): boolean {
  return [...EXCLUDED_WEBSITES].some(x => host === x || host.endsWith("." + x));
}
function hostMatchesCompany(host: string, company: string): boolean {
  const label = flat(hostLabel(host));
  const aliases = companyAliases(company);
  const matchAlias = aliases.some(alias => {
    const name = flat(alias.replace(/\.[a-z]{2,}$/i, ""));
    return name.length >= 3 && label.length >= 3 && (name === label ||
      (name.length >= 5 && (name.includes(label) || label.includes(name))));
  });
  if (matchAlias) return true;
  // A longer company may have a distinctive brand stem and extra sector suffix.
  const meaningful = companyTokens(company).filter(t => t.length >= 5);
  return meaningful.length > 0 && meaningful.some(t => label.startsWith(t) && t.length / label.length >= .5);
}
function mentionedCompany(hit: PublicResearchHit, company: string): boolean {
  const haystack = " " + norm([hit.title, hit.description].join(" ")) + " ";
  return companyAliases(company).some(alias => {
    const phrase = norm(alias);
    return phrase.length >= 3 && haystack.includes(" " + phrase + " ");
  });
}

function companyLinkedInPage(url: URL): string | undefined {
  if (!["linkedin.com", "www.linkedin.com"].includes(url.hostname.toLowerCase())) return;
  const match = /^\/company\/([a-z0-9][a-z0-9-]{1,100})(?:\/|$)/i.exec(url.pathname);
  return match ? "https://www.linkedin.com/company/" + match[1].toLowerCase() + "/" : undefined;
}

export function companyLinksFromHits(company: string, hits: PublicResearchHit[]): CompanyLinks {
  if (!usableCompany(company)) return {};
  let websiteUrl: string | undefined;
  let linkedInUrl: string | undefined;
  // Prefer the strongest official-looking indexed homepage; never construct
  // guessed domains or LinkedIn company slugs from an organization name.
  let bestScore = -1;
  for (const hit of hits) {
    const safe = publicResearchUrl(hit.url || "");
    if (!safe?.startsWith("https://")) continue;
    let url: URL;
    try { url = new URL(safe); } catch { continue; }
    const linkedIn = companyLinkedInPage(url);
    if (linkedIn && mentionedCompany(hit, company)) {
      linkedInUrl ||= linkedIn;
      continue;
    }
    if (excluded(url.hostname.toLowerCase()) || !hostMatchesCompany(url.hostname, company)) continue;
    // Matching the website host and visible organization name, rather than
    // any directory snippet, is the minimum support for a company website.
    if (!mentionedCompany(hit, company)) continue;
    const score = 2 + Number(url.pathname === "/" || !url.pathname) * 3 +
      Number(/\bofficial\b|\bhome\b/i.test(hit.title || "")) * 2 +
      Number(!!hit.markdown && norm(hit.markdown.slice(0, 500)).includes(norm(company))) * 1;
    if (score > bestScore) {
      bestScore = score;
      websiteUrl = url.origin + "/";
    }
  }
  return { ...(websiteUrl ? { websiteUrl } : {}), ...(linkedInUrl ? { linkedInUrl } : {}) };
}
