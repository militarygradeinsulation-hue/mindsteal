# Mindprint Forensic Casebook

## Purpose

The Forensic Casebook investigates **observable professional decisions and language** using
evidence provenance, duplicate detection, alternative explanations, a consistency
matrix, temporal reconstruction, and questions designed to distinguish competing accounts.

This is an **investigative aid, not a mental health test, lie detector, or a means to uncover
private vulnerability or the complete psychological truth of a stranger**.

## Where to find it

* Saved Mindprint: **Forensic casebook** tab alongside the Thinking Graph.
* Full Intelligence Report: **Forensic Casebook** section after the Thinking Core Graph.

## Modules

1. **Evidence provenance / source integrity:** Display each source's kind, saved date,
   public URL (when present), length, observation type and missing information.
   A URL proves the location of a page, not the authorship of its contents.
2. **SHA-256 export:** Client-side browser export calculates SHA-256 of the saved
   source text and includes the casebook. This makes later text-version comparisons
   possible. It does not prove the material was originally published on that date.
   The casebook JSON may contain private source excerpts, so store it securely.
3. **Corroboration audit:** Collapse identical excerpts even when reposted on other
   domains. Distinguish independently attributable source URLs from unverified
   user-entered materials. Domain count is a limited breadth measure, not a
   guarantee of independent reporting.
4. **Competing hypotheses:** Compare four broad explanations for professional
   communication: evidence, accountability, uncertainty, and collaboration.
   An excerpt can be compatible with several; low diagnosticity is displayed
   rather than silently selecting a winner.
5. **Consistency matrix:** Each excerpt indicates whether it matches none,
   one or multiple of the explanations. This is ACH-inspired but **not a
   likelihood calculation**, causal model or scientifically validated score.
6. **Timeline reconstruction:** Sort source publication dates and saved
   Mindprint snapshots while preserving the distinction between publication
   dates and dates of events mentioned inside a document.
7. **Investigative questioning:** Generate concrete, non-leading questions
   whose answers could differentiate alternative professional explanations.
8. **Limitations:** Show duplicate excerpts, missing provenance, unlinked
   records, thin evidence and unresolved tensions explicitly.

## Research opportunities

Possible later enhancements:

* Source-aware claim registry with independent source families
  (original article, syndicated mirror, quotations referencing original);
* Contradiction review with manual cross-corroboration;
* Verified decision/outcome timeline, separate from source dates;
* Subject-volunteered work context and anonymized collaboration feedback;
* Multiple-hypothesis revision after actual recorded decisions;
* Time-bounded verification and user-controlled rescans;
* Cross-report comparison of professional evidence, with authorization and
  minimal sensitive data exposure.

## Verification

Run:

`bun install --frozen-lockfile`
`bunx vitest run src/lib/mindprint/forensic-casebook.test.ts`
`bun run build`
`bunx tsc --noEmit`

Deployment requires the normal GitHub -> Lovable sync and explicit publish.
