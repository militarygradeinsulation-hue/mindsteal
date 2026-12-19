/** Public Mindprint links use the production app even when copied from a custom domain. */
export const MINDPRINT_ORIGIN = "https://mindsteal.lovable.app";

export function legacyMindprintLocation(request: Request): string | null {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  if (!["forensicai.technology","www.forensicai.technology"].includes(url.hostname)) return null;
  // Keep identity callbacks, sessions, service requests and static assets on their own origin.
  if (url.searchParams.has("code") || url.searchParams.has("access_token") || url.searchParams.has("token_hash")) return null;
  if (!/^\/(?:$|(?:mindprints|reports|shared-intel|ask-report|examples|brief|golden-preview|godseye|scan|overview|mindprint\/run)(?:\/|$))/.test(url.pathname)) return null;
  return MINDPRINT_ORIGIN + url.pathname + url.search;
}
