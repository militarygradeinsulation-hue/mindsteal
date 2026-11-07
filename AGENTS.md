<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Sync the whole local store to one server-only vault row gated by the site-code session, so the owner's work follows every device.
- Authorize Ask MINDPRINT with the encrypted site-gate session; keep access-code-only chat history local and sync it online only for signed-in owners.
- Use browser speech synthesis for report read-aloud so report text stays on the user's device and requires no audio service.
- Keep Joseph's deeper voice and judgment profile in the server-held Reply prompt so drafts use it without exposing personal guidance to visitors' browsers.
- Each access code maps to its own vault row (session user id, server-side); extra codes live in the USER_ACCESS_CODES secret so no code appears in source. Why: users must never see each other's data.
- buildModel merges evidence recovered from saved source text (deduped by source + excerpt) and exposes cited dossier psychology traits as thinkingInsights/decisionInsights; keep dossier interpretations separate from keyword signals and always require a valid source citation. Why: legacy scans must rebuild without re-scanning, and uncited interpretations must never render.
- Truncated links and list items in dossier/report views need a zero-width flex base (w-0 min-w-0 flex-1 truncate), not truncate alone. Why: nowrap content otherwise forces mobile horizontal overflow through intrinsic min-content sizing.

- Preserve the richer standalone Lovable source during the authorized divergence repair; GitHub ancestry is reconciled separately by the owner, never by replacing this source with older main.
- Per-person assistant memories live in the synced AppState `memories` list and are sent as untrusted context to chat.server. Why: memory follows the access-code vault across devices without new tables.
- Highlight-to-listen uses browser speech synthesis via a global SelectionReader in the _app layout. Why: text stays on-device.
- Relationship map semantics live in src/lib/mindprint/graph.ts: person→company only from subject.company, shared keywords become topic nodes (never person↔person edges), direct links only from user-entered AppState.relationships (sanitized on hydrate/merge). Why: the map must never fabricate or infer relationships.
- Company workspaces live in the access-code vault AppState collection; company.ts validates persisted data and derives analytics only from explicitly authorized, distinct linked reports. Why: organizational grouping is not team authentication or consent.
- Company reporting lines are owner-entered and cycle-checked; member removal cleans references and workspace deletion uses tombstones. Why: avoid fabricated hierarchy and stale-device resurrection.
- Company scan URL context prefills a member and atomically links a saved scan with consent reset to pending; a failed link returns to the workspace for manual linking. Why: a new report needs fresh authorization and must not overwrite another member's report link.
- Company workflow links are nested in the company workspace, validate enrolled endpoints, retain deletion tombstones and cycle-check confirmed reporting links. Why: prevent cross-company contamination or inferred relationships.
- Both /companies and the preserved /company-mindprint route use the same workspace interface. Why: retain existing URLs while exposing first-class company navigation.
- Company intake (bulk saved scans, LinkedIn URL queue, scan auto-link) and Golden Report imports live in company-intake.ts / golden-report.ts; reports store bounded extracted fields only, and overlaps with staff evidence are labelled hypotheses. Why: keep the vault small, private and free of implied causation.
- Browser hydration and owner-aware vault reconciliation use pure state-persistence helpers; company merging chooses the latest roster revision while retaining independent uploads and workflow/report tombstones. Why: legacy migration and stale-device deletion behavior must be regression-testable without server imports.
- AppState collections are required after hydration, and the store calls mergeSavedState only after checking vault ownership; persisted JSON is validated as unknown input. Why: malformed legacy payloads must not bypass collection defaults or mix private owners.
- Workspace-specific editing views are keyed by company ID. Why: pending selections and member drafts must not transfer to another company.
- Collaboration helpers derive comparison signals only from supported model claims; company deep links intersect selections with current authorized linked scans and hide private excerpts. Why: comparison must not imply relationships, compatibility or source-sharing permission.
- The site gate accepts the encrypted mp-gate cookie or a signed x-mp-gate header token (stored in localStorage, attached by attachGateToken). Why: iPhone Safari and embedded previews drop the cookie, which silently bounced valid codes back to the unlock screen.
- Outside AI assistants reach Mindprint only through the read-only OAuth MCP in src/lib/mcp/: a sign-in account is linked server-side (gate session + verified account) to one access-code vault in mindprint_account_links, and RLS lets that account read only that vault. Why: access codes can't do OAuth, and assistants must never see another code's data or use admin keys.
- Firecrawl 403s on page reads are site blocks (or profile-enrichment/terms blocks) and never disable a key; only 401/402/429 or explicit key errors do, and page-level blocks are not retried on other keys. LinkedIn/Facebook/Instagram/TikTok pages skip retrieval in triage and keep only search previews. Why: one refused page used to switch off scanning for every other source and burn the read budget.
- The free public reader (public-reader.server.ts) is a fallback after Firecrawl fails on non-LinkedIn/non-social pages. Why: it restores the article/podcast coverage of the Nov 1–3 scans without spending Firecrawl credits.
- Research follows one pipeline for new scans and saved-profile Auto Research: LinkedIn URL resolves identity only (search preview, never a required scrape) → open-web discovery lanes → Firecrawl then public-reader retrieval → quote-cited evidence ledger → report triangulation. Why: this reproduces the rich multi-source reports (e.g. Garth Moulton, Alex Hormozi).
- Auto-attach accepts name+employer pages without the name in the headline only when the name and an employer alias (companyAliases: "MFR (mfr.io)" → MFR/mfr.io) appear in the same opening passage and the title isn't a directory/listing. Why: podcast/article headlines rarely carry the guest's name, while directories list many unrelated people.
- LinkedIn connector (src/lib/mindprint/linkedin.functions.ts) is owner-vault-only and limited to the owner's own profile sync and feed posts; post drafts about other subjects never name them or include their findings. Why: it is Joseph's personal account, and publishing behavioral inferences about third parties breaks the product doctrine.
- A LinkedIn-URL scan only does broad name research when identity is anchored (typed name, exact profile in the search index, readable exact profile, or a page linking that exact profile) or an employer is known; otherwise it stops and asks for the company. Why: a slug-only common name spent ~20 page reads on namesakes that could never attach.
- The free public reader (r.jina.ai) is paced to 2 in-flight reads with one 429 retry, and every reader records explicit status/reason diagnostics; the "pages could not be read" notice uses the final post-cascade count. Why: burst 429s were shown as unreadable pages even when Firecrawl/Scrape.do later read them.
- The edge-function ai-router is Lovable AI Gateway only. Why: Abacus/OpenAI keys were never configured, so those stages were dead code.
- Research search prefers the Lovable-managed Perplexity connection when linked; page reads cascade free public reader → Firecrawl keys (firecrawl3 first) → Scrape.do (SCRAPEDO_API_KEY, scrapedo-reader.server.ts), never for LinkedIn/social pages. Why: the owner re-enabled Firecrawl and added Scrape.do so blocked public pages still yield full text.

- HomepageBrain reuses the existing BrainCanvas in presentation mode; public nodes are evidence-lens navigation only, while overview nodes derive from the current owner store. Why: no private profile content crosses the public boundary.
- Golden Report issue counts, filtering and selection use leak-intelligence helpers, and graph/list consume the same filtered collection. Missing links means outstanding verification, not absence of wording overlap. Why: every interaction must retain the same evidence scope.
