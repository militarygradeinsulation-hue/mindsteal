import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getGateUser } from "../gate.server";

const leadStatus = z.enum(["new","reviewing","contacted","closed"]);

export type PublicLeadRow = {
  id: string;
  created_at: string;
  updated_at: string;
  status: "new"|"reviewing"|"contacted"|"closed";
  full_name: string;
  email: string;
  company: string | null;
  phone: string | null;
  linkedin_url: string | null;
  input_mode: "url"|"paste";
  profile_text: string | null;
  scan_status: "submitted"|"completed"|"limited"|"failed";
  scan_preview: { name?: string; role?: string; company?: string; sourceCount?: number; analyzedWords?: number; coverage?: string; nextStep?: string } | null;
  source_count: number | null;
  notes: string | null;
};

export const listPublicLeads = createServerFn({ method: "GET" }).handler(async () => {
  if ((await getGateUser()) !== "owner") throw new Error("Unauthorized");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("mindprint_public_leads")
    .select("id,created_at,updated_at,status,full_name,email,company,phone,linkedin_url,input_mode,profile_text,scan_status,scan_preview,source_count,notes")
    .order("created_at", { ascending: false }).limit(250);
  if (error) throw error;
  return (data ?? []) as PublicLeadRow[];
});

export const updatePublicLeadStatus = createServerFn({ method: "POST" })
  .inputValidator((input: { id: string; status: string }) => z.object({ id: z.string().uuid(), status: leadStatus }).parse(input))
  .handler(async ({ data }) => {
    if ((await getGateUser()) !== "owner") throw new Error("Unauthorized");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("mindprint_public_leads")
      .update({ status: data.status, updated_at: new Date().toISOString() }).eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });
