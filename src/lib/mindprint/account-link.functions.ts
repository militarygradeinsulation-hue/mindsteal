import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getGateUser } from "../gate.server";

// Links the signed-in account to the vault of the access code unlocked in this browser.
// Both identities are verified server-side; the vault id is never client-supplied.
export const linkAccountToCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const vault = await getGateUser();
    if (!vault) throw new Error("Unlock Mindprint with your access code first.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("mindprint_account_links")
      .upsert({ auth_user_id: context.userId, vault_id: vault, linked_at: new Date().toISOString() });
    if (error) throw new Error("Could not link this account.");
    return { linked: true };
  });

export const getAccountLink = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const vault = await getGateUser();
    const { data } = await context.supabase
      .from("mindprint_account_links").select("vault_id, linked_at").eq("auth_user_id", context.userId).maybeSingle();
    return {
      linked: !!data,
      linkedAt: data?.linked_at ?? null,
      // Only reveal whether it matches the code unlocked here, never another vault's id.
      matchesThisCode: !!data && !!vault && data.vault_id === vault,
    };
  });

export const unlinkAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase.from("mindprint_account_links").delete().eq("auth_user_id", context.userId);
    if (error) throw new Error("Could not unlink this account.");
    return { linked: false };
  });
