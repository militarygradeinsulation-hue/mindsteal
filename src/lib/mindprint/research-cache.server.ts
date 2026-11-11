import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicResearchUrl } from "./research-attribution";

/** Server-only retrieval memory for owner-unlocked scans.
 * Does not expose cached text publicly or cache personal provider credentials.
 * Failed reads/writes transparently fall back to the normal provider chain.
 */
const TTL_HOURS = 36;
const MAX_TEXT = 24_000;
export function researchPageCacheKey(url: string): string | null {
  const safe = publicResearchUrl(url);
  if (!safe || new URL(safe).protocol !== "https:") return null;
  return createHash("sha256").update("page:" + safe).digest("hex");
}
function cacheClient(): SupabaseClient {
  // Generated DB types may lag behind migrations; use untyped PostgREST
  // client only for this one dedicated server-owned table.
  const { supabaseAdmin } = requireAdmin();
  return supabaseAdmin as unknown as SupabaseClient;
}
function requireAdmin() {
  // Not imported into any client route or client-side module.
  // All Supabase credentials remain in the server-only module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("@/integrations/supabase/client.server") as typeof import("@/integrations/supabase/client.server");
}

/** Returns a valid, unexpired public page body or null. */
export async function cachedPublicPage(owner: string | null, url: string): Promise<string | null> {
  const key = researchPageCacheKey(url);
  if (!owner || !key) return null;
  try {
    const { data, error } = await cacheClient().from("mindprint_research_cache")
      .select("payload,expires_at")
      .eq("owner_id", owner).eq("cache_key", key)
      .gt("expires_at", new Date().toISOString()).maybeSingle();
    if (error) return null;
    const payload = data?.payload as { text?: string } | undefined;
    return typeof payload?.text === "string" && payload.text.trim().length >= 120
      ? payload.text.slice(0, MAX_TEXT) : null;
  } catch { return null; }
}
export async function savePublicPage(owner: string | null, url: string, text: string): Promise<void> {
  const key = researchPageCacheKey(url);
  const canonical = publicResearchUrl(url);
  if (!owner || !key || !canonical || text.trim().length < 120) return;
  const body = text.trim().slice(0, MAX_TEXT);
  const hash = createHash("sha256").update(body).digest("hex");
  try {
    const db = cacheClient().from("mindprint_research_cache");
    const { data: previous } = await db.select("content_hash,first_seen_at,changed_at")
      .eq("owner_id", owner).eq("cache_key", key).maybeSingle();
    const now = new Date().toISOString();
    await db.upsert({
      owner_id: owner, cache_key: key, kind: "page", source_url: canonical,
      provider: "mindprint_existing_pipeline", payload: { text: body }, content_hash: hash,
      first_seen_at: previous?.first_seen_at || now,
      changed_at: previous?.content_hash === hash ? (previous?.changed_at || now) : now,
      checked_at: now, expires_at: new Date(Date.now() + TTL_HOURS * 3600000).toISOString(),
    }, { onConflict: "owner_id,cache_key" });
  } catch { /* cache may be unavailable; never fail a Mindprint scan */ }
}
