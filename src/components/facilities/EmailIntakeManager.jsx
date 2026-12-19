import React, { useEffect, useRef, useState } from 'react';
import {
  Mail, RefreshCw, Search, Clock3, Paperclip, Sparkles,
  XCircle, Send, Mic, Loader2, ExternalLink, Inbox,
  ArrowLeft, ChevronLeft, ChevronRight, Archive, Reply, CheckCircle2, Wrench, Edit3, X,
} from 'lucide-react';
import {
  approveEmailIntake,
  declineEmailIntake,
  getEmailIntakeMessage,
  listEmailIntakeMessages,
  saveEmailReplyDraft,
  sendEmailReply,
  sendNewEmail,
  syncEmailMailboxes,
  subscribeToEmailIntakeRealtime,
} from '../../services/emailIntakeService';
import {
  draftEmailReplyWithAI,
  detectCategoryRule,
  fixGrammarWithAI,
} from '../../services/aiService';
import CreateJobModal from './CreateJobModal';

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

const formatGmailListDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  return isToday
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

const getSenderInitial = (name, email) => {
  const source = String(name || email || '?').trim();
  return (source[0] || '?').toUpperCase();
};

const AVATAR_COLORS = [
  'bg-blue-600 text-white',
  'bg-emerald-600 text-white',
  'bg-amber-600 text-white',
  'bg-purple-600 text-white',
  'bg-rose-600 text-white',
  'bg-teal-600 text-white',
];

const getAvatarColor = (seed) => {
  const str = String(seed || '');
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

const messageKind = (message) => message.direction === 'OUTBOUND' ? 'Sent' : 'Received';

function extractFieldFromText(text, labels) {
  for (const label of labels) {
    const regex = new RegExp(`(?:^|\\n)\\s*(?:\\d+\\.\\s*)?${label}\\s*[:\\-]\\s*(.+)`, 'i');
    const match = text.match(regex);
    if (match?.[1]) {
      const val = match[1].trim();
      if (val) return val;
    }
  }
  return '';
}

function buildDraftFromEmail(message, jobs = [], complaintCategories = []) {
  const suggested = message?.suggested_job && typeof message.suggested_job === 'object' ? message.suggested_job : {};
  const subject = String(message?.subject || '').trim();
  const body = String(message?.body_text || '').trim();
  const ocr = String(message?.attachment_ocr_text || '').trim();
  const combinedText = [subject, body, ocr].filter(Boolean).join('\n');
  const lowerText = combinedText.toLowerCase();

  // 1. Detect whether this mail is for an existing job (JOB_UPDATE) or a new job (NEW_REQUEST)
  let matchedJob = jobs.find((j) => j.id && (j.id === message?.linked_job_id || j.id === suggested.linkedJobId));
  if (!matchedJob && combinedText) {
    matchedJob = jobs.find((j) => {
      const refs = [j.jobNo, j.csrNo, j.csrComplaintNo, j.id].map((r) => String(r || '').trim()).filter((r) => r.length >= 4);
      return refs.some((ref) => lowerText.includes(ref.toLowerCase()));
    });
  }

  const isUpdate = Boolean(
    matchedJob ||
    message?.classification === 'JOB_UPDATE' ||
    message?.linked_job_id ||
    suggested.reviewAs === 'JOB_UPDATE'
  );

  // 2. Extract fields directly from mail content when AI suggested_job didn't populate them
  const extractedCluster = extractFieldFromText(combinedText, ['Cluster', 'Community', 'Area', 'Zone']);
  const extractedBuilding = extractFieldFromText(combinedText, ['Building', 'Building / Project', 'Property', 'Tower', 'Site']);
  const extractedFlat = extractFieldFromText(combinedText, ['Flat\\s*#?', 'Unit', 'Apartment', 'Villa', 'Flat / Unit', 'Location']);
  const extractedFloor = extractFieldFromText(combinedText, ['Floor', 'Level']);
  const extractedCategory = extractFieldFromText(combinedText, ['Category', 'Trade', 'Engineering Category', 'Department']);
  const extractedProblem = extractFieldFromText(combinedText, ['Problem', 'Equipment', 'Subject', 'Services Detail', 'Issue']);
  const extractedPhone = extractFieldFromText(combinedText, ['Phone', 'Mobile', 'WhatsApp', 'Contact', 'Tel'])
    || (combinedText.match(/(?:\+971|00971|05\d)[\s\-]?\d[\s\-]?\d{3}[\s\-]?\d{4}/)?.[0] || '');

  const rawPriority = suggested.priority || extractFieldFromText(combinedText, ['Priority', 'Urgency']);
  let priority = ['Normal', 'Urgent', 'Critical', 'Emergency'].find(
    (p) => p.toLowerCase() === String(rawPriority || '').trim().toLowerCase()
  ) || '';
  if (!priority) {
    if (/\bemergency\b/i.test(combinedText)) priority = 'Emergency';
    else if (/\bcritical\b/i.test(combinedText)) priority = 'Critical';
    else if (/\burgent|asap|immediately\b/i.test(combinedText)) priority = 'Urgent';
    else priority = 'Normal';
  }

  const defaultDays = ['Urgent', 'Critical', 'Emergency'].includes(priority) ? 3 : 11;
  const fallbackBodyIssue = [subject && !/^(re:|fw:|fwd:)/i.test(subject) ? subject : '', body]
    .filter(Boolean)
    .join(' — ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);

  let categoryName = suggested.categoryName || extractedCategory || matchedJob?.categoryName || '';
  let problemName = suggested.problemName || extractedProblem || matchedJob?.problemName || subject || '';
  if (!categoryName && combinedText) {
    const detected = detectCategoryRule(combinedText, complaintCategories);
    if (detected?.categoryName) categoryName = detected.categoryName;
    if (!problemName && detected?.problemName) problemName = detected.problemName;
  }

  const validAiSummary = message?.ai_summary && !String(message.ai_summary).startsWith('AI extraction is not configured')
    ? message.ai_summary
    : '';

  return {
    ...(matchedJob && isUpdate ? matchedJob : {}),
    ...emptyDraft(),
    ...suggested,
    id: isUpdate ? (matchedJob?.id || message?.linked_job_id || suggested.linkedJobId || '') : '',
    reviewAs: isUpdate ? 'JOB_UPDATE' : 'NEW_REQUEST',
    linkedJobId: matchedJob?.id || message?.linked_job_id || suggested.linkedJobId || '',
    jobNo: suggested.jobNo || matchedJob?.jobNo || '',
    csrComplaintNo: suggested.csrComplaintNo || matchedJob?.csrComplaintNo || '',
    clusterId: matchedJob?.clusterId || suggested.clusterId || '',
    clusterName: suggested.clusterName || extractedCluster || matchedJob?.clusterName || '',
    buildingId: matchedJob?.buildingId || suggested.buildingId || '',
    building: suggested.building || extractedBuilding || matchedJob?.building || '',
    flatId: matchedJob?.flatId || suggested.flatId || '',
    locationType: matchedJob?.locationType || suggested.locationType || (/common\s*area|lobby|corridor|lift|elevator|parking|roof/i.test(combinedText) ? 'Common Area' : 'Flat'),
    flatNumber: suggested.flatNumber || extractedFlat || matchedJob?.flatNumber || '',
    floor: suggested.floor || extractedFloor || matchedJob?.floor || '',
    categoryId: matchedJob?.categoryId || suggested.categoryId || '',
    categoryName,
    problemId: matchedJob?.problemId || suggested.problemId || '',
    problemName,
    servicesDetail: suggested.servicesDetail || validAiSummary || fallbackBodyIssue || '',
    contractorNotes: suggested.contractorNotes || matchedJob?.contractorNotes || (body ? body.slice(0, 600) : ''),
    complaintSource: 'Email',
    clientName: suggested.clientName || matchedJob?.clientName || message?.sender_name || '',
    clientPhone: suggested.clientPhone || extractedPhone || matchedJob?.clientPhone || '',
    clientEmail: suggested.clientEmail || matchedJob?.clientEmail || (message?.direction === 'INBOUND' ? message?.sender_email : '') || '',
    priority,
    priorityDays: Number(suggested.priorityDays) || defaultDays,
    specialInstructions: suggested.specialInstructions || matchedJob?.specialInstructions || (body ? body.slice(0, 1000) : ''),
  };
}

export default function EmailIntakeManager({
  jobs = [],
  activeRole = 'COORDINATOR',
  currentUser = null,
  complaintCategories = [],
  clusters = [],
  buildings = [],
  units = [],
  commonAreaSections = [],
  supervisors = [],
  coworkers = [],
  clients = [],
  onShowToast,
  onJobsChanged,
}) {
  const [messages, setMessages] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [selected, setSelected] = useState(null);
  const [jobDraft, setJobDraft] = useState(emptyDraft);
  const [replyText, setReplyText] = useState('');
  const [replyRecipient, setReplyRecipient] = useState('');
  const [pendingOnly, setPendingOnly] = useState(true);
  const [folder, setFolder] = useState('inbox'); // 'inbox' | 'all' | 'received' | 'sent' | 'reviewed'
  const userEmail = String(currentUser?.email || '').trim().toLowerCase();
  const [mailboxScope, setMailboxScope] = useState(() => (userEmail ? 'mine' : 'all')); // 'all' | 'mine'
  const [showWorkOrderForm, setShowWorkOrderForm] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draftingReply, setDraftingReply] = useState(false);
  const [fixingGrammar, setFixingGrammar] = useState(false);
  const [isDictatingReply, setIsDictatingReply] = useState(false);
  const [showCompose, setShowCompose] = useState(false);
  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [sendingCompose, setSendingCompose] = useState(false);
  const [error, setError] = useState('');
  const [syncSummary, setSyncSummary] = useState('');
  const [fillVersion, setFillVersion] = useState(0);
  const speechRef = useRef(null);
  const replyBoxRef = useRef(null);
  const knownMessageIdsRef = useRef(null);
  const selectedIdRef = useRef('');
  const showToastRef = useRef(onShowToast);
  showToastRef.current = onShowToast;

  const loadMessages = async (preserveSelection = true, notifyNew = false, refreshDetail = true) => {
    setLoading(true);
    setError('');
    try {
      const result = await listEmailIntakeMessages(false);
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
        : '';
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
    setJobDraft(buildDraftFromEmail(message, jobs, complaintCategories));
    setFillVersion((v) => v + 1);
    setReplyRecipient(
      message?.direction === 'INBOUND'
        ? message?.sender_email || ''
        : message?.recipient_email || ''
    );
    setReplyText('');
  };

  useEffect(() => {
    void loadMessages(false);
  }, [pendingOnly]);

  useEffect(() => {
    const unsubscribe = subscribeToEmailIntakeRealtime(() => {
      void loadMessages(true, true, false);
    });
    const timer = window.setInterval(() => {
      void loadMessages(true, true, false);
    }, 15_000);
    return () => {
      if (unsubscribe) unsubscribe();
      window.clearInterval(timer);
    };
  }, [pendingOnly]);

  useEffect(() => () => speechRef.current?.abort?.(), []);

  const handleSelect = async (message) => {
    setSelectedId(message.id);
    selectedIdRef.current = message.id;
    setShowWorkOrderForm(false);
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

  const handleApproveSubmittedJob = async (submittedJob) => {
    if (!selected) return;
    if (jobDraft.reviewAs === 'JOB_UPDATE' && !jobDraft.linkedJobId) {
      setError('Select the existing work order to update.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const payload = {
        ...submittedJob,
        reviewAs: jobDraft.reviewAs,
        linkedJobId: jobDraft.reviewAs === 'JOB_UPDATE' ? jobDraft.linkedJobId : '',
      };
      const result = await approveEmailIntake(selected.id, payload, 'Reviewed and approved from Email Conversations.');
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

  const handleSendCompose = async (e) => {
    e?.preventDefault();
    if (!composeTo.trim() || !composeBody.trim()) return;
    setSendingCompose(true);
    setError('');
    try {
      await sendNewEmail(composeTo.trim(), composeSubject.trim() || '(no subject)', composeBody.trim());
      onShowToast?.(`Email sent to ${composeTo.trim()}!`, 'success');
      setShowCompose(false);
      setComposeTo('');
      setComposeSubject('');
      setComposeBody('');
      setFolder('sent');
      await loadMessages(false, false, false);
    } catch (sendError) {
      setError(sendError.message || 'Could not send email.');
    } finally {
      setSendingCompose(false);
    }
  };

  const handleSendReply = async () => {
    if (!selected || !replyText.trim() || !replyRecipient.trim()) return;
    setBusy(true);
    setError('');
    try {
      await sendEmailReply(selected.id, replyText, replyRecipient, `Re: ${selected.subject || ''}`);
      onShowToast?.(`Reply sent to ${replyRecipient}!`, 'success');
      setReplyText('');
      await loadMessages(true, false, false);
    } catch (sendError) {
      setError(sendError.message || 'Could not send reply.');
    } finally {
      setBusy(false);
    }
  };

  const handleFixReplyGrammar = async () => {
    if (!replyText.trim()) return;
    setFixingGrammar(true);
    try {
      const fixed = await fixGrammarWithAI(replyText);
      if (fixed) setReplyText(fixed);
      onShowToast?.('Grammar and spelling corrected.', 'success');
    } catch (err) {
      setError(err?.message || 'Could not check grammar.');
    } finally {
      setFixingGrammar(false);
    }
  };

  const stopReplyDictation = () => {
    try { speechRef.current?.stop?.(); } catch { }
    setIsDictatingReply(false);
  };

  const startReplyDictation = () => {
    if (isDictatingReply) {
      stopReplyDictation();
      return;
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Voice typing is not available in this browser. Type your reply instead.');
      return;
    }
    const recognizer = new SpeechRecognition();
    recognizer.lang = navigator.language || 'en-US';
    recognizer.interimResults = true;
    recognizer.continuous = true;
    const baseText = replyText.trim();
    recognizer.onresult = (event) => {
      let fullTranscript = '';
      for (let i = 0; i < event.results.length; i++) {
        fullTranscript += event.results[i][0].transcript;
      }
      const cleanLive = fullTranscript.trim();
      setReplyText(baseText ? `${baseText} ${cleanLive}` : cleanLive);
    };
    recognizer.onend = () => setIsDictatingReply(false);
    recognizer.onerror = () => {
      setIsDictatingReply(false);
      setError('Voice typing stopped. Check microphone permission or type your reply.');
    };
    speechRef.current = recognizer;
    setIsDictatingReply(true);
    recognizer.start();
  };

  const matchesMailboxScope = (message) => {
    if (mailboxScope !== 'mine' || !userEmail) return true;
    const mBox = String(message.mailbox_email || '').trim().toLowerCase();
    const sMail = String(message.sender_email || '').trim().toLowerCase();
    const rMail = String(message.recipient_email || '').trim().toLowerCase();
    return mBox === userEmail || sMail === userEmail || rMail === userEmail;
  };

  const scopedMessages = messages.filter(matchesMailboxScope);

  const filteredMessages = scopedMessages.filter((message) => {
    if (folder === 'inbox' && message.review_status !== 'PENDING_REVIEW') return false;
    if (folder === 'received' && message.direction !== 'INBOUND') return false;
    if (folder === 'sent' && message.direction !== 'OUTBOUND') return false;
    if (folder === 'reviewed' && message.review_status === 'PENDING_REVIEW') return false;
    const term = search.trim().toLowerCase();
    return !term || [message.subject, message.sender_name, message.sender_email, message.ai_summary, message.body_text]
      .some((value) => String(value || '').toLowerCase().includes(term));
  });
  const isPendingInbound = selected?.direction === 'INBOUND' && selected?.review_status === 'PENDING_REVIEW';
  const selectedIndex = selected ? filteredMessages.findIndex((m) => m.id === selected.id) : -1;

  const handleSelectFolder = (nextFolder) => {
    setFolder(nextFolder);
    setSelectedId('');
    selectedIdRef.current = '';
    setSelected(null);
    setPendingOnly(nextFolder === 'inbox');
  };

  const handleBackToList = () => {
    setSelectedId('');
    selectedIdRef.current = '';
    setSelected(null);
  };

  const handleStepMessage = (offset) => {
    if (selectedIndex < 0) return;
    const nextMsg = filteredMessages[selectedIndex + offset];
    if (nextMsg) void handleSelect(nextMsg);
  };

  const updateJobField = (field, value) => {
    setJobDraft((previous) => {
      const next = { ...previous, [field]: value };
      if (field === 'linkedJobId' && value) {
        const linked = jobs.find((j) => j.id === value);
        if (linked) {
          next.jobNo = next.jobNo || linked.jobNo || '';
          next.clusterName = next.clusterName || linked.clusterName || '';
          next.building = next.building || linked.building || '';
          next.flatNumber = next.flatNumber || linked.flatNumber || '';
          next.floor = next.floor || linked.floor || '';
          next.categoryName = next.categoryName || linked.categoryName || '';
          next.clientName = next.clientName || linked.clientName || '';
          next.clientPhone = next.clientPhone || linked.clientPhone || '';
          next.clientEmail = next.clientEmail || linked.clientEmail || '';
        }
      }
      return next;
    });
  };

  return (
    <section className="min-w-0 space-y-3 text-neutral-900 dark:text-neutral-100">
      {/* Gmail-style Top Search & Action Bar (Pinned at Top on Scroll) */}
      <div className="sticky top-0 z-20 flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-[#f6f8fc]/95 backdrop-blur px-4 py-3 shadow-sm dark:border-neutral-800 dark:bg-neutral-900/95 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3 shrink-0">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
            <Mail className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-bold leading-tight">Al Bazzam Mail</h2>
            <p className="text-[11px] text-neutral-500">
              {userEmail ? `Signed in: ${currentUser.email}` : 'Work-order inbox & AI review'}
            </p>
          </div>
        </div>

        <div className="relative flex-1 max-w-2xl">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-500" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search mail, sender, job #, or issue…"
            className="w-full rounded-full border border-transparent bg-[#eaf1fb] py-2 pl-10 pr-4 text-xs text-neutral-900 placeholder:text-neutral-500 outline-none transition focus:border-blue-400 focus:bg-white focus:shadow-sm dark:bg-neutral-800 dark:text-white dark:focus:bg-neutral-950"
          />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void loadMessages(Boolean(selectedId))}
            disabled={loading || syncing}
            title="Refresh"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing || loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#0b57d0] px-4 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Inbox className="h-3.5 w-3.5" />} Sync mail
          </button>
        </div>
      </div>

      {syncSummary && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">{syncSummary}</p>}
      {error && <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">{error}</div>}

      {/* Gmail-style Main Shell: Left Folder Rail (Fixed) + Scrollable Message List / Thread View */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-950 md:h-[72dvh] md:min-h-[540px] md:flex-row">
        {/* Left Navigation Rail (Gmail folders - stays pinned) */}
        <aside className="shrink-0 border-b border-neutral-200 bg-[#f6f8fc] p-2 dark:border-neutral-800 dark:bg-neutral-900/70 md:w-52 md:border-b-0 md:border-r md:py-3 md:pr-2 md:pl-0 md:overflow-y-auto space-y-3">
          <div className="px-1 md:px-3">
            <button
              type="button"
              onClick={() => setShowCompose(true)}
              className="w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#c2e7ff] px-4 py-2.5 text-xs font-bold text-[#001d35] shadow-sm hover:shadow transition dark:bg-blue-900 dark:text-blue-100"
            >
              <Edit3 className="h-4 w-4" />
              <span>Compose</span>
            </button>
          </div>
          {userEmail && (
            <div className="px-2 md:px-3">
              <div className="grid grid-cols-2 rounded-lg bg-neutral-200/70 p-0.5 text-[10px] font-semibold dark:bg-neutral-800">
                <button
                  type="button"
                  onClick={() => setMailboxScope('all')}
                  className={`rounded-md py-1 transition-colors ${mailboxScope === 'all' ? 'bg-white text-[#0b57d0] shadow-xs dark:bg-neutral-900 dark:text-blue-300' : 'text-neutral-600 dark:text-neutral-400'}`}
                >
                  All Mailboxes
                </button>
                <button
                  type="button"
                  onClick={() => setMailboxScope('mine')}
                  className={`rounded-md py-1 truncate px-1 transition-colors ${mailboxScope === 'mine' ? 'bg-white text-[#0b57d0] shadow-xs dark:bg-neutral-900 dark:text-blue-300' : 'text-neutral-600 dark:text-neutral-400'}`}
                  title={currentUser?.email}
                >
                  My Mail
                </button>
              </div>
            </div>
          )}
          <nav className="flex gap-1 overflow-x-auto md:flex-col">
            {[
              { id: 'inbox', label: 'Inbox', icon: Inbox, count: scopedMessages.filter((m) => m.review_status === 'PENDING_REVIEW').length },
              { id: 'all', label: 'All Mail', icon: Mail, count: scopedMessages.length },
              { id: 'received', label: 'Received', icon: ArrowLeft, count: scopedMessages.filter((m) => m.direction === 'INBOUND').length },
              { id: 'sent', label: 'Sent', icon: Send, count: scopedMessages.filter((m) => m.direction === 'OUTBOUND').length },
              { id: 'reviewed', label: 'Reviewed', icon: CheckCircle2, count: scopedMessages.filter((m) => m.review_status !== 'PENDING_REVIEW').length },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = folder === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectFolder(item.id)}
                  className={`flex shrink-0 items-center justify-between gap-2 rounded-full md:rounded-l-none md:rounded-r-full px-4 py-2 text-xs transition-colors ${isActive
                      ? 'bg-[#d3e3fd] font-bold text-[#041e49] dark:bg-blue-950/70 dark:text-blue-200'
                      : 'font-medium text-neutral-700 hover:bg-neutral-200/60 dark:text-neutral-300 dark:hover:bg-neutral-800'
                    }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.count > 0 && (
                    <span className="rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Main Pane: Either Gmail Inbox List OR Opened Email Thread (scrolls independently) */}
        <div className="min-w-0 min-h-0 flex-1 flex flex-col overflow-hidden bg-white dark:bg-neutral-950">
          {!selected ? (
            <>
              {/* List Toolbar */}
              <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-2 text-[11px] text-neutral-500 dark:border-neutral-800">
                <span className="font-semibold capitalize">{folder === 'inbox' ? 'Primary · Needs review' : folder}</span>
                <span>{filteredMessages.length ? `1–${filteredMessages.length} of ${filteredMessages.length}` : '0 messages'}</span>
              </div>

              {/* Gmail Inbox Rows */}
              <div className="flex-1 divide-y divide-neutral-100 overflow-y-auto dark:divide-neutral-900">
                {loading && !messages.length ? (
                  <p className="p-8 text-center text-xs text-neutral-500">Loading conversations…</p>
                ) : filteredMessages.length ? (
                  filteredMessages.map((message) => {
                    const isUnread = message.review_status === 'PENDING_REVIEW';
                    const hasAttachments = Array.isArray(message.attachments) && message.attachments.length > 0;
                    const snippet = (message.ai_summary && !String(message.ai_summary).startsWith('AI extraction is not configured'))
                      ? message.ai_summary
                      : (message.body_text || '').replace(/\s+/g, ' ').trim();

                    return (
                      <button
                        key={message.id}
                        type="button"
                        onClick={() => void handleSelect(message)}
                        className={`group flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:shadow-[inset_1px_0_0_#dadce0,inset_-1px_0_0_#dadce0] hover:bg-[#f2f6fc] dark:hover:bg-neutral-900 ${isUnread ? 'bg-white dark:bg-neutral-950' : 'bg-[#f2f6fc]/40 dark:bg-neutral-900/30'
                          }`}
                      >
                        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${getAvatarColor(message.sender_email || message.sender_name)}`}>
                          {getSenderInitial(message.sender_name, message.sender_email)}
                        </span>

                        <span className={`w-36 sm:w-44 shrink-0 truncate text-xs ${isUnread ? 'font-bold text-neutral-900 dark:text-white' : 'font-medium text-neutral-700 dark:text-neutral-300'}`}>
                          {message.direction === 'OUTBOUND' ? `To: ${message.recipient_email || 'Recipient'}` : (message.sender_name || message.sender_email || 'Unknown')}
                        </span>

                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold shrink-0 ${message.review_status === 'PENDING_REVIEW'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : message.review_status === 'JOB_CREATED' || message.review_status === 'JOB_UPDATED'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'
                            }`}>
                            {message.classification?.replaceAll('_', ' ') || message.review_status}
                          </span>
                          <p className="min-w-0 truncate text-xs">
                            <span className={isUnread ? 'font-bold text-neutral-900 dark:text-white' : 'font-medium text-neutral-800 dark:text-neutral-200'}>
                              {message.subject || '(no subject)'}
                            </span>
                            {snippet && (
                              <span className="text-neutral-500"> — {snippet}</span>
                            )}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {hasAttachments && <Paperclip className="h-3.5 w-3.5 text-neutral-400" />}
                          <span className={`w-16 text-right text-[11px] ${isUnread ? 'font-bold text-neutral-900 dark:text-white' : 'text-neutral-500'}`}>
                            {formatGmailListDate(message.received_at)}
                          </span>
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <div className="flex min-h-[48dvh] flex-col items-center justify-center gap-2 p-8 text-center text-neutral-500">
                    <Inbox className="h-10 w-10 opacity-35" />
                    <p className="text-sm font-semibold">Your {folder === 'inbox' ? 'review inbox' : 'folder'} is empty</p>
                    <p className="max-w-sm text-xs">Click Sync mail to fetch new messages from your connected mailboxes.</p>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col overflow-y-auto">
              {/* Gmail Thread Top Action Bar */}
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-neutral-200 bg-white/95 px-4 py-2 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleBackToList}
                    title="Back to inbox"
                    className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
                  >
                    <ArrowLeft className="h-4 w-4" /> Back
                  </button>
                  {isPendingInbound && (
                    <button
                      type="button"
                      onClick={() => setShowWorkOrderForm((prev) => !prev)}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors ${
                        showWorkOrderForm
                          ? 'bg-[#0b57d0] text-white'
                          : 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200'
                      }`}
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      <span>{showWorkOrderForm ? 'Hide Work Order Form' : 'Create / Update Work Order'}</span>
                    </button>
                  )}
                  {isPendingInbound && (
                    <button
                      type="button"
                      onClick={handleDecline}
                      disabled={busy}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50 dark:text-neutral-200 dark:hover:bg-neutral-800"
                    >
                      <Archive className="h-3.5 w-3.5" /> Mark unrelated
                    </button>
                  )}
                </div>

                {selectedIndex >= 0 && (
                  <div className="flex items-center gap-2 text-xs text-neutral-500">
                    <span>{selectedIndex + 1} of {filteredMessages.length}</span>
                    <button
                      type="button"
                      onClick={() => handleStepMessage(-1)}
                      disabled={selectedIndex <= 0}
                      className="rounded-full p-1.5 hover:bg-neutral-100 disabled:opacity-30 dark:hover:bg-neutral-800"
                      title="Newer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepMessage(1)}
                      disabled={selectedIndex >= filteredMessages.length - 1}
                      className="rounded-full p-1.5 hover:bg-neutral-100 disabled:opacity-30 dark:hover:bg-neutral-800"
                      title="Older"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Gmail Email Body & Work Order Review */}
              <div className="space-y-5 p-4 sm:p-6">
                {/* Subject + Labels */}
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-semibold text-neutral-900 dark:text-white mr-2">
                    {selected.subject || '(no subject)'}
                  </h3>
                  <span className="rounded bg-neutral-200/80 px-2 py-0.5 text-[10px] font-bold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                    {messageKind(selected)} · {selected.source_provider}
                  </span>
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    {selected.classification?.replaceAll('_', ' ') || selected.review_status}
                  </span>
                  {selected.message_language && (
                    <span className="text-[11px] text-neutral-500">{selected.message_language}</span>
                  )}
                  {selected.ai_confidence != null && (
                    <span className="text-[11px] text-neutral-500">AI {Math.round(Number(selected.ai_confidence) * 100)}%</span>
                  )}
                </div>

                {/* Gmail Message Card */}
                <div className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5 dark:border-neutral-800 dark:bg-neutral-900/40">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-100 pb-4 dark:border-neutral-800">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${getAvatarColor(selected.sender_email || selected.sender_name)}`}>
                        {getSenderInitial(selected.sender_name, selected.sender_email)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <span className="text-sm font-bold text-neutral-900 dark:text-white">
                            {selected.sender_name || selected.sender_email}
                          </span>
                          <span className="truncate text-xs text-neutral-500">
                            &lt;{selected.sender_email}&gt;
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-500">
                          to {selected.recipient_email || selected.mailbox_email || 'me'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] text-neutral-500">
                        <Clock3 className="h-3.5 w-3.5" /> {formatDate(selected.received_at)}
                      </span>
                      {selected.direction === 'INBOUND' && (
                        <button
                          type="button"
                          onClick={() => replyBoxRef.current?.scrollIntoView({ behavior: 'smooth' })}
                          className="rounded-full p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:hover:bg-neutral-800"
                          title="Reply"
                        >
                          <Reply className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {selected.ai_summary && !String(selected.ai_summary).startsWith('AI extraction is not configured') && (
                    <p className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-100">
                      <Sparkles className="mr-1.5 inline h-3.5 w-3.5" />
                      {selected.ai_summary}
                    </p>
                  )}

                  <article className="mt-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
                    {selected.body_text || '(No readable text in this message.)'}
                  </article>

                  {Array.isArray(selected.attachments) && selected.attachments.length > 0 && (
                    <div className="mt-5 space-y-2 border-t border-neutral-100 pt-4 dark:border-neutral-800">
                      <h4 className="flex items-center gap-2 text-xs font-bold text-neutral-600 dark:text-neutral-300">
                        <Paperclip className="h-3.5 w-3.5" /> {selected.attachments.length} Attachment{selected.attachments.length > 1 ? 's' : ''}
                      </h4>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {selected.attachments.map((attachment, index) => (
                          <div key={`${attachment.path || attachment.filename}-${index}`} className="min-w-0 rounded-xl border border-neutral-200 bg-neutral-50 p-2.5 dark:border-neutral-800 dark:bg-neutral-900">
                            {attachment.signedUrl && attachment.mimeType?.startsWith('image/') && (
                              <a href={attachment.signedUrl} target="_blank" rel="noreferrer">
                                <img src={attachment.signedUrl} alt={attachment.filename} className="mb-2 max-h-40 w-full rounded-lg object-contain" />
                              </a>
                            )}
                            <div className="flex min-w-0 items-center justify-between gap-2">
                              <span className="truncate text-[11px] font-semibold">{attachment.filename || 'Attachment'}</span>
                              {attachment.signedUrl && (
                                <a href={attachment.signedUrl} target="_blank" rel="noreferrer" className="shrink-0 text-blue-600 hover:underline dark:text-blue-400">
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              )}
                            </div>
                            <p className="mt-0.5 text-[10px] text-neutral-500">
                              {attachment.mimeType} · {Math.max(1, Math.round((attachment.size || 0) / 1024))} KB{attachment.skipped ? ` · ${attachment.skipped}` : ''}
                            </p>
                          </div>
                        ))}
                      </div>
                      {selected.attachment_ocr_text && (
                        <details className="text-xs pt-1">
                          <summary className="cursor-pointer font-semibold text-neutral-600 dark:text-neutral-300">Extracted text from attachments</summary>
                          <p className="mt-2 whitespace-pre-wrap rounded-lg bg-neutral-50 p-3 text-[11px] dark:bg-neutral-900">{selected.attachment_ocr_text}</p>
                        </details>
                      )}
                    </div>
                  )}
                </div>

                {/* Exact New Work Order Form (Toggleable via Switch Button) */}
                {isPendingInbound && (
                  <div className="space-y-3 rounded-2xl border border-neutral-200 bg-neutral-50/50 p-3 sm:p-4 dark:border-neutral-800 dark:bg-neutral-900/20">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold">Work Order Suggestion & Dispatch</h4>
                        <p className="mt-0.5 text-[11px] text-neutral-500">
                          {showWorkOrderForm
                            ? 'Auto-filled from mail content using the Work Order form. Nothing changes until you approve.'
                            : 'Toggle the switch to open the Work Order form for this email.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={showWorkOrderForm}
                          onClick={() => setShowWorkOrderForm((prev) => !prev)}
                          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                            showWorkOrderForm
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200'
                          }`}
                        >
                          <span className={`inline-block h-2.5 w-2.5 rounded-full ${showWorkOrderForm ? 'bg-white' : 'bg-neutral-400'}`} />
                          <span>{showWorkOrderForm ? 'Work Order Form: ON' : 'Work Order Form: OFF'}</span>
                        </button>
                        {showWorkOrderForm && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                if (!selected) return;
                                setJobDraft(buildDraftFromEmail(selected, jobs, complaintCategories));
                                setFillVersion((v) => v + 1);
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                            >
                              <Sparkles className="h-3 w-3" /> Fill from mail
                            </button>
                            <div className="flex rounded-full bg-neutral-200/70 p-0.5 text-[11px] dark:bg-neutral-800">
                              <button
                                type="button"
                                onClick={() => {
                                  updateJobField('reviewAs', 'NEW_REQUEST');
                                  setFillVersion((v) => v + 1);
                                }}
                                className={`rounded-full px-3 py-1 font-semibold ${jobDraft.reviewAs === 'NEW_REQUEST' ? 'bg-white text-blue-700 shadow-sm dark:bg-neutral-900 dark:text-blue-300' : 'text-neutral-600 dark:text-neutral-400'}`}
                              >
                                Create new
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  updateJobField('reviewAs', 'JOB_UPDATE');
                                  setFillVersion((v) => v + 1);
                                }}
                                className={`rounded-full px-3 py-1 font-semibold ${jobDraft.reviewAs === 'JOB_UPDATE' ? 'bg-white text-blue-700 shadow-sm dark:bg-neutral-900 dark:text-blue-300' : 'text-neutral-600 dark:text-neutral-400'}`}
                              >
                                Update existing
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {showWorkOrderForm && jobDraft.reviewAs === 'JOB_UPDATE' && (
                      <label className="block text-[11px] font-semibold">
                        Work order to update
                        <select
                          value={jobDraft.linkedJobId}
                          onChange={(event) => {
                            updateJobField('linkedJobId', event.target.value);
                            setFillVersion((v) => v + 1);
                          }}
                          className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-900"
                        >
                          <option value="">Select a work order…</option>
                          {jobs.map((job) => (
                            <option key={job.id} value={job.id}>
                              {job.jobNo || job.id} · {job.problemName || job.servicesDetail || 'Work order'}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {showWorkOrderForm && (
                      <CreateJobModal
                        key={`${selected.id}-${jobDraft.reviewAs}-${jobDraft.linkedJobId || 'new'}-${fillVersion}`}
                        activeRole={activeRole}
                        currentUser={currentUser}
                        initialJob={jobDraft}
                        existingJobsCount={jobs.length}
                        complaintCategories={complaintCategories}
                        clusters={clusters}
                        buildings={buildings}
                        units={units}
                        commonAreaSections={commonAreaSections}
                        supervisors={supervisors}
                        coworkers={coworkers}
                        clients={clients}
                        onShowToast={onShowToast}
                        embeddedEmailMode={true}
                        emailReviewAs={jobDraft.reviewAs}
                        onEmailSubmit={handleApproveSubmittedJob}
                        onEmailDecline={handleDecline}
                        emailSubmitting={busy}
                      />
                    )}
                  </div>
                )}

                {/* Gmail-style Reply / Follow-up Box (Available for both Received and Sent conversations) */}
                {(selected.direction === 'INBOUND' || selected.direction === 'OUTBOUND') && (
                  <div ref={replyBoxRef} className="space-y-2.5 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <Reply className="h-3.5 w-3.5 text-neutral-500" />
                        <span>Reply</span>
                        <span className="text-[11px] font-normal text-neutral-500">to {replyRecipient || selected.sender_email}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleDraftReply}
                        disabled={draftingReply}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-neutral-300 px-3 text-[11px] font-semibold hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
                      >
                        {draftingReply ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} Draft with AI
                      </button>
                    </div>
                    <input
                      type="email"
                      value={replyRecipient}
                      onChange={(event) => setReplyRecipient(event.target.value)}
                      placeholder="Recipient email"
                      className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs outline-none focus:border-blue-400 focus:bg-white dark:border-neutral-700 dark:bg-neutral-900"
                    />
                    <textarea
                      value={replyText}
                      onChange={(event) => setReplyText(event.target.value)}
                      rows={4}
                      spellCheck={true}
                      placeholder="Write or dictate a reply…"
                      className="w-full resize-y rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs leading-relaxed outline-none focus:border-blue-400 dark:border-neutral-700 dark:bg-neutral-900"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[10px] text-neutral-500">
                        {isDictatingReply ? 'Listening live… speak clearly, text appears as you speak.' : 'Red underline shows spelling/grammar issues. Click Fix Grammar or Send Reply.'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={startReplyDictation}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold ${
                            isDictatingReply
                              ? 'border-rose-500 bg-rose-600 text-white animate-pulse'
                              : 'border-neutral-300 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800'
                          }`}
                        >
                          <Mic className="h-3 w-3" /> {isDictatingReply ? 'Stop Voice' : 'Dictate'}
                        </button>
                        <button
                          type="button"
                          onClick={handleFixReplyGrammar}
                          disabled={fixingGrammar || !replyText.trim()}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-indigo-300 bg-indigo-50 px-3 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300"
                        >
                          {fixingGrammar ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} Fix Grammar
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveReply}
                          disabled={busy || !replyText.trim()}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-3.5 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                        >
                          Save Draft
                        </button>
                        <button
                          type="button"
                          onClick={handleSendReply}
                          disabled={busy || !replyText.trim() || !replyRecipient.trim()}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" /> Send Reply
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Gmail-style Compose New Email Modal */}
      {showCompose && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-3 sm:p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSendCompose}
            className="w-full max-w-xl rounded-2xl border border-neutral-200 bg-white shadow-2xl overflow-hidden dark:border-neutral-800 dark:bg-neutral-950"
          >
            <div className="flex items-center justify-between bg-[#f2f6fc] px-4 py-3 border-b border-neutral-200 dark:bg-neutral-900 dark:border-neutral-800">
              <span className="text-xs font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                <Edit3 className="h-3.5 w-3.5 text-[#0b57d0]" />
                New Message
              </span>
              <button
                type="button"
                onClick={() => setShowCompose(false)}
                className="rounded-full p-1 text-neutral-500 hover:bg-neutral-200/70 dark:hover:bg-neutral-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-2.5 text-xs">
              <input
                type="email"
                required
                value={composeTo}
                onChange={(e) => setComposeTo(e.target.value)}
                placeholder="To (recipient email)"
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 outline-none focus:border-blue-400 focus:bg-white dark:border-neutral-700 dark:bg-neutral-900"
              />
              <input
                type="text"
                value={composeSubject}
                onChange={(e) => setComposeSubject(e.target.value)}
                placeholder="Subject"
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 outline-none focus:border-blue-400 focus:bg-white dark:border-neutral-700 dark:bg-neutral-900"
              />
              <textarea
                rows={6}
                required
                spellCheck={true}
                value={composeBody}
                onChange={(e) => setComposeBody(e.target.value)}
                placeholder="Write your email message…"
                className="w-full resize-y rounded-lg border border-neutral-200 bg-white px-3 py-2 leading-relaxed outline-none focus:border-blue-400 dark:border-neutral-700 dark:bg-neutral-900"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 px-4 py-3 dark:border-neutral-800">
              <button
                type="button"
                disabled={fixingGrammar || !composeBody.trim()}
                onClick={async () => {
                  setFixingGrammar(true);
                  try {
                    const fixed = await fixGrammarWithAI(composeBody);
                    if (fixed) setComposeBody(fixed);
                    onShowToast?.('Grammar & spelling corrected.', 'success');
                  } finally {
                    setFixingGrammar(false);
                  }
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-indigo-300 bg-indigo-50 px-3 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300"
              >
                {fixingGrammar ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} Fix Grammar
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCompose(false)}
                  className="inline-flex h-8 items-center rounded-full border border-neutral-300 px-3.5 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={sendingCompose || !composeTo.trim() || !composeBody.trim()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#0b57d0] px-4 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {sendingCompose ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />} Send
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
