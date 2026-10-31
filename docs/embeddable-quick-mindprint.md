# Public Quick Mindprint Report embed

Use this public scanner on any website. The URL below is **not** the access-code-protected owner workspace. Visitors can scan a profile without entering a Mindprint access code.

```html
<div style="width:100%;max-width:1100px;margin:0 auto">
  <iframe
    src="https://mindsteal.lovable.app/embed/mindprint"
    title="Mindprint by Aetheris | Public Six-Lens Quick Report"
    loading="lazy"
    referrerpolicy="strict-origin-when-cross-origin"
    sandbox="allow-scripts allow-forms allow-same-origin allow-popups"
    style="display:block;width:100%;height:1100px;border:1px solid #845536;border-radius:12px;background:#080808;"
  ></iframe>
  <p style="font:12px/1.6 Arial,sans-serif;text-align:center;margin-top:10px">
    <a href="https://mindsteal.lovable.app/embed/mindprint" target="_blank" rel="noopener noreferrer">
      Open the public Mindprint Quick Report in a new tab
    </a>
  </p>
</div>
```

## Visitor flow

1. Enter a LinkedIn profile URL and confirm ownership or permission to analyze and save the professional material.
2. The public, rate-limited `POST /api/public/mindprint?action=scan` checks attributable public sources. If insufficient, the user can paste authorized professional writing.
3. The report shows six evidence-linked lenses: Communication, Thinking, Decisions, Trust, Priorities, and Leadership. Each supported lens identifies evidence; unsupported lenses explicitly show an evidence gap.
4. It surfaces source excerpts, practical questions to test interpretations, source counts and coverage limitations, plus a user-initiated copy-summary action.
5. The existing public server-side intake saves supported scans to the owner's private research queue when successful; the page reports save status only when returned by the server.
6. On a meaningful source-backed result, the iframe sends only a completion event to the approved Aetheris website. No name, source text, links, reports or other private data are transmitted in that event.
7. Visitors can open Aetheris's combined research contact page. The free Quick Report does not require a payment or workspace access code.

## Integrity and security

- No private `checkUnlocked`, `loadVault` or `saveVault` functions run in the public component.
- Public API safeguards, source attribution and quota limits are reused; no bypass routes or client-side secret keys.
- LinkedIn URLs do not prove identity. No unsupported psychological diagnoses or hidden-thought claims.
- Browsers may block third-party iframes; always provide the standalone link.
- This free Quick Report is distinct from the separately available paid full intelligence report.
- No one should use the tool as a sole basis for hiring, promotion, termination, or other significant decisions.
