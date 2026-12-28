# COG maintenance in Mindprint

Native adaptation of [COG Second Brain](https://github.com/huytieu/COG-second-brain) under its MIT license, especially the dream maintenance workflow, brain-lint quote/orphan/stale checks, memory hygiene, and consolidation. Upstream license is reproduced in `docs/licenses/COG-second-brain-MIT.txt`. The Markdown vault and COG agent prompts are not executed or imported into the production app.

## Operation

Open a saved Mindprint → Research Intelligence → COG Maintenance. The live dashboard exposes actual source eligibility, quote traceability, eligible missing excerpts, recurring textual signals, review queue, and audit runs. Clicking a check opens the source without moving the brain camera. Owner acknowledgements record review only; they do not certify a claim or delete evidence.

On the authenticated app, when its current vault is synchronized and visible, a runner checks up to three due profiles every eight seconds. Checks are due on evidence/content change or after seven days; additional recovery batches run until available candidates are exhausted or the per-profile limit is reached. Run now is available when cloud sync is ready. No calls to an external AI or memory service and no remote webpage requests are added. There is no server-side cron: closed tabs do not run maintenance. Older captures are review suggestions, not invalid facts.

The engine uses the existing identity attribution and evidence gates, recovers only new observed excerpts from saved captures, then rechecks the proposed additions. It appends a maximum of 40 per pass and stops automatically persisting recovery at 1,200 saved excerpts per profile (remaining eligible excerpts stay available in the derived index). It never rewrites or discards older evidence or citations, never promotes chat notes to evidence, and does not affect public report snapshots. A recurring textual signal requires at least three distinct canonical documents; this is not an independent-source truth claim or measured mental state. Existing contradictory evidence stays visible.

Maintenance and review history are stored as bounded metadata on the existing owner-only AppState audit list (latest 300 vault events), so the normal vault synchronization and concurrency controls apply. No new database table or policy is required. Audit history is bounded, not an unlimited archive. The app's existing learning loop continues to use owner-logged confirmed/refuted outcomes; automatic checks do not fabricate outcomes.
