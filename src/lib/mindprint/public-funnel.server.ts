import { sendPurchaseToCommand } from "@/lib/command-bridge.server";
import { MINDPRINT_ORIGIN } from "./app-origin";
/**
 * Server-only public Mindprint storefront:
 * rate limited public professional scan, Stripe Checkout, verified fulfillment,
 * Resend email delivery, and bearer-protected HTML report.
 */
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { runPublicSourceEnrichment, type AutofillResult } from "./autofill.functions";
import { discoverCompetitiveLandscape, unavailableCompetitiveLandscape } from "./competitor-research.server";
import { createPublicResearchProviderState } from "./public-research-provider.server";
import { usableCompany } from "./research-attribution";
import { createPublicReport, fromEnrichment, normalizeLinkedIn, hasMatchingLinkedInSource, escapeHtml, PRICE_CENTS, PREVIEW_EXPIRY_HOURS } from "./public-report";
import { paidAskReportUrl } from "./report-chat-context";
import { paidTierLabel, paidTierPrice, packPaidReports, renderIntelAppendix, tierForPaidStripeSession, unpackPaidReport, PAID_MINDPRINT_PRICES } from "./public-paid-tiers";
import { savePublicMindprint, type PublicMindmapSave } from "./public-auto-save.server";
import { parseContactPaste } from "./contact-paste";
import { expandPublicMindprint } from "./public-expanded-intelligence";
import { quotaDecision, quotaMessage, quotaRetrySeconds, type QuotaReason, type ScanMode } from "./public-scan-quota";
import { websiteKey, loadWebsiteBrain, saveWebsiteBrain } from "./brain-code-registry.server";
import { websiteReport } from "./public-brain-code";
import { buildBrainCodeReport } from "./brain-code-report";
import { safeBrainText } from "./brain-code";
import { parsePrivateMindCode } from "./signal-capture";
import { authorizePrivateMindCode, issuePrivateMindCode, reserveVerifiedSignalQuota, recordVerifiedSignalLead, getVerifiedSignalConsent, updateVerifiedSignalConsent, type VerifiedSignalLead } from "./signal-capture.server";
import type { WebsiteBrainState } from "./public-brain-code";
import type { SignalLeadStatus } from "@/lib/command-bridge.server";

type CheckoutSession = {
  id: string; url?: string; mode?: string; payment_status?: string; status?: string;
  client_reference_id?: string; amount_total?: number; currency?: string;
  metadata?: { order_id?: string; tier?: string }; customer_details?: { email?: string };
};
type Purchase = {
  id: string; linkedin_url: string; email: string | null; status: string;
  stripe_session_id: string | null; report_html: string; access_token_hash: string | null;
  expires_at: string; created_at: string;
};
const REPORT_ORIGIN = MINDPRINT_ORIGIN;
const jsonHeaders = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
export const failure = (message: string, status = 400) => Response.json({ error: message }, { status, headers: jsonHeaders });
const ok = (payload: unknown, status = 200) => Response.json(payload, { status, headers: jsonHeaders });
const uuid = z.string().uuid();
const emailAddress = z.string().email().max(254).transform(v => v.toLowerCase().trim());
const scanInput = z.object({
  url: z.string().trim().max(500).optional().default(""),
  consent: z.literal(true),
  profileText: z.string().trim().max(10000).optional(),
  fullName: z.string().trim().min(2).max(120).optional(),
  email: emailAddress.optional(),
  company: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(60).optional(),
});
const checkoutInput = z.object({ id: uuid, email: emailAddress, tier: z.enum(["full", "intel"]).default("full") });
function deliveryReady() {
  return !!(process.env["SESSION_SECRET"] && process.env["STRIPE_SECRET_KEY"] && process.env["STRIPE_WEBHOOK_SECRET"] &&
    process.env["RESEND_API_KEY"] && process.env["REPORT_FROM_EMAIL"]);
}
function appOrigin(): string {
  const supplied = process.env["PUBLIC_APP_URL"];
  try {
    if (supplied) {
      const u = new URL(supplied);
      if (u.protocol === "https:" && !u.username && !u.password) return u.origin;
    }
  } catch { /* fall back to canonical app */ }
  return REPORT_ORIGIN;
}
async function digest(value: string) {
  const buf = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(hash)].map(x => x.toString(16).padStart(2,"0")).join("");
}
async function keyedHash(value: string) { return digest((process.env["SESSION_SECRET"] || "public-mindprint") + ":" + value); }
function errorText(e: unknown) { return e instanceof Error ? e.message : "The request failed."; }
type QuotaReservation = { allowed: true } | { allowed: false; reason: QuotaReason; retryAfterSeconds: number };
async function reserveQuota(request: Request, url: string, mode: ScanMode): Promise<QuotaReservation> {
  // Keep real visitor IP addresses out of storage. The profile and visitor
  // quotas remain independent, so a shared connection cannot masquerade as
  // an individual profile being rate limited.
  const cfIp = request.headers.get("cf-connecting-ip");
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = (cfIp || forwarded || "no-ip").slice(0, 90);
  const clientHash = await keyedHash("client:" + mode + ":" + ip);
  const urlHash = await keyedHash("profile:" + mode + ":" + url);
  const now = Date.now();
  const from = new Date(now - 86400_000).toISOString();
  const [c, u] = await Promise.all([
    supabaseAdmin.from("mindprint_public_scan_usage").select("id", { head: true, count: "exact" }).eq("client_hash", clientHash).gte("created_at", from),
    supabaseAdmin.from("mindprint_public_scan_usage").select("id", { head: true, count: "exact" }).eq("url_hash", urlHash).gte("created_at", from),
  ]);
  if (c.error || u.error) throw new Error("Rate limiting unavailable.");
  const decision = quotaDecision(mode, c.count || 0, u.count || 0);
  if (!decision.allowed && decision.reason) {
    // This query runs only for a rejected scan. No profile hash, IP, or
    // previous scan detail is returned to the browser.
    const filter = decision.reason === "visitor" ? "client_hash" : "url_hash";
    const value = decision.reason === "visitor" ? clientHash : urlHash;
    const oldest = await supabaseAdmin.from("mindprint_public_scan_usage")
      .select("created_at").eq(filter, value).gte("created_at", from)
      .order("created_at", { ascending: true }).limit(1);
    if (oldest.error) throw new Error("Rate limiting unavailable.");
    return {
      allowed: false, reason: decision.reason,
      retryAfterSeconds: quotaRetrySeconds(oldest.data?.[0]?.created_at, now),
    };
  }
  const insert = await supabaseAdmin.from("mindprint_public_scan_usage").insert({ client_hash: clientHash, url_hash: urlHash });
  if (insert.error) throw new Error("Rate limiting unavailable.");
  return { allowed: true };
}
/** No LinkedIn data was read; never build an inferred identity from name search hits. */
function referenceOnly(url: string, researchStats?: AutofillResult["researchStats"]): AutofillResult {
  return {
    ok: true, name: "Profile identity not verified", role: "Not established", company: "Not established",
    headline: "LinkedIn URL saved as a reference; profile text not retrieved",
    about: "", posts: [], searched: 0, dossier: null, photoUrl: null, sources: [],
    ...(researchStats ? { researchStats } : {}),
  };
}
function fallbackFromText(url: string, text: string): AutofillResult {
  const contact = parseContactPaste(text);
  const slug = url.split("/in/")[1] || "";
  const guessed = slug ? decodeURIComponent(slug).replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim() : "";
  return {
    ok: true,
    name: contact.name || guessed || "Contact name not established",
    role: contact.role || "Not established",
    company: contact.company || "Not established",
    headline: "User-provided contact details (identity not independently verified)",
    about: text, posts: [], searched: 0, dossier: null, photoUrl: null,
    sources: [{ kind: "linkedin", url, title: "User-provided professional text (not independently retrieved)", excerpts: [text] }],
  };
}
export async function publicScan(request: Request): Promise<Response> {
  let body: unknown;
  try { body = await request.json(); } catch { return failure("Enter a LinkedIn URL or paste authorized contact details.", 400); }
  const v = scanInput.safeParse(body);
  if (!v.success) return failure("Provide an authorized LinkedIn URL or contact summary and confirm permission.", 422);
  const suppliedText = v.data.profileText?.trim() || "";
  const contact = parseContactPaste(suppliedText);
  const leadName = v.data.fullName?.trim() || contact.name || "";
  const leadCompany = v.data.company?.trim() || contact.company || "";
  const leadEmail = v.data.email?.trim().toLowerCase() || "";
  const leadPhone = v.data.phone?.trim() || "";
  const url = v.data.url
    ? normalizeLinkedIn(v.data.url)
    : contact.linkedinUrl;
  if (v.data.url && !url) return failure("Use a LinkedIn profile URL such as linkedin.com/in/username.", 422);
  if (!url && !contact.valid) return failure("Paste at least 16 characters of contact details (such as a name and job title), or enter a LinkedIn URL.", 422);
  if (suppliedText && suppliedText.length < 16) return failure("Please paste at least 16 characters of professional contact information.", 422);
  let leadId: string | null = null;
  try {
    if (leadEmail && leadName) {
      const inserted = await supabaseAdmin.from("mindprint_public_leads").insert({
        full_name: leadName,
        email: leadEmail,
        company: leadCompany || null,
        phone: leadPhone || null,
        linkedin_url: url || null,
        input_mode: url ? "url" : "paste",
        profile_text: suppliedText || null,
        scan_status: "submitted",
      }).select("id").single();
      if (inserted.error || !inserted.data?.id) throw new Error("Lead intake could not be saved.");
      leadId = inserted.data.id;
    }
    // Paste-only contacts are rate limited using a one-way digest, not a fabricated LinkedIn URL.
    const quotaIdentity = url || "provided:" + await digest(suppliedText.toLowerCase());
    const quotaMode: ScanMode = suppliedText ? "provided_text" : "public_lookup";
    const reservation = await reserveQuota(request, quotaIdentity, quotaMode);
    if (!reservation.allowed) {
      return Response.json({
        error: quotaMessage(quotaMode, reservation.reason, reservation.retryAfterSeconds),
        code: "FREE_SCAN_LIMIT",
        scope: reservation.reason,
        mode: quotaMode,
        retryAfterSeconds: reservation.retryAfterSeconds,
        canUseTextInstead: quotaMode === "public_lookup",
      }, { status: 429, headers: { ...jsonHeaders, "Retry-After": String(reservation.retryAfterSeconds) } });
    }
    // Opportunistic retention cleanup; never delete paid orders still awaiting delivery.
    const nowUtc = new Date().toISOString();
    const oneDayAgo = new Date(Date.now() - 86400_000).toISOString();
    await Promise.allSettled([
      supabaseAdmin.from("mindprint_public_scan_usage").delete().lt("created_at",oneDayAgo),
      supabaseAdmin.from("mindprint_public_orders").delete().eq("status","preview").lt("expires_at",nowUtc),
      supabaseAdmin.from("mindprint_public_orders").delete().eq("status","delivered").lt("expires_at",nowUtc),
    ]);

    // A user who supplies real text is never sent through an expensive,
    // unreliable public search. In particular, do not mix unrelated namesakes.
    let result: AutofillResult;
    if (suppliedText) {
      result = fallbackFromText(url || "", suppliedText);
      // User-provided identity is never automatically treated as verified
      // professional evidence. Company competition is researched separately.
      const claimedEmployer = usableCompany(leadCompany) ? leadCompany : result.company;
      if (usableCompany(claimedEmployer)) {
        result.company = claimedEmployer;
        try {
          result.competitiveLandscape = await discoverCompetitiveLandscape(claimedEmployer, createPublicResearchProviderState());
        } catch {
          result.competitiveLandscape = unavailableCompetitiveLandscape(claimedEmployer);
        }
      } else {
        result.competitiveLandscape = unavailableCompetitiveLandscape("", "company_unresolved");
      }
    } else {
      try {
        const found = await runPublicSourceEnrichment(url!, { name: leadName, company: leadCompany });
        result = found.ok && hasMatchingLinkedInSource(url!, found)
          ? found : referenceOnly(url!, found.researchStats);
      } catch (e) {
        console.error("[public scan] source lookup unavailable", e instanceof Error ? e.message : "unknown error");
        result = referenceOnly(url!);
      }
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const report = createPublicReport(id, url || "", result, now);
    // Supabase JSON columns accept serialized objects; nested typed research
    // interfaces are converted to their actual JSON representation first.
    const previewJson: NonNullable<Json> = JSON.parse(JSON.stringify(report.preview));
    const intelligence = expandPublicMindprint(url || "", result, now);
    if (leadId) {
      const leadUpdate = await supabaseAdmin.from("mindprint_public_leads").update({
        updated_at: now,
        scan_status: report.preview.unlockEligible ? "completed" : "limited",
        scan_preview: previewJson,
        source_count: report.preview.sourceCount,
      }).eq("id", leadId);
      if (leadUpdate.error) console.error("mindprint lead result update", leadUpdate.error);
    }
    // The public homepage and third-party embed share exactly one source-aware
    // scan flow. The server (never the browser) saves reviewed-flagged records
    // to the owner's existing cloud Mindprint vault.
    let savedMindprint: PublicMindmapSave | null = null;
    try {
      // Without a verifiable profile URL, avoid inserting an identity-ambiguous
      // record in the owner's vault. Still build a full on-page Quick Mindmap.
      if (url) savedMindprint = await savePublicMindprint(url, result, now);
      else {
        const { makeEmbedMindprint, completeEmbedMindprint, buildQuickMindmap } = await import("./embed-mindmap");
        const mp = completeEmbedMindprint(makeEmbedMindprint("", result, now, "mp_contact_" + id));
        savedMindprint = {
          map: buildQuickMindmap(mp, false),
          saved: false,
          saveMessage: "Quick contact preview created. Add a LinkedIn URL to save a verified profile reference.",
        };
      }
    } catch (e) {
      console.error("public Mindprint intake save failed", e instanceof Error ? e.message : "unknown");
      // Never claim success if the cloud commit cannot be confirmed.
    }

    // The free report must always be returned, including honest zero-evidence
    // coverage; thin data must never result in a paid checkout.
    if (!report.preview.unlockEligible) {
      return ok({
        preview: report.preview,
        intelligence,
        checkoutReady: false,
        needsMoreEvidence: true,
        priceCents: PRICE_CENTS,
        map: savedMindprint?.map ?? null,
        saved: savedMindprint?.saved ?? false,
        saveMessage: savedMindprint?.saveMessage ?? "Preview generated; no save was confirmed.",
        leadCaptured: Boolean(leadId),
      });
    }
    const stored = await supabaseAdmin.from("mindprint_public_orders").insert({
      id, linkedin_url: url || "user-provided-contact:" + await digest(suppliedText), preview: previewJson, report_html: packPaidReports(report.html, report.html + renderIntelAppendix(intelligence)),
      status: "preview", expires_at: new Date(Date.now() + PREVIEW_EXPIRY_HOURS * 3600_000).toISOString(),
    });
    if (stored.error) {
      console.error("mindprint public order insert", stored.error);
      return failure("Could not save the report preview. Please try again.", 503);
    }
    return ok({ preview: report.preview, intelligence, checkoutReady: deliveryReady(), priceCents: PRICE_CENTS,
      map: savedMindprint?.map ?? null, saved: savedMindprint?.saved ?? false,
      saveMessage: savedMindprint?.saveMessage ?? "Preview generated; no save was confirmed.",
      leadCaptured: Boolean(leadId) });
  } catch (e) {
    console.error("public scan", e);
    if (leadId) {
      try {
        await supabaseAdmin.from("mindprint_public_leads").update({
          updated_at: new Date().toISOString(),
          scan_status: "failed",
          notes: "Automatic scan did not complete; lead retained for manual review.",
        }).eq("id", leadId);
      } catch { /* lead already captured; do not mask the scan failure */ }
    }
    return failure(leadId
      ? "Your information was saved for review, but the automatic scan did not complete. Connect with us and we will review it manually."
      : "The scan could not be completed. Please try again.", 503);
  }
}
async function stripe(path: string, init?: RequestInit): Promise<CheckoutSession> {
  const secret = process.env["STRIPE_SECRET_KEY"];
  if (!secret) throw new Error("Stripe is not configured.");
  const response = await fetch("https://api.stripe.com/v1/" + path, {
    ...init,
    headers: { Authorization: "Bearer " + secret, ...(init?.body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    signal: AbortSignal.timeout(16000),
  });
  const data = await response.json() as CheckoutSession & { error?: { message?: string } };
  if (!response.ok) throw new Error("Payment provider: " + (data.error?.message || response.status));
  return data;
}
export async function startCheckout(request: Request): Promise<Response> {
  if (!deliveryReady()) return failure("Secure checkout and email delivery are being connected. No payment has been taken.", 503);
  let data: unknown;
  try { data = await request.json(); } catch { return failure("Enter a valid email address."); }
  const v = checkoutInput.safeParse(data);
  if (!v.success) return failure("Enter a valid delivery email address and try again.", 422);
  const { id, email, tier } = v.data;
  const q = await supabaseAdmin.from("mindprint_public_orders").select("id,status,expires_at,stripe_session_id,report_html").eq("id",id).maybeSingle();
  if (q.error || !q.data) return failure("This scan has expired. Start a new preview.", 404);
  if (new Date(q.data.expires_at).getTime() < Date.now()) return failure("This preview expired. Please run a new scan.", 410);
  if (q.data.status !== "preview" && q.data.status !== "checkout") return failure("The report has already been purchased. Check your email.", 409);
  if (!unpackPaidReport(q.data.report_html, tier)) return failure("Your preview was created under the previous pricing. Run a fresh scan to purchase the new Full or Intel edition.", 409);
  try {
    if (q.data.stripe_session_id) {
      const existing = await stripe("checkout/sessions/" + encodeURIComponent(q.data.stripe_session_id));
      if (existing.status === "open" && existing.url && existing.metadata?.tier === tier && existing.amount_total === paidTierPrice(tier)) return ok({ checkoutUrl: existing.url });
      if (existing.status === "open") await stripe("checkout/sessions/" + encodeURIComponent(q.data.stripe_session_id) + "/expire", { method:"POST" });
      else if (existing.payment_status === "paid" || existing.status === "complete") return failure("The previous checkout is complete. Check your receipt before starting a new order.",409);
    }
    const base = appOrigin();
    const params = new URLSearchParams();
    params.set("mode","payment");
    params.set("payment_method_types[0]","card");
    params.set("success_url",base + "/?checkout_session={CHECKOUT_SESSION_ID}#try-mindprint");
    params.set("cancel_url",base + "/#try-mindprint");
    params.set("client_reference_id",id);
    params.set("customer_email",email);
    params.set("metadata[order_id]",id);
    params.set("metadata[tier]",tier);
    params.set("line_items[0][price_data][currency]","usd");
    params.set("line_items[0][price_data][unit_amount]",String(paidTierPrice(tier)));
    params.set("line_items[0][price_data][product_data][name]","Mindprint " + paidTierLabel(tier) + " Intelligence Report");
    params.set("line_items[0][quantity]","1");
    const session = await stripe("checkout/sessions", { method: "POST", body: params });
    if (!session.id || !session.url) throw new Error("Stripe did not provide a checkout URL.");
    const upd = await supabaseAdmin.from("mindprint_public_orders").update({
      stripe_session_id: session.id, email, status: "checkout",
    }).eq("id",id).in("status",["preview","checkout"]);
    if (upd.error) throw upd.error;
    return ok({ checkoutUrl: session.url });
  } catch (e) {
    console.error("checkout", e);
    return failure("Checkout could not start. No payment has been taken.", 503);
  }
}
async function verifyStripeSignature(raw: string, header: string) {
  const secret = process.env["STRIPE_WEBHOOK_SECRET"];
  if (!secret || !header) return false;
  const chunks = header.split(",").map(p => p.trim());
  const t = chunks.find(p => p.startsWith("t="))?.slice(2);
  const signatures = chunks.filter(p => p.startsWith("v1=")).map(p => p.slice(3));
  if (!t || !/^\d+$/.test(t) || Math.abs(Date.now()/1000 - Number(t)) > 300 || !signatures.length) return false;
  const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const mac = await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(t + "." + raw));
  const expected = [...new Uint8Array(mac)].map(b => b.toString(16).padStart(2,"0")).join("");
  return signatures.some(sig => sig.length === expected.length && [...expected].reduce((acc,c,i)=>acc | (c.charCodeAt(0)^sig.charCodeAt(i)),0)===0);
}
async function fulfill(session: CheckoutSession) {
  const id = session.client_reference_id || session.metadata?.order_id;
  if (session.metadata?.order_id && session.metadata.order_id !== id) throw new Error("Conflicting Stripe order references.");
  if (!id || !uuid.safeParse(id).success) throw new Error("Missing valid order reference.");
  const tier = tierForPaidStripeSession(session.metadata?.tier, session.amount_total);
  if (!tier || session.payment_status !== "paid" || session.mode !== "payment" || session.currency !== "usd") {
    throw new Error("Payment has not been verified at the required price.");
  }
  const q = await supabaseAdmin.from("mindprint_public_orders").select("id,status,email,report_html,stripe_session_id,paid_at").eq("id",id).maybeSingle();
  const order = q.data;
  if (q.error || !order || !order.email || order.stripe_session_id !== session.id) throw new Error("Order details do not match Stripe session.");
  if (order.status === "delivered") return "delivered";
  const selectedHtml = unpackPaidReport(order.report_html, tier);
  if (!selectedHtml) throw new Error("The purchased tier is not available for this preview. Contact support.");
  const tierName = tier === "legacy" ? "Full" : paidTierLabel(tier);
  if (order.status === "delivering") {
    // A process crash can leave an order claimed. Recover after ten minutes,
    // with a stable delivery token and Resend idempotency to avoid duplicate links.
    if (!order.paid_at || new Date(order.paid_at).getTime() > Date.now() - 10 * 60_000) return "processing";
    const unlock = await supabaseAdmin.from("mindprint_public_orders")
      .update({ status: "delivery_failed" }).eq("id",id).eq("status","delivering")
      .lte("paid_at",new Date(Date.now() - 10 * 60_000).toISOString());
    if (unlock.error) throw unlock.error;
  }
  const payer = session.customer_details?.email?.trim().toLowerCase();
  const destination = payer && emailAddress.safeParse(payer).success ? payer : order.email;
  const claimed = await supabaseAdmin.from("mindprint_public_orders").update({
    status: "delivering", paid_at: new Date().toISOString(), delivery_error: null, email: destination,
  }).eq("id",id).in("status",["checkout","paid","delivery_failed"]).select("id").maybeSingle();
  if (claimed.error) throw claimed.error;
  if (!claimed.data) return "processing";
  const secretToken = await keyedHash("paid-report:" + id + ":" + session.id);
  const hash = await digest(secretToken);
  const link = REPORT_ORIGIN + "/api/public/mindprint?action=report&id=" + encodeURIComponent(id) + "&token=" + encodeURIComponent(secretToken);
  const askLink = paidAskReportUrl(id, secretToken, REPORT_ORIGIN);
  const html = "<p style='font:16px Arial,sans-serif'>Your Mindprint " + tierName + " Intelligence Report is ready. The private link remains available for 90 days. The full report is included in this email. You can read it below, <a href='" + escapeHtml(link) + "'>open the private report and print/save it as a PDF</a>, or <a href='" + escapeHtml(askLink) + "'><strong>Ask This Report</strong></a> about its findings, psychology-informed working-style hypotheses, and conditional business or life scenarios.</p>" + selectedHtml;
  try {
    const r = await fetch("https://api.resend.com/emails",{
      method:"POST",signal:AbortSignal.timeout(15000),
      headers:{
        Authorization:"Bearer " + process.env["RESEND_API_KEY"],
        "Content-Type":"application/json",
        "Idempotency-Key":"mindprint-report-" + id,
      },
      body: JSON.stringify({
        from:process.env["REPORT_FROM_EMAIL"], to:[destination],
        subject:"Your Mindprint " + tierName + " Intelligence Report is ready",
        html,
      }),
    });
    const response = await r.json() as { id?: string; message?: string };
    if (!r.ok || !response.id) throw new Error(response.message || "Email delivery failed.");
    const done = await supabaseAdmin.from("mindprint_public_orders").update({
      status:"delivered",report_html:selectedHtml,access_token_hash:hash,delivered_at:new Date().toISOString(),
      expires_at:new Date(Date.now()+90*86400_000).toISOString(),
      delivery_message_id:response.id,delivery_error:null,
    }).eq("id",id).eq("status","delivering");
    if (done.error) throw done.error;
    if (!(await sendPurchaseToCommand({ orderId: id, email: destination, tier: tierName }))) console.warn("Command was not notified for order", id);
    return "delivered";
  } catch (e) {
    console.error("report email",e);
    await supabaseAdmin.from("mindprint_public_orders").update({
      status:"delivery_failed",delivery_error:errorText(e).slice(0,200),
    }).eq("id",id).eq("status","delivering");
    return "delivery_failed";
  }
}
export async function handleStripeWebhook(request: Request): Promise<Response> {
  const raw = await request.text();
  if (raw.length > 100_000) return failure("Payload too large.",413);
  if (!(await verifyStripeSignature(raw,request.headers.get("stripe-signature") || ""))) return failure("Webhook signature invalid.",400);
  let event: { type?: string; data?: { object?: CheckoutSession } };
  try { event = JSON.parse(raw) as typeof event; } catch { return failure("Malformed webhook.",400); }
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return ok({received:true});
  const session = event.data?.object;
  if (!session || !session.id) return failure("Invalid checkout session.",400);
  // Retrieve directly from Stripe instead of trusting event data alone.
  try {
    const verified = await stripe("checkout/sessions/" + encodeURIComponent(session.id));
    if (verified.payment_status !== "paid") return ok({ received:true,payment:"pending" });
    const result = await fulfill(verified);
    if (result === "delivery_failed") return failure("Paid, but email delivery needs retry.",503);
    return ok({received:true,result});
  } catch(e) { console.error("stripe webhook",e); return failure("Payment confirmation could not be fulfilled.",503); }
}
export async function purchaseStatus(request: Request): Promise<Response> {
  const sessionId = new URL(request.url).searchParams.get("session_id") || "";
  if (!/^cs_(test|live)_[a-zA-Z0-9]{12,}$/.test(sessionId)) return failure("Invalid checkout reference.",422);
  try {
    const session = await stripe("checkout/sessions/" + encodeURIComponent(sessionId));
    if (session.payment_status !== "paid") return ok({status:"pending"});
    // Read-only: delivery happens exclusively from the signature-verified webhook.
    const q = await supabaseAdmin.from("mindprint_public_orders").select("status").eq("stripe_session_id", session.id).maybeSingle();
    if (q.error) throw q.error;
    const status = q.data?.status === "delivered" ? "delivered" : "processing";
    return ok({ status, note: status === "delivered" ? "Your full report has been sent to the checkout email address." : "Payment received. Report delivery is being processed." });
  } catch(e) { console.error("payment status",e); return failure("Unable to verify payment. If you were charged, contact support with your payment receipt.",503); }
}
export async function getPaidReport(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const id = params.get("id") || "", key = params.get("token") || "";
  if (!uuid.safeParse(id).success || !/^[a-f0-9]{64}$/.test(key)) return failure("Invalid report link.",404);
  const hashed = await digest(key);
  const q = await supabaseAdmin.from("mindprint_public_orders")
    .select("report_html").eq("id",id).eq("access_token_hash",hashed).eq("status","delivered")
    .gt("expires_at",new Date().toISOString()).maybeSingle();
  if (q.error || !q.data) return failure("Report not found or link no longer valid.",404);
  const askUrl = paidAskReportUrl(id, key, REPORT_ORIGIN);
  const askHref = escapeHtml(askUrl);
  const actions = "<div class='report-actions' style='max-width:760px;margin:24px auto;display:flex;justify-content:flex-end;gap:12px;flex-wrap:wrap'>" +
    "<a href='" + askHref + "' rel='noreferrer' style='display:inline-block;border:1px solid #c7814f;padding:12px 18px;color:#f1b98e;text-decoration:none;font-weight:bold'>ASK THIS REPORT</a>" +
    "<button onclick='window.print()' style='background:#c7814f;border:0;padding:12px 18px;color:#080808;font-weight:bold;cursor:pointer'>Print / Save PDF</button></div>";
  // This visible-on-paper hyperlink survives Print / Save PDF and opens a
  // scoped chatbot, even when the purchased HTML was generated before this feature.
  const pdfAsk = "<div class='report-pdf-ask' style='max-width:760px;margin:0 auto 20px;padding:14px 20px;border:1px solid #c7814f;color:#fff'>" +
    "<strong style='color:#e2a277'>ASK THIS REPORT</strong><p style='margin:8px 0'>Explore the cited findings and conditional business or life scenarios.</p>" +
    "<a href='" + askHref + "' rel='noreferrer' style='color:#e2a277;text-decoration:underline;overflow-wrap:anywhere'>Open your private report analyst</a></div>";
  const html = "<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><meta name='robots' content='noindex,nofollow'><meta name='referrer' content='no-referrer'><title>Your Mindprint Full Report</title><style>body{background:#080808;color:#fff;margin:0;font-family:Arial,sans-serif}.report-pdf-ask{display:none}@media print{button,.report-actions{display:none!important}.report-pdf-ask{display:block!important}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body>" + actions + pdfAsk + q.data.report_html + "</body></html>";
  return new Response(html,{status:200,headers:{...jsonHeaders,"Content-Type":"text/html; charset=utf-8","X-Robots-Tag":"noindex, nofollow","Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}
export function publicCheckoutConfiguration() { return ok({ checkoutReady: deliveryReady(), priceCents:PRICE_CENTS, prices:PAID_MINDPRINT_PRICES, currency:"USD" }); }
export function signalCaptureConfiguration(){
  // This is a no-cost capability probe, not proof of completed email or scan delivery.
  return ok({version:1,privateMindCode:true,verifiedAccountRequired:true,
    configured:(process.env["SESSION_SECRET"]||"").length>=32,
    commandConfigured:(process.env["COMMAND_INTAKE_SECRET"]||"").length>=32});
}


// Website registrations are isolated from workspace scans and paid checkout.
// The account is verified by Supabase; a LinkedIn URL is a source reference,
// not proof that the registrant controls that LinkedIn account.
const brainRegistrationInput=z.object({
  action:z.enum(["load","preview","publish","revoke","issue-private","revoke-private","update-followup"]),
  url:z.string().trim().max(500),
  fullName:z.string().trim().max(120).optional(),
  company:z.string().trim().max(160).optional(),
  role:z.string().trim().max(160).optional(),
  profileText:z.string().trim().max(10000).optional(),
  consent:z.boolean().optional(),
  publishConsent:z.boolean().optional(),
  signalCapture:z.boolean().optional(),
  followUpConsent:z.boolean().optional(),
});
function registeredReport(state:WebsiteBrainState,privateOnly=false){
  // Never return a public lookup code for an unpublished registration.
  // A private Mind Code is delivered separately, once, and only to its owner.
  const report={...state.report,
    signature:{...state.report.signature,code:state.published&&!privateOnly?state.report.signature.code:"PRIVATE REPORT · VERIFIED ACCOUNT REQUIRED"},
    scope:state.published&&!privateOnly?state.report.scope:"Private preview of your professional source material"};
  return report;
}
function registrationResponse(state:WebsiteBrainState,privateCode:string|null=null,commandReceived?:boolean,consent?:boolean){
  return ok({
    published:state.published,
    code:state.published?state.report.signature.code:null,
    privateCode,
    privateExpiresAt:state.privateAccess&&Date.parse(state.privateAccess.expiresAt)>Date.now()?state.privateAccess.expiresAt:null,
    followUpConsent:consent??state.signalCapture?.followUpConsent??false,
    commandReceived,
    report:registeredReport(state),
  });
}
export async function publicBrainRegistration(request:Request):Promise<Response>{
  let lead:VerifiedSignalLead|undefined;
  let commandReceived:boolean|undefined;
  const mark=async(status:SignalLeadStatus,sourceCount?:number)=>{
    if(!lead)return;
    const saved=await recordVerifiedSignalLead(lead,status,sourceCount);
    commandReceived=saved.commandReceived;
    lead.followUpConsent=saved.followUpConsent;
  };
  try {
    const bearer=/^Bearer (\S+)$/i.exec(request.headers.get("authorization")||"")?.[1];
    if(!bearer)return failure("Sign in to register or manage your own Mind Code.",401);
    const {data:auth,error:authError}=await supabaseAdmin.auth.getUser(bearer);
    if(authError||!auth.user||auth.user.is_anonymous||!auth.user.email||!auth.user.email_confirmed_at)
      return failure("Confirm your email and sign in to manage your Mind Code.",401);
    const owner=auth.user.id,email=auth.user.email.trim().toLowerCase();
    // Resolve private codes only within the verified account. A raw registry key,
    // unverified mailbox, expired or revoked code never grants report access.
    const reader=request.body?.getReader();
    if(!reader)return failure("Invalid registration request.",400);
    const decoder=new TextDecoder();
    let size=0,bodyText="";
    for(;;){
      const part=await reader.read();
      if(part.done)break;
      size+=part.value.byteLength;
      if(size>48_000){await reader.cancel();return failure("Registration request is too large.",413);}
      bodyText+=decoder.decode(part.value,{stream:true});
    }
    let body:unknown;
    try{body=JSON.parse(bodyText+decoder.decode());}catch{return failure("Invalid registration request.",400);}
    const raw=body&&typeof body==="object"&&!Array.isArray(body)?body as Record<string,unknown>:{};
    if(raw.action==="resolve-private"){
      const code=typeof raw.privateCode==="string"?raw.privateCode:"";
      const decoded=code.length<=120?parsePrivateMindCode(code):null;
      if(!decoded)return failure("This private Mind Code is unavailable.",404);
      const loaded=await loadWebsiteBrain(decoded.key);
      if(!loaded||!authorizePrivateMindCode(code,owner,loaded.state.privateAccess))
        return failure("This private Mind Code is unavailable for this account or may have expired.",404);
      return ok({report:registeredReport(loaded.state,true)});
    }
    const parsed=brainRegistrationInput.safeParse(body);
    if(!parsed.success)return failure("Enter a valid LinkedIn profile URL.",422);
    const input=parsed.data,url=normalizeLinkedIn(input.url);
    if(!url)return failure("Use a personal LinkedIn profile URL such as linkedin.com/in/username.",422);
    const key=websiteKey("account",owner,url);
    const previous=await loadWebsiteBrain(key),stored=previous?.state;
    if(input.action==="load")return stored?registrationResponse(stored,null,undefined,stored.signalCapture?await getVerifiedSignalConsent(owner,email,url):undefined):ok({published:false,code:null,privateCode:null,report:null});
    if(input.action==="revoke"){
      if(!stored)return ok({published:false,code:null,privateCode:null,report:null});
      const next={...stored,published:false,approvedAt:undefined};
      await saveWebsiteBrain(next,previous);
      return registrationResponse(next);
    }
    if(input.action==="publish"){
      if(!stored)return failure("Build and review your report first.",409);
      if(input.publishConsent!==true)return failure("Confirm that you approve publication of the displayed professional report.",422);
      const next={...stored,published:true,approvedAt:new Date().toISOString()};
      await saveWebsiteBrain(next,previous);
      return registrationResponse(next);
    }
    if(input.action==="revoke-private"){
      if(!stored)return failure("Build your report first.",409);
      const next={...stored,privateAccess:undefined};
      await saveWebsiteBrain(next,previous);
      return registrationResponse(next,null,undefined,next.signalCapture?await getVerifiedSignalConsent(owner,email,url):undefined);
    }
    if(input.action==="issue-private"){
      if(!stored)return failure("Build your report first.",409);
      const issued=issuePrivateMindCode(key,owner);
      const next={...stored,privateAccess:issued.access};
      await saveWebsiteBrain(next,previous);
      return registrationResponse(next,issued.code,undefined,next.signalCapture?await getVerifiedSignalConsent(owner,email,url):undefined);
    }
    if(input.action==="update-followup"){
      if(typeof input.followUpConsent!=="boolean")return failure("Choose your follow-up preference.",422);
      if(!await updateVerifiedSignalConsent(owner,email,url,input.followUpConsent))
        return failure("No verified Signal Capture request is associated with this profile yet.",404);
      if(!stored)return ok({published:false,code:null,privateCode:null,report:null,followUpConsent:input.followUpConsent});
      const next={...stored,signalCapture:{followUpConsent:input.followUpConsent}};
      await saveWebsiteBrain(next,previous);
      return registrationResponse(next);
    }
    if(input.consent!==true)return failure("Confirm that this is your profile and that you authorize research of your professional information.",422);
    const suppliedText=input.profileText?.trim()||"";
    if(suppliedText&&(suppliedText.length<40||!input.fullName||!safeBrainText(input.fullName)))return failure("Provide your name and at least 40 characters of your own professional writing.",422);
    const signal=!!(input.signalCapture||stored?.signalCapture);
    const followUpConsent=input.followUpConsent===true;
    if(signal){
      lead={owner,email,url,name:input.fullName&&safeBrainText(input.fullName)?input.fullName:undefined,
        company:input.company&&safeBrainText(input.company)?input.company:undefined,followUpConsent};
      await mark("queued");
    }
    // Existing completed reports are reused. A published snapshot stays private
    // or published according to its owner's previous explicit publication choice.
    if(stored&&(stored.published||!suppliedText)){
      if(signal){
        const issued=issuePrivateMindCode(key,owner);
        const next={...stored,signalCapture:{followUpConsent},privateAccess:issued.access};
        await saveWebsiteBrain(next,previous);
        await mark("completed",stored.report.sources.length);
        return registrationResponse(next,issued.code,commandReceived,lead?.followUpConsent);
      }
      return registrationResponse(stored);
    }
    const mode:ScanMode=suppliedText?"provided_text":"public_lookup";
    const reservation=await reserveQuota(request,url,mode);
    if(!reservation.allowed){
      await mark("limited");
      return failure(quotaMessage(mode,reservation.reason,reservation.retryAfterSeconds),429);
    }
    // Enforce atomic limits for all new account registrations, regardless of
    // whether the caller supplies the marketing/source marker.
    if(!await reserveVerifiedSignalQuota(owner,email,mode)){
      await mark("limited");
      return failure("Today's verified Mindprint allowance is full. Try tomorrow or paste authorized professional writing using the separate text allowance.",429);
    }
    const at=new Date().toISOString();
    let sourceResult:AutofillResult;
    if(suppliedText){
      sourceResult={...fallbackFromText(url,suppliedText),name:input.fullName!,role:input.role||"Not established",company:input.company||"Not established",headline:"Self-submitted professional material (identity not independently verified)"};
    }else{
      // quickResearch disables direct LinkedIn retrieval and skips competing
      // namesake/research expansions outside the bounded public-search pipeline.
      const found=await runPublicSourceEnrichment(url,{name:input.fullName,company:input.company,role:input.role},createPublicResearchProviderState({fullText:true,quick:true}),{skipCompetitors:true,quickResearch:true});
      if(!found.ok||!hasMatchingLinkedInSource(url,found)){
        await mark("review");
        return failure("LinkedIn did not provide attributable professional material. Add your name and paste your own LinkedIn About section or professional writing below.",422);
      }
      sourceResult=found;
    }
    const profile={...fromEnrichment(url,sourceResult,at),id:"website-registration-"+key,updatedAt:at};
    const report=websiteReport(buildBrainCodeReport(profile,true,!!suppliedText),key);
    if(!report.sources.length||(!report.evidence.length&&!report.timeline.length&&!report.signature.terms.length)){
      await mark("review");
      return failure("Not enough source-backed professional information was found. Paste a few paragraphs of your own public professional writing and try again.",422);
    }
    const issued=signal?issuePrivateMindCode(key,owner):null;
    const next:WebsiteBrainState={schema:"mindprint.website-brain/v2",key,published:false,report,
      ...(signal?{signalCapture:{followUpConsent},privateAccess:issued?.access}:{}),
    };
    await saveWebsiteBrain(next,previous);
    await mark("completed",report.sources.length);
    return registrationResponse(next,issued?.code??null,commandReceived,lead?.followUpConsent);
  }catch(error){
    if(lead)await mark("failed").catch(()=>undefined);
    console.error("[brain-registration] operation failed",error instanceof Error?error.name:"unknown");
    return failure("The Mind Code registration could not be completed. Try again or add your own professional writing.",503);
  }
}
