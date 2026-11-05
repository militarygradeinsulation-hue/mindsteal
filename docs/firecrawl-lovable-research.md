# Mindprint research through Firecrawl and Lovable

## Current provider configuration

Public URL discovery and page extraction use the shared server-side provider in
`src/lib/mindprint/public-research-provider.server.ts`. The provider sends
authenticated requests to Firecrawl's `/v2/search` and `/v2/scrape` endpoints.
It uses the same credential state throughout one scan, including exact-URL
identity discovery, LinkedIn-handle/post discovery, broad name/company research
and targeted page extraction. LinkedIn page retrieval is supplemental; the scan
does not depend on LinkedIn allowing direct scraping.

Configure the applicable server-side secrets in the project's backend host:

| Secret | Current project use |
| --- | --- |
| `FIRECRAWL_API_KEY_2` | First personal Firecrawl credential, if configured. |
| `FIRECRAWL_API_KEY` | Next personal Firecrawl credential, if configured. |
| `FIRECRAWL_API_KEY_1` | This project's Lovable-managed Firecrawl connection. |
| `LOVABLE_API_KEY` | Lovable structured AI analysis after attributable documents are available. |

The project's existing Lovable Firecrawl connection uses direct mode: its
managed credential reaches Firecrawl through the same endpoint as the personal
credentials. `LOVABLE_API_KEY` is for the AI gateway; it is not substituted for
a Firecrawl key. Keep these secrets on the server and out of source control and
browser state.

Duplicate credential values are used once. A personal credential that fails can
fall through to the next configured credential, including the Lovable-managed
connection. Authentication failures, exhausted quota and rate limits mark that
credential unavailable for the rest of the scan. When every credential is
unavailable, discovery stops scheduling additional queries. Successful fallback
depends on the remaining connection's own allowance and permissions.

Brave, Google Custom Search, Aetheris Crawl and Jina are not active provider
paths. Their old server variables are not read by the research pipeline. The
runtime research stack is Lovable-managed Firecrawl for discovery/retrieval plus
the Lovable AI gateway for synthesis. No separate search API is required.

## Research flow and bounds

1. When a LinkedIn URL is supplied, canonicalize the profile handle and run six
   Lovable/Firecrawl footprint searches: the exact profile URL, the /in/
   handle, the /posts/ handle, exact-profile backlinks, a handle+LinkedIn
   query, and a handle-focused professional-web query. Direct LinkedIn scraping
   runs only as supplemental evidence and may fail without stopping discovery.
2. Use the exact profile search result or an exact-profile-linked public page to
   resolve the displayed identity. Once a reliable professional name exists,
   run the twelve broad query lanes in professional-source-search.server.ts:
   biographies, interviews, publications, career, education, employment,
   writing, speaking, alumni, advisory work, news and books.
3. Firecrawl search requests ask for Markdown directly. Readable result text can
   enter triage immediately; otherwise triage attempts bounded page retrieval.
   Strongly attributed search excerpts may remain as factual background when a
   page is blocked, but they are not behavioral/personality evidence.
4. A scan targets at most 20 additional page retrievals and retains up to 35
   attributed source documents. Each retained page body is bounded at 24,000
   characters. Exact-account LinkedIn post URLs are recognized from the
   submitted profile slug even when the post page itself is blocked.
5. Positive broad-discovery results are cached for 15 minutes and LinkedIn
   footprint results for 10 minutes within a live server instance. Empty results
   and provider failures are not cached.
6. Structured analysis uses the Lovable AI gateway after attributable documents
   are available. Explicit professional facts and source URLs survive a partial
   refresh even when synthesis is unavailable.

Footprint queries, broad-discovery lanes and credential fallback attempts all
share the same Firecrawl provider state. Scan statistics count dispatched query
lanes; provider diagnostics count actual Firecrawl transport attempts.
## Missing profile content and diagnostics

Firecrawl can return a provider record for a LinkedIn URL. Its provider label
is retained so a third-party record is not presented as the person's authored
writing. A configured key does not establish that the connected team has person
profile enrichment enabled or that a record exists for the requested profile.

The provider summary reports safe status categories, including disabled person
profile enrichment, missing profile records, exhausted quota, authentication,
rate limiting, unreadable content and timeout. It contains no credentials or raw
upstream error bodies. A failure from one configured connection can fall through
to another allowed connection. A login wall or error page is not imported as a
professional biography.

## Verification

Run the focused discovery and provider suites:

```sh
bunx vitest run src/lib/mindprint/professional-source-search.test.ts src/lib/mindprint/public-search-candidates.test.ts src/lib/mindprint/public-research-provider.test.ts src/lib/mindprint/auto-source-triage.test.ts
```

Then verify a known public profile and a name/company search in the deployed
application. Inspect retrieved source text and its citations, not only result
counts. Check that repeated scans preserve the same person's existing supported
facts and that provider failures leave an explicit diagnostic when no permitted
connection can retrieve the source.
