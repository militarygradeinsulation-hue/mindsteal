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
  .inputValidator((data: { state: object }) => {
    const size = JSON.stringify(data?.state ?? null).length;
    if (!data?.state || typeof data.state !== "object" || size > 8_000_000) throw new Error("Invalid state.");
    return { state: data.state };
  })
  .handler(async ({ data }) => {
    const user = await getGateUser();
    if (!user) return { ok: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("mindprint_vault").upsert({ id: user, state: data.state as never, updated_at: new Date().toISOString() });
    if (error) throw new Error("Could not save work.");
    return { ok: true };
  });
