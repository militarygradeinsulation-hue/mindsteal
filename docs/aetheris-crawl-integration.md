# Mindprint: multi-source research and Aetheris Crawl

## What changed
- A saved Mindprint's **Auto Research · Web-wide** action no longer requires a LinkedIn URL.
- The New Scan view can start from a full name and company. LinkedIn remains an optional source.
- Search targets professional bios, company leadership pages, interviews, podcasts, articles, publications and projects.
- Search hits are **identity candidates** only. A page must contain attributable content, and source matching must corroborate the name with company or a known exact profile.
- Pages with ambiguous identity stay in manual review; inaccessible pages do not contribute evidence.
- Previous profile sources and evidence remain saved; rescans merge source URLs instead of replacing history.

## Escalation and operating cost
1. Search with **Brave Search** if `BRAVE_SEARCH_API_KEY` is configured, or an existing `GOOGLE_SEARCH_API_KEY` plus `GOOGLE_SEARCH_ENGINE_ID` configuration.
2. Repeat identical searches within the same live server instance using a short cache; each scan executes at most four free-provider web queries.
3. Scrape discovered, likely relevant public URLs using a separately deployed **Aetheris Crawl** Python service. It handles robots.txt, domain limits, cached HTTP fetches and optional browser rendering.
4. Only if needed, use a configured Firecrawl scrape key to retrieve unreadable pages. Firecrawl web search is limited to two targeted fallback queries when general search has insufficient useful hits.
5. Extract citations and evidence from actual page text. The existing one-pass structured dossier analysis runs only if corroborated source documents and AI access are available.

**Important:** The source Python package supplied by the owner is not automatically hosted by Lovable. The node/TS app calls a deployed scraper over HTTPS. Until the endpoint is deployed and credentials configured, the Aetheris Crawl tier is unavailable, with existing Firecrawl extraction used as a fallback.

## Server environment variables
- `BRAVE_SEARCH_API_KEY`: Optional discovery provider. Provider usage is subject to current API allowance/rate rules.
- `GOOGLE_SEARCH_API_KEY`, `GOOGLE_SEARCH_ENGINE_ID`: Optional legacy Google discovery, for existing eligible customers.
- `AETHERIS_CRAWL_URL`: HTTPS origin of a running Python Aetheris Crawl service, for example `https://crawl.example.com`.
- `AETHERIS_CRAWL_API_KEY`: Secret matching the service's `AC_API_KEY`; never send to browsers.
- `FIRECRAWL_API_KEY`, `FIRECRAWL_API_KEY_1`, `FIRECRAWL_API_KEY_2`: Existing extraction fallback.
- `LOVABLE_API_KEY`: Existing structured analysis gateway; missing credits do not justify invented evidence.

## Deployment
Deploy the supplied Python 3.11+ Aetheris Crawl package as a private server/container with persistent `AC_DATA_DIR` storage, a TLS endpoint, `AC_API_KEY`, and robots compliance enabled. The service must prevent requests to internal/private networks (including DNS-rebinding and redirect targets), enforce bounded target sizes and redirects, and avoid authenticated or paywalled targets. Its `POST /v1/scrape` response must include `success` and `markdown`. Configure the environment variables above in Mindprint's backend host. Verify a known public page returns an HTTP or cache method before exposing production scans.

## Validate
- Create or open a saved Mindprint with a full name and company, without LinkedIn.
- Run **Auto Research · Web-wide** and confirm source counts increase only from real retrievable text.
- Check that repeated searches reuse saved source URLs and do not duplicate evidence.
- Inspect the browser and server logs for provider configuration, errors and rate limits.
- If providers cannot reach or attribute a source, the report must remain explicit about missing evidence rather than fabricate conclusions.
