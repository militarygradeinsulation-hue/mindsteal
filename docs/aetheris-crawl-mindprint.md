# Aetheris Crawl in Mindprint

Mindprint can now reuse the self-hosted crawler already integrated into the Aetheris Website Golden Report scanning code. Both projects use **the same configuration names**, but their deployment environments are separate.

## Optional hosted crawler configuration

The built-in reader runs in production **without new settings**. If a separate Aetheris Chromium crawler is deployed later, set these **server-only** settings on the Mindprint server (not `VITE_*` browser variables):

- `AC_CRAWL_BASE_URL=https://YOUR-CRAWL-SERVER` (origin only; no `/v1/scrape` suffix)
- `AC_API_KEY=YOUR_PRIVATE_API_KEY` (optional if Aetheris Crawl has no auth; strongly recommended for internet-accessible deployments)

`http://localhost:8080` is supported for local development only. Inside a deployed Mindprint server, localhost points to the Mindprint deployment itself, **not** the Aetheris Website server on the user's computer. The production crawler must be reachable from Mindprint over public HTTPS or through a privately managed server network with an appropriately secured deployment. Never place `AC_API_KEY` in React code, a URL, or the public Git repository.

## How Mindprint now uses the service

Mindprint keeps its search engine unchanged: Perplexity, with bounded Firecrawl search fallback, identifies potential public source URLs. For a selected public article, interview, biography or podcast page, its retrieval order is:

1. Public reader (no Firecrawl credits).
2. **Built-in Aetheris HTML reader**: no separate service, secret, API credits, or Lovable building credits. Uses a limited direct public HTTPS request with Cloudflare outbound-network restrictions and application-side public-host checks; it does not render JavaScript.
3. **Aetheris Crawl (hosted)** `POST /v1/scrape` with `{ "url": "...", "force": false, "include_html": false }`.
4. Paid Firecrawl keys, as already configured.
5. Scrape.do, as already configured.

No service is contacted automatically on dashboard load; the built-in reader runs only when a scan selects a previously discovered public page. Retries and quotas continue to be bounded by the existing research-selection process. Aetheris Crawl failures do **not** stop Firecrawl/Scrape.do from operating.

The response accepts the same text fields handled by the Aetheris Website code: `data.markdown`, `data.content`, or `data.text`, optionally with `metadata.title`. It rejects errors, target HTTP failures, short/blocked/login-only content, and oversized responses. The raw response and the API token are never included in report diagnostics. Its source text then passes through Mindprint's **existing identity attribution and quoted-evidence extraction**, so a successful crawl is not proof that a page belongs to the scanned person.

### Site crawl endpoint

`crawlAetherisWebsite` also supports the user-supplied `POST /v1/crawl` API for explicitly requested company sites with `limit: 8`, `max_depth: 1` and `use_sitemap: true`. It returns up to 8 distinct, public, same-site URLs for further source verification. This function is intentionally **not** triggered by ordinary person scans; bulk site crawling for each prospective person's employer would waste requests and risk attaching unrelated material.

The separate Aetheris Website `forensic-scan-all` Golden Report service already calls Aetheris Crawl for single-page scrape and company-site mapping when its own settings are configured. Mindprint's Golden Report start/status integration remains unchanged. The crawler provides source acquisition, not an automatically generated Golden Report or personality conclusion.

## Verify

As the Mindprint owner, open **Integrations → Live page-retrieval tests → Test scanner APIs**. The results now include the **Aetheris built-in reader**, optional **Aetheris Crawl (hosted)**, free reader, Firecrawl, and Scrape.do. Each manual health check reads one public IANA documentation page and reports only status and readable character count. A configured token or server address does not prove the service is healthy; the manual test does.

Then rescan a saved Mindprint with a publicly readable interview and verify:

- Research diagnostics show `aetheris_crawl` on a source whose free-reader request fails.
- The evidence ledger cites the actual publisher URL and its retrieved text.
- Reports do not convert search previews or unrelated content into behavioral claims.

If `AC_CRAWL_BASE_URL` is missing, the optional hosted Chromium crawler stays off, but Mindprint still uses the built-in Aetheris HTML reader in production before paid provider fallbacks. It requires outbound HTTPS access from Mindprint's hosting. No Lovable AI-building credits are required for these GitHub changes.
