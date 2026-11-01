/**
 * Browser-to-Mindprint public scan API for the approved Research Company site.
 * The browser contacts the Mindprint origin directly, so each visitor retains
 * the normal per-client quota instead of pooling all scans behind a proxy IP.
 *
 * This is a public endpoint. Origin is NOT authentication; server-side consent
 * validation and rate limits remain mandatory in publicScan().
 */
export const RESEARCH_MINDPRINT_ORIGIN = "https://aetheris-research.lovable.app";

export function researchScanCorsHeaders(request: Request): Headers | null {
  if (request.headers.get("Origin") !== RESEARCH_MINDPRINT_ORIGIN) return null;
  if (new URL(request.url).searchParams.get("action") !== "scan") return null;
  const headers = new Headers();
  headers.set("Access-Control-Allow-Origin", RESEARCH_MINDPRINT_ORIGIN);
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type");
  headers.set("Access-Control-Max-Age", "600");
  headers.set("Vary", "Origin");
  headers.set("Cache-Control", "no-store");
  return headers;
}

export function withResearchScanCors(request: Request, response: Response): Response {
  const allow = researchScanCorsHeaders(request);
  if (!allow) return response;
  for (const [name,value] of allow) response.headers.set(name,value);
  return response;
}

export function researchScanPreflight(request: Request): Response {
  const headers=researchScanCorsHeaders(request);
  if (!headers || request.headers.get("Access-Control-Request-Method") !== "POST") {
    return Response.json({error:"Cross-origin scan not permitted."},{status:403,headers:{"Cache-Control":"no-store"}});
  }
  return new Response(null,{status:204,headers});
}
