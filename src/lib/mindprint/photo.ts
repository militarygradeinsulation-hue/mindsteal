/**
 * LinkedIn profile-photo helpers. Pure and testable: no network, no Firecrawl, no AI.
 * Only the exact public linkedin.com/in/<slug> profile is ever consulted, and only
 * HTTPS media.licdn.com profile-displayphoto URLs are accepted as portraits.
 */
import { linkedInProfileSlug } from "./public-source-discovery";

/** Extract the /in/<slug> from an exact LinkedIn profile URL. */
export function linkedinSlug(url: string): string | null {
  return linkedInProfileSlug(url);
}

/** Accept only real LinkedIn member headshots served from LinkedIn's media CDN. */
export function isValidLinkedInPhotoUrl(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
  if (u.hostname !== "media.licdn.com") return false;
  if (!u.pathname.startsWith("/dms/image/")) return false;
  // Member headshots live under profile-displayphoto*; company logos, banners and
  // unrelated thumbnails use different path segments and are rejected.
  if (!u.pathname.includes("/profile-displayphoto")) return false;
  return true;
}

function metaContent(html: string, key: string): string | null {
  const tags = html.match(/<meta[^>]*>/gi) ?? [];
  for (const tag of tags) {
    if (!new RegExp(`(?:property|name)=["']${key}["']`, "i").test(tag)) continue;
    const c = tag.match(/content=["']([^"']+)["']/i);
    if (c?.[1]?.trim()) return c[1].trim();
  }
  return null;
}

/** First og:image / twitter:image declared by the page. */
export function extractMetaImage(html: string): string | null {
  return metaContent(html, "og:image") ?? metaContent(html, "twitter:image");
}

/**
 * Pull the portrait from the HTML of the exact public profile page.
 * Returns null when the page is for a different profile (og:url mismatch),
 * when LinkedIn served a generic/blocked image, or when the URL is unsafe.
 */
export function photoFromProfileHtml(html: string, profileUrl: string): string | null {
  const slug = linkedinSlug(profileUrl);
  if (!slug) return null;
  const ogUrl = metaContent(html, "og:url");
  if (ogUrl && linkedinSlug(ogUrl) !== slug) return null;
  const img = extractMetaImage(html);
  return img && isValidLinkedInPhotoUrl(img) ? img : null;
}
