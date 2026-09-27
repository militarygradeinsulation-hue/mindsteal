# Make Ask MINDPRINT follow the access-code unlock

## Outcome
Entering the site access code once will also unlock the person assistant. The assistant will use the currently open person’s MINDPRINT evidence without asking for a separate account login.

## Changes
- Reuse the existing encrypted access session to authorize assistant requests securely on the server.
- Remove the assistant’s blocking sign-in screen for access-code-unlocked visitors.
- Keep each person’s conversation in this browser when no account is signed in.
- Preserve online conversation syncing for signed-in accounts, without making sign-in mandatory.
- Keep conversations separated by person and continue sending only bounded professional evidence to the assistant.
- Update the project rules and roadmap to reflect the access-code-first behavior.

## Verification
- Enter the access code, open a saved person, ask the assistant a question, and confirm an answer streams without another login.
- Refresh the person page and confirm the conversation remains available in the same browser.
- Confirm an invalid or missing access session cannot call the assistant.
- Check desktop and mobile assistant layouts, then confirm the project builds cleanly.

## Technical details
The existing encrypted, HTTP-only site session will be checked by the assistant endpoint. Signed-in users retain owner-scoped cloud history; access-code-only users use browser-local history because a shared code does not establish a unique account identity.
