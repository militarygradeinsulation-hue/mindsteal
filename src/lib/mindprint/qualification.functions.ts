import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const submission = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  company: z.string().trim().min(2).max(160),
  phone: z.string().trim().max(60).optional().default(""),
  role: z.string().trim().max(120).optional().default(""),
  consent: z.literal(true),
  qualification: z.tuple([z.literal(true), z.literal(true), z.literal(true)]),
  website: z.string().max(100).optional().default(""),
  visitor: z.string().regex(/^[a-z0-9]{12,32}$/).optional(),
});

export const submitQualifiedInterest = createServerFn({ method: "POST" })
  .inputValidator((value: unknown) => submission.parse(value))
  .handler(async ({ data }) => {
    if (data.website) return { ok: true, duplicate: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.toLowerCase();
    const recent = await supabaseAdmin.from("mindprint_public_leads").select("id", { count: "exact", head: true })
      .eq("email", email).gte("created_at", new Date(Date.now() - 86400000).toISOString());
    if (recent.error) throw new Error("The qualification form is temporarily unavailable.");
    if ((recent.count ?? 0) > 0) return { ok: true, duplicate: true };
    const saved = await supabaseAdmin.from("mindprint_public_leads").insert({
      full_name: data.fullName, email, company: data.company, phone: data.phone || null,
      linkedin_url: null, input_mode: "paste", profile_text: null, scan_status: "submitted",
      notes: "Qualified homepage inquiry: all three requirements answered YES. Role: " + (data.role || "Not provided"),
    }).select("id").single();
    if (saved.error) throw new Error("Unable to save your information. Please try again.");
    // Link this browser's earlier page views to the lead, so the owner sees what they read.
    if (data.visitor) await supabaseAdmin.from("mindprint_site_events" as never).insert({
      visitor: data.visitor, session: data.visitor.slice(0, 12), event: "lead", path: "/", label: saved.data.id,
    } as never).then(() => undefined, () => undefined);
    return { ok: true, duplicate: false };
  });
