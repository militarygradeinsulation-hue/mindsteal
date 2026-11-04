# Lovable scanning fallback — November 4, 2026

This is the historical PR #101 review. Its runtime-order description predates the owner's subsequent instruction to use only Firecrawl or Lovable. The Aetheris crawler, public reader and Brave/Google discovery paths have since been removed by the PR #102 repair. See [current Firecrawl/Lovable setup](firecrawl-lovable-research.md) for the active configuration.

## Purpose

Use the project's existing Lovable-managed scanning allowance when personally supplied Firecrawl API keys cannot serve a request, while retaining useful public evidence and accurately reporting unavailable LinkedIn data. Code changes are prepared through GitHub as a follow-up to the LinkedIn ingestion review in PR #101.

## Verified project configuration

A diagnostic in the existing Lovable project `079f0929-6b92-4a8a-b9c7-b3278d4a8006` identified two linked Firecrawl connections:

| Connection | Server-side configuration | Transport |
| --- | --- | --- |
| Personally supplied Firecrawl account | `FIRECRAWL_API_KEY` | Direct Firecrawl API |
| Existing Lovable-managed Firecrawl connection | `FIRECRAWL_API_KEY_1` | Direct Firecrawl API |

Both existing connections report `uses_connector_gateway: false`. For this project, the managed connection therefore uses `POST https://api.firecrawl.dev/v2/scrape` and `/v2/search`, with its existing server-side Firecrawl bearer credential. It does not use a guessed Lovable gateway endpoint. The optional existing `FIRECRAWL_API_KEY_2` slot remains supported ahead of the primary key.

`LOVABLE_API_KEY` is also present, but it is the existing AI synthesis credential. Its presence alone does not establish scraping capability. No secret values are included in this review or committed to GitHub.

Lovable's current [Firecrawl connector documentation](https://docs.lovable.dev/integrations/firecrawl) supports managed connections for both the project chat and published apps. Newer gateway-based connections can have a different authentication contract; the [integration security documentation](https://docs.lovable.dev/integrations/security) describes that separate model. This repair follows the connection actually linked to this project.

## Live diagnostic result

Lovable performed one request using only the linked managed Firecrawl connection against `https://www.linkedin.com/in/thejosephtoney`.

| Measure | Observed result |
| --- | --- |
| HTTP status | 403 |
| Provider success | false |
| Returned profile characters | 0 |
| Provider message | “Enrichment is not enabled for person profiles on this team.” |
| Name, experience, education sections returned | None |

This was an enrichment-configuration failure, not an observed exhausted-credit response. No missing profile facts were generated or inferred. Lovable reported one credit for the diagnostic conversation. No allowance increase, purchase, connector change, or production publication was requested.

Lovable's plan-mode diagnostic also wrote a plan document and regenerated route types in its project history. The ingestion repair remains in the GitHub review branch. The plan's proposal to use the managed key first was not adopted: the user's requested behavior is to use it as a fallback.

## Why a managed allowance does not guarantee a full LinkedIn capture

Firecrawl's current [provider-routed URL documentation](https://docs.firecrawl.dev/features/scrape#provider-routed-urls) says LinkedIn person and company URLs are served by third-party enrichment providers. Markdown can therefore contain a provider record rather than a rendered LinkedIn page. The Firecrawl organization must enable enrichment and configure eligible providers. The response identifies provider provenance in `metadata.provider`.

Disabled enrichment can return `THIRD_PARTY_DATA_ENRICHMENT_NOT_ENABLED` (403), and absence of a matching record can return `THIRD_PARTY_DATA_NOT_FOUND` (404). Increasing rendering waits or switching to another key for the same disabled team does not enable enrichment. Configuration must be addressed by an administrator of the Firecrawl team backing the managed connection. This review does not establish access to that administrator setting.

The application can still search for independently attributable public biographies, interviews, authored material, and company pages. An unavailable LinkedIn profile must not disable the same account's ordinary web search or non-LinkedIn extraction. Broad person research still requires a reliable identity, and external biographies must satisfy the existing attribution rules.

## Runtime behavior of the repair

- Public page retrieval retains the existing order: Aetheris Crawl, public reader, personally supplied Firecrawl keys, then the linked Lovable-managed key.
- Search uses eligible personal keys first and the managed key when those keys are missing, exhausted, rate-limited, or unavailable.
- A quota/authentication failure is remembered within the current research operation so each new candidate does not repeatedly call an exhausted key. LinkedIn enrichment being disabled is classified separately and does not disable ordinary web search.
- The new scan, saved-person research, public homepage/embed, manual candidate retrieval, and approved example-page retrieval use the same shared transport where applicable.
- HTTP response success and target-page success are checked separately. Explicit authentication/error documents are rejected. Complete bounded source bodies remain available up to 24,000 characters.
- Diagnostics expose provider route, success/failure counts, and a fixed failure category. They exclude credentials, upstream error bodies, search queries, and profile URLs.
- Provider-routed records retain a short provider identifier in their source title. Synthesis is instructed to distinguish professional records from personally authored posts or quotations.
- A managed failure preserves independently retrieved sources. Existing exact-profile and source-attribution rules remain in place.

## Billing and scope

The managed connection uses the allowance and billing attached to that Lovable connection. It is not unlimited, and its availability does not replace AI synthesis allowance. If both personal and managed providers are unavailable, the application retains available evidence and supports user-provided text.

No new account, subscription, auto-top-up, or spending limit is introduced. This change does not modify the separate Business X-Ray application's scraper.

## Verification and activation

Regression tests use synthetic provider responses, including personal-key exhaustion, managed-only configuration, managed failure, and LinkedIn enrichment failure followed by ordinary public search. GitHub Actions runs the full regression suite, production build, and TypeScript checks for the PR head.

The final combined local run passed **475 tests across 73 files**. This follow-up adds 30 cases to the previously verified 445-test ingestion repair. The focused suites verify managed-only example retrieval, the manual candidate's authorization gate and full 24,000-character capture, provider metadata/provenance, and accurate private/public availability notices. `git diff --check` passes. The pull request's Checks tab records the production build and type-check result for its final commit.

The live diagnostic proves that the managed connection exists and that its LinkedIn request was blocked by enrichment configuration. PR #101 was subsequently merged and published, with its diagnostic visible in the live application. That publication does not establish that a complete LinkedIn record is obtainable. PR #102 additionally recovers explicit background fields from already saved exact-profile text; source sections never captured still require a successful provider response or supplied content.
