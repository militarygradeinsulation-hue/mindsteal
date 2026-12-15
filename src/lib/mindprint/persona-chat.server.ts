import { getGateUser } from "../gate.server";
import { buildPersonaBrief, type PersonaBrief } from "./persona-chat";
import type { Mindprint } from "./types";

/** Only the current authorized vault can contribute personal-style intelligence. */
export async function savedMindprintForOwner(mindprintId: string): Promise<Mindprint | null> {
  try {
    if (!mindprintId || mindprintId.startsWith("council_")) return null;
    const owner = await getGateUser();
    if (!owner) return null;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("mindprint_vault")
      .select("state").eq("id", owner).maybeSingle();
    if (error || !data?.state) return null;
    const raw: unknown = typeof data.state === "string" ? JSON.parse(data.state) : data.state;
    if (!raw || typeof raw !== "object" || !("mindprints" in raw) || !Array.isArray(raw.mindprints)) return null;
    const mp = (raw.mindprints as Mindprint[]).find(p => p?.id === mindprintId && !p.demo);
    return mp ?? null;
  } catch {
    // Fail closed if the authorized vault is unavailable.
    return null;
  }
}

/** Optional persona enrichment shares the same owner-bound profile lookup. */
export async function subjectPersonaBrief(mindprintId: string, question: string): Promise<PersonaBrief | null> {
  try {
    const mp = await savedMindprintForOwner(mindprintId);
    return mp ? buildPersonaBrief(mp, question) : null;
  } catch {
    return null;
  }
}
