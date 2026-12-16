import { z } from "zod";
import type { Mindprint } from "./types";
import { SEED_STATE } from "./seed";
import { validateVaultPayload } from "./vault-transport";
import { asState } from "./report-share-policy";
import { createServerFn } from "@tanstack/react-start";
import { getGateUser } from "../gate.server";

// A private vault is selected only by the authenticated access-code session.
export const loadVault = createServerFn({ method: "GET" }).handler(async () => {
  const user = await getGateUser();
  if (!user) return { json: null as string | null, user: null as string | null };
  const { readOwnerVault } = await import("./vault-storage.server");
  const result = await readOwnerVault(user);
  if (!result.ok) throw new Error("Could not load saved work.");
  return {json:result.json,user:result.user,version:result.version};
});

export const saveVault = createServerFn({ method: "POST" })
  .inputValidator(validateVaultPayload)
  .handler(async ({data}) => {
    const user=await getGateUser();
    if(!user||(data.owner!==undefined&&data.owner!==user))return {ok:false as const,reason:"session" as const};
    const {writeOwnerVault}=await import("./vault-storage.server");
    return await writeOwnerVault(user,data,"snapshot");
  });

/** Save one scan independently of the full workspace upload. Never take an owner
 * identifier from the client as authorization; the session determines the row. */
export const saveIndividualMindprint = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => {
    const input = z.object({ owner: z.string().min(1).max(120), profile: z.object({
      id: z.string().min(1).max(140), demo: z.literal(false),
      subject: z.object({ name: z.string().min(1), company: z.string(), role: z.string() }).passthrough(),
      sources: z.array(z.object({ id: z.string(), text: z.string() }).passthrough()),
      evidence: z.array(z.object({ id: z.string(), sourceId: z.string(), rawExcerpt: z.string() }).passthrough()),
      createdAt: z.string().datetime({ offset: true }), updatedAt: z.string().datetime({ offset: true }),
      snapshots: z.array(z.unknown()), tags: z.array(z.string()),
    }).passthrough() }).parse(data);
    if (new TextEncoder().encode(JSON.stringify(input.profile)).length > 8 * 1024 * 1024) throw new Error("This individual scan is too large to save.");
    return { owner: input.owner, profile: input.profile as unknown as Mindprint };
  })
  .handler(async ({ data }) => {
    const user = await getGateUser();
    if (!user || user !== data.owner) throw new Error("Cloud session changed. Keep your scan open and sign in again.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: remote, error } = await supabaseAdmin.from("mindprint_vault").select("state,updated_at").eq("id", user).maybeSingle();
      if (error) throw new Error("Could not read cloud vault.");
      const current = remote ? asState(remote.state) : SEED_STATE;
      if (!current || !Array.isArray(current.mindprints)) throw new Error("Existing vault could not be read safely.");
      const old = current.mindprints.find(p => p.id === data.profile.id);
      if (old && old.updatedAt > data.profile.updatedAt) throw new Error("A newer version of this scan is already saved.");
      const mindprints = old ? current.mindprints.map(p => p.id === data.profile.id ? data.profile : p) : [data.profile, ...current.mindprints];
      const row = { state: { ...current, mindprints } as never, updated_at: new Date().toISOString() };
      if (remote) {
        const result = await supabaseAdmin.from("mindprint_vault").update(row).eq("id", user).eq("updated_at", remote.updated_at).select("id").maybeSingle();
        if (result.error) throw new Error("Individual Mindprint save failed.");
        if (result.data) return { ok: true, id: data.profile.id };
      } else {
        const result = await supabaseAdmin.from("mindprint_vault").insert({ id: user, ...row }).select("id").maybeSingle();
        if (result.data && !result.error) return { ok: true, id: data.profile.id };
        if (result.error && result.error.code !== "23505") throw new Error("Individual Mindprint save failed.");
      }
    }
    throw new Error("Cloud vault is busy. Retry saving this scan.");
  });
