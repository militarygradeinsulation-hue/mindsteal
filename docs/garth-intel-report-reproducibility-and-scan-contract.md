# Garth Moulton Intel Report: provenance, engine map and forward-scan contract

Reference: owner-supplied 97-page **garth MINDPRINT Intelligence Report.pdf**, exported November 4, 2026. Source Mindprint `mp_43t063c`. This is a *reference workflow and feature-coverage fixture*, **not** a claim that a single web scrape produced the document or that every person has the same public footprint.

## 1. What actually produced the report (audit confirmed)

| UTC | Event | Data retained |
| --- | --- | --- |
| 2026-10-27 14:22:12 | Initial subject Mindprint created | **9 owner-provided text sources; 24 evidence records** |
| 2026-11-03 22:48:04 | Web-wide research of **saved** Mindprint | **1 corroborated new page; 4 additional evidence records**; previously supplied 9 remain |
| 2026-11-03 22:48:17 | Intel Report v1 generated | **10 sources; 28 signals; overall evidence-support score 90** |
| 2026-11-05 00:17:37 | Intel Report v2 regenerated | Preserved same 10 and 28 |

Source identities from audit and report integrity appendix (pages 34-36):

1. Owner-pasted LinkedIn summary — Jigsaw co-founder, Salesforce transaction, Nyne.ai reference. **User-provided**, not verified scraping.
2. LinkedIn post #1 — commencement presentation. **User-provided**.
3. LinkedIn post #2 — enterprise data licensing. **User-provided**.
4. LinkedIn post #3 — mentor/learning story. **User-provided**; captured source had **zero** evidence excerpts in the integrity appendix.
5. Startup Grind executive/event biography — Jigsaw, CircleBack, OtherScreen. **User-provided**.
6. St. Johnsbury Academy speaker biography — education and career history. **User-provided**.
7. Mixergy interview/transcript with a cofounder — contemporary commentary. **User-provided**.
8. Startup Grind Charlotte retrospective article — venture chronology. **User-provided**.
9. Fun With Failure interview/article — closing OtherScreen, channel and revenue roles. **User-provided**.
10. Founder Wisdom Book page linking to exact LinkedIn profile, discovered and retrieved on Nov 3. **Observed**.

**Critical:** 9 initial sources came from manual supply. The 10th was auto-researched. A crawler-only scan cannot be expected to produce equivalent coverage without comparable accessible public material or additional user-provided documents.

## 1a. Identity-first research gates (Garth's exact profile)

The identity anchor began at `https://www.linkedin.com/in/garthmoulton`; canonical slug `garthmoulton` was searched via exact full-URL, third-party backlink and `site:linkedin.com/in/` queries, then the name and career-company baseline informed the wider 22 lanes. The earlier company name **Jigsaw** was material to this particular subject, while **Nyne.ai** reflects his later stated role; treat them as historical/contextual identity aliases, not interchangeable current employment.

Every discovered URL is merely a lead until real text passes the existing `classifyResearchHit` gate:

| Admitted source | Current classification | Score |
| --- | --- | ---: |
| Canonical exact LinkedIn profile URL | `exact_linkedin` | **100** |
| A public post owned by the exact profile handle | `linkedin_post` | **95** |
| Public page body containing the exact canonical profile backlink | `links_exact_linkedin` | **90** |
| Both full name and linked company in the required title/body windows, at least 170 chars | `name_and_company` | **70** |
| Name in the exact URL path **and** source title identifying an author/guest/speaker | `name_and_url` | **60** |

Note: the user-described backlink score **90** is correct; **the exact canonical LinkedIn page is a separate, higher-scored (100) class**. In final triage, lower-scoring title/URL matches also require independent corroboration from an exact-profile listing; a name alone does not suffice. Brief snippets for blocked pages, if retained, must be visibly marked as **search excerpts**, not first-person page evidence. The existing `selectDiverseResearchDocuments` gives each publisher **up to three priority slots in the first pass**; remaining pages may fill unused slots after other publishers are represented. This is a diversity preference, **not an absolute three-per-domain lifetime cap**.

Additional exclusions: unrelated namesakes; footer/roster/directory noise; too-thin bodies; inaccessible pages; mirrored press or duplicated long-form texts. The profile backlink and evidence passages must be verified against canonical URLs, never inferred from the title. Each source records its provenance, URL and observable excerpts.

## 2. Retrieval/search methods (available to any scan, subject to public availability)

- **Identity anchor:** full name + employer + canonical exact LinkedIn `/in/` URL when supplied. Avoid merging namesakes. `public-source-discovery.ts`, `research-attribution.ts`, `public-search-candidates.ts`.
- **22 discovery lanes:** company identity; work history; school and alumni; board/nonprofit roles; interviews/podcasts; articles/authored writing; newsletters/blogs; news/press; books; keynotes, conferences and webinars; training/workshops/store offerings; LinkedIn posts; YouTube; Instagram; X; TikTok; GitHub; Medium; Substack; Apple Podcasts, Spotify, and Podchaser. `professional-source-search.server.ts`.
- **Providers:** existing personal and Lovable-managed Firecrawl credential chain, no new scraper dependency; provider capability and errors are distinct from a successful scrape. `public-research-provider.server.ts`. The separate public reader is only a fallback for accessible pages, not a guarantee of LinkedIn access.
- **Triaging:** retrieve real readable page text; exact-profile and professional-identity corroboration; refuse blocked/irrelevant pages, deduplicate URLs, group publisher families and mirrored text, retain cross-domain diversity; ambiguous matches remain review candidates. `auto-source-triage.ts`.
- **Manual inputs:** LinkedIn text, posts, transcript, article URL/text, file uploads and curated references remain first-class inputs. `adapters.ts`, `scan-document-selection.ts`, `_app.scan.tsx`.
- **Persistence:** merging into saved profile preserves user-supplied source provenance and earlier text when the next crawl is partial or empty; new observed pages add rather than replace. `source-refresh.ts`, `_app.mindprints.$id.tsx`.
- **Source labels:** `user_provided`, `observed`, `inferred` must not be conflated. A LinkedIn URL recorded as a reference is not source text.

## 3. Ten-stage analytical pipeline (PDF p. 2)

1. Intake: identify subject and accept actual text.
2. Normalize: clean/split passages (Garth: **57 passages**).
3. Extract evidence: communication, decisions, trust, priorities, leadership (Garth: **28 signals**).
4. Cluster patterns (Garth: **9 categories with signals**).
5. Detect and flag contradictions (Garth: **0 flagged**, which does NOT prove consistency).
6. Calculate evidence support using source reliability, repetition, recency and conflicts (Garth score **90** is not behavioral certainty).
7. Build source-linked thinking and communication model.
8. Generate conditional, goal-specific strategy (Garth goal **Understand**).
9. Generate conversation / meeting preparation.
10. Save the record for comparison and report versions.

Implementation: `extract.ts`, `scoring.ts`, `model.ts`, `decision-triangulation.ts`, `analysis-pipeline.ts`, `generators.ts`, `store.ts` and `reports.ts`.

## 4. What the 97-page Intel Report actually contains

| PDF pages | Feature group | Implementation |
| --- | --- | --- |
| 1-3 | Cover, source/evidence totals, methodology with ten stages | `reports.$id.tsx`, `analysis-pipeline.ts` |
| 4-13 | Executive snapshot, investigative dossier, tentative MBTI **estimate**, education, career, affiliations, linked profiles, evidence-specific interpretations, portable mindset and engagement guidance | `dossier.ts`, `dossier-merge.ts`, `dossier-recovery.ts`, report rendering |
| 14-22 | Thinking-core graph, node-by-node citations, evidence connections, situational friction scenarios | `thinking-graph` components, `model.ts` |
| 23-36 | Forensic Casebook, four competing explanations, discriminating questions, complete source-to-hypothesis matrix, chronology, source-integrity audit | `forensic-casebook.ts`, `forensic-casebook-panel.tsx` |
| 37-41 | Decision & Evidence Lab, hypothesis stress tests, decision ledger, source-family independence, missing evidence and context warnings | `decision-evidence-lab.ts`, `decision-evidence-lab-panel.tsx` |
| 42-47 | Evidence visualization, distribution, communication DNA and explicit supporting/contradicting passages | `model.ts`, `kit.tsx` |
| 48-54 | Thinking architecture, dimension charts and evidence explanations | `model.ts`, report charts |
| 55-64 | Decision architecture and trust architecture with source-linked traits and evidence-strength displays | `model.ts`, report components |
| 65-73 | Source confidence, evidence coverage, Why Me/Why Them/Why Now, meeting strategy, objections and messaging, methodology and citations | `reports.$id.tsx`, meeting generators |
| 74-97 | Expanded communication and language fingerprint, priorities, friction, risk/change, leadership, contradictions, proof preference, coverage matrix and detailed source cards | expanded Intel components in `reports.$id.tsx` |

The report is a printed **web Intel Report**: its typography is compact editorial/monospace with amber/brown accents, dense evidence cards, black chart panels and cited explanations. The interactive graph and reader links can remain visible in a print capture but are not interactive inside paper/PDF. PDF pagination depends on the browser and source length; **97 pages is not a completeness metric**.

## 5. Important problems exposed by the reference

- **Saved sources vs independent corroboration:** the report counts 10 saved texts but its casebook flags limited independently attributed publication outlets, repeated snippets and user-provided sources. Do not treat 10 as 10 independent confirmations (pp. 23, 35-36).
- **Dossier vs complete model:** the dossier itself says it examined **1 public page** and reported **no schools found**, while other supplied texts reference an alumni/commencement biography; this is a coverage mismatch, not an absence-of-education proof (pp. 4-6 vs source matrix). Preserve historical context; improve field recovery using explicitly attributable material, never invent a degree.
- **Contradictions:** zero flagged contradictions is not proof of agreement, and one excerpt can be coded on both sides of a dimension; display the evidence rather than spurious certainty.
- **Percentages:** MBTI and hypothesized working style are speculative, and numerical scores concern available text. Do not describe them as clinical truth or use them for consequential employment decisions.
- **Historical career:** data from different dates and roles are not necessarily a person's current job. Use event date separate from capture date; mark undated jobs accordingly.
- **Manual authenticity:** owner-pasted excerpts are useful but are not independently authenticated simply because they contain a URL.

## 6. Default contract for every future Mindprint scan

1. Accept a profile URL **and** optional text/uploads; treat URL-only results as **limited** until readable text is obtained.
2. Research the full footprint through the existing lanes and configured provider routes, including alternate phrases and company-alumni sources. Do not silently convert zero provider results into a successful scan.
3. Preserve each admitted source's identity, URL, publication/capture date distinction, full bounded text, publisher family, provenance and evidence trace.
4. Never overwrite previously saved owner-supplied material with a short/empty auto-result. Add verified newly fetched text without changing manually supplied provenance.
5. Analyze *all retained source texts* rather than only the earliest one or two; keep bounded payloads and disclose any deferred/rejected sources.
6. Use distinct source families and mirrored-text collapse so repeats cannot manufacture independent confirmation.
7. Generate factual education and career only from explicit, identity-linked language; missing sections are **unknown**, not empty personal histories.
8. Run the ten evidence stages for Quick, Full, and Intel; the report depth determines *presentation*, not whether sources are collected.
9. Keep forensic casebook, source audit, decision lab and explanations in Intel reports; include headings with honest unsupported/limited states.
10. Preserve snapshots, prior versions and shared-report references across rescans and regeneration. Regeneration must not silently erase sources or manually added evidence.
11. Report separately: URL candidates, retrieved readable sources, saved user-provided sources, accepted independent source families, distinct passages, signal count, missing fields and provider failures.
12. Gate user-facing claims on **actual scanned material**. No fabricated quote, role, school, photo, connection, certainty or claimed provider success.

### Implemented regression guardrails

- `garth-reference-workflow.test.ts`: nine initial manually supplied texts + one observed page, preservation across an incremental research update, source labels, evidence extraction, Intel v1/v2/regeneration, ten stages and Decision Lab source grouping.
- `public-report-source-cap.test.ts`: ensures 30 public source results are not silently cut to the old 14-source legacy cap and retains later source excerpts.
- `scan-document-selection.test.ts`: Quick, Deep and Full Intelligence retain up to 60 source documents for evidence; the report format changes presentation rather than throwing away earlier source text.
- Pre-existing: `source-refresh.test.ts`, `dossier-recovery.test.ts`, `intel-report.test.ts`, `decision-evidence-lab.test.ts`, `forensic-casebook.test.ts`.

**Acceptance test required on production:** fresh scan from one public profile URL, confirm retrieved source text and family coverage; add user-supplied material; web-research saved profile; check source and evidence deltas; generate Intel v1 and v2; verify saved/share link and report citations. Mocked tests or a successful provider HTTP response alone are not proof of production completeness.
