# Mindprint research through Firecrawl and Lovable

## Current provider configuration

Public URL discovery and page extraction use the shared server-side provider in
`src/lib/mindprint/public-research-provider.server.ts`. The provider sends
authenticated requests to Firecrawl's `/v2/search` and `/v2/scrape` endpoints.
It uses the same credential state throughout one scan, including exact-profile
retrieval, identity search, broad discovery and targeted page extraction.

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

The removed Brave, Google Custom Search, Aetheris Crawl and Jina adapters are no
longer active provider paths. Their old server variables are not read by the
research pipeline. No separate crawler service is required by this configuration.

## Research flow and bounds

1. When a LinkedIn URL is supplied, retrieve that exact profile through the
   shared provider before requiring a full name. A literal profile body can
   supply explicit education and employment facts even when AI analysis is
   unavailable. An unresolved identity does not trigger unrelated name searches.
2. When a reliable professional name is available, run the twelve query lanes
   in `professional-source-search.server.ts`: biographies, interviews,
   publications, career, education, employment, writing, speaking, alumni,
   advisory work, news and books. Each lane requests up to ten results, with at
   most four lanes running concurrently and 110 distinct candidate URLs retained.
3. Search alone does not promote a snippet into evidence. Triage retrieves
   relevant candidate pages, checks identity corroboration and keeps bounded
   source text. A scan targets at most 20 additional page retrievals and 35
   accepted source documents. Each retained page body is bounded at 24,000
   characters.
4. Positive broad-discovery results are cached for 15 minutes within a live
   server instance. Empty results and provider failures are not cached. Cached
   results are copied before being returned and are only served while an
   allowed configured credential remains available.
5. Structured analysis uses the existing Lovable AI gateway when configured.
   Explicit facts recovered from the exact submitted profile remain available
   when synthesis fails. Saved professional facts and their supporting source
   URLs are preserved across a partial refresh of the same person.

Exact-profile identity searches and credential fallback attempts are separate
from the twelve broad discovery lanes. Scan statistics count dispatched query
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
