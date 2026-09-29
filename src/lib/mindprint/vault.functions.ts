import { createServerFn } from "@tanstack/react-start";
import { isSiteUnlocked } from "../gate.server";

// One shared vault for the access-code owner; only reachable after the encrypted site gate.
const VAULT_ID = "owner";

export const loadVault = createServerFn({ method: "GET" }).handler(async () => {
  if (!(await isSiteUnlocked())) return { json: null as string | null };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("mindprint_vault").select("state").eq("id", VAULT_ID).maybeSingle();
  if (error) throw new Error("Could not load saved work.");
  return { json: data?.state ? JSON.stringify(data.state) : null };
});

export const saveVault = createServerFn({ method: "POST" })
  .inputValidator((data: { state: object }) => {
    const size = JSON.stringify(data?.state ?? null).length;
    if (!data?.state || typeof data.state !== "object" || size > 8_000_000) throw new Error("Invalid state.");
    return { state: data.state };
  })
  .handler(async ({ data }) => {
    if (!(await isSiteUnlocked())) return { ok: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("mindprint_vault").upsert({ id: VAULT_ID, state: data.state as never, updated_at: new Date().toISOString() });
    if (error) throw new Error("Could not save work.");
    return { ok: true };
  });
