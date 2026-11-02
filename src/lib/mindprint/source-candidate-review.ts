/**
 * Shared review helpers for public-search candidates.
 * Snippets are never silently promoted into evidence. A reviewer must confirm
 * identity and paste attributable source text before adding it to a scan.
 */
import type { SourceType } from "./types";

export type ReviewedExpansion = { type: SourceType; name: string; url: string; text: string };
export type ReviewCandidate = { url: string; title: string; snippet: string; platform: string; provider: string };

export const reviewSourceType = (platform: string): SourceType =>
  platform === "YouTube" ? "video_transcript" : platform === "X" ? "x_post" : "website";

export function samePublicUrl(a: string, b: string): boolean {
  try {
    const canonical = (input: string) => {
      const url = new URL(input);
      if (url.protocol !== "https:" || url.username || url.password) return "";
      url.hash = "";
      url.searchParams.delete("utm_source");
      url.searchParams.delete("utm_medium");
      url.searchParams.delete("utm_campaign");
      return url.origin.toLowerCase() + url.pathname.replace(/\/+$/, "").toLowerCase() + url.search;
    };
    return !!canonical(a) && canonical(a) === canonical(b);
  } catch { return false; }
}

export function hasVerifiedText(text: string): boolean {
  return text.trim().length >= 30;
}

export function addReviewedSource(
  current: ReviewedExpansion[], candidate: ReviewCandidate, text: string, type: SourceType,
): ReviewedExpansion[] {
  if (!hasVerifiedText(text)) return current;
  let validUrl: URL;
  try {
    validUrl = new URL(candidate.url);
    if (validUrl.protocol !== "https:" || validUrl.username || validUrl.password) return current;
  } catch { return current; }
  const existing = current.findIndex(x => samePublicUrl(x.url, candidate.url));
  const source: ReviewedExpansion = {
    type,
    name: candidate.platform + " · " + (candidate.title.trim() || "Verified public source").slice(0, 110),
    url: validUrl.href,
    text: text.trim(),
  };
  if (existing < 0) return [...current, source];
  return current.map((x, i) => i === existing ? source : x);
}
