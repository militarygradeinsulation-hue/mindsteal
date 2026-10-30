import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { linkedinSlug, photoFromProfileHtml } from "./photo";

/**
 * Lightweight public-metadata lookup for the exact LinkedIn profile only.
 * One plain HTTPS GET, no login, no cookies, no Firecrawl, no AI.
 * Returns null when LinkedIn blocks public access or hides the photo.
 */
export async function fetchLinkedInPhoto(profileUrl: string): Promise<string | null> {
  const slug = linkedinSlug(profileUrl);
  if (!slug) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const r = await fetch(`https://www.linkedin.com/in/${encodeURIComponent(slug)}/`, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    if (!r.ok) return null;
    const html = await r.text();
    return photoFromProfileHtml(html.slice(0, 250_000), `https://www.linkedin.com/in/${slug}/`);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export type FindPhotoResult = { ok: true; photoUrl: string } | { ok: false; error: string };

/** "Find LinkedIn photo" for an existing saved person — zero Firecrawl/AI cost. */
export const findLinkedInPhoto = createServerFn({ method: "POST" })
  .validator((d) => z.object({ url: z.string().trim().min(1).max(500) }).parse(d))
  .handler(async ({ data }): Promise<FindPhotoResult> => {
    if (!linkedinSlug(data.url)) return { ok: false, error: "That doesn't look like a LinkedIn profile link (linkedin.com/in/…)." };
    const photoUrl = await fetchLinkedInPhoto(data.url);
    return photoUrl
      ? { ok: true, photoUrl }
      : { ok: false, error: "LinkedIn didn't expose a public photo for this profile. You can upload one instead." };
  });
