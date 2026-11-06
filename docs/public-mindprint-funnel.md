# Public Mindprint self-scan and $49 Full / $99 Intel full-report checkout

## Funnel
1. Visitor submits a personal LinkedIn URL and confirms it is their profile or they have permission.
2. Server validates exact LinkedIn profile domain and rate limits to 3 scans per client hash and per profile per 24 hours.
3. Existing Firecrawl + Lovable enrichment retrieves attributable public professional text. Optionally paste profile text, marked user-provided, when public retrieval is incomplete.
4. The preview returns up to two actual source quotations, evidence counts, confidence label, and clear limitations. The full document is never included in the free response.
5. Only scans with at least three evidence signals can start payment. Full report stored in service-role-only database table.
6. One-time USD $49 Full or $99 Intel Stripe Checkout. A signed Stripe webhook confirms successful payment and exact price before report fulfillment.
7. Resend emails the full HTML report, plus a private link for reading and printing/saving to PDF. The link expires after 90 days.
8. Unpaid previews expire after 48 hours. Expired previews, expired delivered reports, and old rate-limit records are opportunistically deleted when new scans occur. Failed paid orders are never deleted automatically.

## Required server-only environment settings

Configure in the Mindprint Lovable project secrets, not in source code or messages:

* SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY: existing Lovable Cloud database.
* SESSION_SECRET: existing cookie secret; used to salt quotas and stable private report tokens.
* FIRECRAWL_API_KEY (or FIRECRAWL_API_KEY_1 or FIRECRAWL_API_KEY_2): existing public-source search service.
* LOVABLE_API_KEY: existing AI analysis gateway.
* STRIPE_SECRET_KEY: Stripe secret API key, same test/live mode as webhook.
* STRIPE_WEBHOOK_SECRET: signing secret for the Mindprint webhook (whsec_...).
* RESEND_API_KEY: Resend transactional email API key.
* REPORT_FROM_EMAIL: verified sender in Resend, e.g. Mindprint Reports <reports@your-verified-domain.example>
* PUBLIC_APP_URL: optional canonical HTTPS public site origin; defaults to https://mindsteal.lovable.app

Do not put any of these values in VITE-prefixed variables. Paid checkout is disabled until SESSION_SECRET, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, RESEND_API_KEY and REPORT_FROM_EMAIL are present.

## Stripe setup

Create a Stripe webhook endpoint for:
https://mindsteal.lovable.app/api/public/mindprint?action=webhook

Subscribe to checkout.session.completed and checkout.session.async_payment_succeeded.
Copy the endpoint signing secret to STRIPE_WEBHOOK_SECRET. The webhook requires an HMAC signature on the raw request and a timestamp no older than five minutes. The server retrieves each session directly from Stripe, checks payment_status, amount_total (4900 or 9900 cents, tier-matched), currency (USD), mode (payment), and matching order ID, then fulfills idempotently.

Use Stripe test mode first, confirm receipt, email and protected link, then switch both secret and webhook to live mode. Never enable live charges before the email integration passes a real test.

## Resend setup

Verify the sending domain and set REPORT_FROM_EMAIL under that verified domain. Verify receipt, spam placement, report contents and private link. The full report is included in the email HTML; a separate PDF attachment is not yet generated. Buyers may print/save the protected report as PDF in their browser. Repeated Stripe events reuse a stable delivery link and email idempotency key.

## Security and operations

* The public funnel does not write into the private site-code Mindprint vault.
* Private report and scan-usage tables use RLS. Neither anonymous nor authenticated clients can query them. Server-side service-role operations only.
* Public scan quotas persist only salted hashes of client IP and profile URL, not raw IPs.
* Purchaser emails are verified against Stripe's checkout details where available.
* Report links are unguessable keyed tokens and only their SHA256 hashes are stored. Responses use no-store, no-referrer and noindex.
* If email delivery fails, payment is retained for retry. Monitor delivery_failed records and resolve promptly.
* LinkedIn URL alone does not prove content retrieval or verified identity. All conclusions are professional communication hypotheses, not diagnoses or promises about personal behavior.
* Do not rely on this report alone for hiring, promotion, termination or other consequential decisions.
* Before marketing paid reports, publish the business's verified contact details, privacy notice and refund policy. Add a CAPTCHA and budget alerts if volume increases.

## QA checklist

Run repository CI (Bun tests, TypeScript and Vite build), then verify:
* Valid and malicious URL cases; failed source retrieval; pasted content; zero/weak evidence; successful sourced preview.
* Anonymous workspace autofill calls are rejected.
* Checkout cannot start without Stripe and Resend server credentials.
* $49 Full / $99 Intel one-time payment, signed webhook verification, delayed payment handling and replay-safe email.
* Private report URL cannot be accessed without token, and token expires after 90 days.
* Full report email and browser Print/Save PDF work on desktop and mobile.

Database migration: drizzle/migrations/0002_public_mindprint_funnel.sql. The connected Lovable database has already been provisioned with these tables.
