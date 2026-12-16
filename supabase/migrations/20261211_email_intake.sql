-- Private email intake for Gmail, Outlook and IMAP facilities requests.
-- Mailbox credentials are stored in server-side secrets, never in app_settings.

CREATE TABLE IF NOT EXISTS public.facility_email_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_provider TEXT NOT NULL DEFAULT 'IMAP'
    CHECK (source_provider IN ('GMAIL', 'OUTLOOK', 'IMAP')),
  provider_message_id TEXT,
  mailbox_email TEXT,
  rfc_message_id TEXT NOT NULL UNIQUE,
  thread_id TEXT,
  in_reply_to TEXT,
  reference_headers TEXT[] NOT NULL DEFAULT '{}',
  sender_email TEXT NOT NULL,
  sender_name TEXT,
  recipient_email TEXT,
  subject TEXT NOT NULL DEFAULT '(no subject)',
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  body_text TEXT NOT NULL DEFAULT '',
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  classification TEXT NOT NULL DEFAULT 'NEEDS_REVIEW'
    CHECK (classification IN ('NEW_REQUEST', 'JOB_UPDATE', 'OTHER', 'NEEDS_REVIEW')),
  ai_summary TEXT,
  suggested_job JSONB NOT NULL DEFAULT '{}'::jsonb,
  linked_job_id TEXT REFERENCES public.jobs(id) ON DELETE SET NULL,
  review_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW'
    CHECK (review_status IN ('PENDING_REVIEW', 'APPROVED', 'DECLINED', 'JOB_CREATED', 'JOB_UPDATED')),
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.facility_email_messages
  ADD COLUMN IF NOT EXISTS source_provider TEXT NOT NULL DEFAULT 'IMAP',
  ADD COLUMN IF NOT EXISTS provider_message_id TEXT,
  ADD COLUMN IF NOT EXISTS mailbox_email TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_facility_email_provider_message
  ON public.facility_email_messages (source_provider, provider_message_id)
  WHERE provider_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_facility_email_messages_review
  ON public.facility_email_messages (review_status, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_facility_email_messages_thread
  ON public.facility_email_messages (thread_id);
CREATE INDEX IF NOT EXISTS idx_facility_email_messages_job
  ON public.facility_email_messages (linked_job_id);

CREATE TABLE IF NOT EXISTS public.facility_email_mailbox_state (
  mailbox TEXT PRIMARY KEY,
  last_uid BIGINT NOT NULL DEFAULT 0,
  last_checked_at TIMESTAMPTZ,
  last_error TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.facility_email_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  intake_message_id UUID NOT NULL REFERENCES public.facility_email_messages(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_text TEXT NOT NULL,
  in_reply_to TEXT,
  reference_headers TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'QUEUED', 'SENT', 'FAILED', 'CANCELLED')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sent_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_facility_email_outbox_status
  ON public.facility_email_outbox (status, created_at DESC);

-- Email content must remain inaccessible to the app's public/anonymous client.
-- The trusted server worker uses the Supabase service role; authenticated app
-- access is added only after the console's user authentication is secured.
ALTER TABLE public.facility_email_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_email_mailbox_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_email_outbox ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.facility_email_messages FROM anon, authenticated;
REVOKE ALL ON TABLE public.facility_email_mailbox_state FROM anon, authenticated;
REVOKE ALL ON TABLE public.facility_email_outbox FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.facility_email_messages TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.facility_email_mailbox_state TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.facility_email_outbox TO service_role;

-- Store original attachments privately; no client-facing object policies are added.
INSERT INTO storage.buckets (id, name, public)
VALUES ('facility-email-attachments', 'facility-email-attachments', false)
ON CONFLICT (id) DO UPDATE SET public = false;

ALTER TABLE public.facility_email_messages REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'facility_email_messages'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.facility_email_messages;
  END IF;
END $$;
