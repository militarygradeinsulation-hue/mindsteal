/**
 * Recognize a fully formed professional LinkedIn URL before starting
 * public source research. This is intentionally URL-only: a user must not
 * trigger costly searches by merely entering a name or profile slug.
 */
export function linkedInAutoResearchUrl(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  const withScheme = /^https?:\/\//i.test(text) ? text : "https://" + text;
  try {
    const parsed = new URL(withScheme);
    if (!["linkedin.com", "www.linkedin.com"].includes(parsed.hostname.toLowerCase())) return null;
    if (parsed.username || parsed.password || (parsed.port && parsed.port !== "443")) return null;
    const slug = /^\/in\/([a-z0-9._%-]{3,101})\/?$/i.exec(parsed.pathname)?.[1];
    if (!slug) return null;
    // Drop tracking parameters and fragments before searching so the same
    // profile isn't researched multiple times for different share links.
    return "https://www.linkedin.com/in/" + slug.toLowerCase();
  } catch {
    return null;
  }
}
