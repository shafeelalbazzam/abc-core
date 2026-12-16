# Email conversations and AI work-order review

## What this implements

- Monitors the shared mailboxes `shafeel.albazzam@gmail.com` (Gmail) and `shafeel@albazzam.ae` (IMAP at `mail.albazzam.ae`).
- Reads incoming and sent messages, keeps attachments in a private Supabase Storage bucket, and uses Gemini to detect language, OCR supported image/PDF attachments, summarize the mail, and suggest a new work order or an update to an explicitly referenced one.
- Keeps every incoming message in `PENDING_REVIEW`. The AI never creates or changes a work order by itself. An authorized admin, facilities manager, or coordinator edits the suggestion and approves it; the approval then writes the change atomically. Sent messages are recorded for conversation context but cannot mutate a job.
- Provides an Email Conversations inbox with search, attachment inspection, OCR text, AI reply drafts, voice dictation, and a 60-second foreground inbox check. New incoming mail triggers a toast and an assistant announcement. The global assistant also accepts typed or spoken multilingual requests, answers from jobs visible to the signed-in role, opens quotation drafts, and can navigate to mail review.

The current mailbox connection is for these two shared company inboxes. It does not automatically grant access to every staff member's personal mailbox. Per-user Gmail/Outlook connections need their own provider OAuth app and each user must consent to mailbox access.

## Apply the database setup

Use the Supabase SQL Editor for the project that already contains the Facilities tables:

1. Run `migrations/20261211_email_intake.sql` once to create the private mail tables and storage bucket.
2. Run `EMAIL_AI_REVIEW_SETUP.sql`. It adds the sync cursor fields, private access grants, role-reviewed RPC, and directory matching for cluster, building, flat, category, and problem names.

Do not run `supabase-schema.sql` over production just to enable mail; that file is the broad initial schema and includes legacy policies. The email setup scripts are the limited changes for this feature.

The reviewer Edge Function verifies the current Supabase Auth session and the matching active `team_members.auth_user_id` record. It allows Admin, Facilities Manager, and Coordinator roles. If those staff accounts are not linked yet, complete the project's staff Auth linking once before using the review inbox.

## Configure server secrets

In Supabase Dashboard → Edge Functions → Secrets, add the following. These values belong only in Supabase server secrets; never put passwords, OAuth tokens, or service keys in the browser, `VITE_*` environment variables, app settings, or chat.

```text
EMAIL_SYNC_SECRET=<generate a long random secret>
GEMINI_API_KEY=<server-side Gemini API key>
GEMINI_MODEL=gemini-3.5-flash-lite

IMAP_MAILBOX=shafeel@albazzam.ae
IMAP_HOST=mail.albazzam.ae
IMAP_USERNAME=<mailbox username confirmed by your mail host>
IMAP_PASSWORD=<mailbox password or app password>
IMAP_PORT=<mail host confirmed port; code defaults to 993>
IMAP_TLS=true

GMAIL_MAILBOX=shafeel.albazzam@gmail.com
GMAIL_OAUTH_CLIENT_ID=<Google OAuth client ID>
GMAIL_OAUTH_CLIENT_SECRET=<Google OAuth client secret>
GMAIL_OAUTH_REFRESH_TOKEN=<refresh token for this Gmail mailbox>
```

Before creating a Gmail refresh token, enable Gmail API in the Google Cloud project and authorize `gmail.readonly` with offline access for the named mailbox. Use an Internal consent-screen audience for an organization-owned Google Workspace project where applicable; otherwise complete Google's verification requirements. An External OAuth app left in Testing issues Gmail-scope refresh tokens that expire after seven days, so it is not suitable for unattended production polling. See [Google OAuth refresh-token limits](https://developers.google.com/identity/protocols/oauth2#expiration) and [OAuth consent-screen setup](https://developers.google.com/workspace/guides/configure-oauth-consent).

The first sync imports up to 50 recent messages from the last 30 days. Later syncs use Gmail History IDs and process up to 30 changed messages per run. The IMAP mailbox uses its Inbox and Sent folders. Confirm the corporate IMAP port/TLS mode with the mail host; the code defaults to port 993 with TLS.

The mail worker uses `gemini-3.5-flash-lite` by default. Google lists `gemini-2.5-flash` as retired with API requests routed to this replacement after December 1, 2026. Your Google AI Pro web subscription does not automatically change the Gemini API key's project tier; confirm billing and rate limits for the Google project that issued `GEMINI_API_KEY`.

## Deploy the functions

Install and authenticate the Supabase CLI, link this workspace to the correct project ref, then deploy both functions:

```powershell
supabase login
supabase link --project-ref <your-project-ref>
supabase functions deploy email-sync --project-ref <your-project-ref>
supabase functions deploy email-review --project-ref <your-project-ref>
```

`email-sync` has `verify_jwt = false` because it performs its own authorization: either a signed-in, role-checked reviewer or the private `x-email-sync-secret`. The review API keeps normal JWT verification and checks staff role server-side. Do not remove those checks.

## Schedule mailbox polling

Manual sync is available from Facilities → Email Conversations → Sync mail. For background sync, enable the `pg_cron`, `pg_net`, and Vault extensions in Supabase. In the SQL Editor, store the project URL, public/publishable API key, and the same generated `EMAIL_SYNC_SECRET` used in Edge Function secrets in Vault:

```sql
select vault.create_secret('https://<project-ref>.supabase.co', 'mail_project_url');
select vault.create_secret('<publishable-or-anon-api-key>', 'mail_public_api_key');
select vault.create_secret('<same-value-as-EMAIL_SYNC_SECRET>', 'mail_sync_secret');
```

Then schedule the poller every five minutes:

```sql
select cron.schedule(
  'poll-company-mailboxes',
  '*/5 * * * *',
  $$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'mail_project_url') || '/functions/v1/email-sync',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_public_api_key'),
        'x-email-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_sync_secret')
      ),
      body := '{}'::jsonb
    );
  $$
);
```

Use a new random value for `EMAIL_SYNC_SECRET`, not your Supabase service-role key. Do not put the service-role key in a cron query. This uses Supabase's Vault-backed `pg_cron` + `pg_net` scheduling pattern.

The app inbox checks for new review items every minute while the Email Conversations page is open. The background schedule still runs if nobody has the app open.

## Verify setup

1. Sign in as an active linked Admin/Manager/Coordinator.
2. Open Facilities → Email Conversations and choose **Sync mail**.
3. Check the Edge Function logs if either mailbox reports an error. Confirm the sender, body, attachment preview/OCR, AI summary, and suggested fields.
4. Edit the suggested location/category/problem as needed, choose create or update, and approve. Confirm the resulting work order and linked directory IDs in the console.
5. Open **All activity** to see sent messages. Prepare a reply and save it as a draft.

## What still requires mail-host setup

Replies are saved to the private outbox as `DRAFT`; this code does not send email. To enable actual sending, the mail provider must confirm its SMTP submission host, port, TLS mode, authenticated mailbox, and app password. Add a server-only sender function and an explicit send/approval action after those details are confirmed. Do not paste credentials into chat.

The project files are ready, but the database scripts, Edge Functions, OAuth app, mailbox credentials, and scheduled job must be configured in your Supabase/Google/mail-host accounts before the live mailbox starts syncing.
