# ScrapeGraphAI integration for MINDPRINT

This integration is **additive**. It never replaces Perplexity discovery, Jina Web Reader, Firecrawl, Scrape.do, the existing source triage, Golden Reports, or the Quantum Brain.

## What works with the current stack

Every successful Mindprint public research scan now:

1. Discovers candidates with the original provider chain.
2. Retrieves only selected, identity-attributed public webpages.
3. Reuses a 36-hour owner-scoped saved copy when available.
4. Produces a **Research Graph** of exact source quotes and URLs, without any additional LLM requests.
5. Runs the existing Mindprint dossier AI synthesis unchanged when configured.
6. Shows the extracted quotes with source links in the scan results.

The graph is intentionally conservative: no source excerpt, no finding. Search snippets and unrelated namesakes are not accepted. This design does not scrape restricted LinkedIn content or bypass authentication.

**Refresh behavior:** the ordinary initial scan may reuse saved public pages. **Sync & Research Again** bypasses that page cache and updates it. Source discovery can still make requests, so repeat scans are intentional, not scheduled sweeps.

## Optional original open-source ScrapeGraphAI library

The repo contains a working **adapter** for the MIT Python library. It is not a new hosted service.

- `tools/scrapegraphai_worker.py` runs `SmartScraperGraph` on **local copies of already retrieved sources**.
- `src/lib/mindprint/scrapegraph-bridge.server.ts` runs it with a 15-second hard timeout and only two selected public pages per research request.
- `src/lib/mindprint/scrapegraph-evidence.ts` checks every output quote against the original saved source before it can be displayed.
- The optional worker runs only if the deployed Node host already provides Python, `scrapegraphai`, and a local Ollama model; it makes **no managed ScrapeGraphAI API requests**.

Optional configuration on an environment with these **already installed**:
```
SCRAPEGRAPHAI_ENABLED=on
SCRAPEGRAPHAI_MODEL=ollama/llama3.2
OLLAMA_HOST=http://127.0.0.1:11434
# SCRAPEGRAPHAI_PYTHON=/absolute/path/to/python3 (only if needed)
```

If Python, its dependencies, local Ollama, or the local worker file are missing, the system uses the safe no-model Research Graph instead. Enabling this flag alone does **not** install Python, Ollama, or the library. Lovable's Node deployment does not automatically supply them. The optional worker is not claimed to be running in production unless tested.

The worker never accepts direct web URLs to browse; it receives verified page text from the existing provider chain and processes a temporary local HTML file. This prevents uncontrolled second scraping and unnecessary provider charges.

## Cache and access control

`public.mindprint_research_cache` stores public source text (up to 24,000 characters), a content fingerprint, timestamps and an expiration. It is keyed by the unlocked Mindprint owner's ID plus a SHA256 URL key. Service-role backend access only; row-level security is enabled, and `anon` and `authenticated` have no table permissions. The server never returns provider credentials or cached data to unauthenticated callers.

A missing database, failed cache read or failed ScrapeGraphAI worker **must not** cause a scan to fail.

## Verification

Tests:
```
bunx vitest run src/lib/mindprint/scrapegraph-evidence.test.ts src/lib/mindprint/research-cache.server.test.ts tests/mindprint-queued-url-load.test.ts
bun run build
```
The GitHub Actions workflow `mindprint-research-addon.yml` checks these on relevant commits.

No new service, paid subscription, browser worker, or Lovable AI building credits are required for the default extraction and cache.
