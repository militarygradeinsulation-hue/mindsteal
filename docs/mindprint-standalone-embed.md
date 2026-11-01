# Dedicated Mindprint embed for Research Company

This route is the Mindprint equivalent of Aetheris's standalone Golden Report iframe.

## Embed code

```html
<iframe
  src="https://mindsteal.lovable.app/mindprint/run?embed=1"
  title="Mindprint by Aetheris — professional evidence scanner"
  width="100%"
  height="900"
  style="border:0;border-radius:8px;background:#0c0e12"
  loading="lazy"
  referrerpolicy="strict-origin-when-cross-origin"
></iframe>
```

For LinkedIn input selected initially, use \`?embed=1&mode=url\`. For the default
permitted professional writing paste input, use \`?embed=1\`.

The dedicated view uses Mindprint's existing public scan API, attribution
controls, consent requirements, three-lookup visitor limit and separate
pasted-text allowance. It displays **the scanner** before a successful scan and
**the actual six-lens report** after a successful scan. It offers **New Mindprint**
to start again inside the same frame.

No full website navigation, external sales CTAs or illustrative fake preview
appear in this embed view. The original public page at \`/embed/mindprint\`
remains available.

## Existing report limitations

Mindprint's owner-side report records are access-code and workspace protected.
The public Quick Mindprint endpoint does not issue a retrievable, shareable
report identifier. Therefore there is currently no supported equivalent to
Golden Report's \`?scan=<id>\`. Do not add a fake scan ID, expose a private vault
record, or claim anonymous access. A public, revocable, scoped share-token
service would have to be designed before old reports could be deep-linked.

The completion event transmits only \`{type:"aetheris:mindprint-completed",version:1}\`
to the pinned Research Company parent origin. No profile URL, user text,
source data, report content, or authentication token is sent to the parent.

The embedding website should avoid double nesting the iframe, may supply
an in-page fallback if third-party framing is blocked, and should verify
the origin and contentWindow of postMessage events. The backend remains
online-only and is not reproduced within the embed.
