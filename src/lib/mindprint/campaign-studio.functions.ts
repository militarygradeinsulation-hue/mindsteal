/**
 * Campaign Studio. Free report offers remain free, but sending to a list is
 * promotional outreach. Only Resend-managed opted-in segments may broadcast.
 * Imported CRM contacts are NEVER automatically subscribed or contacted here.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getGateUser } from "@/lib/gate.server";

const draftSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120),
  subject: z.string().trim().min(3).max(160).refine(value => !/[\r\n]/.test(value), "Subject must be on one line."),
  bodyText: z.string().trim().min(15).max(12000),
  segmentId: z.union([z.string().uuid(), z.literal("")]).default(""),
});
const actionSchema = z.object({ id: z.string().uuid() });
const confirmSchema = actionSchema.extend({
  confirmation: z.literal("SEND TO OPTED-IN SEGMENT"),
  verifiedAudience: z.literal(true),
});
type CampaignStatus = "draft" | "sending" | "queued" | "delivery_unknown";
export interface CampaignRow {
  id: string; name: string; subject: string; body_text: string;
  segment_id: string | null; status: CampaignStatus;
  provider_broadcast_id: string | null; test_sent_at: string | null;
  queued_at: string | null; last_error: string | null;
  created_at: string; updated_at: string;
}
type ResendSegment = { id: string; name: string };
export type CampaignStudioData = {
  authorized: true; configured: { resend: boolean; sender: boolean; testAddress: boolean; mailingAddress: boolean };
  importedContacts: number; subscribedContactCountKnown: false;
  segments: ResendSegment[]; providerError: string | null; drafts: CampaignRow[];
};
const startTemplate = {
  subject: "A free look at where your business might be losing value",
  body: "I’m bringing a new business intelligence system to market.\n\nI can show you a no-cost, evidence-backed look at where sales conversion, handoffs, or competitive positioning might be costing your business.\n\nYou verify the findings. If it doesn’t earn your attention, we stop right there. No pitch. Just proof.\n\nStop Guessing. Start Knowing.\nhttps://mindsteal.lovable.app/#qualification-rules-heading",
};
export const FREE_INTELLIGENCE_TEMPLATE = startTemplate;

async function ownerOnly() {
  if ((await getGateUser()) !== "owner") throw new Error("Owner access required.");
}
async function database() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
const escapeHtml = (v: string) => v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
class ResendHttpError extends Error { constructor(readonly status: number) { super("Email provider rejected the request (HTTP " + status + ")."); } }

function config() {
  return {
    key: process.env["RESEND_API_KEY"] || "",
    sender: process.env["CAMPAIGN_FROM_EMAIL"] || "",
    testAddress: process.env["CAMPAIGN_TEST_EMAIL"] || "",
    mailingAddress: process.env["CAMPAIGN_POSTAL_ADDRESS"] || "",
    replyTo: process.env["CAMPAIGN_REPLY_TO"] || "",
  };
}
function readyForBroadcast(c: ReturnType<typeof config>) {
  return Boolean(c.key && c.sender && c.mailingAddress);
}
function renderedContent(body: string, sender: ReturnType<typeof config>, test = false) {
  const unsubscribe = test
    ? "Unsubscribe: [real unsubscribe link automatically added to the live campaign]"
    : "Unsubscribe: {{{RESEND_UNSUBSCRIBE_URL}}}";
  const footer = "\n\n—\nAetheris Technology\n" + sender.mailingAddress + "\n" + unsubscribe;
  const full = body + footer;
  return {
    text: full,
    html: '<div style="max-width:620px;margin:auto;font:16px/1.7 Arial,sans-serif;color:#17212c;white-space:pre-wrap">' +
      escapeHtml(body) + '</div><div style="max-width:620px;margin:32px auto 0;border-top:1px solid #ccc;padding-top:14px;font:12px/1.6 Arial,sans-serif;color:#555;white-space:pre-wrap">' +
      escapeHtml("Aetheris Technology\n" + sender.mailingAddress + "\n" + unsubscribe) + '</div>',
  };
}
async function resend<T>(path: string, method: "GET" | "POST", body?: unknown, idempotency?: string): Promise<T> {
  const key = config().key;
  if (!key) throw new Error("Resend is not configured. Add RESEND_API_KEY as a server secret.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch("https://api.resend.com" + path, {
      method,
      signal: controller.signal,
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        ...(idempotency ? { "Idempotency-Key": idempotency } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) {
      // Avoid displaying raw provider error responses that might include data.
      throw new ResendHttpError(response.status);
    }
    return await response.json() as T;
  } finally {
    clearTimeout(timeout);
  }
}
async function listSegments(): Promise<ResendSegment[]> {
  const response = await resend<{ data?: Array<{ id: string; name: string }> }>("/segments", "GET");
  return (response.data || []).filter(segment => z.string().uuid().safeParse(segment.id).success)
    .map(segment => ({ id: segment.id, name: segment.name }));
}
async function findDraft(id: string): Promise<CampaignRow> {
  const db = await database();
  const result = await db.from("mindprint_campaigns").select("*").eq("id", id).single();
  if (result.error || !result.data) throw new Error("Campaign not found.");
  return result.data as CampaignRow;
}
export const loadCampaignStudio = createServerFn({ method: "GET" }).handler(async (): Promise<CampaignStudioData> => {
  await ownerOnly();
  const cfg = config();
  const db = await database();
  const [drafts, contacts] = await Promise.all([
    db.from("mindprint_campaigns").select("*").order("created_at", { ascending: false }).limit(100),
    db.from("mindprint_import_contacts").select("id", { count: "exact", head: true }),
  ]);
  if (drafts.error) throw new Error("Unable to load campaign drafts.");
  let segments: ResendSegment[] = [];
  let providerError: string | null = null;
  if (cfg.key) {
    try { segments = await listSegments(); } catch {
      providerError = "Unable to load Resend segments. Verify the API key and account permissions.";
    }
  }
  return {
    authorized: true,
    configured: {
      resend: Boolean(cfg.key), sender: Boolean(cfg.sender), testAddress: Boolean(cfg.testAddress),
      mailingAddress: Boolean(cfg.mailingAddress),
    },
    importedContacts: contacts.error ? 0 : contacts.count || 0,
    subscribedContactCountKnown: false,
    segments, providerError,
    drafts: (drafts.data || []) as CampaignRow[],
  };
});
export const saveCampaignDraft = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => draftSchema.parse(v))
  .handler(async ({ data }) => {
    await ownerOnly();
    const db = await database();
    const now = new Date().toISOString();
    const attrs = {
      name: data.name, subject: data.subject, body_text: data.bodyText,
      segment_id: data.segmentId || null, test_sent_at: null, updated_at: now,
    };
    if (data.id) {
      const r = await db.from("mindprint_campaigns").update(attrs).eq("id", data.id)
        .eq("status", "draft").select("id").maybeSingle();
      if (r.error || !r.data) throw new Error("Campaign cannot be changed once queued or locked.");
      return { id: r.data.id, saved: true };
    }
    const r = await db.from("mindprint_campaigns").insert(attrs).select("id").single();
    if (r.error || !r.data) throw new Error("Unable to save campaign draft.");
    return { id: r.data.id, saved: true };
  });
export const sendCampaignTest = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => actionSchema.parse(v))
  .handler(async ({ data }) => {
    await ownerOnly();
    const draft = await findDraft(data.id);
    if (draft.status !== "draft") throw new Error("Only draft campaigns can be tested.");
    if (draft.test_sent_at && Date.now() - new Date(draft.test_sent_at).getTime() < 60_000) throw new Error("A test was just sent. Check your inbox before sending another.");
    const cfg = config();
    if (!readyForBroadcast(cfg) || !cfg.testAddress) {
      throw new Error("Add RESEND_API_KEY, CAMPAIGN_FROM_EMAIL, CAMPAIGN_TEST_EMAIL and CAMPAIGN_POSTAL_ADDRESS as server secrets.");
    }
    const email = z.string().email().safeParse(cfg.testAddress);
    if (!email.success) throw new Error("CAMPAIGN_TEST_EMAIL must be a valid email address.");
    const emailContent = renderedContent(draft.body_text, cfg, true);
    const result = await resend<{id?: string}>("/emails", "POST", {
      from: cfg.sender, to: [cfg.testAddress],
      subject: "[TEST] " + draft.subject, ...emailContent,
      ...(cfg.replyTo ? { reply_to: cfg.replyTo } : {}),
    }, "mindprint-campaign-test-" + draft.id + "-" + Date.now());
    if (!result.id) throw new Error("Test delivery was not acknowledged by Resend.");
    const db = await database();
    const updated = await db.from("mindprint_campaigns").update({ test_sent_at: new Date().toISOString() })
      .eq("id", draft.id).eq("status", "draft");
    if (updated.error) throw new Error("Test was accepted, but its status could not be saved. Refresh before launching.");
    return { accepted: true, recipient: cfg.testAddress };
  });
export const launchCampaign = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => confirmSchema.parse(v))
  .handler(async ({ data }) => {
    await ownerOnly();
    const draft = await findDraft(data.id);
    const cfg = config();
    if (!readyForBroadcast(cfg)) throw new Error("Resend sender, API key, and mailing address are required.");
    if (draft.status !== "draft" || !draft.test_sent_at) throw new Error("Save and test the draft before launching.");
    if (!draft.segment_id) throw new Error("Select an approved Resend audience segment.");
    const segments = await listSegments();
    if (!segments.some(s => s.id === draft.segment_id)) throw new Error("The selected Resend segment is unavailable.");
    const db = await database();
    // One-way reservation before the provider call prevents duplicate sends
    // from concurrent clicks. Ambiguous network results stay locked for review.
    const reservation = await db.from("mindprint_campaigns").update({
      status: "sending", last_error: null, updated_at: new Date().toISOString(),
    }).eq("id", draft.id).eq("status", "draft").select("id").maybeSingle();
    if (reservation.error || !reservation.data) throw new Error("Campaign is already being processed.");
    const content = renderedContent(draft.body_text, cfg);
    try {
      const result = await resend<{ id?: string }>("/broadcasts", "POST", {
        name: draft.name, segment_id: draft.segment_id, from: cfg.sender,
        subject: draft.subject, ...content,
        ...(cfg.replyTo ? { reply_to: [cfg.replyTo] } : {}),
        send: true,
      }, "mindprint-campaign-broadcast-" + draft.id);
      if (!result.id) throw new Error("Provider did not return a broadcast ID.");
      const saved = await db.from("mindprint_campaigns").update({
        status: "queued", provider_broadcast_id: result.id, queued_at: new Date().toISOString(),
      }).eq("id", draft.id).eq("status", "sending");
      if (saved.error) throw new Error("Provider accepted the campaign, but local status could not be updated.");
      return { queued: true, broadcastId: result.id };
    } catch (error) {
      if (error instanceof ResendHttpError && error.status >= 400 && error.status < 500) {
        await db.from("mindprint_campaigns").update({
          status: "draft", last_error: "Provider rejected the request (HTTP " + error.status + "). Check the verified sender and segment.",
        }).eq("id", draft.id).eq("status", "sending");
        throw new Error("Resend rejected the request (HTTP " + error.status + "). No launch was accepted. Review settings and try again.");
      }
      await db.from("mindprint_campaigns").update({
        status: "delivery_unknown", last_error: "Provider outcome uncertain. Check Resend before any retry.",
      }).eq("id", draft.id).eq("status", "sending");
      throw new Error("Sending outcome is uncertain. Check Resend before attempting anything else. This draft is locked.");
    }
  });
