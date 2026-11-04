# LinkedIn ingestion review — November 4, 2026

Historical baseline review. The later PR #102 repair removes non-Firecrawl/Lovable provider paths; see [current provider setup](firecrawl-lovable-research.md) and [the versions 78–92 restoration review](restoration-history-2026-11-04.md). References to old adapters below document the original findings.

## Scope and conclusion

Repository: `militarygradeinsulation-hue/mindsteal` (Mindprint).
Review baseline: `504b1f92bf4ca91b31103c3da510c2927683e938`, GitHub `main`.

The review followed the private scan form, saved-profile rescan, public homepage/embed API, provider discovery, page retrieval, source attribution, AI extraction, and report/vault conversion. A source snapshot of 392 code/configuration/documentation files was checked against GitHub blob hashes; credentials and unrelated private planning files were excluded. This is an ingestion-focused code review, not a claim to have exercised every feature of the application.

The code contains several independent reasons for a LinkedIn URL to produce an incomplete report. The failure is not adequately explained by saying that LinkedIn blocks scraping. In some cases Mindprint never attempts the supplied profile; in others it retrieves useful material and subsequently discards it. Live provider availability remains a separate question.

## Confirmed findings

### P1 — URL-only scans can terminate before the available extractor runs

In the baseline `autofill.functions.ts`, `runPublicSourceEnrichment` resolves the professional's name before source retrieval. `resolveLinkedInPublicIdentity` in `free-first-discovery.server.ts` uses Brave or Google, but not the configured Firecrawl keys. A handle without separable first/last names, such as `thejosephtoney`, therefore fails the full-name gate when those providers are absent or return no exact hit—even if Firecrawl could retrieve that exact page.

The submitted profile is also not independently seeded into `allHits`; only search results reach source triage. A valid URL omitted by the search index can consequently receive zero profile-retrieval attempts. Name-based public research should require a reliable identity; fetching an already supplied, validated public profile should not depend on guessing that identity first.

Baseline evidence: `autofill.functions.ts` lines 203–220 and 227–285; `free-first-discovery.server.ts` lines 118 onward; `auto-source-triage.ts` lines 72–99.

### P1 — The public report can discard a valid biography because its display label changed

Current enrichment labels an independently retrieved biography `Exact-profile-linked page: …`. The public gate `hasMatchingLinkedInSource` only accepts an external biography with the older title prefix `Public website linked to this profile: …`. When the direct LinkedIn page is inaccessible but an external page explicitly links to the exact submitted profile, this mismatch returns false. `publicScan` then replaces the entire enriched result with `referenceOnly`, dropping its sources and dossier.

The repair checks the actual exact-profile URL in the source text, independently of display copy. Namesakes, similarly prefixed handles, and lookalike hosts remain rejected. Matching also canonicalizes case consistently.

Baseline evidence: `autofill.functions.ts` lines 327–337; `public-report.ts` lines 30–37; `public-funnel.server.ts` lines 160–167.

### P1 — Saved-profile rescans skip richer text from a URL already in the library

Both private merge paths build a set of existing URLs and reject all subsequent source documents with a matching URL. A short first retrieval can remain the permanent source even after a later retrieval contains complete career and education information. Regenerating the report does not recover material that was never saved.

The scan form also keeps the first nonempty automatic profile text and ignores later same-URL expansion entries. Manual text must remain protected when automatic content is refreshed.

Baseline evidence: `_app.mindprints.$id.tsx` lines 78–101; `_app.scan.tsx` lines 176–186 and 263–271.

### P2 — Multiple truncation stages drop later profile sections

The baseline Aetheris reader returns at most 14,000 characters. `research-attribution.ts` then caps combined source text at 16,000 characters, even though later fallback code claims to retain 22,000 and the public reader can return 24,000. Increasing the downstream limit cannot recover text already discarded upstream.

The AI corpus uses only the first 5,400 and last 5,000 characters of a long document. Furthermore, a source selected by the AI is saved as its small list of selected quotes; the fallback loop does not add the full retained text when that source URL is already present. A successful extraction can therefore leave less reusable evidence than the non-AI fallback.

The repair uses a consistent bounded 24,000-character source budget. The tests include education and career text beyond the former 16,000-character cutoff. Bounded source capture does not imply access to content that LinkedIn did not return publicly.

Baseline evidence: `aetheris-crawl.server.ts` final return; `research-attribution.ts` `textOf`; `autofill.functions.ts` lines 120–121, 373–378 and 414–416.

### P2 — A successful HTTP response can contain a login page rather than a profile

The reader's original validation mostly checks length and a small list of error strings. A long LinkedIn login/authwall response returned with HTTP 200 can pass that check. Returning that text as a successful first-stage read can prevent a later provider from being tried and can contaminate profile evidence.

The repair rejects explicit sign-in/authwall titles and redirected LinkedIn login-page metadata while retaining real public profiles that merely contain normal Join/Sign-in navigation. It does not add login automation or attempt to defeat access controls.

Baseline evidence: `public-reader.server.ts` lines 31–38; `autofill.functions.ts` lines 53–59.

### P2 — Discovery failures can cancel otherwise useful results

Firecrawl search uses `Promise.all` without containing a fetch/network rejection inside each search. One failing request can reject the entire discovery round instead of preserving other providers' successful results. The baseline search request also has no client-side abort signal; its JSON `timeout` only configures the upstream service.

Provider failure must be distinguished from a legitimate empty search. Failure isolation and bounded network requests are needed before interpreting an empty dossier as a lack of information about the person.

Baseline evidence: `autofill.functions.ts` lines 32–48 and 273–277.

## Test coverage gap

The repository's default Vitest configuration only included `src/**/*.test.ts`. Fourteen existing Vitest suites under `tests/`, including public funnel, source discovery, contact input, and embed tests, were not part of `bunx vitest run` in CI. This branch includes those suites. Six older `node:test` files remain excluded from Vitest because they use a different test runner; changing their test framework is outside this repair.

The baseline configured suite passed 340 tests. Enabling the omitted Vitest suites added 66 existing tests. New regression tests exercise actual functions with synthetic provider responses, including exact-profile matching, truncation, and login-page rejection; they do not invoke paid provider APIs.

## What changed in the history

The clearest architectural regression is [the November 3 free-first migration, commit `aedc9644`](https://github.com/militarygradeinsulation-hue/mindsteal/commit/aedc9644c8ecf87cfe1e0864564b5763b9a40253) at 12:28 p.m. EST. It removed the initial Firecrawl LinkedIn identity lookup and the exact-profile backlink queries, substituted name-based discovery, and introduced a usable-name requirement before that discovery. The later [identity-bootstrap change `26d93a89`](https://github.com/militarygradeinsulation-hue/mindsteal/commit/26d93a89fc75fae4d113c38bb67a6e6e68feceb7) restored a Brave/Google lookup but did not ensure that the supplied profile itself was retrieved first.

[PR #97](https://github.com/militarygradeinsulation-hue/mindsteal/pull/97) on November 4 repaired two other problems: public LinkedIn profiles had been excluded by the new reader, and five free search snippets could suppress Firecrawl searches that were themselves configured not to scrape results. Those particular problems are already repaired in the reviewed baseline and are not presented as still-open defects.

[PR #99](https://github.com/militarygradeinsulation-hue/mindsteal/pull/99) at 3:26 p.m. EST on November 4 increased discovery breadth and raised the final excerpt limit from 2,200 to 22,000 characters. It left the earlier 16,000-character source cap in place, and its long-document AI sampling still omits the middle. The remaining compositional loss is reproduced by this review's regression test.

Sparse LinkedIn excerpts were already being addressed in October. The November 3 migration explains a concrete new failure path; it does not establish when every individual profile first became incomplete or prove that any earlier version retrieved all LinkedIn content.

## GitHub and Lovable revision check

Lovable's editor project `079f0929-6b92-4a8a-b9c7-b3278d4a8006` (MINDPRINT by Aetheris) reports latest commit `504b1f92bf4ca91b31103c3da510c2927683e938`, matching the reviewed GitHub main. Its metadata reports the project ready and published. This eliminates editor/main divergence for this snapshot, but the available metadata does not identify the published production commit. An editor sync is not proof of a production deployment.

## Runtime questions the repository alone cannot answer

- Whether production currently has working Brave/Google credentials and usable Firecrawl allowance.
- Whether `AETHERIS_CRAWL_URL` points to a deployed, healthy Python service. The TypeScript adapter is not the Python service itself.
- Whether the particular LinkedIn profile exposes its career, education, posts, or other sections to public retrieval.
- Whether the AI gateway returned a quota, authorization, rate-limit, or synthesis error for a specific failed scan.

No production secrets, account cookies, or private LinkedIn sessions were accessed for this review. A full report cannot legitimately manufacture missing source text. The intended repair is to retrieve available public material reliably, preserve it, and keep absence or ambiguity visible.

## Verification record

- Final combined local run: **70 Vitest files and 445 tests passed**. This includes the 340 previously configured tests, 66 existing tests newly included from `tests/`, and 39 new regression cases.
- Regression cases cover compact LinkedIn handles, Firecrawl-only discovery, an exact profile missing from search, valid profile text without a parseable name, richer search results than direct previews, authentication/error responses, failed search lanes, middle/later education and career sections, public-funnel attribution, and same-URL source refresh.
- Client tests verify that automatic refresh preserves manual edits and evidence metadata, avoids duplicate evidence, retains fuller earlier captures, canonicalizes the research target, and removes the previous person's automatic text after a successful target change.
- `git diff --check` passed. No production provider APIs were called by these tests; fixtures isolate code behavior from provider availability.
- The local production build and whole-project type check could not complete with the available cached dependencies: several UI packages are absent. The repair pull request runs the repository's GitHub Actions workflows with `bun install --frozen-lockfile`, including the production build and type check. Its **Checks** tab records the authoritative result for the proposed commit.
- GitHub `main` was rechecked before preparing the branch and remained at `504b1f92bf4ca91b31103c3da510c2927683e938`. The Lovable editor comparison and production-revision limitation are documented above.

## Repair and rollout

The review branch fetches the submitted exact profile before requiring a name; retains valid exact-profile evidence even when no reliable name can be parsed; preserves complete bounded source bodies before optional AI-selected quotations; matches corroborating biographies by their exact profile link; rejects explicit login/error documents; and refreshes already saved automatic sources without overwriting manual material.

The consistent source-text allowance is 24,000 characters per captured document. This repairs avoidable truncation; it cannot recover sections a provider never returns. Broad discovery remains conditional on a usable identity, and source attribution still rejects unrelated people.

The change is prepared for review in GitHub. Merging and publishing are separate deployment steps. Existing incomplete reports need another research pass and report regeneration after deployment, because previously discarded text cannot be reconstructed from saved snippets.

## Follow-up: managed Lovable allowance

After this code review, the user requested the existing Lovable scanning allowance as a fallback. A bounded diagnostic through Lovable found a linked managed Firecrawl connection and an additional live failure: the LinkedIn request returned HTTP 403 because person-profile enrichment is not enabled for that Firecrawl team. See [the managed scanning follow-up](lovable-scan-fallback-2026-11-04.md) for the observed configuration, request result, fallback behavior, and activation limits. This new evidence does not invalidate the reproduced code defects above; provider availability and code-level evidence loss are separate conditions.
