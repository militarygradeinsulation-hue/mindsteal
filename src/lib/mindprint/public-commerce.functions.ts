import { createServerFn } from "@tanstack/react-start";

/**
 * Owner-only storefront readiness. Returns only booleans and aggregate counts,
 * NEVER API keys, emails, names, LinkedIn URLs, or report contents.
 */
export const publicStorefrontReadiness = createServerFn({ method: "GET" })
  .handler(async () => {
    const { getGateUser } = await import("../gate.server");
    if (await getGateUser() !== "owner") return { authorized: false as const };

    const configured = {
      supabase: Boolean(process.env["SUPABASE_URL"] && process.env["SUPABASE_SERVICE_ROLE_KEY"]),
      sessions: Boolean(process.env["SESSION_SECRET"]),
      firecrawl: Boolean(process.env["firecrawl3"] || process.env["FIRECRAWL_API_KEY_2"] ||
        process.env["FIRECRAWL_API_KEY"] || process.env["FIRECRAWL_API_KEY_1"]),
      scrapedo: Boolean(process.env["SCRAPEDO_API_KEY"]),
      publicReader: true, // no API key; live reachability requires a separate test
      perplexity: Boolean(process.env["PERPLEXITY_API_KEY"] && process.env["LOVABLE_API_KEY"]),
      socialFetch: Boolean(process.env["SOCIALFETCH_API_KEY"]),
      ai: Boolean(process.env["LOVABLE_API_KEY"]),
      stripe: Boolean(process.env["STRIPE_SECRET_KEY"]),
      stripeWebhook: Boolean(process.env["STRIPE_WEBHOOK_SECRET"]),
      resend: Boolean(process.env["RESEND_API_KEY"]),
      verifiedSenderConfigured: Boolean(process.env["REPORT_FROM_EMAIL"]),
    };
    const scanReady = configured.supabase && configured.sessions && (configured.firecrawl || configured.perplexity);
    const checkoutReady =
      configured.supabase && configured.sessions && configured.stripe &&
      configured.stripeWebhook && configured.resend && configured.verifiedSenderConfigured;

    const counts: Record<string, number> = {
      preview: 0, checkout: 0, paid: 0, delivering: 0, delivered: 0, delivery_failed: 0,
    };
    let databaseReachable = false;
    if (configured.supabase) {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const statuses = Object.keys(counts);
        const queries = await Promise.all(statuses.map((status) =>
          supabaseAdmin.from("mindprint_public_orders")
            .select("id", { count: "exact", head: true })
            .eq("status", status)
        ));
        for (let i = 0; i < queries.length; i++) {
          if (queries[i].error) throw queries[i].error;
          counts[statuses[i]] = queries[i].count ?? 0;
        }
        databaseReachable = true;
      } catch (error) {
        // Never leak database errors to the UI. Readiness is incomplete.
        console.error("Storefront readiness query failed", error instanceof Error ? error.name : "unknown");
      }
    }
    return {
      authorized: true as const,
      configured,
      scanReady: scanReady && databaseReachable,
      checkoutReady: checkoutReady && databaseReachable,
      databaseReachable,
      counts,
      note: "Configured means required server secrets are present. Actual Stripe payments and email deliverability must still pass an end-to-end test.",
    };
  });
