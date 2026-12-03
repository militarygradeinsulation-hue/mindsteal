import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { linkedinSlug, isValidLinkedInPhotoUrl } from "./photo";
import { createPublicResearchProviderState, retrievePublicResearchPhoto, type PublicResearchProviderState } from "./public-research-provider.server";

/**
 * Exact-profile metadata through the same Firecrawl/Lovable connections used
 * for research. No direct request to LinkedIn or a separate scraping service.
 */
export async function fetchLinkedInPhoto(profileUrl: string, providerState?: PublicResearchProviderState): Promise<string | null> {
  const slug = linkedinSlug(profileUrl);
  if (!slug) return null;
  try {
    const photo = await retrievePublicResearchPhoto(`https://www.linkedin.com/in/${slug}`, providerState ?? createPublicResearchProviderState());
    return photo && isValidLinkedInPhotoUrl(photo) ? photo : null;
  } catch {
    return null;
  }
}

export type FindPhotoResult = { ok: true; photoUrl: string } | { ok: false; error: string };

/** Explicit photo lookup for an unlocked workspace through its scanning connections. */
export const findLinkedInPhoto = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ url: z.string().trim().min(1).max(500) }).parse(d))
  .handler(async ({ data }): Promise<FindPhotoResult> => {
    const { getGateUser } = await import("../gate.server");
    if (!(await getGateUser())) return { ok: false, error: "Unlock Mindprint before looking up profile photos." };
    if (!linkedinSlug(data.url)) return { ok: false, error: "That doesn't look like a LinkedIn profile link (linkedin.com/in/…)." };
    const photoUrl = await fetchLinkedInPhoto(data.url);
    return photoUrl
      ? { ok: true, photoUrl }
      : { ok: false, error: "The scanning connection did not return a public photo for this profile. You can upload one instead." };
  });
