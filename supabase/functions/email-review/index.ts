import { corsHeaders, getAdminClient, getErrorMessage, jsonResponse, requireMailReviewer } from '../_shared/mail.ts';

const STORAGE_BUCKET = 'facility-email-attachments';
const SIGNED_URL_SECONDS = 10 * 60;
const admin = getAdminClient();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Use POST.' }, 405);

  try {
    const { staff, error: authError } = await requireMailReviewer(req);
    if (!staff) return jsonResponse({ error: authError }, 401);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'LIST').toUpperCase();

    if (action === 'SYNC') {
      const projectUrl = Deno.env.get('SUPABASE_URL');
      const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY');
      const syncSecret = Deno.env.get('EMAIL_SYNC_SECRET');
      if (!projectUrl || !serviceKey || !syncSecret) {
        return jsonResponse({ error: 'Deploy email-sync and configure the Supabase server and EMAIL_SYNC_SECRET values first.' }, 503);
      }
      const response = await fetch(`${projectUrl}/functions/v1/email-sync`, {
        method: 'POST',
        headers: { apikey: serviceKey, 'x-email-sync-secret': syncSecret, 'Content-Type': 'application/json' },
        body: '{}',
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) return jsonResponse({ error: result.error || 'Mailbox sync failed.' }, response.status);
      return jsonResponse(result);
    }

    if (action === 'LIST') {
      const query = admin.from('facility_email_messages')
        .select('id, source_provider, mailbox_email, direction, sender_email, sender_name, recipient_email, subject, received_at, classification, message_language, ai_confidence, ai_summary, suggested_job, linked_job_id, review_status, created_at')
      const { data, error } = body.pendingOnly === false
        ? await query.order('received_at', { ascending: false }).limit(100)
        : await query.eq('review_status', 'PENDING_REVIEW').order('received_at', { ascending: false }).limit(100);
      if (error) throw new Error(error.message);
      return jsonResponse({ messages: data || [] });
    }

    const messageId = String(body.id || '').trim();
    if (!messageId) return jsonResponse({ error: 'Email message ID is required.' }, 400);

    if (action === 'DETAIL') {
      const { data: message, error } = await admin.from('facility_email_messages').select('*').eq('id', messageId).maybeSingle();
      if (error) throw new Error(error.message);
      if (!message) return jsonResponse({ error: 'Email conversation was not found.' }, 404);
      const attachments = await Promise.all((Array.isArray(message.attachments) ? message.attachments : []).map(async (attachment: any) => {
        if (!attachment.path) return attachment;
        const { data, error: signedError } = await admin.storage.from(STORAGE_BUCKET)
          .createSignedUrl(attachment.path, SIGNED_URL_SECONDS);
        return { ...attachment, signedUrl: signedError ? '' : data?.signedUrl || '' };
      }));
      return jsonResponse({ message: { ...message, attachments } });
    }

    if (action === 'APPROVE' || action === 'DECLINE') {
      const { data, error } = await admin.rpc('review_facility_email', {
        p_email_id: messageId,
        p_reviewer_id: staff.authUserId,
        p_decision: action,
        p_job: body.job && typeof body.job === 'object' ? body.job : {},
        p_notes: String(body.notes || '').slice(0, 2000) || null,
      });
      if (error) throw new Error(error.message);
      return jsonResponse({ result: data });
    }

    if (action === 'DRAFT_REPLY') {
      const { data: message, error: messageError } = await admin.from('facility_email_messages')
        .select('id, sender_email, recipient_email, subject, rfc_message_id, reference_headers, direction')
        .eq('id', messageId).maybeSingle();
      if (messageError) throw new Error(messageError.message);
      if (!message) return jsonResponse({ error: 'Email conversation was not found.' }, 404);
      if (message.direction !== 'INBOUND') return jsonResponse({ error: 'Reply drafts can only be made for incoming messages.' }, 400);
      const recipient = String(body.recipientEmail || message.sender_email || '').trim().toLowerCase();
      const subject = String(body.subject || `Re: ${message.subject || ''}`).trim().slice(0, 500);
      const replyBody = String(body.bodyText || '').trim().slice(0, 30000);
      if (!recipient || !replyBody) return jsonResponse({ error: 'A recipient and reply message are required.' }, 400);
      const references = [...(Array.isArray(message.reference_headers) ? message.reference_headers : []), message.rfc_message_id].filter(Boolean);
      const { data: draft, error } = await admin.from('facility_email_outbox').insert({
        intake_message_id: message.id,
        recipient_email: recipient,
        subject,
        body_text: replyBody,
        in_reply_to: message.rfc_message_id,
        reference_headers: references,
        status: 'DRAFT',
        created_by: staff.authUserId,
      }).select('id, recipient_email, subject, body_text, status, created_at').single();
      if (error) throw new Error(error.message);
      return jsonResponse({ draft });
    }

    return jsonResponse({ error: 'Unsupported email review action.' }, 400);
  } catch (error) {
    console.error('Email review function error:', getErrorMessage(error));
    return jsonResponse({ error: getErrorMessage(error) }, 500);
  }
});
