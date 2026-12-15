import { createHmac } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { asState } from "./report-share-policy";
import { approvedWebsiteReport, readWebsiteBrainState, type WebsiteBrainState } from "./public-brain-code";

const prefix = "website-brain-v2:";
const validKey = (key: string) => /^[a-f0-9]{32}$/.test(key);
export function websiteKey(kind: "account" | "workspace", owner: string, identity: string): string {
  const secret = process.env["SESSION_SECRET"];
  if (!secret) throw new Error("Brain Code registration is not configured.");
  return createHmac("sha256", secret).update(JSON.stringify(["brain-code-v2", kind, owner, identity])).digest("hex").slice(0, 32);
}
export async function loadWebsiteBrain(key: string) {
  if (!validKey(key)) return null;
  const { data, error } = await supabaseAdmin.from("mindprint_vault").select("state,updated_at").eq("id", prefix + key).maybeSingle();
  if (error) throw new Error("Brain Code registry unavailable.");
  if (!data) return null;
  const state = readWebsiteBrainState(data.state, key);
  if (!state) throw new Error("Invalid Brain Code registry record.");
  return { state, updatedAt: data.updated_at };
}
export async function saveWebsiteBrain(state: WebsiteBrainState, previous: Awaited<ReturnType<typeof loadWebsiteBrain>>) {
  if (!validKey(state.key) || !readWebsiteBrainState(state, state.key)) throw new Error("Invalid Brain Code report.");
  const updatedAt = new Date().toISOString();
  const payload = { state: state as never, updated_at: updatedAt };
  if (previous) {
    const { data, error } = await supabaseAdmin.from("mindprint_vault").update(payload).eq("id", prefix + state.key).eq("updated_at", previous.updatedAt).select("id").maybeSingle();
    if (error || !data) throw new Error("The Brain Code changed. Refresh and try again.");
  } else {
    const { error } = await supabaseAdmin.from("mindprint_vault").insert({ id: prefix + state.key, ...payload });
    if (error) throw new Error("Unable to save the Brain Code. Please try again.");
  }
}
export async function websiteGrantCurrent(state: WebsiteBrainState): Promise<boolean> {
  if (!state.grant) return true;
  const { owner, profileId, profileUpdatedAt } = state.grant;
  const { data, error } = await supabaseAdmin.from("mindprint_vault").select("state").eq("id", owner).maybeSingle();
  if (error) throw new Error("Profile unavailable.");
  const vault = asState(data?.state);
  return !!vault?.mindprints.some(p => p.id === profileId && !p.demo && p.updatedAt === profileUpdatedAt);
}
export async function resolveWebsiteBrain(key: string) {
  const stored = await loadWebsiteBrain(key);
  const report = approvedWebsiteReport(stored?.state ?? null);
  if (!report || !stored || !(await websiteGrantCurrent(stored.state))) return null;
  return report;
}
