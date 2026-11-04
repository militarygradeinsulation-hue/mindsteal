# Mindprint: historical restoration review, versions 78–92

Reviewed on 2026-11-04 against current main `dc70405a98c2317528d709b5714bf445908ae61e`.

## Finding

The owner reports that an earlier version populated Education, Career and Businesses. That report is the reason for this investigation. Code history alone does not prove that a particular revision successfully retrieved those fields in production.

The requested range contains the same structured dossier generator that is already present in current main. Comparing Lovable's actual historical file at #78 with its file at current main produced three exact string-equality results:

| Compared block in `src/lib/mindprint/autofill.functions.ts` | #78 versus current main |
| --- | --- |
| `SCHEMA` and `Raw` types | Byte-for-byte identical |
| AI HTTP request and SSE response parser | Byte-for-byte identical |
| Entire `const dossier: Dossier = { ... }` construction | Byte-for-byte identical |

Both versions call `https://ai.gateway.lovable.dev/v1/responses` with model `openai/gpt-6-astra`, streaming enabled, the strict `dossier` JSON schema, and the same delta-event parser. Both populate `education`, `career` and `businesses` from the corresponding AI arrays and map the same source indices to URLs. There is no removed historical field alias, alternate model or separate factual extractor in this range to recover. Copying these historical blocks into main would reproduce code already there.

The instruction prompt differs through the addition of provider-record provenance guidance, and the source text supplied to the model is larger today. Those differences are separate from the identical request/parser and dossier mappings.

## Mapping the requested numbers to real history

Lovable `list_edits` returns UUID edit IDs and Git commit SHAs, not an independent numeric version field. The project's history contains GitHub merge titles with these numbers. This review therefore examines those matching commits, without asserting that an undocumented Lovable ordinal is the same thing as a pull-request number.

| Reference | Exact commit | What the version changed |
| --- | --- | --- |
| [#78](https://github.com/militarygradeinsulation-hue/mindsteal/pull/78), Nov 3 21:55 UTC | `df8c09849eef86a6a132e66e96869cf4962ff581` | Shared Quick/Full/Intel views and report conversation; existing free-first enrichment and dossier generator remain. Lovable edit `edt-278a3fbe-c494-4c77-ae28-444ac8627e77`. |
| [#80](https://github.com/militarygradeinsulation-hue/mindsteal/pull/80), Nov 3 22:52 UTC | `12417ae083e63fc40c53d22f3b351ea1a79a8adf` | Adds exact indexed LinkedIn identity lookup, URL normalization and automatic research from a pasted profile. Lovable edit `edt-8e3957b8-f890-4c30-95e0-fae095adc504`. |
| [#88](https://github.com/militarygradeinsulation-hue/mindsteal/pull/88), Nov 4 14:16 UTC | `0d32cf8897b6667d46908e7a54a482edcb84e934` | Homepage calls to action; retains the #80 enrichment flow. |
| [#89](https://github.com/militarygradeinsulation-hue/mindsteal/pull/89), Nov 4 14:36 UTC | `b30fa9f001d8fcf7f44899e8e0e8f319152f1d8c` | Adds four editorial public-figure examples with hard-coded sourced education and experience arrays. These are explicitly labeled editorial examples, not evidence that ordinary URL scraping succeeded. |
| [#90](https://github.com/militarygradeinsulation-hue/mindsteal/pull/90), Nov 4 14:48 UTC | `1b398c43ccfd1c80a81f3820ad10907506969048` | Replaces example-page editorial presentation with actual enrichment plus allowlisted public biography seeds. Seed-page bodies are added as sources; structured dossier still comes only from `discovery?.dossier`. |
| [#91](https://github.com/militarygradeinsulation-hue/mindsteal/pull/91), Nov 4 15:50 UTC | `41778e1af283b3e12e6fd1d6fe099aef5915b877` | Featured report/portrait presentation. The #80-to-#91 autofill diff changes photo handling only. |
| [#92](https://github.com/militarygradeinsulation-hue/mindsteal/pull/92) | Branch head `22cb3400c6a668af7e7e3ee14b4cc05850e81f34` | Closed without merging; owner banner superseded by #93. It is not a previously merged scraper version. |

#79 and #81 concern report conversation/clipboard behavior; #83 concerns view notifications; #85 adds CI; #86–#88 concern presentation. #82 was superseded without merging, and #84 is an unmerged crawler-service proposal whose deployment was explicitly incomplete.

Within the requested interval, GitHub's history for `autofill.functions.ts` contains only these modifications:

- `26d93a89fc75fae4d113c38bb67a6e6e68feceb7`: bootstrap an identity from the exact public LinkedIn listing.
- `1d236bb72ba23c6832d48ab1e287a48a0cbef4fc`: normalize bare LinkedIn URLs.
- `c65a5cf1300d26d4dc4709f35b16a795783f6a99`: resolve a profile photo for all result paths.

## Historical provider and discovery behavior versus current main

| Stage | #78–#92 historical behavior | Current `dc70405` behavior |
| --- | --- | --- |
| Firecrawl key order | `FIRECRAWL_API_KEY_2`, then `FIRECRAWL_API_KEY`, then `FIRECRAWL_API_KEY_1` | Same order. Credentials are deduplicated; `_1` is labeled as this project's Lovable-managed direct connection. |
| Transport | Direct Firecrawl `/v2/search` and `/v2/scrape` with server-side bearer credentials | Same direct endpoints and bearer authentication; shared adapter adds provider diagnostics and validation. |
| Page retrieval order | Aetheris first, then Firecrawl keys | Aetheris, independent public reader, then the same Firecrawl key chain. |
| Direct submitted profile | Not independently fetched before discovery; must appear in search candidates. #78 requires a name-like slug or supplied name; #80 additionally tries Brave/Google exact-profile lookup. | Fetches the exact submitted profile before the name gate; retains valid exact-page evidence even if its displayed name is unresolved. |
| Free discovery | Four professional search lanes, up to 35 URLs. Returned descriptions are discovery snippets, not page bodies. | Twelve lanes, up to 110 URLs; provider fallback and shorter nonempty-result cache. |
| Paid discovery trigger | Five free hits suppress Firecrawl searches, regardless of readable content. Otherwise two five-result searches use `scrape=false`. | Two six-result searches request Markdown when free discovery lacks readable Markdown; managed allowance is available through the shared provider chain. |
| Page extraction budget | 12 candidates, concurrency 4, retain up to 22 attributed documents | 20 candidates, concurrency 4, retain up to 35 attributed documents. |
| Retrieved page length | Aetheris and Firecrawl outputs capped at 14,000 characters | 24,000 characters. |
| Attribution text / retained fallback | Classification cap 16,000; fallback source excerpt cap 2,200 | Both 24,000. |
| AI input per source | First 5,100 characters | Exact LinkedIn source up to 24,000; other long sources use the first 5,400 plus last 5,000. |
| Structured dossier | Same AI schema, parser and factual field mappings | Historical behavior retained. |

The old request body asked Firecrawl for Markdown with `onlyMainContent: true` and an upstream 9-second scrape timeout, bounded locally at 11 seconds. These scrape settings remain in current main. Historical search passed an upstream 30-second timeout but had no local abort controller. Current search is also bounded locally.

Historical key rotation was narrower: searches switched keys only on HTTP 402, and page retrieval returned immediately on other non-success responses. Current routing can distinguish depleted allowance, authentication, disabled LinkedIn enrichment, blocked pages and missing records, then isolate failures without discarding already retrieved evidence.

These historical limits and gates can explain incomplete retrieval. They are not a richer extraction implementation than the current one. The presence and provider configuration of the old environment variables at the time of a successful scan cannot be reconstructed from source alone.

## Changes after the requested range

The first merged revision after #92 is [#93](https://github.com/militarygradeinsulation-hue/mindsteal/pull/93), `14d6dc6450bf7b64721c71f11581c3fe1138c4af`, which adds the owner banner and does not replace the scraper.

| Later change | Exact commit | Relevant effect |
| --- | --- | --- |
| #94 | `9e697d0b7c200840f54c916eb293ea072e7ce5a5` | Additional identity/education/career discovery, exact-profile prioritization and diagnostics. |
| #95 | `9afb956a3f57a7e1f31e04db3a10ef71286bef2e` | Adds independent public reader, initially excluding LinkedIn. |
| #97 | `2b32bf949f97fd197664e7f894650652608dadac` | Allows public LinkedIn profile reading and restores scraped Firecrawl search results. |
| #98 | `656cef92c6c382c13f9c4e1d84f1865d819a70f8` | Simplifies initials/credentials from slug-derived names. |
| #99 | `504b1f92bf4ca91b31103c3da510c2927683e938` | Broadens discovery and retention; some upstream limits remained until #101. |
| #101 | `dc70405a98c2317528d709b5714bf445908ae61e` | Direct exact-profile retrieval, complete bounded source preservation, attribution repair, source refresh and managed-provider fallback. |

None replaces the education/career/business schema or its mapping from AI output. The free-first transition happened earlier, in #75: commit `aedc9644c8ecf87cfe1e0864564b5763b9a40253` on Nov 3 at 17:28 UTC, merged as `e01ab6d9bdcd8484df05d5d081af1bdb11283852`. Thus every merged version in the requested 78–92 interval already uses that transition.

## Restoration decision

Use #80/#88 as the historical reference for the genuine ordinary-scan path, but retain its already-present structured schema and field mapping instead of rolling back to stricter source limits. Do not copy the four editorial example biographies into user scans.

The remaining repair must make the historical dossier-generation contract reliable on the newest branch: confirm real factual source text reaches synthesis, preserve valid facts when optional analysis fields fail or a later scan is sparse, and show whether generation failed versus found no facts. A test that merely proves source text was retained does not prove that Education, Career and Businesses were populated.

Evidence came from read-only Lovable `list_edits`, `get_diff` and `read_file` calls against the exact commits above, plus GitHub pull-request metadata and path-specific commit history. No historical runtime credentials, database records, or successful structured-dossier outputs were available from this comparison.

## Repair implemented after this review

The repair preserves the historical dossier schema and factual field mappings, then fixes the paths that could discard or omit the structured background:

- Accept complete AI responses and final stream frames; validate optional analysis separately from valid background rows.
- Recover literal Education and Experience sections from the exact submitted or saved LinkedIn profile when synthesis is unavailable.
- Rebuild background fields in saved profile/report views and persist them when a report is regenerated.
- Preserve cited background and existing analysis through a partial same-person refresh. Facts-only recovery does not replace a previous completed interpretation.

The owner's subsequent instruction was to remove every scraper except Firecrawl or Lovable. The repair therefore also removes the Aetheris crawler adapter, Jina public reader, Brave/Google discovery implementations and the direct LinkedIn photo request. The active discovery, page and portrait paths share the existing Firecrawl/Lovable credential chain. The twelve professional discovery lanes and attribution checks are retained, and an exhausted credential is skipped for the rest of that scan. Pure validation and candidate helpers remain without network access. Legacy search-provider labels remain readable in saved data but cannot activate the removed providers.

The tables above describe the historical `dc70405` baseline, not the new provider policy. Current setup is documented in `docs/firecrawl-lovable-research.md`.

This repair does not change the upstream Firecrawl team's LinkedIn enrichment entitlement. The observed live request returned HTTP403, “Enrichment is not enabled for person profiles on this team.” Recovered fields require literal retrieved or previously saved evidence; missing upstream sections are not fabricated.
