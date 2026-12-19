import nodemailer from 'npm:nodemailer@6.9.16';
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

    async function sendOutboundEmail(opts: {
      recipient: string;
      subject: string;
      bodyText: string;
      parentMessage?: any;
    }) {
      const { recipient, subject, bodyText, parentMessage } = opts;
      const smtpHost = (Deno.env.get('SMTP_HOST') || Deno.env.get('IMAP_HOST') || '').trim();
      const smtpUser = (Deno.env.get('SMTP_USER') || Deno.env.get('IMAP_USERNAME') || Deno.env.get('IMAP_MAILBOX') || '').trim();
      const smtpPass = Deno.env.get('SMTP_PASSWORD') || Deno.env.get('IMAP_PASSWORD') || '';
      const smtpPort = Number((Deno.env.get('SMTP_PORT') || '465').trim());
      const smtpFrom = (Deno.env.get('SMTP_FROM') || smtpUser || parentMessage?.mailbox_email || '').trim();
      const resendKey = (Deno.env.get('RESEND_API_KEY') || '').trim();

      if (!resendKey && (!smtpHost || !smtpUser || !smtpPass)) {
        return jsonResponse({
          error: 'Mail sending requires SMTP_HOST / SMTP_USER / SMTP_PASSWORD (or RESEND_API_KEY) in Supabase Edge Function Secrets.',
        }, 503);
      }

      const references = parentMessage
        ? [...(Array.isArray(parentMessage.reference_headers) ? parentMessage.reference_headers : []), parentMessage.rfc_message_id].filter(Boolean)
        : [];

      let providerMessageId = '';
      if (smtpHost && smtpUser && smtpPass) {
        const transporter = nodemailer.createTransport({
          host: smtpHost,
          port: smtpPort,
          secure: smtpPort === 465,
          auth: { user: smtpUser, pass: smtpPass },
        });
        const info = await transporter.sendMail({
          from: smtpFrom || smtpUser,
          to: recipient,
          subject,
          text: bodyText,
          inReplyTo: parentMessage?.rfc_message_id || undefined,
          references: references.length ? references : undefined,
        });
        providerMessageId = info?.messageId || `<mail-${Date.now()}@albazzam>`;
      } else if (resendKey) {
        const resendFrom = (Deno.env.get('RESEND_FROM') || smtpFrom || 'onboarding@resend.dev').trim();
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: resendFrom, to: [recipient], subject, text: bodyText }),
        });
        const resJson = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(resJson?.message || 'Resend API failed to send email.');
        providerMessageId = `<${resJson?.id || Date.now()}@resend>`;
      }

      const nowIso = new Date().toISOString();
      await admin.from('facility_email_outbox').insert({
        intake_message_id: parentMessage?.id || null,
        recipient_email: recipient,
        subject,
        body_text: bodyText,
        in_reply_to: parentMessage?.rfc_message_id || null,
        reference_headers: references,
        status: 'SENT',
        sent_at: nowIso,
        created_by: staff.authUserId,
      });

      const finalMsgId = providerMessageId || `<sent-${Date.now()}-${Math.random().toString(36).slice(2)}@albazzam>`;
      await admin.from('facility_email_messages').insert({
        source_provider: 'IMAP',
        mailbox_email: smtpFrom || parentMessage?.mailbox_email || smtpUser,
        rfc_message_id: finalMsgId,
        thread_id: parentMessage?.thread_id || parentMessage?.rfc_message_id || finalMsgId,
        in_reply_to: parentMessage?.rfc_message_id || null,
        reference_headers: references,
        direction: 'OUTBOUND',
        sender_email: smtpFrom || parentMessage?.mailbox_email || smtpUser || 'support@albazzam.ae',
        sender_name: staff.name || 'Al Bazzam Facilities',
        recipient_email: recipient,
        subject,
        received_at: nowIso,
        body_text: bodyText,
        classification: 'OTHER',
        review_status: 'OBSERVED',
      });

      return jsonResponse({ sent: true, messageId: finalMsgId });
    }

    if (action === 'SEND_NEW') {
      const recipient = String(body.recipientEmail || '').trim().toLowerCase();
      const subject = String(body.subject || '(no subject)').trim().slice(0, 500);
      const bodyText = String(body.bodyText || '').trim().slice(0, 30000);
      if (!recipient || !bodyText) return jsonResponse({ error: 'Recipient email and message are required.' }, 400);
      return await sendOutboundEmail({ recipient, subject, bodyText });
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

    if (action === 'DRAFT_REPLY' || action === 'SEND_REPLY') {
      const { data: message, error: messageError } = await admin.from('facility_email_messages')
        .select('id, sender_email, recipient_email, mailbox_email, subject, rfc_message_id, reference_headers, direction, thread_id')
        .eq('id', messageId).maybeSingle();
      if (messageError) throw new Error(messageError.message);
      if (!message) return jsonResponse({ error: 'Email conversation was not found.' }, 404);
      const defaultRecipient = message.direction === 'OUTBOUND' ? message.recipient_email : message.sender_email;
      const recipient = String(body.recipientEmail || defaultRecipient || '').trim().toLowerCase();
      const subject = String(body.subject || `Re: ${message.subject || ''}`).trim().slice(0, 500);
      const replyBody = String(body.bodyText || '').trim().slice(0, 30000);
      if (!recipient || !replyBody) return jsonResponse({ error: 'A recipient and reply message are required.' }, 400);
      const references = [...(Array.isArray(message.reference_headers) ? message.reference_headers : []), message.rfc_message_id].filter(Boolean);

      if (action === 'DRAFT_REPLY') {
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

      return await sendOutboundEmail({ recipient, subject, bodyText: replyBody, parentMessage: message });
    }

    return jsonResponse({ error: 'Unsupported email review action.' }, 400);
  } catch (error) {
    console.error('Email review function error:', getErrorMessage(error));
    return jsonResponse({ error: getErrorMessage(error) }, 500);
  }
});
