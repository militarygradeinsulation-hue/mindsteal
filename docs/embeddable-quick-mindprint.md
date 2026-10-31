# Embed the public Mindprint homepage scanner

This is Mindprint's **public homepage scanner**, not the protected workspace scan.
Visitors do not need a Mindprint access code.

Paste into any site's custom HTML/code section:

    <div style="width:100%;max-width:1100px;margin:0 auto;">
      <iframe
        src="https://mindsteal.lovable.app/embed/mindprint"
        title="Mindprint by Aetheris | Free LinkedIn Scan and Quick Mindmap"
        loading="lazy"
        referrerpolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-forms allow-same-origin allow-popups"
        style="display:block;width:100%;height:1000px;border:1px solid #845536;border-radius:12px;background:#080808;"
      ></iframe>
      <p style="font:12px/1.6 Arial,sans-serif;color:#777;text-align:center;margin-top:9px;">
        If this website blocks embedded content,
        <a href="https://mindsteal.lovable.app/embed/mindprint" target="_blank" rel="noopener noreferrer">
          open the Mindprint scanner
        </a> in a new tab.
      </p>
    </div>

## Flow

1. Visitor submits a LinkedIn personal profile URL and confirms authorization
   to analyze and save the professional material.
2. Both the homepage and the embed use the SAME server-side public Mindprint
   scan. Publicly attributable sources are fetched where available; private
   LinkedIn data is never claimed.
3. It displays the free preview and a six-branch visual mindmap for
   Communication, Thinking, Decisions, Trust, Priorities and Leadership.
   Map nodes show attributable evidence or missing coverage.
4. The server automatically saves sufficient source-backed submissions into
   the owner's real private Mindprint library, folder Website submissions,
   tagged website-embed and needs-review.
5. Existing people are not overwritten: matching LinkedIn URLs are deduped.
6. When public text is insufficient, visitors may paste authorized profile
   writing, clearly labeled user-provided. No unsupported personality claims.
7. The $20 full report checkout remains optional and is available only when
   sufficient independent material supports a full report.

## Protections and limitations

- Per-IP and per-profile 24-hour scan quotas are shared with the homepage.
- A separate global daily intake cap prevents flooding the owner vault.
- Only server code can write the private vault; there are no keys in the embed.
- New records are quarantined with a needs-review tag.
- An optimistic version check avoids concurrent public scan writes overwriting
  each other. The existing workspace's separate save flow still has its own
  concurrency limitations.
- A scan shows Saved only after the server confirms the cloud write.
- Unsourced scans show the free preview but are not automatically saved.
- Visitors can use the full report upgrade independently of the saved record.
- Browsers or external hosts may block third-party iframes; the new-tab link
  is an important fallback.
