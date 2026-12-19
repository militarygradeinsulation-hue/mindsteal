import { MINDPRINT_ORIGIN } from "./app-origin";
/**
 * Four owner-selected Mindprint identities with historical shared report tokens.
 * The tokens remain supported only for legacy viewer links. Homepage cards
 * always use public /examples/{slug} routes, independent of private vault state.
 * The original report is returned on /shared-intel/{token} only while authorized;
 * a missing curated shared report displays an unavailable state, never a short public example.
 */
export const HOMEPAGE_SHOWCASE = [
  { id: "featured-01", slug: "alex-hormozi", token: "b3duZXI.XOkkyYu5Cuw3_sdeX6zAMiN3vD7uWP3X8q6Dh6pA1-M" },
  { id: "featured-02", slug: "codie-sanchez", token: "b3duZXI._SWaQWj6_udrvjQG5Z-fpobIX-Ef-jB6kCtQHjscD8g" },
  { id: "featured-03", slug: "gary-vaynerchuk", token: "b3duZXI.49YOAHG-6GHVsh7KBf6DkQn7XIr9OXyupzN34WjkAbI" },
  { id: "featured-04", slug: "justin-welsh", token: "b3duZXI.PAT1Ereym5t2C_35SnyhGT-yQU49QJnF4L8AL5q55OI" },
] as const;

const permanentTokens = new Set<string>(HOMEPAGE_SHOWCASE.map(item => item.token));

/** The four durable, vault-independent public examples are the canonical
 * destinations for homepage cards and outside portfolio links.
 * Existing shared tokens continue serving their approved original report while
 * present in the vault; if missing, they redirect to these public examples.
 */
export function publicHomepageExampleUrl(slug: string): string {
  const featured = HOMEPAGE_SHOWCASE.find(item => item.slug === slug);
  return featured ? "/examples/" + featured.slug : "";
}

export function permanentHomepageExampleSlug(token: string): string | null {
  return HOMEPAGE_SHOWCASE.find(item => item.token === token)?.slug ?? null;
}

/** Only explicitly featured tokens bypass the usual 1-30 day expiry. */
export function isPermanentHomepageReport(token: string): boolean {
  return permanentTokens.has(token);
}

export function homepageShowcaseUrl(token: string): string {
  return MINDPRINT_ORIGIN + "/shared-intel/" + encodeURIComponent(token);
}

/** Preserve analyst-uploaded portraits (stored as bounded data URLs) as well as
 * trusted HTTPS sources. Do not expose arbitrary URI schemes as image sources. */
export function homepagePortraitUrl(value: string | null | undefined): string {
  const url = value?.trim() ?? "";
  if (!url) return "";
  if (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url) && url.length <= 300_000) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? url : "";
  } catch {
    return "";
  }
}

// A portrait must be associated with a verified identity, not just a similar
// display name. Curated sources are also the same portraits used by the original
// example cards; source 2 is kept for browsers rejecting hotlinked primary photos.
import { PUBLIC_EXAMPLES } from "./public-examples";

/** Public, identity-verified fallback metadata when the private report vault is unavailable. */
export type HomepageShowcaseCard = {
  id: string;
  url: string;
  name: string;
  headline: string;
  photoUrl: string;
  fallbackPhotoUrl: string;
  portraitSources: string[];
  isSharedReport: boolean;
};

export function homepageShowcaseFallback(): HomepageShowcaseCard[] {
  return HOMEPAGE_SHOWCASE.map(item => {
    const example = PUBLIC_EXAMPLES.find(person => person.slug === item.slug);
    if (!example) throw new Error("Missing curated homepage example: " + item.slug);
    const portraits = [...new Set([
      homepagePortraitUrl(example.portrait),
      homepagePortraitUrl(example.portraitFallback),
    ].filter(Boolean))];
    return {
      id: item.id,
      url: publicHomepageExampleUrl(item.slug),
      name: example.name,
      headline: example.headline,
      photoUrl: portraits[0] || "",
      fallbackPhotoUrl: portraits[1] || "",
      portraitSources: portraits,
      isSharedReport: false,
    };
  });
}


const exampleOrganizations: Record<string, RegExp> = {
  "alex hormozi": /acquisition(?:[.]com)?|gym launch/i,
  "codie sanchez": /contrarian thinking|main street hold|contrarian thinking capital/i,
  "gary vaynerchuk": /vaynerx|vaynermedia|veefriends|wine library/i,
  "justin welsh": /justin welsh|solopreneur|independent business|solo business|the saturday essay/i,
};

// Two of the owner-selected real reports use a LinkedIn display-name variant or
// a generic "LinkedIn" organization. Exact official profile handles provide a
// corroboration path without confusing unrelated people with similar names.
const officialLinkedInHandles: Record<string, string> = {
  "codie sanchez": "codiesanchez",
  "justin welsh": "justinwelsh",
};

function officialProfileMatches(url: string | null | undefined, expectedHandle: string | undefined): boolean {
  if (!url || !expectedHandle) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:"
      && ["www.linkedin.com", "linkedin.com"].includes(parsed.hostname.toLowerCase())
      && parsed.pathname.replace(new RegExp("/$"), "").toLowerCase() === "/in/" + expectedHandle;
  } catch { return false; }
}

export function verifiedExamplePortraitSources(
  name: string, company: string, headline = "", linkedinUrl?: string | null, featuredId?: string,
): string[] {
  const normalized = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const canonical = normalized === "codie a sanchez" ? "codie sanchez" : normalized;
  const example = PUBLIC_EXAMPLES.find(person => person.name.toLowerCase() === canonical);
  const verifiedContext = exampleOrganizations[canonical];
  // The owner selected these exact report slots and the actual report subject
  // has the exact expected public-figure name. This is a narrow identity match,
  // not a fuzzy match against arbitrary shared reports.
  const expectedSlotName: Record<string, string> = {
    "featured-01": "alex hormozi",
    "featured-02": "codie sanchez",
    "featured-03": "gary vaynerchuk",
    "featured-04": "justin welsh",
  };
  const featuredIdentityMatches = !!featuredId && expectedSlotName[featuredId] === canonical;
  if (!example || !verifiedContext ||
      !(verifiedContext.test(company + " " + headline)
        || officialProfileMatches(linkedinUrl, officialLinkedInHandles[canonical])
        || featuredIdentityMatches)) {
    return [];
  }
  return [...new Set([homepagePortraitUrl(example.portrait), homepagePortraitUrl(example.portraitFallback)].filter(Boolean))];
}

export function verifiedExamplePortrait(name: string, company: string, headline = "", linkedinUrl?: string | null): string {
  return verifiedExamplePortraitSources(name, company, headline, linkedinUrl)[0] || "";
}
