import { decodeVault, validateVaultPayload } from "./vault-transport";
import { preserveServerViews } from "./report-view-events";
import { asState, shares } from "./report-share-policy";
import { createServerFn } from "@tanstack/react-start";
import { getGateUser } from "../gate.server";

// One private vault per access code; the vault id is the session's user, never client-supplied.
export const loadVault = createServerFn({ method: "GET" }).handler(async () => {
  const user = await getGateUser();
  if (!user) return { json: null as string | null, user: null as string | null };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("mindprint_vault").select("state").eq("id", user).maybeSingle();
  if (error) throw new Error("Could not load saved work.");
  return { json: data?.state ? JSON.stringify(data.state) : null, user };
});

export const saveVault = createServerFn({ method: "POST" })
  .inputValidator(validateVaultPayload)
  .handler(async ({ data }) => {
    const user = await getGateUser();
    if (!user || (data.owner !== undefined && data.owner !== user)) return { ok: false };
    const decoded = await decodeVault(data);
    const incoming = asState(decoded);
    if (!incoming || !Array.isArray(incoming.mindprints) || !Array.isArray(incoming.reports)) throw new Error("Invalid vault state.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // View notifications are written by public recipients on the server.
    // Client-side vault snapshots may be older; never erase their view history.
    const { data: remote, error: readError } = await supabaseAdmin.from("mindprint_vault")
      .select("state").eq("id", user).maybeSingle();
    if (readError) throw new Error("Could not check existing saved work.");
    const current = asState(remote?.state);
    const safeState = current && incoming
      ? { ...incoming, shares: preserveServerViews(shares(incoming), shares(current)) }
      : decoded;
    const { error } = await supabaseAdmin.from("mindprint_vault").upsert({
      id: user, state: safeState as never, updated_at: new Date().toISOString(),
    });
    if (error) throw new Error("Could not save work.");
    return { ok: true };
  });
