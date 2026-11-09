# Mindprint Campaign Studio

Owner workspace: `/campaigns` (also linked under Integrations).

## Offer

The page calls this **Free Intelligence Outreach**: no-cost, evidence-backed report previews for businesses. This offer is distinct from the paid Golden Report packages and the transactional delivery of a report someone requested.

A no-cost offer sent to prospects can still be commercial outreach. Resend requires a permitted audience. Do not upload the existing Mindprint import contact table (or the 75,785 Aetheris leads) into Resend as subscribed contacts without an applicable permission basis.

## Server configuration

Set the following **server-only** environment variables in the hosting project (not in code, browser inputs or GitHub):

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Existing Resend account, with permission to list segments and send broadcasts |
| `CAMPAIGN_FROM_EMAIL` | Sender address on a verified sending domain, e.g. `Aetheris Technology <hello@your-verified-domain>` |
| `CAMPAIGN_TEST_EMAIL` | Owner-controlled address for preview sends; cannot be overridden in the UI |
| `CAMPAIGN_POSTAL_ADDRESS` | Real physical business mailing address / compliant PO Box for sender identification |
| `CAMPAIGN_REPLY_TO` | Optional monitored reply-to address |

The app only reports booleans for readiness. It never exposes these values.

## Workflow

1. Log in with the **owner** access code.
2. Open **Campaign Studio**.
3. Select a free-intelligence email template: General CEO, Manufacturing, Professional Services or Engineering / IT. Edit and preview the copy.
4. Select an available **Resend segment with verified permission**. Imported contacts are shown only as an aggregate count and are **not synced to email audiences automatically**.
5. Save a draft. Edits reset its test status.
6. Click **Send test to my inbox**, then inspect the received email.
7. Click **Approve & launch** and confirm the selected segment is authorized. Type `SEND TO OPTED-IN SEGMENT`. Only then will the server submit the campaign to Resend.
8. Check the Resend dashboard for actual delivery, bounces, opt-outs and performance. The Mindprint UI shows `queued` after provider acceptance, not `delivered`.

Every live broadcast includes a server-appended business address and a Resend-managed unsubscribe placeholder. The sender's permission and verified mailing address must be correct; the app does not infer them from an uploaded CSV.

## Safety and troubleshooting

- A network error or ambiguous provider response locks the draft as `delivery_unknown`. Check the Resend dashboard before any retry to avoid duplicate sends.
- Explicit Resend 4xx rejections revert the draft to editable status.
- Campaign drafts and provider broadcast IDs are saved in `public.mindprint_campaigns`; the table uses RLS, has no `anon` or `authenticated` grants, and is accessed only by owner-gated server functions with the service-role key.
- Existing Lovable managed transactional email templates are not changed.
- No campaign is auto-launched on save, on page load or on contact import.
- Test emails are sent only to the configured owner inbox and may incur normal Resend usage.
- If the Resend key, verified sender or audience segment is missing, the composer still supports drafts but live sending remains disabled.

## Future expansion

To prepare one-to-one outreach to companies that have not opted into Resend, a separately authorized business mailbox integration with its own per-recipient controls, suppression handling, mailbox limits, and provider policies would be required. This studio deliberately does not abuse transactional mail delivery for prospecting.
