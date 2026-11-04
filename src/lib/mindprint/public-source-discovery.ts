/**
 * Public-source attribution helpers for the self-scan funnel.
 *
 * Search results mentioning a similar name are NOT identity evidence. We only
 * add third-party sources if the publicly returned page explicitly links to
 * the exact LinkedIn profile the visitor submitted.
 */
export type PublicSearchHit = {
  url: string;
  title?: string;
  description?: string;
  markdown?: string;
};
export type AttributedWebSource = {
  url: string;
  title: string;
  kind: "website";
  excerpts: string[];
};

export function linkedInProfileSlug(value: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(value.trim()) ? value.trim() : "https://" + value.trim());
    if (!["https:", "http:"].includes(u.protocol) ||
        !["linkedin.com", "www.linkedin.com"].includes(u.hostname.toLowerCase()) ||
        u.username || u.password || u.port) return null;
    const m = /^\/in\/([a-z0-9][a-z0-9._-]{2,100})\/?$/i.exec(u.pathname);
    return m ? m[1].toLowerCase() : null;
  } catch { return null; }
}

export function linkedInPostBelongsToProfile(candidateUrl: string, profileUrl: string): boolean {
  const target = linkedInProfileSlug(profileUrl);
  if (!target) return false;
  try {
    const raw = candidateUrl.trim();
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
    if (!["linkedin.com", "www.linkedin.com"].includes(u.hostname.toLowerCase()) || u.port) return false;
    return u.pathname.toLowerCase().startsWith("/posts/" + target + "_");
  } catch { return false; }
}

export function citesExactLinkedInProfile(text: string, url: string): boolean {
  const target = linkedInProfileSlug(url);
  if (!target || !text) return false;
  // Extract URLs in Markdown, HTML, or plain website copy. Only exact
  // linkedin.com/in/<slug> links count. A name match alone does not.
  // A bare link may appear in prose, but never extract a LinkedIn-shaped
  // substring from a different hostname, URL path, or user-info section.
  // Keep the entire URL token. Stopping at a profile-shaped prefix would
  // incorrectly accept encoded/different handles and extra path segments.
  const links = text.match(/(?<![a-z0-9._\/@:-])(?:https?:\/\/)?(?:www\.)?linkedin\.com\/[^\s"'<>()[\]{}]+/gi) ?? [];
  return links.some(candidate => linkedInProfileSlug(candidate.replace(/[),.;]+$/, "")) === target);
}

export function normalizedPassage(value: string): string {
  return value.toLowerCase().replace(/[\u2018\u2019\u201c\u201d]/g, "'").replace(/[^a-z0-9]+/g, " ").trim();
}

export function distinctEvidencePassages(texts: string[]): string[] {
  const unique: string[] = [];
  const keys: string[] = [];
  for (const raw of texts) {
    const text = raw.trim().replace(/\s+/g, " ");
    const key = normalizedPassage(text);
    if (key.length < 25) continue;
    if (keys.some(previous =>
      previous === key || (Math.min(previous.length, key.length) >= 55 &&
        (previous.includes(key) || key.includes(previous))))) continue;
    unique.push(text);
    keys.push(key);
  }
  return unique;
}

function sourceUrl(value: string) {
  try {
    const u = new URL(value);
    if (!["https:", "http:"].includes(u.protocol) ||
        u.username || u.password ||
        /^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/i.test(u.hostname)) return null;
    // querystrings are not source identity. Keep the human-accessible source.
    u.hash = "";
    u.search = "";
    return u.href;
  } catch { return null; }
}

export function linkedProfileWebSources(
  hits: PublicSearchHit[],
  linkedInUrl: string,
  limit = 5,
): AttributedWebSource[] {
  const target = linkedInProfileSlug(linkedInUrl);
  if (!target) return [];
  const verified: AttributedWebSource[] = [];
  const seen = new Set<string>();
  const quoteKeys: string[] = [];
  for (const hit of hits) {
    const url = sourceUrl(hit.url);
    if (!url || seen.has(url) || linkedInProfileSlug(url)) continue;
    const body = [hit.description ?? "", hit.markdown ?? ""].filter(Boolean).join("\n\n").slice(0, 25000);
    // A search title or URL sharing a name is not sufficient.
    if (!citesExactLinkedInProfile(body, linkedInUrl)) continue;
    const lower = body.toLowerCase();
    const matchAt = lower.indexOf("linkedin.com/in/" + target);
    // Capture relevant page context rather than all unrelated content in a
    // company footer or a 20,000-word page.
    const start = Math.max(0, matchAt - 2100);
    const excerpt = body.slice(start, Math.min(body.length, matchAt + 2500))
      .replace(/(?:\r\n?)/g, "\n").trim();
    const key = normalizedPassage(excerpt);
    if (key.length < 140) continue;
    if (quoteKeys.some(previous => previous === key ||
      (Math.min(previous.length, key.length) >= 160 &&
      (previous.includes(key) || key.includes(previous))))) continue;
    // Keep only a handful of independently sourced pages; each still cites
    // its own URL so readers can challenge the attribution.
    seen.add(url);
    quoteKeys.push(key);
    verified.push({
      url,
      title: "Public website linked to this profile: " + (hit.title || new URL(url).hostname).slice(0, 120),
      kind: "website",
      excerpts: [excerpt],
    });
    if (verified.length >= Math.max(1, Math.min(8, limit))) break;
  }
  return verified;
}
