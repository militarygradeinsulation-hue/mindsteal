# Embed the private Mindprint Quick Mindmap on another site

Paste the following HTML into a custom HTML/code element on any site that allows iframes:

    <div style="width:100%;max-width:980px;margin:0 auto;">
      <iframe
        src="https://mindsteal.lovable.app/embed/mindprint"
        title="Mindprint by Aetheris | LinkedIn Quick Mindmap"
        loading="lazy"
        referrerpolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-forms allow-same-origin allow-popups"
        style="display:block;width:100%;height:940px;border:1px solid #845536;border-radius:12px;background:#090909;"
      ></iframe>
      <p style="font:12px/1.6 Arial,sans-serif;color:#777;text-align:center;margin-top:9px;">
        Already have Mindprint access? If the embedded login is blocked by your browser,
        <a href="https://mindsteal.lovable.app/embed/mindprint" target="_blank" rel="noopener noreferrer">
          open the Mindprint scanner in a new tab
        </a>.
      </p>
    </div>

## Flow

1. The scanner requires a valid Mindprint access code. The private workspace is protected; an unrelated public visitor cannot add records to an owner's library.
2. The visitor confirms permission to process and save the professional profile, then provides a LinkedIn profile URL.
3. Existing Mindprint server-side public-source enrichment searches attributable professional material, matching the exact LinkedIn profile. LinkedIn may limit access; no access to private LinkedIn data is claimed.
4. Optional authorized pasted writing is marked user-provided, not independently verified.
5. The mindmap uses six evidence-backed professional dimensions and shows source references plus data gaps. Nothing is invented when evidence is thin.
6. A successful scan is automatically saved to the signed-in person's existing Mindprint cloud vault under Website submissions, using existing Mindprint server functions. Existing profile URLs are not duplicated. The user sees a confirmation only after saveVault returns success.
7. The saved profile is available in the Mindprint library. For a session opened elsewhere, refresh the Mindprint library to read the current cloud state.

## Operations and constraints

- No service-role key or AI provider secret appears in the embed HTML.
- Embedding an access-code-protected application in a third-party frame may be restricted by browser third-party-storage or the site's Content Security Policy. The snippet includes an open-in-new-tab fallback.
- This is for people who are authorized to use Mindprint; it is not an anonymous public intake endpoint into a private vault.
- The enrichment call may use Firecrawl / Lovable AI credits already configured in the Mindprint deployment.
- Changing the iframe height is safe; keep the exact src origin and path.
