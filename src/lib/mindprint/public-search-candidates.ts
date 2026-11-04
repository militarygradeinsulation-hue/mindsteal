/**
 * Pure helpers for professional public-search candidates.
 * Results remain unverified identity leads until a source is attributed.
 * Network discovery uses the server-only Firecrawl/Lovable provider chain.
 */
import type { PublicSearchHit } from "./public-source-discovery";

export type SearchCandidate = {
  url: string; title: string; snippet: string; platform: string;
  /** Legacy provider labels remain readable in saved data. New discovery uses Firecrawl. */
  provider: "google" | "firecrawl" | "brave"; identityStatus: "unverified";
};
const social = new Map([
  ["facebook.com", "Facebook"], ["instagram.com", "Instagram"], ["youtube.com", "YouTube"],
  ["x.com", "X"], ["twitter.com", "X"], ["tiktok.com", "TikTok"],
  ["github.com", "GitHub"], ["medium.com", "Medium"], ["substack.com", "Substack"],
]);
export function platformForPublicUrl(value: string): string | null {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    for (const [domain, platform] of social) if (host === domain || host.endsWith("." + domain)) return platform;
    return null;
  } catch { return null; }
}
/**
 * Only surface candidate results when a distinct name is available and the
 * search hit itself contains the whole name. A LinkedIn slug-derived fallback
 * like "Profile holder" is never an identity. This intentionally sacrifices
 * some recall in order to avoid dozens of irrelevant social accounts.
 *
 * Even a full-name match is merely a lead for a human to verify, never proof.
 */
export function identityNameUsable(name: string): boolean {
  const clean = name.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (!clean || /^(profile holder|unknown|linkedin member|private profile|user)$/i.test(clean)) return false;
  const words = clean.split(" ").filter(Boolean);
  if (words.length < 2 || clean.length < 5) return false;
  // Search engines often abbreviate a hidden surname as "Joseph T.". That is
  // not enough identity to launch broad research. Middle initials are fine
  // when a substantive surname follows (e.g. "Jane A. Example").
  const last = words.at(-1)?.replace(/\./g, "") ?? "";
  if (last.length <= 1) return false;
  return true;
}
function normalizedIdentity(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}
export function resultMentionsFullName(hit: Pick<PublicSearchHit, "title" | "description">, person: string): boolean {
  if (!identityNameUsable(person)) return false;
  const query = " " + normalizedIdentity(person) + " ";
  const haystack = " " + normalizedIdentity((hit.title || "") + " " + (hit.description || "")) + " ";
  return haystack.includes(query);
}
export function toPublicResearchCandidates(
  hits: Array<PublicSearchHit & { provider?: "google" | "firecrawl" | "brave" }>, limit = 12, fullName?: string,
): SearchCandidate[] {
  const output: SearchCandidate[] = [], seen = new Set<string>();
  if (fullName !== undefined && !identityNameUsable(fullName)) return [];
  for (const hit of hits) {
    const platform = platformForPublicUrl(hit.url);
    if (!platform || seen.has(hit.url)) continue;
    // Only show the broad web results if they mention the actual full name.
    if (fullName !== undefined && !resultMentionsFullName(hit, fullName)) continue;
    const summary = (hit.description || "").replace(/\s+/g, " ").trim().slice(0, 300);
    const title = (hit.title || platform + " public profile").slice(0, 160);
    seen.add(hit.url);
    output.push({
      url: hit.url, title, snippet: summary, platform,
      provider: hit.provider ?? "firecrawl", identityStatus: "unverified",
    });
    if (output.length >= limit) break;
  }
  return output;
}
