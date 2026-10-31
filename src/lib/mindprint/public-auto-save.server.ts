/**
 * Public homepage/website embed intake.
 *
 * A visitor may submit ONLY a consented, rate-limited, evidence-backed
 * professional profile. The server appends a quarantined Mindprint in the
 * owner's dedicated Website submissions folder. It never accepts raw vault
 * state, arbitrary owner ids, or edits to existing people from the browser.
 */
import { createHash, randomUUID } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { AutofillResult } from "./autofill.functions";
import { completeEmbedMindprint, makeEmbedMindprint, mergeEmbedSubmission, buildQuickMindmap } from "./embed-mindmap";
import { SEED_STATE } from "./seed";
import type { QuickMindmap } from "./embed-mindmap";

const ownerVaultId = "owner"; // The canonical owner account; see gate.server.ts
const timeWindow = 24 * 60 * 60 * 1000;
const dailySaveCap = 40;

function hash(value: string): string {
  return createHash("sha256").update((process.env["SESSION_SECRET"] ?? "") + ":public-intake:" + value).digest("hex");
}

export type PublicMindmapSave = {
  map: QuickMindmap;
  saved: boolean;
  saveMessage: string;
};

/** Fail closed for cloud persistence; a free preview may still be returned. */
export async function savePublicMindprint(
  url: string,
  result: AutofillResult,
  at: string,
): Promise<PublicMindmapSave> {
  const incoming = completeEmbedMindprint(makeEmbedMindprint(url, result, at, "mp_embed_" + randomUUID()));
  const previewMap = buildQuickMindmap(incoming, false);
  if (!incoming.sources.length || !incoming.evidence.length) {
    return { map: previewMap, saved: false, saveMessage: "Limited evidence. No Mindprint has been added to the owner's workspace." };
  }
  if (!process.env["SESSION_SECRET"]) {
    return { map: previewMap, saved: false, saveMessage: "Automatic Mindprint saving is not configured." };
  }

  // Use the same service-role-only quota table as the public scanner. This is
  // an additional global cap against a malicious site filling the owner vault.
  const marker = hash("global-website-intake");
  const since = new Date(Date.now() - timeWindow).toISOString();
  const quota = await supabaseAdmin.from("mindprint_public_scan_usage")
    .select("id", { head: true, count: "exact" }).eq("client_hash", marker).gte("created_at", since);
  if (quota.error || (quota.count ?? dailySaveCap) >= dailySaveCap) {
    return { map: previewMap, saved: false, saveMessage: "The daily website intake limit has been reached. This is only a free preview." };
  }

  // Protect concurrent website submissions from silently overwriting each
  // other. The existing workspace client has its own save behavior.
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = await supabaseAdmin.from("mindprint_vault")
      .select("id,state,updated_at").eq("id", ownerVaultId).maybeSingle();
    if (current.error || !current.data) {
      return { map: previewMap, saved: false, saveMessage: "The owner's Mindprint workspace is currently unavailable." };
    }
    const merged = mergeEmbedSubmission(current.data.state ?? SEED_STATE, incoming, at);
    if (!merged.created) {
      return {
        map: { ...previewMap, id: merged.id, saved: true, existed: true },
        saved: true, saveMessage: "This profile is already in the owner's Mindprint library. No duplicate was created.",
      };
    }
    if (JSON.stringify(merged.state).length > 8_000_000) {
      return { map: previewMap, saved: false, saveMessage: "The Mindprint workspace is at its storage capacity." };
    }
    const newTimestamp = new Date(Date.now() + attempt + 1).toISOString();
    const result = await supabaseAdmin.from("mindprint_vault")
      .update({ state: merged.state as never, updated_at: newTimestamp })
      .eq("id", ownerVaultId).eq("updated_at", current.data.updated_at)
      .select("id").maybeSingle();
    if (result.error) throw new Error("Could not save the submission to Mindprint.");
    if (result.data) {
      const recorded = await supabaseAdmin.from("mindprint_public_scan_usage")
        .insert({ client_hash: marker, url_hash: hash("submission:" + url) });
      if (recorded.error) console.error("Mindprint intake quota journal unavailable");
      return {
        map: { ...previewMap, saved: true },
        saved: true,
        saveMessage: "Saved to the owner's Mindprint library under Website submissions (needs review).",
      };
    }
  }
  return { map: previewMap, saved: false, saveMessage: "The Mindprint workspace was busy. No save was confirmed." };
}
