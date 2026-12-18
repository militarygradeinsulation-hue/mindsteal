# Mindprint launch operations | public scan, $49 Full / $99 Intel checkout, report email, search visibility

**Live public domain:** https://forensicai.technology (canonical; the Lovable hostname is a deployment alias).

The checkout and integration notes below describe the earlier storefront plan, not a verified current offer. Current commercial scope is shown on the public landing and purchase information pages.

## Existing building blocks

- Public self-scan: `POST /api/public/mindprint?action=scan`
- Source discovery: Firecrawl public search plus the Lovable AI gateway; only text attributed to the exact profile or user-provided text is used
- Full report: generated from the same evidence record; stored server side in a private Supabase table, unavailable in free preview
- Checkout: Stripe Checkout at a server-defined USD $49 Full or $99 Intel, no subscription
- Fulfillment: Stripe-signature-verified webhook plus verified session retrieval; Resend sends the entire HTML report and a private 90-day print-to-PDF link
- Delivery recovery: a verified Stripe success-page status check can retry a delivery; signed webhook failures return a retriable response
- Owner diagnostics: open the gated workspace's Integrations page. The production panel reads actual server configuration, not demo connector switches

## Which Lovable integrations are useful?

| Integration | Purpose | What is required |
| --- | --- | --- |
| Lovable Cloud / Supabase | Private reports, order state, scan limits | Already connected to the Mindprint project |
| Firecrawl | Public professional source discovery | Server API key and credits; the catalog being available does not prove a key is configured |
| Lovable AI gateway | Supported analysis and synthesis | Server `LOVABLE_API_KEY`; confirm quotas |
| Stripe | One-time $49 Full / $99 Intel hosted payment | Your Stripe account, server key, signed webhook (test then live) |
| Resend | Automatic paid-report email | API sending key, verified sender domain, tested deliverability |
| Google Search Console | Discoverability, sitemap coverage and index diagnostics | Verify ownership of the actual Mindprint host/domain, then submit the sitemap |
| Bing Webmaster Tools | Bing indexing and AI-search discovery | Verify host, submit sitemap |
| Lovable built-in analytics | Visitors, channel and landing page measurement | Existing platform feature; no separate analytics subscription required |
| Google Analytics or PostHog | Advanced conversion events | Optional after provider authorization; not a prerequisite to begin selling |
| LinkedIn OAuth | User-authorized name/email/profile basics | Optional; not a general-purpose API for other people's full LinkedIn posts or history |
| Aetheris.Technology custom MCP | Potential cross-product reporting | Audit actions, security and permissions before sending report or buyer data |

Do not interpret Lovable's catalog status "available" as a live authenticated account. Custom connectors registered to the workspace do not automatically share data with Mindprint.

## Required payment setup — one-time owner actions

1. Open the Mindprint Lovable project: https://lovable.dev/projects/079f0929-6b92-4a8a-b9c7-b3278d4a8006.
2. In project secrets (server side only), configure the matching Stripe test-mode secret API key, `STRIPE_SECRET_KEY`.
3. In the Stripe dashboard, create a webhook destination for
   `https://mindsteal.lovable.app/api/public/mindprint?action=webhook`.
   Subscribe to `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
4. Put that exact webhook endpoint's signing secret into `STRIPE_WEBHOOK_SECRET`. Never enter payment keys in chat, GitHub or a `VITE_*` browser variable.
5. Connect or configure Resend with a sending-only API key in `RESEND_API_KEY`.
6. Verify your sending domain with Resend (DNS), then put its verified sender in `REPORT_FROM_EMAIL`.
7. Keep `SESSION_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and the relevant Firecrawl/AI keys server-side. `PUBLIC_APP_URL` should match the real public hostname when changed from the Lovable default.
8. Visit the **owner-only Integrations → Public Mindprint storefront** panel. It shows which required settings are present and how many orders are unfinished or failed.
9. Run a genuine Stripe test-mode purchase from scan to inbox, open the private report, test printing and then replay the webhook. Confirm it does not send duplicate emails.
10. Only after a successful end-to-end test, replace Stripe test keys and webhook secret with live-mode equivalents. Verify a live purchase and its receipt.

**Configured is not verified.** The payment provider and sender must pass an actual end-to-end transaction before real orders are accepted at scale. If Stripe and email keys are absent, the app intentionally disables checkout.

## SEO, answer-engine and generative-engine visibility

The sitemap lists nine public canonical URLs: the landing, how-it-works, methodology, privacy, purchase information, and four Golden Report previews. Sitemap inclusion is not a claim that a search engine has indexed a page.

- All public route metadata, JSON-LD identifiers, sitemap entries and the crawler directory use https://forensicai.technology.
- The website exposes page-specific titles, descriptions, canonical links, Open Graph and Twitter cards. Golden Report previews have specific company/sector metadata and cover images. Invalid preview slugs return not found.
- The homepage links to all five public guide/landing routes and the four HTML report previews. Original PDF links remain available.
- SoftwareApplication, Organization, WebSite, Service and WebPage schema explain the product and publisher; the FAQ answers exactly match the visible FAQ. No invented prices, reviews, ratings or guaranteed outcomes are supplied in schema.
- robots.txt advertises the branded sitemap and excludes account, app, private report, personal example and API paths. Account and protected report routes also use noindex. Crawling directives are not authorization controls; existing authentication and data boundaries must remain intact.
- llms.txt is an optional directory for tools that support the convention. It contains only public product documentation and report examples; it is not a ranking requirement or proof that an AI engine will cite the site.

### Verification and monitoring after publication

1. Confirm that the branded homepage and all sitemap URLs serve the current public build; inspect the canonical, robots and JSON-LD tags, response status and crawlable links. Confirm unknown preview slugs return 404.
2. Verify ownership of forensicai.technology in Google Search Console and Bing Webmaster Tools and submit https://forensicai.technology/sitemap.xml. Check indexing, canonical selection, search impressions and crawl issues over time.
3. Track mobile and desktop Core Web Vitals, organic landing-page engagement and qualified demo conversions. Do not claim measured improvement without field or lab data.
4. Verify the existing host redirect/alias configuration independently; do not alter payment webhooks, login callbacks, or private report links as part of canonical metadata changes.
5. Keep published evidence, FAQs and public examples accurate. Search and AI-answer placement cannot be guaranteed.

## Automation is bounded by trustworthy evidence

LinkedIn restricts automated access to some public profiles. A visitor who supplies only a URL may not have enough attributable text for a full report. Show a useful limited preview and optional professional writing field, never synthesize unsupported psychological claims or demand $49 Full / $99 Intel for a one-sentence result.

The objective is **scan → inspect source-backed highlights → checkout when supported → email**, with no manual involvement once a valid purchase and email sender are configured.
