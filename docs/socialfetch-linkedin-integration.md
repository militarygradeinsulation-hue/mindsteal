# Social Fetch structured LinkedIn integration

## Purpose

Mindprint may optionally enrich **authenticated workspace scans** using the documented Social Fetch REST API alongside the existing Firecrawl / Lovable-managed public web research. It does **not** turn `https://api.socialfetch.dev/mcp` into a browser fetch endpoint. MCP is an alternate client interface; the server app uses documented authenticated `GET /v2/linkedin/*` routes.

## Connection (requires account holder action)

1. Obtain a key from [Social Fetch API Keys](https://app.socialfetch.dev/). Keep it secret.
2. Add a **server-side runtime secret** called `SOCIALFETCH_API_KEY` to Mindprint's deployed environment. Never commit the key or expose it with a `VITE_` prefix. No changes to Firecrawl credentials are necessary.
3. Redeploy the backend. Authenticated Mindprint users can run **Research Public Web** or **Auto Research · Web-wide** to use Social Fetch on `linkedin.com/in/<handle>` URLs.
4. The New Scan panel shows connection state, per-scan provider calls, credits reported by the provider, and number of attached provider records.

If `SOCIALFETCH_API_KEY` is absent, Mindprint continues its old Firecrawl/Lovable research path with **zero Social Fetch calls or credits**. Anonymous self-scans and public example pages are **not opted in** because letting arbitrary visitors spend third-party API credits would be unsafe.

## Documented endpoints and expected cost

| Operation | Route | When used |
| --- | --- | --- |
| Profile | `GET /v2/linkedin/profiles?handle=<handle>` | Once per confirmed profile (3 credits) |
| Employment | `GET /v2/linkedin/people/{entityId}/employment-history` | After a verified exact-handle profile with person entity ID (3 credits) |
| Posts | `GET /v2/linkedin/people/{entityId}/posts` | One page of authored public posts (3 credits) |
| Comments | `GET /v2/linkedin/people/{entityId}/comments` | One page of authored comments (3 credits) |
| Recommendations | `GET /v2/linkedin/people/{entityId}/recommendations` | Received and given recommendations (3 credits) |

An uncached five-endpoint scan normally authorizes up to **15 credits**, subject to provider billing rules; errors and sparse profiles may reduce the charged amount. Repeated scans for the same handle use a **six-hour per-server-process memory cache**, with failed lookups cached for one minute. This cache does not coordinate across multiple instances, so monitor provider credits and set an API-key spending limit. No automatic pagination or bulk lookup is enabled.

## Data mapping and integrity

- **Profile identity:** exact LinkedIn slug/handle match; no fuzzy merging into namesakes.
- **Photo:** directly provided profile image URL (HTTPS only). Uploads retain existing override behavior.
- **Background:** current and historical positions, school, field of study, degree and years are placed into the factual dossier with the canonical profile URL as citation.
- **Skills, certifications, publications:** preserved as labeled factual provider record lines; a listed skill is not independently validated expertise.
- **Posts and comments:** only activity with no conflicting author identifier is retained as attributed public text, each with a LinkedIn permalink.
- **Recommendations:** received recommendations are third-party accounts, not authored statements by the scan subject. They are labeled as such and retained in the provider source; they do not establish verified person-to-person relationships.
- **Provider source family:** `linkedin_connector` for professional records; `linkedin_post` for attributable activity. They retain observed provenance and are not silently relabeled `linkedin_manual`.
- **Firecrawl:** continues broad search for interviews, speaking appearances, podcasts, published work, news, company pages and external corroboration. Provider failure never disables that path.
- **AI:** source titles mark provider records so extracted professional background is not misquoted as subject-authored language. A limited dossier is labeled `facts_only` until supported synthesis exists.
- **Rate/privacy:** fixed API base URL, server-side key, timeouts, size limit, no arbitrary host requests, no login scraping, no private profiles or unverified relationships.

## Current limitations and verification

This code does not create a Social Fetch account, issue an API key, add secrets to Lovable, or guarantee availability of school/employment/posts for any profile. Social Fetch returns nullable fields. API responses are tested with **mock data**, not charged live queries.

After deployment, confirm on an authorized test profile:
1. Provider reports **found**, expected credits/calls, and canonical handle.
2. Photo, work history, schools, skills, certifications, and publications appear where present.
3. Posts/comments have correct permalinks and authorship.
4. The saved Mindprint contains both LinkedIn connector records and independent Firecrawl source material.
5. Full Intel report shows cited evidence, background coverage and honest gaps; **no personality conclusions drawn from the facts-only provider record alone**.
6. With key removed or exhausted, Firecrawl continues functioning with no data loss.

References:
- https://www.socialfetch.dev/docs/api/v2/linkedin/profiles/get
- https://www.socialfetch.dev/docs/capability-matrix
- https://www.socialfetch.dev/docs/integrations/mcp
