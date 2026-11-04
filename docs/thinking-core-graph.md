# Mindprint Thinking Core Graph and public discovery

## What this adds

* An interactive **Thinking graph** tab on every saved Mindprint, and the same visual in the full Intelligence Report.
* Nodes for evidence-backed thinking, decision, trust, expressed priorities, and professional friction.
* A "Why this node exists" view that quotes actual sources, shows the number of distinct sources, and describes what is unknown.
* Connectors between nodes when they cite the **same actual excerpt**. These links indicate shared evidence, not causality.
* Professional public-source discovery through the shared Firecrawl/Lovable connection. Possible Facebook, Instagram, X, YouTube, GitHub, Medium, TikTok, and Substack results are displayed as **unverified candidates** until attribution is established.
* Source enrichment requires retrieved text and identity corroboration: the exact LinkedIn profile, a page explicitly linking that profile, or a supported name/company or name/author-page match. A biography about a person does not establish authorship. User-supplied documents can still be added deliberately.

## Provider configuration

Follow [Firecrawl and Lovable research setup](firecrawl-lovable-research.md). The
server uses personal Firecrawl credentials and this project's Lovable-managed
Firecrawl connection. The existing Lovable AI key supports structured analysis.
The pure candidate/name/platform helpers live in `public-search-candidates.ts`
and contain no provider requests or secrets.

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

Run `bun install --frozen-lockfile && bunx vitest run src/lib/mindprint/thinking-graph.test.ts src/lib/mindprint/public-search-candidates.test.ts && bun run build && bunx tsc --noEmit`.
