# Crawl4AI → Mindprint connector

This service implements Mindprint's *existing* optional Aetheris Crawl contract:
`POST /v1/scrape` with `{ "url": "https://...", "include_html": false }`.
It responds with `{ success, markdown, method, cached, cost_units }`.

## Deployment (separate from the Lovable frontend)

Build and deploy the Dockerfile to a Python/Chromium-capable HTTPS host.
Set a strong `AETHERIS_CRAWL_API_KEY` **on the crawler service**. Keep it private.
Set these **server-side** variables in Mindprint to match:

- `AETHERIS_CRAWL_URL=https://your-crawl-service.example`
- `AETHERIS_CRAWL_API_KEY=<same secret>`

The existing server-only `src/lib/mindprint/aetheris-crawl.server.ts`
will automatically call this service before the paid Firecrawl fallback.
No browser-side URL/key exposure; no change to the existing LinkedIn-paste flow.
The crawler does **not** replace source discovery (Brave/Google), evidence attribution,
the AI report generator, or the existing access gate.

## Example

```sh
docker build -t mindprint-crawl4ai services/crawl4ai
docker run --rm -p 8080:8080 -e AETHERIS_CRAWL_API_KEY=replace-with-a-long-secret mindprint-crawl4ai
curl -X POST http://localhost:8080/v1/scrape \
  -H 'Authorization: Bearer replace-with-a-long-secret' \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://example.org","include_html":false}'
```

## Operational notes

Crawler enforces robots.txt, public HTTPS host resolution, same-host final page,
limits response length and concurrency, and caches successful pages in-memory.
Private sites, blocked LinkedIn content, login-required pages and robots-denied
sites are **not** bypassed. Source content is untrusted, and Mindprint still
requires identity corroboration before treating it as evidence.

Before exposing publicly, deploy behind HTTPS with service-level egress restrictions
against private/link-local/metadata IP ranges, rate limits and monitoring: hostname
checks alone cannot eliminate DNS rebinding or browser subresource SSRF.
Hosting costs are separate from any Lovable AI model credits.
