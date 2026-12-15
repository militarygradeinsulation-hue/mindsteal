# Mindprint full-research baseline: Alex H. Intelligence Report

## Reference and interpretation

Source: user-provided **Alex H. MINDPRINT Intelligence Report.pdf** (39 printed pages), report `rep_ym5k449`, generated October 31, 2026 at 18:02 UTC.

The PDF is the **minimum feature and research-path coverage reference**, not a promise to fabricate the same quantity of source material for every person. The reference's figures are not uniform: the cover reports **12 signals across 3 source types** (page 1), the methodology reports **15 text sources and 61 text passages** (page 3), the dossier reports **23 public pages examined** (page 6), and the source appendix lists **23 discovered or referenced public URLs** (page 17). These are different measurements and must not be conflated.

**Data-provenance warning:** The final source ledger lists the retained source records as `user_provided` (page 36). A search hit, a user-pasted excerpt, a retrieved full page and an attributed first-person statement are different things. The original 39-page report used a mixture of direct quotations, search snippets and publisher descriptions. It does **not** prove that all 23 pages were downloaded or that 12 conclusions are calibrated real-world probabilities.

## All research paths to attempt when supported by the person's verified footprint

1. Exact LinkedIn `/in/<slug>` identity anchor, including search results and canonical backlink queries.
2. Full name + current and historical employers, organizations and alias checks.
3. Public LinkedIn profile metadata and direct-authored posts.
4. Work history, ventures, current company, past employers, affiliation sites, product/training/store pages.
5. Universities, academic biographies, alumni, commencement and speaker pages.
6. Podcast hosts, episode metadata, actual interview transcripts when publicly available (Apple Podcasts, Spotify, Podchaser, Mixergy and other publishers).
7. Video interviews, channel pages, talks, keynotes and transcripts when accessible.
8. Publications, essays, books, author pages and newsletters.
9. News, press articles, editorial interviews, founder and business biographies.
10. X/Twitter, Instagram, TikTok and other verifiable public professional accounts.
11. GitHub, technical contributions and professional work products when relevant.
12. Independently published conference/speaker pages, boards, collaborations, advisor bios and business memberships.

The current search uses 22 detailed query lanes (`professional-source-search.server.ts`), plus six LinkedIn footprint queries. Do **not** collapse this to six cheap queries as a substitute for research quality.

### Alex reference footprint examples (pages 10, 17)

- LinkedIn `linkedin.com/in/alexhormozi` and several post links
- X `x.com/alexhormozi`
- `acquisition.com` and `acquisition.com/training/leads7`
- Spotify show/episode, Podchaser show/creator, Apple Podcasts, and other podcast interview sites
- `equalman.com` professional interview, `howiinvestpodcast.com` and YouTube video interviews
- Instagram and press/industry commentary
- Vanderbilt University named in the education section, but the degree and field were **not supplied** (p. 8)

Treat every URL as a candidate until identity and actual readable source text are established; preserve a candidate as a **reference only** if blocked.

## Report output contract (all Full/Intel scans)

| Reference pages | Required block |
| --- | --- |
| 1 | Subject cover, title, company, scan date, version, explicit confidence caveat |
| 3–4 | Ten-stage pipeline, source and passage counts, signal and category counts |
| 5–6 | Executive snapshot and 3–5 sentence investigative professional summary with provenance warning |
| 7–9 | Optional **hypothetical** MBTI, explicit education, career chronology, ventures/affiliations and provenance |
| 10–12 | Linked social/podcast/company footprint, expanded evidence-linked conclusions, contrary evidence and validation questions |
| 13–16 | Portable mindset, expressed beliefs/models/vocabulary, decision heuristics, motivators, working style, professional pressures and engagement guidance |
| 17 | **Public discovery/source register** clearly distinguishing captured full text from search/cited links |
| 18–31 | Evidence distribution, communication, thinking, decision, trust architectures, charts, categories, confidence by source and coverage matrix |
| 31–35 | Why Me/Why Them/Why Now, meeting brief, objections/questions, message strategy, methodology |
| 36–39 | Source and citation audit, blind spots and evidence passages with provenance |

For reports produced now, include additional existing forensic casebook, decision/evidence lab, alternate hypotheses, source-family diversity, language fingerprint and friction analysis. More pages **only when more verified text justifies more analysis**; no blank decorative pages.

## Every conclusion must state what it can actually support

- Separate first-person statements, publisher descriptions, and third-party recommendations.
- Every factual job, school, publication, company, book, talk or profile should have a URL and quoted/documented support.
- Education/experience **unknown** is better than a made-up degree or date. Keep event dates distinct from access dates.
- Evidence percentages are internal **support scores**, not measured probabilities of private intentions, personality or future actions. Do not force a Myers-Briggs type when there is insufficient evidence.
- For a source-only search snippet, retain professional facts as tentative references, but do not turn the snippet into a fabricated verbatim interview or behavioral signal.
- Cross-publisher selection must happen **before** the page-read budget is spent; final selection must also collapse mirror content.
- Do not silently exclude the last 13 of 35 accepted source documents from the model input. Bound **per-document** text instead.
- Keep public and authenticated scan boundaries, owner restrictions, share-link privacy and no-charge local read behavior.
- Never overwrite the existing owner's supplied sources in later web research.
- Preserve previous report versions, audit trail, and share links when rebuilding a profile.

## Implementation in the Alex reference restoration branch

- `auto-source-triage.ts`: retrieve from distinct publisher families before filling remaining read slots from the same family.
- `balanced-dossier-corpus.ts` and `autofill.functions.ts`: pass all 35 accepted sources (rather than only first 22) in one bounded synthesis input; retain full source text separately. No additional model call required.
- `research-source-kind.ts`: preserve social post / real podcast transcript / video transcript / company bio / news story distinctions. A streaming episode **listing** is not a transcript.
- `public-report.ts`: prevent structured provider summaries and short search-result corroboration snippets from becoming behavioral signals.
- `research-footprint.ts` + panel: every Full/Intel report explicitly shows all saved text documents, cited pages and public profile links in twelve channels with source provenance.
- Regression fixtures test the Alex reference footprint: 23 URLs, 15 saved source texts, 35-document synthesis cap, diverse selection, and truthful classification.

## November 18 coverage repair

- `Quick Scan` retains a bounded first pass. `Deep Scan` and `Full Intelligence` now automatically request a second comprehensive pass across the existing 22 professional discovery lanes, instead of silently saving only the four-query preview. The initial verified sources appear immediately while the next pass runs, and the person cannot submit while research is still active.
- The two passes merge by URL and identity, retaining full publisher text over search snippets, keeping earlier verified quotations when a later provider fails, and never merging research about a different named person.
- Report footprint classification uses canonical URLs and known source types before generic title keywords. The word `research` alone no longer makes a page a book or publication.
- Search previews are not counted as captured publisher texts. Validated graph references and source-linked career/education entries can appear as *cited references only*, not independently retrieved texts.
- Missing channels must be identified as unverified. Source scarcity cannot be made up with invented biographies, posts, interview transcripts, citation counts, behavioral assumptions or unconfirmed publisher pages.
- This repair does not retroactively acquire material for existing saved profiles. Owners must run `Auto Research · Web-wide` on affected profiles and regenerate any prior Intel report after additional verified sources are saved.

## Acceptance tests before claiming rebuilt and operational

1. One existing Alex saved profile re-analysis: no fewer saved text sources or citations, stable report version history and correct substantive context.
2. Fresh real public scan of **two different professionals**, including one with limited LinkedIn access; trace query counts, pages examined, URLs found, pages actually downloaded, source text, source domains and evidence signals separately.
3. Verify supported career/education, first-person interview quotes and publisher-sourced biographies appear only with exact citations.
4. Verify a second research pass adds new sources rather than replacing owner-supplied source material.
5. Verify the output shows all supported sections and details in mobile/web/print and does not rely on unverified inference to fill blanks.
6. Confirm GitHub build/regressions, Lovable sync, production deployment and visible full report. **No claim of production fix until all stages pass.**

These tests prevent a regression of the Alex report's **coverage workflow**. They cannot force 23 accessible pages or 15 factual sources to exist for another person.
