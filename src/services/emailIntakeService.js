import { getSupabaseClient } from '../lib/supabaseClient';

function formatMissingTableError(err) {
  const msg = String(err?.message || err || '');
  if (msg.includes('facility_email_messages') && (msg.includes('schema cache') || msg.includes('does not exist'))) {
    return new Error(
      'Email Intake tables are not created in Supabase yet. Open Supabase SQL Editor and run: 1) supabase/migrations/20261211_email_intake.sql, then 2) supabase/EMAIL_AI_REVIEW_SETUP.sql.'
    );
  }
  if (msg.toLowerCase().includes('permission denied')) {
    return new Error(
      'Email tables exist, but Edge Function "email-review" is not deployed or reachable yet. Deploy email-review and email-sync on Supabase (see supabase/EMAIL_INTAKE_SETUP.md).'
    );
  }
  return new Error(msg);
}

function getStaffHeaders() {
  try {
    if (typeof window === 'undefined') return {};
    const raw = window.localStorage.getItem('abc_current_user');
    if (!raw) return {};
    const user = JSON.parse(raw);
    const headers = {};
    if (user?.id) headers['x-staff-id'] = String(user.id);
    if (user?.email) headers['x-staff-email'] = String(user.email);
    return headers;
  } catch {
    return {};
  }
}

async function fallbackDirectEmailIntake(client, action, payload = {}) {
  if (action === 'SYNC') {
    throw new Error(
      'Mailbox sync requires the Supabase Edge Functions (email-sync & email-review) to be deployed with mailbox secrets (EMAIL_SYNC_SECRET, IMAP_* / GMAIL_OAUTH_*). See supabase/EMAIL_INTAKE_SETUP.md.'
    );
  }

  if (action === 'SEND_REPLY' || action === 'SEND_NEW') {
    throw new Error(
      'Sending emails requires the Supabase Edge Function "email-review" to be deployed with SMTP_HOST / SMTP_USER / SMTP_PASSWORD (or RESEND_API_KEY) in Supabase Edge Function Secrets.'
    );
  }

  if (action === 'LIST') {
    let query = client
      .from('facility_email_messages')
      .select('*')
      .order('received_at', { ascending: false })
      .limit(100);
    if (payload.pendingOnly !== false) {
      query = query.eq('review_status', 'PENDING_REVIEW');
    }
    const { data, error } = await query;
    if (error) throw formatMissingTableError(error);
    return { messages: data || [] };
  }

  if (action === 'DETAIL') {
    const { data: message, error } = await client
      .from('facility_email_messages')
      .select('*')
      .eq('id', payload.id)
      .maybeSingle();
    if (error) throw formatMissingTableError(error);
    if (!message) throw new Error('Email conversation was not found.');

    return { message };
  }

  if (action === 'APPROVE' || action === 'DECLINE') {
    const decision = action === 'DECLINE'
      ? 'DECLINED'
      : (payload.job?.reviewAs === 'JOB_UPDATE' ? 'JOB_UPDATED' : 'JOB_CREATED');

    const { error } = await client
      .from('facility_email_messages')
      .update({
        review_status: decision,
        review_notes: String(payload.notes || '').slice(0, 2000) || null,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', payload.id);

    if (error) throw new Error(error.message);
    return { result: { decision } };
  }

  if (action === 'DRAFT_REPLY') {
    const { data: message, error: msgError } = await client
      .from('facility_email_messages')
      .select('id, sender_email, subject, rfc_message_id, reference_headers, direction')
      .eq('id', payload.id)
      .maybeSingle();

    if (msgError) throw new Error(msgError.message);
    if (!message) throw new Error('Email conversation was not found.');
    if (message.direction !== 'INBOUND') {
      throw new Error('Reply drafts can only be made for incoming messages.');
    }

    const recipient = String(payload.recipientEmail || message.sender_email || '').trim().toLowerCase();
    const subject = String(payload.subject || `Re: ${message.subject || ''}`).trim().slice(0, 500);
    const replyBody = String(payload.bodyText || '').trim().slice(0, 30000);
    if (!recipient || !replyBody) {
      throw new Error('A recipient and reply message are required.');
    }

    const references = [
      ...(Array.isArray(message.reference_headers) ? message.reference_headers : []),
      message.rfc_message_id,
    ].filter(Boolean);

    const { data: draft, error } = await client
      .from('facility_email_outbox')
      .insert({
        intake_message_id: message.id,
        recipient_email: recipient,
        subject,
        body_text: replyBody,
        in_reply_to: message.rfc_message_id,
        reference_headers: references,
        status: 'DRAFT',
      })
      .select('id, recipient_email, subject, body_text, status, created_at')
      .single();

    if (error) throw new Error(error.message);
    return { draft };
  }

  throw new Error('Unsupported email review action.');
}

export async function emailIntakeRequest(action, payload = {}) {
  const client = getSupabaseClient();
  if (!client) throw new Error('Connect the console to Supabase before opening Mail Intake.');

  try {
    const { data, error } = await client.functions.invoke('email-review', {
      headers: getStaffHeaders(),
      body: { action, ...payload },
    });
    if (!error && !data?.error) {
      return data;
    }

    let detail = data?.error || '';
    if (error && !detail) {
      try {
        const response = error.context;
        const body = response?.json ? await response.json() : null;
        detail = body?.error || '';
      } catch { }
    }

    if (detail) {
      const edgeError = new Error(detail);
      edgeError.fromEdgeFunction = true;
      throw edgeError;
    }

    // Fall back to direct Supabase table access when Edge Functions are not deployed or unreachable.
    return await fallbackDirectEmailIntake(client, action, payload);
  } catch (err) {
    if (err?.fromEdgeFunction || (action === 'SYNC' && err?.message?.includes('Mailbox sync requires'))) {
      throw err;
    }
    return await fallbackDirectEmailIntake(client, action, payload);
  }
}

export const listEmailIntakeMessages = (pendingOnly = true) => emailIntakeRequest('LIST', { pendingOnly });
export const getEmailIntakeMessage = (id) => emailIntakeRequest('DETAIL', { id });
export const syncEmailMailboxes = () => emailIntakeRequest('SYNC');
export const approveEmailIntake = (id, job, notes = '') => emailIntakeRequest('APPROVE', { id, job, notes });
export const declineEmailIntake = (id, notes = '') => emailIntakeRequest('DECLINE', { id, notes });
export const saveEmailReplyDraft = (id, bodyText, recipientEmail, subject = '') => emailIntakeRequest('DRAFT_REPLY', {
  id,
  bodyText,
  recipientEmail,
  subject,
});

export const sendEmailReply = (id, bodyText, recipientEmail, subject = '') => emailIntakeRequest('SEND_REPLY', {
  id,
  bodyText,
  recipientEmail,
  subject,
});

export const sendNewEmail = (recipientEmail, subject, bodyText) => emailIntakeRequest('SEND_NEW', {
  recipientEmail,
  subject,
  bodyText,
});

export function subscribeToEmailIntakeRealtime(onMailChange) {
  const client = getSupabaseClient();
  if (!client || typeof onMailChange !== 'function') return null;

  try {
    let timer = null;
    const trigger = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        onMailChange();
      }, 300);
    };

    const channelId = `email_intake_realtime_${Math.random().toString(36).slice(2, 9)}`;
    const channel = client
      .channel(channelId)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'facility_email_messages' },
        trigger
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'facility_email_outbox' },
        trigger
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      try {
        client.removeChannel(channel);
      } catch { }
    };
  } catch {
    return null;
  }
}
