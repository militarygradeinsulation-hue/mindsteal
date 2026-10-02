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
