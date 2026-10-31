import { ToolError, type ToolContext } from "@lovable.dev/mcp-js";
import type { Claim } from "@/lib/mindprint/model";
import type { AppState, CompanyWorkspace, Mindprint } from "@/lib/mindprint/types";
import { supabaseForUser } from "./supabase";

export type VaultView = { mindprints: Mindprint[]; companies: CompanyWorkspace[] };

/** Reads only the vault linked to the verified caller; RLS enforces the link. */
export async function readCallerVault(ctx: ToolContext): Promise<VaultView> {
  if (!ctx.isAuthenticated()) throw new ToolError("Not signed in.");
  const db = supabaseForUser(ctx);
  const { data, error } = await db.from("mindprint_vault").select("state").maybeSingle();
  if (error) throw new ToolError("Could not read your MINDPRINT workspace.");
  if (!data) throw new ToolError("This account isn't linked to a MINDPRINT access code yet. Open MINDPRINT → Settings → AI assistant connection and choose \"Link to this access code\".");
  const state = (data.state ?? {}) as Partial<AppState>;
  const mindprints = Array.isArray(state.mindprints) ? state.mindprints.filter((m) => m && typeof m.id === "string" && m.subject) : [];
  const companies = Array.isArray(state.companyWorkspaces) ? state.companyWorkspaces.filter((c) => c && typeof c.id === "string" && !c.deletedAt) : [];
  return { mindprints, companies };
}

const clip = (s: string | undefined, n: number) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

/** Only evidenced claims are returned; each carries confidence and citations so nothing reads as fact. */
export function claimJson(c: Claim) {
  return {
    label: c.label,
    statement: c.statement,
    confidence: c.confidence.label,
    confidenceScore: Math.round(c.confidence.score),
    evidenceCount: c.evidence.length,
    contradictingCount: c.contradicting.length,
    citations: c.evidence.slice(0, 3).map((e) => ({
      source: e.sourceName,
      date: e.date,
      status: e.observationType,
      url: e.sourceUrl ?? null,
      quote: clip(e.rawExcerpt, 220),
    })),
  };
}

export const evidenced = (c: Claim | undefined): c is Claim => !!c && c.evidence.length > 0;
