# DataFuel scraping fallback

Set `DATAFUEL_API_KEY` in the project's server-side Lovable Cloud Secrets. Never use a VITE_ variable or commit the actual key. The adapter is disabled until the key is present. It requests Basic markdown (one credit per dispatched page), no browser or Premium upgrades and no automatic retries. Timeouts can still incur provider charges. Existing successful readers remain preferred. No scheduled scans were added. DataFuel only reads eligible public website pages; no LinkedIn or social login surfaces. Verify by running one manually authorized scan and checking its provider diagnostics. DataFuel setup: https://docs.datafuel.ai/scraping-api/authentication

Mindprint caps DataFuel at four pages per research state.