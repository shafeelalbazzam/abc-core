import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Sparkles,
  X,
  Send,
  Volume2,
  VolumeX,
  Loader2,
  Trash2,
  Minimize2,
  Maximize2,
  Bot,
  UserRound,
} from 'lucide-react';
import {
  parseGlobalVoiceCommandWithAI,
  localizeAssistantReplyWithAI,
  getOpenAIConfig,
  saveAIConfigToSupabase,
  getAnthropicSecureStatus,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_CLAUDE_MODEL,
} from '../../services/aiService';

const QUICK_COMMANDS = [
  'Show status for job 435',
  'Prepare quotation for job 435',
  'Show open work orders',
  'Open Mail Review',
  'Open Staff Directory',
  'Create New Staff',
  'New Work Order',
  'Add Client',
  'Add Category',
  'Open Facilities',
  'Save',
];

const readLiveVoiceFields = (transcript) => {
  const text = String(transcript || '');
  const match = (pattern) => text.match(pattern)?.[1]?.trim() || '';
  const dayWords = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const resolution = match(/\b(?:within|in)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+days?\b/i);
  const issueCandidate = text
    .replace(/^\s*i\s+(?:found|have|noticed|reported)\s+/i, '')
    .match(/^(.+?)(?=\s+(?:in\s+)?(?:cluster|building|flat|unit|floor)\b|\s+(?:solve|fix|complete|resolve)\s+within\b|$)/i)?.[1]
    ?.trim() || '';
  const issue = /\b(?:not working|broken|leaking|fault|repair|damaged|stopped|failed|issue|problem)\b/i.test(issueCandidate)
    ? issueCandidate
    : '';

  return {
    issue,
    cluster: match(/\bcluster\s+([a-z0-9_-]+)/i),
    building: match(/\bbuilding\s+([a-z0-9_-]+)/i),
    flat: match(/\b(?:flat|unit|apartment)\s*(?:number\s*)?([a-z0-9_-]+)/i),
    floor: match(/\bfloor\s*(?:number\s*)?([a-z0-9_-]+)/i),
    resolution: resolution ? `Within ${dayWords[resolution.toLowerCase()] || resolution} days` : '',
  };
};

const normalizeVoicePreviewFields = (fields = {}) => ({
  issue: fields.servicesDetail || fields.issue || fields.description || fields.problemDescription || fields.problemName || '',
  cluster: fields.clusterName || fields.cluster || '',
  building: fields.buildingName || fields.buildingNumber || fields.building || '',
  flat: fields.flatNumber || fields.unitNumber || fields.flat || '',
  floor: fields.floor || fields.floorNumber || '',
  resolution: fields.resolutionDays || fields.priorityDays || fields.days
    ? `Within ${fields.resolutionDays || fields.priorityDays || fields.days} days`
    : '',
  category: fields.categoryName || '',
  client: fields.clientName || fields.name || '',
  phone: fields.clientPhone || fields.phone || '',
  email: fields.clientEmail || fields.email || '',
  priority: fields.priority || '',
});

const speechLocaleForReply = (text, preferred = 'auto') => {
  const value = String(text || '');
  if (/[\u0600-\u06FF]/.test(value)) return preferred === 'ur-PK' ? 'ur-PK' : 'ar-AE';
  if (/[\u0900-\u097F]/.test(value)) return 'hi-IN';
  if (/[\u0D00-\u0D7F]/.test(value)) return 'ml-IN';
  if (/[\u0B80-\u0BFF]/.test(value)) return 'ta-IN';
  if (/[\u0C00-\u0C7F]/.test(value)) return 'te-IN';
  if (/[\u0980-\u09FF]/.test(value)) return 'bn-BD';
  if (preferred && preferred !== 'auto') return preferred;
  return typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';
};

export default function GlobalVoiceAssistant({ onExecuteCommand }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [voiceDraft, setVoiceDraft] = useState({ phase: 'idle', transcript: '', fields: {}, action: '' });
  const [voiceLang, setVoiceLang] = useState('auto');
  const [speakReplies, setSpeakReplies] = useState(true);
  const [logs, setLogs] = useState([
    {
      id: 'welcome',
      type: 'assistant',
      action: 'READY',
      text: 'AI Assistant ready. Ask about a work order, request a quotation draft, report on visible jobs, create a work order, or navigate the console.',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const recognitionRef = useRef(null);
  const latestTextRef = useRef('');
  const lastTranscriptRef = useRef('');
  const lastReplyRef = useRef('');
  const logEndRef = useRef(null);
  const voiceDraftVersionRef = useRef(0);

  const aiConfig = getOpenAIConfig();
  const [selectedModel, setSelectedModel] = useState(() =>
    aiConfig.provider === 'claude'
      ? `claude:${aiConfig.claudeModel || DEFAULT_CLAUDE_MODEL}`
      : aiConfig.provider === 'openai'
      ? `openai:${aiConfig.model || 'gpt-4o-mini'}`
      : `gemini:${aiConfig.geminiModel || DEFAULT_GEMINI_MODEL}`
  );
  const [claudeConnected, setClaudeConnected] = useState(false);
  const isAiConnected = aiConfig.provider === 'claude'
    ? claudeConnected
    : aiConfig.provider === 'openai'
      ? Boolean(aiConfig.apiKey?.trim())
      : Boolean(aiConfig.geminiApiKey?.trim());

  useEffect(() => {
    if (!isOpen) return;
    const config = getOpenAIConfig();
    const modelValue = config.provider === 'claude'
      ? `claude:${config.claudeModel || DEFAULT_CLAUDE_MODEL}`
      : config.provider === 'openai'
        ? `openai:${config.model || 'gpt-4o-mini'}`
        : `gemini:${config.geminiModel || DEFAULT_GEMINI_MODEL}`;
    setSelectedModel(modelValue);
    getAnthropicSecureStatus().then((status) => setClaudeConnected(Boolean(status.configured)));
  }, [isOpen]);

  const handleModelChange = async (val) => {
    setSelectedModel(val);
    const [provider, modelName] = val.split(':');
    const updates =
      provider === 'openai'
        ? { provider: 'openai', model: modelName }
        : provider === 'claude'
          ? { provider: 'claude', claudeModel: modelName }
          : { provider: 'gemini', geminiModel: modelName };
    await saveAIConfigToSupabase(updates);
    appendLog({
      type: 'assistant',
      action: 'MODEL',
      text: `Switched AI model to ${modelName} (${provider.toUpperCase()}).`,
    });
  };

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs, isOpen]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch { }
      }
    };
  }, []);

  const appendLog = (entry) => {
    setLogs((prev) => [
      ...prev.slice(-40),
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        ...entry,
      },
    ]);
  };

  const speakText = (text) => {
    if (!speakReplies || !text || typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = speechLocaleForReply(text, voiceLang);
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    } catch { }
  };

  useEffect(() => {
    const onAssistantReply = async (event) => {
      const detail = event?.detail || {};
      const message = String(detail.message || '').trim();
      if (!message) return;
      const localizedMessage = await localizeAssistantReplyWithAI({
        reply: message,
        userText: lastTranscriptRef.current,
        languageHint: voiceLang,
      });
      appendLog({ type: 'assistant', action: detail.action || 'RESULT', text: localizedMessage });
      lastReplyRef.current = localizedMessage;
      speakText(localizedMessage);
    };
    window.addEventListener('abc_voice_assistant_reply', onAssistantReply);
    return () => window.removeEventListener('abc_voice_assistant_reply', onAssistantReply);
  }, [speakReplies, voiceLang]);

  const runCommand = async (rawText) => {
    const clean = String(rawText || '').trim();
    if (!clean) return;
    const draftVersion = ++voiceDraftVersionRef.current;
    appendLog({ type: 'user', text: clean });
    setIsProcessing(true);
    setVoiceDraft((current) => ({
      ...current,
      phase: 'processing',
      transcript: clean,
      fields: Object.keys(current.fields || {}).length ? current.fields : readLiveVoiceFields(clean),
    }));
    try {
      const intent = await parseGlobalVoiceCommandWithAI(clean, {
        lastTranscript: lastTranscriptRef.current,
        conversation: logs.slice(-10).map(({ type, text }) => ({ role: type, text: String(text || '').slice(0, 600) })),
      });

      setVoiceDraft((current) => voiceDraftVersionRef.current === draftVersion
        ? {
          ...current,
          phase: 'ready',
          transcript: clean,
          action: intent.action || 'unknown',
          fields: Object.keys(intent.fields || {}).length
            ? normalizeVoicePreviewFields(intent.fields)
            : current.fields,
        }
        : current);

      if (intent.action === 'repeat_last') {
        const msg = lastReplyRef.current || 'No previous response to repeat.';
        appendLog({ type: 'assistant', action: 'REPEAT', text: msg });
        speakText(msg);
        return;
      }

      if (intent.action === 'retry_voice') {
        const msg = intent.reply || 'Listening again — please speak clearly.';
        setTranscript('');
        latestTextRef.current = '';
        appendLog({ type: 'assistant', action: 'RETRY', text: msg });
        speakText(msg);
        setTimeout(() => startListening(), 250);
        return;
      }

      if (intent.action === 'replace_last' && lastTranscriptRef.current && intent.replaceFrom) {
        const escaped = intent.replaceFrom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const corrected = lastTranscriptRef.current
          .replace(new RegExp(escaped, 'gi'), intent.replaceTo || '')
          .replace(/\s{2,}/g, ' ')
          .trim();
        setTranscript(corrected);
        lastTranscriptRef.current = corrected;
        await runCommand(corrected);
        return;
      }

      lastTranscriptRef.current = clean;
      const msg = intent.reply || 'Done.';
      const localizedMsg = await localizeAssistantReplyWithAI({
        reply: msg,
        userText: clean,
        languageHint: voiceLang,
      });
      lastReplyRef.current = localizedMsg;
      appendLog({
        type: 'assistant',
        action: String(intent.action || 'DONE').toUpperCase(),
        text: localizedMsg,
      });
      speakText(localizedMsg);
      if (intent.action && intent.action !== 'unknown') {
        onExecuteCommand?.(intent);
        const handledByApp = [
          'set_theme', 'open_create_ticket', 'open_create_job', 'create_work_order',
          'facilities_export_snag', 'open_job', 'edit_job', 'delete_job',
          'open_create_client', 'open_create_cluster', 'open_create_building',
          'open_create_unit', 'open_create_category', 'open_create_staff',
          'query_work_order', 'query_work_orders', 'prepare_quotation',
          'navigate', 'close',
        ].includes(intent.action);
        if (!onExecuteCommand || !handledByApp) {
          window.dispatchEvent(new CustomEvent('abc_voice_command', { detail: intent }));
        }
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const startListening = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setIsOpen(true);
      setVoiceDraft({ phase: 'ready', transcript: '', fields: {}, action: 'unsupported' });
      appendLog({
        type: 'assistant',
        action: 'INFO',
        text: 'Speech recognition is not supported in this browser. Type your command below.',
      });
      return;
    }

    try {
      const rec = new SpeechRec();
      const draftVersion = ++voiceDraftVersionRef.current;
      const resolvedLang =
        voiceLang === 'auto'
          ? (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US')
          : voiceLang;
      rec.lang = resolvedLang;
      rec.interimResults = true;
      rec.continuous = false;
      latestTextRef.current = '';
      setTranscript('');
      setVoiceDraft({ phase: 'listening', transcript: '', fields: readLiveVoiceFields(''), action: '' });
      setIsOpen(true);
      setIsListening(true);

      rec.onresult = (event) => {
        if (voiceDraftVersionRef.current !== draftVersion) return;
        let text = '';
        for (let i = 0; i < event.results.length; i++) {
          text += `${event.results[i][0].transcript} `;
        }
        const trimmed = text.trim();
        latestTextRef.current = trimmed;
        setTranscript(trimmed);
        setVoiceDraft((current) => ({
          ...current,
          phase: 'listening',
          transcript: trimmed,
          fields: readLiveVoiceFields(trimmed),
        }));
      };

      rec.onerror = (ev) => {
        setIsListening(false);
        if (voiceDraftVersionRef.current === draftVersion) {
          setVoiceDraft((current) => ({ ...current, phase: 'ready' }));
        }
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          appendLog({
            type: 'assistant',
            action: 'ERROR',
            text: 'Microphone access denied. Please allow mic permission or type a command.',
          });
        } else if (ev.error !== 'aborted') {
          appendLog({
            type: 'assistant',
            action: 'WARN',
            text: 'No speech detected. Try again or type a command.',
          });
        }
      };

      rec.onend = () => {
        setIsListening(false);
        if (voiceDraftVersionRef.current !== draftVersion) return;
        const finalText = latestTextRef.current.trim();
        if (finalText) {
          setTranscript('');
          runCommand(finalText);
        } else {
          setVoiceDraft((current) => ({ ...current, phase: 'ready' }));
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsListening(false);
      appendLog({ type: 'assistant', action: 'ERROR', text: 'Could not start microphone.' });
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch { }
    }
    setIsListening(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!transcript.trim() || isProcessing) return;
    const cmd = transcript;
    setTranscript('');
    runCommand(cmd);
  };

  const clearVoiceDraft = () => {
    voiceDraftVersionRef.current += 1;
    stopListening();
    setTranscript('');
    latestTextRef.current = '';
    lastTranscriptRef.current = '';
    setVoiceDraft({ phase: 'cleared', transcript: '', fields: {}, action: '' });
  };

  return (
    <>
      {/* Right-Hand Docked AI Terminal Sidebar */}
      {isOpen && (
        <>
          <button
            type="button"
            aria-label="Close AI Assistant"
            onClick={() => {
              stopListening();
              setIsOpen(false);
              setIsMinimized(false);
              setIsMaximized(false);
            }}
            className="fixed inset-0 z-40 bg-black/35 md:hidden"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="AI Voice Assistant"
            className={`fixed z-50 flex flex-col overflow-hidden border border-neutral-700 bg-neutral-950 text-neutral-100 shadow-2xl ${isMaximized
              ? 'inset-2 h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] rounded-2xl sm:inset-4 sm:h-[calc(100dvh-2rem)] sm:w-[calc(100vw-2rem)] md:inset-6 md:h-[calc(100dvh-3rem)] md:w-[calc(100vw-3rem)]'
              : 'bottom-2 left-auto right-2 h-[min(60dvh,36rem)] max-h-[calc(100dvh-1rem)] w-[min(84vw,340px)] rounded-2xl sm:right-3 sm:w-[min(72vw,400px)] md:inset-y-0 md:right-0 md:h-full md:max-h-none md:w-[400px] md:rounded-none md:border-y-0 md:border-r-0 md:border-l'
              }`}
          >
          {/* Sidebar Terminal Header */}
          <div className="px-3 sm:px-4 py-3 border-b border-neutral-800 bg-neutral-900/90 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-[11px] sm:text-xs font-bold text-white truncate">Al Bazzam Assistant</p>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isAiConnected ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                </div>
                <p className="text-[9px] sm:text-[10px] font-mono text-neutral-400 truncate">
                  {isAiConnected ? 'Jobs · Mail · Quotations · Multilingual' : 'Chat and voice commands'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
              <select
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value)}
                title="Voice Language (Auto or specific language)"
                className="w-11 sm:w-auto px-1.5 py-1 rounded-md border border-neutral-700 bg-neutral-800 text-[9px] sm:text-[10px] font-mono text-neutral-200"
              >
                <option value="auto">Device</option>
                <option value="en-US">EN</option>
                <option value="ar-AE">AR</option>
                <option value="hi-IN">HI</option>
                <option value="ml-IN">ML</option>
                <option value="ta-IN">TA</option>
                <option value="ur-PK">UR</option>
                <option value="tl-PH">TL</option>
                <option value="bn-BD">BN</option>
                <option value="te-IN">TE</option>
                <option value="fr-FR">FR</option>
                <option value="es-ES">ES</option>
                <option value="zh-CN">ZH</option>
                <option value="de-DE">DE</option>
                <option value="pt-BR">PT</option>
                <option value="id-ID">ID</option>
                <option value="ru-RU">RU</option>
                <option value="ja-JP">JA</option>
                <option value="ko-KR">KO</option>
                <option value="it-IT">IT</option>
                <option value="tr-TR">TR</option>
                <option value="fa-IR">FA</option>
                <option value="fil-PH">FIL</option>
                <option value="vi-VN">VI</option>
                <option value="ne-NP">NE</option>
                <option value="si-LK">SI</option>
                <option value="pa-IN">PA</option>
                <option value="kn-IN">KN</option>
                <option value="gu-IN">GU</option>
                <option value="mr-IN">MR</option>
              </select>
              <button
                type="button"
                onClick={() => setSpeakReplies((v) => !v)}
                title={speakReplies ? 'Mute voice replies' : 'Unmute voice replies'}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800"
              >
                {speakReplies ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setLogs([])}
                title="Clear terminal log"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setIsMinimized(true);
                }}
                title="Minimize AI Assistant"
                aria-label="Minimize AI Assistant"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsMaximized((value) => !value)}
                title={isMaximized ? 'Restore AI Assistant size' : 'Maximize AI Assistant'}
                aria-label={isMaximized ? 'Restore AI Assistant size' : 'Maximize AI Assistant'}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800"
              >
                {isMaximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopListening();
                  setIsOpen(false);
                  setIsMinimized(false);
                  setIsMaximized(false);
                }}
                title="Close AI Sidebar"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Model Selector Strip */}
          <div className="px-4 py-2 border-b border-neutral-800/80 bg-neutral-900/50 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
              AI Model
            </span>
            <select
              value={selectedModel}
              onChange={(e) => handleModelChange(e.target.value)}
              className="flex-1 max-w-[230px] px-2 py-1 rounded-md border border-neutral-700 bg-neutral-800 text-[11px] font-mono text-neutral-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="gemini:gemini-3.8-flash">Gemini 3.8 Flash</option>
              <option value="gemini:gemini-3.6-flash">Gemini 3.6 Flash</option>
              <option value="gemini:gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite</option>
              <option value="openai:gpt-4o-mini">OpenAI GPT-4o Mini</option>
              <option value="openai:gpt-4o">OpenAI GPT-4o</option>
              <option value={`claude:${DEFAULT_CLAUDE_MODEL}`}>Claude Sonnet 5</option>
              <option value="claude:claude-sonnet-4-6">Claude Sonnet 4.6</option>
            </select>
          </div>

          {/* Messenger-style conversation */}
          <div className="flex-1 overflow-y-auto bg-neutral-900/45 p-3.5 space-y-3 text-sm">
            {logs.map((item) => (
              <div key={item.id} className={`flex items-end gap-2 ${item.type === 'user' ? 'justify-end' : 'justify-start'}`}>
                {item.type !== 'user' && (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-white">
                    <Bot className="h-4 w-4" />
                  </span>
                )}
                <div className={`max-w-[88%] rounded-2xl px-3 py-2 shadow-sm ${item.type === 'user'
                  ? 'rounded-br-md bg-emerald-700 text-white'
                  : 'rounded-bl-md border border-neutral-800 bg-neutral-950 text-neutral-100'}`}>
                  <p className="whitespace-pre-wrap break-words text-[12px] leading-relaxed font-sans">{item.text}</p>
                  <div className={`mt-1 flex items-center justify-end gap-1.5 text-[9px] ${item.type === 'user' ? 'text-emerald-100/75' : 'text-neutral-500'}`}>
                    {item.type !== 'user' && item.action && item.action !== 'READY' && <span className="mr-auto uppercase tracking-wide">{item.action}</span>}
                    <span>{item.time}</span>
                  </div>
                </div>
                {item.type === 'user' && (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-700 text-neutral-100">
                    <UserRound className="h-4 w-4" />
                  </span>
                )}
              </div>
            ))}

            {isProcessing && (
              <div className="flex items-end gap-2" role="status" aria-live="polite">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-white"><Bot className="h-4 w-4" /></span>
                <div className="rounded-2xl rounded-bl-md border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-neutral-400">Thinking…</div>
              </div>
            )}

            {isListening && (
              <div role="status" aria-live="polite" className="rounded-xl p-2.5 border border-rose-500/40 bg-rose-950/20 text-rose-200 text-[11px] flex items-center gap-2.5">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-60" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-rose-300">Recording now · speak command</span>
                    <div className="voice-recording-wave" aria-hidden="true">
                      {Array.from({ length: 18 }, (_, index) => (
                        <span
                          key={index}
                          style={{
                            '--voice-bar-height': `${5 + ((index * 7) % 10)}px`,
                            '--voice-bar-delay': `${(index % 6) * 0.09}s`,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <span className="block truncate text-neutral-100">{transcript || 'Listening for your command…'}</span>
                </div>
              </div>
            )}
            <div ref={logEndRef} />
          </div>

          {voiceDraft.phase !== 'idle' && (
            <section className="shrink-0 border-t border-neutral-800 bg-neutral-950 px-3 py-2" aria-live="polite">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  {voiceDraft.phase === 'processing' ? (
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin text-indigo-300" />
                  ) : voiceDraft.phase === 'listening' ? (
                    <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-400" />
                  ) : (
                    <Sparkles className="h-3 w-3 shrink-0 text-indigo-300" />
                  )}
                  <h3 className="truncate text-[10px] font-bold uppercase tracking-wider text-neutral-200">
                    {voiceDraft.phase === 'listening'
                      ? 'Live voice fields'
                      : voiceDraft.phase === 'processing'
                        ? 'AI parsing · fields stay visible'
                        : voiceDraft.phase === 'cleared'
                          ? 'Voice details cleared'
                          : 'Voice field preview'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={clearVoiceDraft}
                  className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium text-neutral-400 hover:bg-neutral-800 hover:text-white"
                  title="Clear voice details and keep this panel open"
                >
                  Clear
                </button>
              </div>

              {voiceDraft.phase === 'cleared' ? (
                <p className="text-[10px] text-neutral-500">This preview stays open. Tap the microphone to start another voice request.</p>
              ) : (
                <>
                  {voiceDraft.transcript && (
                    <p className="mb-1.5 line-clamp-2 break-words text-[10px] leading-snug text-neutral-400">
                      {voiceDraft.transcript}
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                    {[
                      ['Issue', voiceDraft.fields.issue],
                      ['Cluster', voiceDraft.fields.cluster],
                      ['Building', voiceDraft.fields.building],
                      ['Flat', voiceDraft.fields.flat],
                      ['Floor', voiceDraft.fields.floor],
                      ['Resolution', voiceDraft.fields.resolution],
                      ['Category', voiceDraft.fields.category],
                      ['Client', voiceDraft.fields.client],
                      ['Phone', voiceDraft.fields.phone],
                      ['Email', voiceDraft.fields.email],
                      ['Priority', voiceDraft.fields.priority],
                    ]
                      .filter(([label, value]) => value || ['Issue', 'Cluster', 'Building', 'Flat', 'Floor', 'Resolution'].includes(label))
                      .map(([label, value]) => (
                        <div key={label} className="flex min-w-0 items-baseline gap-1 text-[10px] leading-tight">
                          <span className="shrink-0 text-neutral-500">{label}:</span>
                          <span className="min-w-0 truncate text-neutral-200" title={value || undefined}>
                            {value || (voiceDraft.phase === 'listening' || voiceDraft.phase === 'processing' ? 'Listening…' : 'Not detected')}
                          </span>
                        </div>
                      ))}
                  </div>
                </>
              )}
            </section>
          )}

          {/* Quick Command Chips & Composer */}
          <div className="p-3 border-t border-neutral-800 bg-neutral-900/80 space-y-2.5 shrink-0">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => runCommand(cmd)}
                  className="px-2 py-1 rounded-md bg-neutral-800 hover:bg-blue-600/30 text-neutral-300 hover:text-white text-[10px] font-mono border border-neutral-700 transition-colors"
                >
                  {cmd}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={isListening ? stopListening : startListening}
                disabled={isProcessing}
                className={`p-2.5 rounded-xl text-white shrink-0 transition-all ${
                  isListening
                    ? 'bg-rose-600 hover:bg-rose-700 animate-pulse'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
                title={isListening ? 'Stop voice recording' : 'Start voice recording'}
                aria-label={isListening ? 'Stop voice recording' : 'Start voice recording'}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <input
                type="text"
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="Message Al Bazzam Assistant…"
                className="min-w-0 flex-1 px-3 py-2 rounded-xl bg-neutral-800 border border-neutral-700 text-white placeholder-neutral-500 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              />

              <button
                type="submit"
                disabled={isProcessing || !transcript.trim()}
                className="p-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-40 shrink-0"
                title="Send message"
              >
                {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </form>
          </div>
          </aside>
        </>
      )}

      {/* Floating Launcher Button (when sidebar is closed) */}
      {!isOpen && isMinimized && (
        <div className="fixed bottom-20 right-3 z-50 flex items-center gap-1 rounded-xl border border-indigo-400/50 bg-neutral-950 p-1.5 text-neutral-100 shadow-2xl md:bottom-6 md:right-6">
          <button
            type="button"
            onClick={() => {
              setIsMinimized(false);
              setIsOpen(true);
            }}
            aria-label="Restore AI Assistant"
            title="Restore AI Assistant"
            className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:bg-neutral-800"
          >
            <Sparkles className="h-4 w-4 text-indigo-300" />
            <span>AI Assistant</span>
            <Maximize2 className="h-3.5 w-3.5 text-neutral-400" />
          </button>
          <button
            type="button"
            onClick={() => {
              stopListening();
              setIsMinimized(false);
              setIsMaximized(false);
            }}
            aria-label="Close minimized AI Assistant"
            title="Close AI Assistant"
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!isOpen && !isMinimized && (
        <button
          type="button"
          onClick={() => {
            setIsMinimized(false);
            setIsOpen(true);
          }}
          aria-label="Open AI Assistant"
          title="Open AI Voice Terminal Sidebar"
          className="fixed bottom-20 right-3 z-50 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 p-0 text-xs font-bold text-white shadow-2xl transition-all hover:from-blue-700 hover:to-indigo-700 active:scale-95 sm:h-auto sm:w-auto sm:gap-2 sm:px-3.5 sm:py-2.5 md:bottom-6 md:right-6"
        >
          <Sparkles className="w-4 h-4" />
          <span className="hidden sm:inline">AI Assistant</span>
          <Mic className="hidden h-3.5 w-3.5 sm:block" />
        </button>
      )}
    </>
  );
}
