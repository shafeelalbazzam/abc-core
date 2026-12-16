import React, { useEffect, useRef, useState } from 'react';
import {
  Mail, RefreshCw, Search, Clock3, UserRound, Paperclip, Sparkles,
  Check, XCircle, Send, Mic, Loader2, ExternalLink, Inbox,
} from 'lucide-react';
import {
  approveEmailIntake,
  declineEmailIntake,
  getEmailIntakeMessage,
  listEmailIntakeMessages,
  saveEmailReplyDraft,
  syncEmailMailboxes,
} from '../../services/emailIntakeService';
import { draftEmailReplyWithAI } from '../../services/aiService';

const emptyDraft = () => ({
  reviewAs: 'NEW_REQUEST',
  linkedJobId: '',
  jobNo: '',
  clusterName: '',
  building: '',
  flatNumber: '',
  floor: '',
  clientName: '',
  clientPhone: '',
  clientEmail: '',
  categoryName: '',
  problemName: '',
  servicesDetail: '',
  priority: 'Normal',
  priorityDays: 11,
  specialInstructions: '',
});

const formatDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
};

const messageKind = (message) => message.direction === 'OUTBOUND' ? 'Sent' : 'Received';

export default function EmailIntakeManager({ jobs = [], onShowToast, onJobsChanged }) {
  const [messages, setMessages] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [selected, setSelected] = useState(null);
  const [jobDraft, setJobDraft] = useState(emptyDraft);
  const [replyText, setReplyText] = useState('');
  const [replyRecipient, setReplyRecipient] = useState('');
  const [pendingOnly, setPendingOnly] = useState(true);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draftingReply, setDraftingReply] = useState(false);
  const [error, setError] = useState('');
  const [syncSummary, setSyncSummary] = useState('');
  const speechRef = useRef(null);
  const knownMessageIdsRef = useRef(null);
  const selectedIdRef = useRef('');
  const showToastRef = useRef(onShowToast);
  showToastRef.current = onShowToast;

  const loadMessages = async (preserveSelection = true, notifyNew = false, refreshDetail = true) => {
    setLoading(true);
    setError('');
    try {
      const result = await listEmailIntakeMessages(pendingOnly);
      const nextMessages = Array.isArray(result.messages) ? result.messages : [];
      const previousIds = knownMessageIdsRef.current;
      const newInbound = notifyNew && previousIds
        ? nextMessages.filter((item) => item.direction === 'INBOUND' && !previousIds.has(item.id))
        : [];
      knownMessageIdsRef.current = new Set(nextMessages.map((item) => item.id));
      setMessages(nextMessages);
      if (newInbound.length) {
        const newest = newInbound[0];
        const announcement = `New email conversation is waiting for review: ${newest.subject || newest.sender_name || newest.sender_email || 'New message'}.`;
        showToastRef.current?.({ type: 'info', message: announcement });
        window.dispatchEvent(new CustomEvent('abc_voice_assistant_reply', {
          detail: { action: 'NEW EMAIL', message: announcement },
        }));
      }
      const currentSelectedId = selectedIdRef.current;
      const nextId = preserveSelection && nextMessages.some((item) => item.id === currentSelectedId)
        ? currentSelectedId
        : nextMessages[0]?.id || '';
      setSelectedId(nextId);
      selectedIdRef.current = nextId;
      if (nextId && (refreshDetail || nextId !== currentSelectedId)) {
        await loadMessageDetail(nextId);
      } else if (!nextId) {
        setSelected(null);
      }
    } catch (loadError) {
      setError(loadError.message || 'Could not load email conversations.');
    } finally {
      setLoading(false);
    }
  };

  const loadMessageDetail = async (id) => {
    const result = await getEmailIntakeMessage(id);
    const message = result.message;
    setSelected(message);
    const suggested = message?.suggested_job && typeof message.suggested_job === 'object' ? message.suggested_job : {};
    setJobDraft({
      ...emptyDraft(),
      ...suggested,
      reviewAs: message?.classification === 'JOB_UPDATE' || message?.linked_job_id ? 'JOB_UPDATE' : 'NEW_REQUEST',
      linkedJobId: message?.linked_job_id || suggested.linkedJobId || '',
      clientName: suggested.clientName || message?.sender_name || '',
      clientEmail: suggested.clientEmail || (message?.direction === 'INBOUND' ? message.sender_email : '') || '',
      servicesDetail: suggested.servicesDetail || suggested.problemName || '',
      priorityDays: Number(suggested.priorityDays) || 11,
    });
    setReplyRecipient(message?.direction === 'INBOUND' ? message?.sender_email || '' : '');
    setReplyText('');
  };

  useEffect(() => {
    void loadMessages(false);
  }, [pendingOnly]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadMessages(true, true, false);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [pendingOnly]);

  useEffect(() => () => speechRef.current?.abort?.(), []);

  const handleSelect = async (message) => {
    setSelectedId(message.id);
    selectedIdRef.current = message.id;
    setError('');
    try { await loadMessageDetail(message.id); }
    catch (loadError) { setError(loadError.message || 'Could not open this email conversation.'); }
  };

  const handleSync = async () => {
    setSyncing(true);
    setError('');
    setSyncSummary('Checking connected mailboxes…');
    try {
      const result = await syncEmailMailboxes();
      const summary = (result.results || []).map((item) => item.error
        ? `${item.mailbox}: ${item.error}`
        : `${item.mailbox}: ${item.inserted || 0} new, ${item.duplicate || 0} already seen`).join(' · ');
      setSyncSummary(summary || 'Sync completed.');
      await loadMessages(false, true);
      onShowToast?.('Mailbox sync finished.', 'success');
    } catch (syncError) {
      setSyncSummary('');
      setError(syncError.message || 'Could not sync mailboxes.');
    } finally {
      setSyncing(false);
    }
  };

  const handleApprove = async () => {
    if (!selected) return;
    if (!String(jobDraft.servicesDetail || jobDraft.problemName || '').trim()) {
      setError('Add the reported issue before creating or updating a work order.');
      return;
    }
    if (jobDraft.reviewAs === 'JOB_UPDATE' && !jobDraft.linkedJobId) {
      setError('Select the existing work order to update.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await approveEmailIntake(selected.id, jobDraft, 'Reviewed and approved from Email Conversations.');
      const action = result.result?.decision === 'JOB_UPDATED' ? 'updated' : 'created';
      onShowToast?.(`Work order ${action} from the reviewed email.`, 'success');
      await onJobsChanged?.();
      setSelectedId('');
      selectedIdRef.current = '';
      setSelected(null);
      await loadMessages(false);
    } catch (approveError) {
      setError(approveError.message || 'Could not approve this email.');
    } finally {
      setBusy(false);
    }
  };

  const handleDecline = async () => {
    if (!selected || !window.confirm('Remove this message from the review queue?')) return;
    setBusy(true);
    setError('');
    try {
      await declineEmailIntake(selected.id, 'Declined by an authorized reviewer.');
      onShowToast?.('Email marked as reviewed.', 'success');
      setSelectedId('');
      selectedIdRef.current = '';
      setSelected(null);
      await loadMessages(false);
    } catch (declineError) {
      setError(declineError.message || 'Could not update the email review.');
    } finally {
      setBusy(false);
    }
  };

  const handleDraftReply = async () => {
    if (!selected) return;
    setDraftingReply(true);
    setError('');
    try {
      const generated = await draftEmailReplyWithAI({
        subject: selected.subject,
        bodyText: selected.body_text,
        language: selected.message_language,
      });
      setReplyText(generated);
    } catch (draftError) {
      setError(draftError.message || 'Could not prepare a reply draft.');
    } finally {
      setDraftingReply(false);
    }
  };

  const handleSaveReply = async () => {
    if (!selected || !replyText.trim()) return;
    setBusy(true);
    setError('');
    try {
      await saveEmailReplyDraft(selected.id, replyText, replyRecipient, `Re: ${selected.subject || ''}`);
      onShowToast?.('Reply saved as a draft. It has not been sent.', 'success');
      setReplyText('');
    } catch (saveError) {
      setError(saveError.message || 'Could not save this reply draft.');
    } finally {
      setBusy(false);
    }
  };

  const startReplyDictation = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Voice typing is not available in this browser. Type your reply instead.');
      return;
    }
    const recognizer = new SpeechRecognition();
    recognizer.lang = navigator.language || 'en-US';
    recognizer.interimResults = false;
    recognizer.continuous = false;
    recognizer.onresult = (event) => {
      const phrase = event.results?.[0]?.[0]?.transcript || '';
      setReplyText((previous) => `${previous}${previous ? ' ' : ''}${phrase}`);
    };
    recognizer.onerror = () => setError('Voice typing stopped. Check microphone permission or type your reply.');
    speechRef.current = recognizer;
    recognizer.start();
  };

  const filteredMessages = messages.filter((message) => {
    const term = search.trim().toLowerCase();
    return !term || [message.subject, message.sender_name, message.sender_email, message.ai_summary]
      .some((value) => String(value || '').toLowerCase().includes(term));
  });
  const isPendingInbound = selected?.direction === 'INBOUND' && selected?.review_status === 'PENDING_REVIEW';

  const updateJobField = (field, value) => setJobDraft((previous) => ({ ...previous, [field]: value }));

  return (
    <section className="min-w-0 space-y-3 text-neutral-900 dark:text-neutral-100">
      <div className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><Mail className="h-5 w-5" /></span>
          <div className="min-w-0">
            <h2 className="font-bold">Email Conversations</h2>
            <p className="text-xs text-neutral-500">Review AI-extracted requests, inspect attachments, then approve a work order change.</p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => void loadMessages(false)} disabled={loading || syncing} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-neutral-300 px-3 text-xs font-semibold hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:hover:bg-neutral-800">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button type="button" onClick={handleSync} disabled={syncing || loading} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
            {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Inbox className="h-3.5 w-3.5" />} Sync mail
          </button>
        </div>
      </div>

      {syncSummary && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">{syncSummary}</p>}
      {error && <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">{error}</div>}

      <div className="grid min-h-[68dvh] grid-cols-1 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-950 lg:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col border-b border-neutral-200 dark:border-neutral-800 lg:border-b-0 lg:border-r">
          <div className="space-y-2 border-b border-neutral-200 p-3 dark:border-neutral-800">
            <div className="flex gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900">
              <button type="button" onClick={() => setPendingOnly(true)} className={`flex-1 rounded-md px-2 py-1.5 text-[11px] font-semibold ${pendingOnly ? 'bg-white text-emerald-700 shadow-sm dark:bg-neutral-800 dark:text-emerald-300' : 'text-neutral-500'}`}>Needs review</button>
              <button type="button" onClick={() => setPendingOnly(false)} className={`flex-1 rounded-md px-2 py-1.5 text-[11px] font-semibold ${!pendingOnly ? 'bg-white text-emerald-700 shadow-sm dark:bg-neutral-800 dark:text-emerald-300' : 'text-neutral-500'}`}>All activity</button>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-neutral-400" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search email or job…" className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-emerald-500 dark:border-neutral-700 dark:bg-neutral-900" />
            </div>
          </div>
          <div className="max-h-[35dvh] flex-1 overflow-y-auto lg:max-h-none">
            {loading && !messages.length ? <p className="p-4 text-xs text-neutral-500">Loading conversations…</p> : filteredMessages.length ? filteredMessages.map((message) => (
              <button key={message.id} type="button" onClick={() => void handleSelect(message)} className={`block w-full border-b border-neutral-100 p-3 text-left transition-colors dark:border-neutral-900 ${selectedId === message.id ? 'bg-emerald-50 dark:bg-emerald-950/20' : 'hover:bg-neutral-50 dark:hover:bg-neutral-900'}`}>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] font-bold">{message.sender_name || message.sender_email || 'Unknown sender'}</span>
                  <span className="shrink-0 text-[9px] text-neutral-500">{formatDate(message.received_at)}</span>
                </div>
                <p className="truncate text-xs font-semibold">{message.subject}</p>
                <p className="mt-1 line-clamp-2 text-[11px] text-neutral-500">{message.ai_summary || 'No AI summary available.'}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[9px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">{messageKind(message)}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[9px] ${message.review_status === 'PENDING_REVIEW' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200' : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'}`}>{message.classification?.replaceAll('_', ' ') || message.review_status}</span>
                </div>
              </button>
            )) : <div className="p-6 text-center text-xs text-neutral-500">{pendingOnly ? 'No emails are waiting for review.' : 'No conversations found.'}</div>}
          </div>
        </aside>

        <div className="min-w-0 overflow-y-auto">
          {!selected ? (
            <div className="flex min-h-[48dvh] flex-col items-center justify-center gap-3 p-8 text-center text-neutral-500">
              <Mail className="h-9 w-9 opacity-40" />
              <p className="text-sm font-semibold">Choose an email conversation</p>
              <p className="max-w-sm text-xs">Use Sync mail after mailbox secrets and the email worker are configured. Incoming requests stay in this review queue until approved.</p>
            </div>
          ) : (
            <div className="space-y-4 p-3 sm:p-5">
              <div className="border-b border-neutral-200 pb-3 dark:border-neutral-800">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">{messageKind(selected)} · {selected.source_provider}</span>
                      {selected.message_language && <span className="text-[10px] text-neutral-500">{selected.message_language}</span>}
                      {selected.ai_confidence != null && <span className="text-[10px] text-neutral-500">AI confidence {Math.round(Number(selected.ai_confidence) * 100)}%</span>}
                    </div>
                    <h3 className="mt-2 break-words text-base font-bold">{selected.subject}</h3>
                    <p className="mt-1 flex items-center gap-1.5 break-all text-xs text-neutral-500"><UserRound className="h-3.5 w-3.5 shrink-0" />{selected.sender_name ? `${selected.sender_name} · ` : ''}{selected.sender_email} <span className="mx-1">→</span>{selected.recipient_email || selected.mailbox_email}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] text-neutral-500"><Clock3 className="h-3.5 w-3.5" />{formatDate(selected.received_at)}</span>
                </div>
                {selected.ai_summary && <p className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs leading-relaxed text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-100"><Sparkles className="mr-1 inline h-3.5 w-3.5" />{selected.ai_summary}</p>}
              </div>

              <article className="whitespace-pre-wrap break-words rounded-xl bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-800 dark:bg-neutral-900 dark:text-neutral-200">{selected.body_text || '(No readable text in this message.)'}</article>

              {Array.isArray(selected.attachments) && selected.attachments.length > 0 && (
                <div className="space-y-2 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
                  <h4 className="flex items-center gap-2 text-xs font-bold"><Paperclip className="h-3.5 w-3.5" />Attachments ({selected.attachments.length})</h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {selected.attachments.map((attachment, index) => (
                      <div key={`${attachment.path || attachment.filename}-${index}`} className="min-w-0 rounded-lg bg-neutral-50 p-2 dark:bg-neutral-900">
                        {attachment.signedUrl && attachment.mimeType?.startsWith('image/') && <a href={attachment.signedUrl} target="_blank" rel="noreferrer"><img src={attachment.signedUrl} alt={attachment.filename} className="mb-2 max-h-44 w-full rounded-md object-contain" /></a>}
                        <div className="flex min-w-0 items-center justify-between gap-2">
                          <span className="truncate text-[11px] font-medium">{attachment.filename || 'Attachment'}</span>
                          {attachment.signedUrl && <a href={attachment.signedUrl} target="_blank" rel="noreferrer" className="shrink-0 text-emerald-700 hover:underline dark:text-emerald-300"><ExternalLink className="h-3.5 w-3.5" /></a>}
                        </div>
                        <p className="mt-1 text-[10px] text-neutral-500">{attachment.mimeType} · {Math.max(1, Math.round((attachment.size || 0) / 1024))} KB{attachment.skipped ? ` · ${attachment.skipped}` : ''}</p>
                      </div>
                    ))}
                  </div>
                  {selected.attachment_ocr_text && <details className="text-xs"><summary className="cursor-pointer font-semibold text-neutral-600 dark:text-neutral-300">Extracted text from attachments</summary><p className="mt-2 whitespace-pre-wrap rounded-lg bg-neutral-50 p-3 text-[11px] dark:bg-neutral-900">{selected.attachment_ocr_text}</p></details>}
                </div>
              )}

              {isPendingInbound && (
                <div className="space-y-3 rounded-xl border border-neutral-200 p-3 sm:p-4 dark:border-neutral-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div><h4 className="text-sm font-bold">Review work-order suggestion</h4><p className="mt-0.5 text-[11px] text-neutral-500">AI suggestions are editable. Nothing changes until you approve.</p></div>
                    <div className="flex rounded-lg bg-neutral-100 p-1 text-[10px] dark:bg-neutral-900">
                      <button type="button" onClick={() => updateJobField('reviewAs', 'NEW_REQUEST')} className={`rounded-md px-2 py-1.5 font-semibold ${jobDraft.reviewAs === 'NEW_REQUEST' ? 'bg-white text-emerald-700 shadow-sm dark:bg-neutral-800 dark:text-emerald-300' : 'text-neutral-500'}`}>Create new</button>
                      <button type="button" onClick={() => updateJobField('reviewAs', 'JOB_UPDATE')} className={`rounded-md px-2 py-1.5 font-semibold ${jobDraft.reviewAs === 'JOB_UPDATE' ? 'bg-white text-emerald-700 shadow-sm dark:bg-neutral-800 dark:text-emerald-300' : 'text-neutral-500'}`}>Update existing</button>
                    </div>
                  </div>

                  {jobDraft.reviewAs === 'JOB_UPDATE' && <label className="block text-[11px] font-semibold">Work order to update
                    <select value={jobDraft.linkedJobId} onChange={(event) => updateJobField('linkedJobId', event.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-900">
                      <option value="">Select a work order…</option>
                      {jobs.map((job) => <option key={job.id} value={job.id}>{job.jobNo || job.id} · {job.problemName || job.servicesDetail || 'Work order'}</option>)}
                    </select>
                  </label>}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {[
                      ['servicesDetail', 'Issue / description'], ['categoryName', 'Category'],
                      ['clusterName', 'Cluster'], ['building', 'Building'], ['flatNumber', 'Flat / unit'],
                      ['floor', 'Floor'], ['clientName', 'Client name'], ['clientPhone', 'Client phone'],
                      ['clientEmail', 'Client email'], ['specialInstructions', 'Notes / requested timeline'],
                    ].map(([key, label]) => <label key={key} className="block min-w-0 text-[10px] font-semibold text-neutral-600 dark:text-neutral-400">{label}
                      <input value={jobDraft[key] || ''} onChange={(event) => updateJobField(key, event.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-xs font-normal text-neutral-900 outline-none focus:border-emerald-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white" />
                    </label>)}
                    <label className="text-[10px] font-semibold text-neutral-600 dark:text-neutral-400">Priority
                      <select value={jobDraft.priority || 'Normal'} onChange={(event) => updateJobField('priority', event.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-900">
                        {['Normal', 'Urgent', 'Critical', 'Emergency'].map((value) => <option key={value}>{value}</option>)}
                      </select>
                    </label>
                    <label className="text-[10px] font-semibold text-neutral-600 dark:text-neutral-400">Resolution days
                      <input type="number" min="1" max="365" value={jobDraft.priorityDays || ''} onChange={(event) => updateJobField('priorityDays', Number(event.target.value))} className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-900" />
                    </label>
                  </div>

                  <div className="flex flex-col gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800 sm:flex-row sm:justify-end">
                    <button type="button" onClick={handleDecline} disabled={busy} className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-neutral-300 px-3 text-xs font-semibold hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:hover:bg-neutral-900"><XCircle className="h-3.5 w-3.5" /> Mark unrelated</button>
                    <button type="button" onClick={handleApprove} disabled={busy} className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}{jobDraft.reviewAs === 'JOB_UPDATE' ? 'Approve work-order update' : 'Approve & create work order'}</button>
                  </div>
                </div>
              )}

              {selected.direction === 'INBOUND' && (
                <div className="space-y-2 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div><h4 className="text-xs font-bold">Reply draft</h4><p className="text-[10px] text-neutral-500">AI writes in the sender’s language. Review before sending.</p></div>
                    <button type="button" onClick={handleDraftReply} disabled={draftingReply} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-neutral-300 px-2.5 text-[10px] font-semibold hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:hover:bg-neutral-900">{draftingReply ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} Draft with AI</button>
                  </div>
                  <input type="email" value={replyRecipient} onChange={(event) => setReplyRecipient(event.target.value)} placeholder="Recipient email" className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-900" />
                  <textarea value={replyText} onChange={(event) => setReplyText(event.target.value)} rows={4} placeholder="Write or dictate a reply…" className="w-full resize-y rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs leading-relaxed outline-none focus:border-emerald-500 dark:border-neutral-700 dark:bg-neutral-900" />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={startReplyDictation} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-neutral-300 px-2.5 text-[10px] font-semibold hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-900"><Mic className="h-3 w-3" /> Dictate</button>
                    <button type="button" onClick={handleSaveReply} disabled={busy || !replyText.trim()} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-emerald-700 px-2.5 text-[10px] font-semibold text-white disabled:opacity-50"><Send className="h-3 w-3" /> Save reply draft</button>
                  </div>
                  <p className="text-[10px] text-neutral-500">Saved drafts are not sent. Sending requires your mail server’s SMTP submission settings.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
