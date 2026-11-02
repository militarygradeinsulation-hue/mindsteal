import { getGateUser } from "../gate.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Mindprint } from "./types";

const safe = (v: unknown, limit = 200) => typeof v === "string" ? v.slice(0, limit) : "";
const validId = (v: unknown): v is string => typeof v === "string" && /^[a-zA-Z0-9_-]{1,120}$/.test(v);

export function validCouncilPersonIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(validId))].slice(0, 5);
}

/**
 * Council person profiles must be loaded server-side from the CURRENT gate
 * session's vault. NEVER trust client-supplied excerpts for other people.
 * Paid public report links do not give access to the owner's private vault.
 */
export async function resolveCouncilPeople(ids: readonly string[], excludeId?: string) {
  if (!ids.length) return [];
  if (ids.length > 5 || ids.some(id => !validId(id) || id === excludeId)) {
    throw new Error("Invalid council participant selection.");
  }
  const owner = await getGateUser();
  if (!owner) throw new Error("Unlock your private Mindprint workspace to use saved people.");
  const { data, error } = await supabaseAdmin.from("mindprint_vault")
    .select("state").eq("id", owner).maybeSingle();
  if (error) throw new Error("Could not load the saved Mindprints.");
  const state = data?.state;
  const vault = typeof state === "string" ? JSON.parse(state) as unknown : state;
  if (!vault || typeof vault !== "object" || !("mindprints" in vault) ||
      !Array.isArray(vault.mindprints)) throw new Error("No synced Mindprints found in this workspace.");
  const profiles: Mindprint[] = vault.mindprints;
  const people = ids.map(id => profiles.find(p => p?.id === id && !p.demo && !!p.subject?.name &&
    Array.isArray(p.evidence)));
  if (people.some(p => !p)) throw new Error("A selected person is not saved in this workspace. Sync or remove them and retry.");
  return people.map(p => ({
    profileId: p!.id,
    name: safe(p!.subject.name, 120),
    role: safe(p!.subject.role, 160),
    company: safe(p!.subject.company, 160),
    headline: safe(p!.subject.headline, 240),
    sourcesAvailable: Array.isArray(p!.sources) ? p!.sources.length : 0,
    evidence: p!.evidence.filter(e => e && e.observationType !== "inferred" &&
      typeof e.rawExcerpt === "string" && typeof e.sourceName === "string")
      .slice(0, 8).map(e => ({
        id: safe(e.id, 80),
        quote: safe(e.rawExcerpt, 400),
        source: safe(e.sourceName, 130),
        url: safe(e.sourceUrl, 400),
        confidence: Number.isFinite(e.confidence) ? e.confidence : null,
      })),
  }));
}
