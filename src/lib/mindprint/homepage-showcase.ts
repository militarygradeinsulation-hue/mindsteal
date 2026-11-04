/**
 * Four owner-selected Intel reports intentionally featured on the public home page.
 * Their capability URLs are public by design. Do not add arbitrary shared links here:
 * homepage publication also grants these exact links an expiry exception.
 * Revocation, report deletion and owner-vault access checks still apply.
 */
export const HOMEPAGE_SHOWCASE = [
  { id: "featured-01", token: "b3duZXI.XOkkyYu5Cuw3_sdeX6zAMiN3vD7uWP3X8q6Dh6pA1-M" },
  { id: "featured-02", token: "b3duZXI._SWaQWj6_udrvjQG5Z-fpobIX-Ef-jB6kCtQHjscD8g" },
  { id: "featured-03", token: "b3duZXI.49YOAHG-6GHVsh7KBf6DkQn7XIr9OXyupzN34WjkAbI" },
  { id: "featured-04", token: "b3duZXI.PAT1Ereym5t2C_35SnyhGT-yQU49QJnF4L8AL5q55OI" },
] as const;

const permanentTokens = new Set<string>(HOMEPAGE_SHOWCASE.map(item => item.token));

/** Only explicitly featured tokens bypass the usual 1-30 day expiry. */
export function isPermanentHomepageReport(token: string): boolean {
  return permanentTokens.has(token);
}

export function homepageShowcaseUrl(token: string): string {
  return "https://businessforensics.tech/shared-intel/" + encodeURIComponent(token);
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

// An exact name PLUS corroborated professional context avoids showing a public
// figure's face on a different person's report with a similar name.
import { PUBLIC_EXAMPLES } from "./public-examples";

const exampleOrganizations: Record<string, RegExp> = {
  "alex hormozi": /acquisition(?:\.com)?|gym launch/i,
  "codie sanchez": /contrarian thinking|main street hold|contrarian thinking capital/i,
  "gary vaynerchuk": /vaynerx|vaynermedia|veefriends|wine library/i,
  "justin welsh": /justin welsh|solopreneur|independent business|solo business|the saturday essay/i,
};

export function verifiedExamplePortrait(name: string, company: string, headline = ""): string {
  const normalized = name.trim().toLowerCase().replace(/\s+/g, " ");
  const example = PUBLIC_EXAMPLES.find(person => person.name.toLowerCase() === normalized);
  const verifiedContext = exampleOrganizations[normalized];
  if (!example || !verifiedContext || !verifiedContext.test(company + " " + headline)) return "";
  return homepagePortraitUrl(example.portrait);
}
