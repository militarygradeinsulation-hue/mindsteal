# Diagnostic: live LinkedIn URL ingestion test (no code changes)

Goal: find out whether a production scan of https://www.linkedin.com/in/thejosephtoney/ gets live profile content, or only falls back to search previews, cached data or pasted text.

## Steps
1. **Read the code (free).** Trace the URL-only scan path in `autofill.functions.ts`, `public-research-provider.server.ts`, `public-reader.server.ts`, `scrapedo-reader.server.ts` and `research-attribution.ts`. Confirm which providers are allowed for LinkedIn pages. Current rules say LinkedIn pages are never scraped and only search previews are used.
2. **Check recent production logs (free).** Pull server-function logs for scan and autofill entries that mention `thejosephtoney`: HTTP statuses, provider labels (perplexity, public_reader, firecrawl, scrapedo), 402/403/429 errors.
3. **Run one live scan on the published site.** Send one POST to the existing scan endpoint with `{url, consent:true}`, no profileText, and a 150s timeout. Record:
   - the HTTP status and how long it took
   - provider diagnostics: whether LinkedIn retrieval was attempted or skipped, and the search-preview origin
   - the name, headline, company and location it extracted, and where each came from (preview or page text)
   - the number of sources examined, attached and unreadable
   - whether it returns usable model/evidence output, meaning a new Mindprint can actually be produced
4. **Check whether source text is saved.** Look at the response and code to see whether the source text is returned to the browser and only saved in the vault when the user saves the scan. The diagnostic itself won't save anything to the vault.
5. **Report back.** Give the findings in plain terms, keeping "URL accepted" separate from "profile content actually read". List any credits used.

## Expected cost
- Perplexity searches: about 0.25–0.45 Lovable credit
- AI dossier extraction: under 0.5 credit
- Free reader: nothing
- Firecrawl / Scrape.do: only if a non-LinkedIn page fails the free reader first. That could be a few credits or requests, and I'll report them.
- No direct LinkedIn scrape is planned, since it's blocked and routed to enrichment that isn't enabled.

## Out of scope
No edits, no publishing, no secret changes, no vault writes.
