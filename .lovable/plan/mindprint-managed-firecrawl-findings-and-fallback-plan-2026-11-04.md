# Mindprint managed Firecrawl: findings and fallback plan

## Findings (read-only, 2026-11-04)
- Three Firecrawl connections exist. Two are linked to this project:
  - "Firecrawl (1)": your own key, exposed in the app as `FIRECRAWL_API_KEY`
  - "Firecrawl": the one Lovable manages, exposed as `FIRECRAWL_API_KEY_1`
- Neither linked connection goes through the Lovable connector gateway (`uses_connector_gateway: false`). That means:
  - Endpoint: `POST https://api.firecrawl.dev/v2/scrape` and `/v2/search`
  - Header: `Authorization: Bearer ${process.env.FIRECRAWL_API_KEY_1}`, read only in server code
  - No `LOVABLE_API_KEY` and no `X-Connection-Api-Key`. Gateway URLs would be rejected for these connections.
- `LOVABLE_API_KEY` is set up (I only checked that it exists).
- The current code (`autofill.functions.ts`, `public-example-report.functions.ts`) calls the direct API using `FIRECRAWL_API_KEY`, which is your own key, not the managed one.

## One managed scrape attempt (`FIRECRAWL_API_KEY_1` only)
- URL: https://www.linkedin.com/in/thejosephtoney
- Result: HTTP 403, `success: false`, 0 characters returned
- Firecrawl's message: "Enrichment is not enabled for person profiles on this team."
- Name, career and education sections: none present. No profile details were inferred.

## Blocked step
Firecrawl blocks scraping of LinkedIn person profiles until a Firecrawl organization admin turns on person-profile enrichment for that team (Firecrawl dashboard, Alexandria, enrichment setting). Lovable can't change this, and turning it on may cost money. Nothing was changed, so the managed allowance can't serve this LinkedIn fallback right now.

## Proposed runtime fallback (to build via GitHub)
1. Order scrape keys as `FIRECRAWL_API_KEY_1` (managed), then `FIRECRAWL_API_KEY`, using the direct API.
2. If Firecrawl returns 403 "enrichment not enabled", label it `linkedin_blocked`. Then fall back to `/v2/search` for public non-LinkedIn pages about the person, plus any profile text the user pasted.
3. Never generate profile content when retrieval fails. Show "Not enough source evidence".
