# Aetheris Adaptive Intelligence Standard — Phase 1
Status: reference implementation in Mindprint.

## Operating contract
1. Understand: map a stated outcome to a bounded, inspectable intent. When multiple intents fit, present alternatives rather than claiming to know the user's preference.
2. Discover: reuse authorized profile records, verify source traceability, and separate company findings from evidence about a person. Do not generate missing facts.
3. Reason: select relevant existing passages, show coverage and explicitly disclose when a query has no matching topic.
4. Execute: render a tested, accessible set of task-specific components. Use existing app actions and permissions. No unrestricted runtime code generation, external action, model call, or provider scan occurs merely from intent selection.
5. Verify: distinguish opening a tool from a useful outcome. User feedback is the authority for completion. Corrections and revisions are measurable.

## Reference implementation
- src/lib/aetheris/intent-engine.ts is the portable deterministic routing and outcome-metric core.
- src/lib/mindprint/intent-workspace.ts defines seven domain objectives, allowed action identifiers, and source-verified context selection.
- src/components/mp/intent-workspace.tsx renders the progressive task workspace with existing design tokens, keyboard-operable controls, source links, review steps, and feedback.
- The private Mindprint profile wires these actions to meeting preparation, evidence, mind map, quick report, linked Golden Reports, public research and person conversation.
- Research requires a separate confirmation. Opening conversation only proposes a question; the user explicitly sends it. Existing access and provider configuration remain unchanged.

## Evaluation
The reference records task starts, explicit revisions, action requests, user-confirmed useful results, explicitly abandoned tasks, first-pass rate among confirmed results, and time between a reported correction and user verification. Counters and active objective category are browser-tab scoped per profile. Raw objective text, report content and conversation answers are not persisted by this planner. Existing app tools have their own storage policies.

These are behavioral interaction metrics, not scientific measures of personality, model accuracy or total enterprise ROI. An action request is not a completed task. First-pass rate among confirmed results is not a success rate across all tasks.

## Governance
Use evidence quality rather than model log probabilities as factual support. Do not infer private attributes or make consequential employment decisions about people. Do not equate company-level findings with individual responsibility. High-risk actions must be permissioned, reviewed and auditable; do not promise reversibility for irreversible actions. Respect user control over network calls and spend.

## Next phases
- Reuse this contract in additional Aetheris applications by supplying application-specific intent definitions and allowlisted action handlers.
- Add context retrieval from authorized app tools, structured execution traces, review gates, and rollback where supported.
- Add authenticated, opt-in cross-session outcome aggregation, end-to-end acceptance tests, and measured cost per useful outcome using actual provider usage.
- Validate intent recognition and task success with real users before expanding the routing engine or making marketing performance claims.

This phase is a deterministic adaptive interface, not an autonomous agent platform or an MCP integration. It makes no new infrastructure or background-processing commitments.


## Phase 2 — Context and execution reference
- `src/lib/aetheris/context-execution.ts` defines the reusable context record, explicit provenance and scope filters, and synchronous registered execution contract.
- `src/lib/mindprint/task-packet.ts` adapts the current authorized profile, verified saved passages, documented background, explicitly linked Golden Reports, and optionally selected owner notes and reminders.
- Each of the seven existing objectives now produces a real, private, task-specific text document. Three actual local steps generate execution receipts: collect, qualify, assemble.
- The user selects optional context before execution. Linked company findings and owner-entered context remain distinct from professional evidence. Other profiles' records, deleted or unlinked reports and unsafe URL schemes are excluded.
- Users inspect the document and acknowledge its limitations before copying or downloading. A changed objective or changed input invalidates the reviewed draft. Discarding only removes the draft; original data remains unchanged, and prior exports cannot be undone.
- Execution is local, synchronous and bounded. No model requests, research calls, new provider configuration, background jobs, network transfers or database changes are introduced by this module.
- The context adapter consumes Golden Reports already linked in Mindprint; this is not a new live cross-application connection. The application-independent contract can be reused for separately authorized connectors in later phases. The private draft is not persisted by this planner.
- Execution receipts report actual step completion and elapsed milliseconds, not inferred task success. Existing user-confirmed task feedback remains the authority for success. Provider costs are not metered here.


## Phase 3 — Adaptive reasoning reference
- `src/lib/aetheris/reasoning-engine.ts` provides portable, deterministic comparison of literal recorded values within a matching scope, subject and field, and allowlisted next-action recommendations.
- `src/lib/mindprint/adaptive-reasoning.ts` uses actual saved professional passages and source-linked career fields. Source metadata is resolved against the saved document, not an old citation. It flags topic coverage, source breadth, missing background, missing explicit reasons, unread previews and business-context gaps.
- Comparisons require distinct recorded sources with different literal values for a matching statement/field. They are review candidates, not confirmed contradictions or independent corroboration. Distinct URLs may share authorship; differing career dates may describe separate periods. Generic topic overlap is not treated as causation.
- The user can refine the topic and exclude or restore passages in the current workspace. The original profile, sources and report readiness remain unchanged. Exclusions and refined topic are ephemeral, not persisted in the task counters.
- The local document workflow now has four actual stages: collect, qualify, reason, assemble. It includes objective-specific gaps, selected account comparisons and proposed verification questions. Changed review inputs invalidate the previous draft.
- Recommendations use registered actions; no auto-execution or new provider usage. New research remains explicitly confirmed, and proposed questions require user sending. This version uses lexical routing and explicit comparison rules, not a general-purpose semantic reasoning model or cross-application agent network.


## Phase 4 — Intelligence View reference
- Dedicated private profile action opens a full-screen scene with eight independent layers: career and education, communication, decisions and reasons, projects and execution, professional affiliations, linked business context, source documents and investigation.
- Scene cards use saved record counts and exact saved-capture links, not estimated confidence or inferred personal relationships. A bounded, deterministic layout shows up to eight interactive records per page; D3 controls pan and zoom without continuously rebuilding the scene.
- The inspector displays captured excerpts or documented background fields, source attribution, dated metadata, related records from the same saved capture and competing recorded accounts. Company reports are explicitly linked and separate from evidence about individuals. Review prompts are not findings.
- Timeline filters use saved source dates, upload dates and source-verified period start years; these are not asserted event timestamps or proof a role was active. Undated items remain separate and optional.
- Registered local commands select layers, search saved records, filter by year, inspect a selected record's source, fit the camera, or open existing meeting and conversation tools. This is deterministic natural-language navigation, not new model-driven scene generation.
- Saved views are browser-tab scoped by profile and store only layer selections, focus and date controls. Raw commands, record text and source excerpts are not persisted by the view.
- No new provider, paid lookup, background job, location tracking, cross-profile discovery or public sharing is introduced. The initial implementation is a two-dimensional evidence workbench, not a live surveillance system or 3D simulation.
- CI verifies source scope, geometry, timeline and command parsing, plus actual Chromium desktop/mobile interactions and visual artifacts.


## Phase 4.1 — Spatial intelligence and source investigation
- Optional spatial mode projects deterministic three-dimensional record and layer coordinates onto an interactive SVG. Orbit, tilt and zoom controls update only on user interaction, with no GPU requirement or continuous render loop. The full 2D map and record pages remain available.
- The spatial graph displays at most 40 selected records and eight layer hubs. It explicitly reports the displayed subset; records are not discarded from the saved profile.
- Solid links connect records to exact saved capture nodes. Dashed links indicate visual layer membership, never social relationships, independent corroboration or causal links. Spatial distances and positions do not encode personality, influence or confidence.
- The source investigation trail links a selected record to its exact saved capture and, optionally, another record citing that capture. An absent path is reported as unavailable. A matching URL, keyword, publisher or layer does not establish a path.
- Filters remain authoritative; the operator can reveal hidden path records explicitly. The source trace is ephemeral and not uploaded or stored. Local commands select 2D or spatial mode, start a source trace or clear it. They do not invoke a model or paid lookup.
- Regression and browser checks cover camera projection, bounded graph size, capture-link integrity, path selection, desktop/mobile controls and return to the existing 2D view.
