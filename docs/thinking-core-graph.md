# Mindprint Thinking Core Graph and Google discovery

## What this adds

* An interactive **Thinking graph** tab on every saved Mindprint, and the same visual in the full Intelligence Report.
* Nodes for evidence-backed thinking, decision, trust, expressed priorities, and professional friction.
* A "Why this node exists" view that quotes actual sources, shows the number of distinct sources, and describes what is unknown.
* Connectors between nodes when they cite the **same actual excerpt**. These links indicate shared evidence, not causality.
* Expanded professional social discovery with an optional Google provider and Firecrawl. Possible Facebook, Instagram, X, YouTube, GitHub, Medium, TikTok, and Substack results are displayed as **unverified candidates** and are not ingested automatically.
* A fix to the existing source-enrichment path: arbitrary name search hits are never sent to the behavioral extraction model. Only the exact LinkedIn URL and independently found pages explicitly linking that URL may be analyzed. User-supplied documents can still be added deliberately.

## Google configuration (existing customers only)

Add server-side secrets, **never client-side or to a tracked .env file**:

* `GOOGLE_SEARCH_API_KEY` - existing Google Programmable Search JSON API key
* `GOOGLE_SEARCH_ENGINE_ID` - matching Programmable Search Engine ID

If not configured, Google discovery is skipped and existing Firecrawl search still works. As of November 2026, Google has closed the JSON API to new customers and existing users must migrate by January 1, 2027. See [Google's official notice](https://developers.google.com/custom-search/v1/overview). Do not purchase a new subscription assuming this API will be available. Implement an alternative full-web-search provider before that date.

Search results are unverified leads. A reviewer must open the page, establish correct identity, and paste attributable material into the source editor. Do not use private Facebook information or infer mental health, family status, trauma, protected attributes or hidden emotional vulnerabilities from public snippets.

## Further research and anticipated situations

For stronger depth, add *real decisions and outcomes*, not only more public biography. The next expansion should distinguish:
* Observed decisions vs. stated values
* Repeated evidence from independent sources vs. duplicated excerpts
* Contradictory situations and multiple plausible explanations
* Work scenarios explicitly supplied by the subject (deadline, new role, team handoff, policy change)
* Accuracy checks: did the predicted **professional workflow response** occur?

Do not automatically predict a person's private life events or represent psychological diagnoses as ground truth.

## Verification

Run `bun install --frozen-lockfile && bunx vitest run src/lib/mindprint/thinking-graph.test.ts src/lib/mindprint/google-public-search.test.ts && bun run build && bunx tsc --noEmit`.
