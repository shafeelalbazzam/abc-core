import React, { useState, useEffect, useRef } from 'react';
import {
  Upload,
  FileSpreadsheet,
  Sparkles,
  Mic,
  MicOff,
  Camera,
  Plus,
  Trash2,
  CheckCircle2,
  Lock,
  Unlock,
  Download,
  RefreshCw,
  Volume2,
  AlertCircle,
  Loader2,
  Building2,
} from 'lucide-react';
import {
  parseSnagExcelFile,
  exportHandoverTakeoverExcel,
} from '../../utils/excelExport';
import {
  analyzeSnagPhotoWithAI,
  parseVoiceSnagWithAI,
} from '../../services/aiService';

const STORAGE_KEY = 'abc_handover_takeover_v1';

const CATEGORIES = [
  'HVAC & Cooling',
  'Plumbing & Water',
  'Electrical & Lighting',
  'Civil & Painting',
  'Carpentry & Doors',
  'Lift & Elevator',
  'Fire & Safety',
  'General Maintenance',
];

const PRIORITIES = ['Normal', 'Urgent', 'Emergency'];
const STATUSES = ['Open', 'In Progress', 'Closed'];

const createEmptyRow = (sn = 1) => ({
  id: `ht-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  sn,
  snagDate: new Date().toLocaleDateString('en-GB'),
  category: 'General Maintenance',
  equipmentName: '',
  description: '',
  qty: 1,
  unit: 'Job',
  priority: 'Normal',
  unitRate: 0,
  floor: '',
  location: '',
  flatArea: '',
  beforePhoto: '',
  beforePhotoRef: '',
  status: 'Open',
  responsibleParty: 'Al Bazzam Team',
  targetDate: '',
  closureDate: '',
  closurePhoto: '',
  closureRef: '',
  remarks: '',
});

const compressImageFile = (file, maxWidth = 700, quality = 0.72) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / (img.width || maxWidth));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round((img.width || maxWidth) * scale);
        canvas.height = Math.round((img.height || maxWidth) * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export default function HandoverTakeoverManager({
  clients = [],
  supervisors = [],
  buildings = [],
  onShowToast,
}) {
  const [mode, setMode] = useState('handover'); // 'handover' | 'takeover'
  const [meta, setMeta] = useState({
    buildingName: '',
    locationName: '',
    managedBy: 'Al Bazzam Facilities',
    clientName: '',
    inspectionDate: new Date().toLocaleDateString('en-GB'),
  });
  const [rows, setRows] = useState([createEmptyRow(1)]);
  const [lockSnagCols, setLockSnagCols] = useState(true);
  const [autoAiOnPhoto, setAutoAiOnPhoto] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [aiBusyRowId, setAiBusyRowId] = useState(null);

  // Voice Input state
  const [hasUploadedExcel, setHasUploadedExcel] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceTargetRowId, setVoiceTargetRowId] = useState(null);
  const [pendingVoiceDraft, setPendingVoiceDraft] = useState(null); // { parsed, targetId }
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const voiceBufferRef = useRef('');
  const manualStopRef = useRef(false);
  const skipNextOnEndRef = useRef(false);

  // Bulk fill helpers for Coordinator/Manager in Handover mode
  const [bulkStatus, setBulkStatus] = useState('Closed');
  const [bulkParty, setBulkParty] = useState('Al Bazzam Team');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.mode) setMode(parsed.mode);
        if (typeof parsed.hasUploadedExcel === 'boolean') setHasUploadedExcel(parsed.hasUploadedExcel);
        if (parsed.meta) setMeta((prev) => ({ ...prev, ...parsed.meta }));
        if (Array.isArray(parsed.rows) && parsed.rows.length > 0) {
          setRows(parsed.rows);
        }
      }
    } catch (e) {
      console.warn('Failed to restore Handover/Takeover state:', e);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode, hasUploadedExcel, meta, rows }));
    } catch (e) {
      console.warn('Failed to persist Handover/Takeover state:', e);
    }
  }, [mode, meta, rows]);

  const notify = (msg, type = 'success') => {
    if (onShowToast) onShowToast(msg, type);
  };

  const updateRow = (rowId, patch) => {
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, ...patch } : r))
    );
  };

  const addRow = () => {
    setRows((prev) => [...prev, createEmptyRow(prev.length + 1)]);
  };

  const removeRow = (rowId) => {
    setRows((prev) => {
      const next = prev.filter((r) => r.id !== rowId);
      return (next.length > 0 ? next : [createEmptyRow(1)]).map((r, i) => ({
        ...r,
        sn: i + 1,
      }));
    });
  };

  const handleExcelUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsImporting(true);
    try {
      const buf = await file.arrayBuffer();
      const parsed = await parseSnagExcelFile(buf);
      if (parsed.meta) {
        setMeta((prev) => ({
          ...prev,
          buildingName: parsed.meta.buildingName || prev.buildingName,
          locationName: parsed.meta.locationName || prev.locationName,
          managedBy: parsed.meta.managedBy || prev.managedBy,
          inspectionDate: parsed.meta.inspectionDate || prev.inspectionDate,
        }));
      }
      if (parsed.rows.length > 0) {
        setRows(parsed.rows);
        setHasUploadedExcel(true);
        notify(`Loaded ${parsed.rows.length} snag row(s) from ${file.name}`);
      } else {
        setRows([createEmptyRow(1)]);
        setHasUploadedExcel(true);
        notify('Template loaded (0 populated snag rows found — ready to fill).', 'info');
      }
    } catch (err) {
      console.error('Excel upload parse error:', err);
      notify(`Failed to read Excel: ${err?.message || 'Invalid .xlsx file'}`, 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const handlePhotoUpload = async (rowId, field, file) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      updateRow(rowId, { [field]: dataUrl });

      if (autoAiOnPhoto) {
        await handleRunPhotoAI(rowId, dataUrl, file.name);
      }
    } catch (err) {
      console.error('Photo upload error:', err);
      notify('Could not process photo.', 'error');
    }
  };

  const handleRunPhotoAI = async (rowId, imageOverride = null, hint = '') => {
    const targetRow = rows.find((r) => r.id === rowId);
    const img =
      imageOverride ||
      (mode === 'handover'
        ? targetRow?.closurePhoto || targetRow?.beforePhoto
        : targetRow?.beforePhoto || targetRow?.closurePhoto);

    if (!img) {
      notify('Upload a photo first to run AI detection.', 'warning');
      return;
    }

    setAiBusyRowId(rowId);
    try {
      const aiRes = await analyzeSnagPhotoWithAI(
        img,
        mode,
        hint || targetRow?.equipmentName || targetRow?.description || ''
      );

      if (mode === 'handover') {
        updateRow(rowId, {
          status: aiRes.status || 'Closed',
          closureDate: targetRow?.closureDate || new Date().toLocaleDateString('en-GB'),
          remarks: aiRes.remarks || aiRes.snagDescription || targetRow?.remarks,
        });
      } else {
        updateRow(rowId, {
          category: aiRes.category || targetRow?.category,
          equipmentName: aiRes.equipmentName || targetRow?.equipmentName,
          description: aiRes.snagDescription || targetRow?.description,
          priority: aiRes.priority || targetRow?.priority,
          unitRate: Number(aiRes.estimatedRate ?? targetRow?.unitRate ?? 0),
          remarks: aiRes.remarks || targetRow?.remarks,
        });
      }
      notify(
        aiRes.source === 'gemini-vision'
          ? 'Gemini Vision analyzed photo & filled fields.'
          : aiRes.source === 'openai-vision'
            ? 'OpenAI Vision analyzed photo & filled fields.'
            : 'Smart local detector pre-filled fields (click AI Settings to add Gemini key).'
      );
    } finally {
      setAiBusyRowId(null);
    }
  };

  const applyStringReplacement = (obj, fromVal, toVal) => {
    if (!fromVal || !toVal) return obj;
    const escaped = fromVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escaped, 'gi');
    const next = { ...obj };
    const fields = [
      'snagDate',
      'targetDate',
      'closureDate',
      'category',
      'equipmentName',
      'snagDescription',
      'description',
      'floor',
      'location',
      'flatArea',
      'status',
      'responsibleParty',
      'remarks',
    ];
    for (const key of fields) {
      if (typeof next[key] === 'string' && re.test(next[key])) {
        next[key] = next[key].replace(re, toVal);
      }
    }
    return next;
  };

  const queueVoiceDraft = (parsed, targetId = null) => {
    if (!parsed || parsed.error) {
      notify(parsed?.error || 'Could not extract fields from voice.', 'warning');
      return;
    }

    if (parsed.action === 'clear_all') {
      setVoiceTranscript('');
      voiceBufferRef.current = '';
      setPendingVoiceDraft(null);
      notify('Cleared voice text and preview draft.', 'info');
      return;
    }

    if (parsed.action === 'clear_rows') {
      setVoiceTranscript('');
      voiceBufferRef.current = '';
      setPendingVoiceDraft(null);
      setRows([createEmptyRow(1)]);
      notify('Cleared all table rows.', 'info');
      return;
    }

    if (parsed.action === 'approve') {
      if (pendingVoiceDraft) {
        approveVoiceDraft();
      } else {
        notify('No pending voice draft to approve.', 'warning');
      }
      return;
    }

    if (parsed.action === 'export_excel') {
      handleExportExcel();
      return;
    }

    if (parsed.action === 'stop_voice') {
      stopVoiceCapture(true);
      notify('Voice listening stopped.', 'info');
      return;
    }

    // If a draft is already open on screen, merge any replacement ("edit 2016 to 2026")
    // or newly spoken/parsed fields (e.g. "category gift") directly into the existing draft!
    if (
      pendingVoiceDraft &&
      !parsed.targetSn &&
      !targetId &&
      parsed.action !== 'delete'
    ) {
      setPendingVoiceDraft((prev) => {
        if (!prev) return prev;
        let updatedParsed = applyStringReplacement(
          prev.parsed,
          parsed.replaceFrom,
          parsed.replaceTo
        );
        const nonEmptyUpdates = Object.fromEntries(
          Object.entries(parsed).filter(
            ([k, v]) =>
              !['action', 'targetSn', 'replaceFrom', 'replaceTo', 'transcript', 'source'].includes(k) &&
              v !== '' &&
              v !== null &&
              v !== undefined &&
              !(k === 'category' && v === 'General Maintenance' && prev.parsed.category && prev.parsed.category !== 'General Maintenance') &&
              !(k === 'unitRate' && v === 0 && prev.parsed.unitRate > 0)
          )
        );
        updatedParsed = { ...updatedParsed, ...nonEmptyUpdates };
        return { ...prev, parsed: updatedParsed };
      });
      notify(
        parsed.replaceFrom && parsed.replaceTo
          ? `Updated "${parsed.replaceFrom}" → "${parsed.replaceTo}" on preview.`
          : 'Auto-filled fields into preview.'
      );
      return;
    }

    const inferredTargetId =
      targetId ||
      (parsed.targetSn ? rows[parsed.targetSn - 1]?.id || null : null);

    setPendingVoiceDraft({
      parsed: {
        ...parsed,
        action: targetId && (!parsed.action || parsed.action === 'add')
          ? 'edit'
          : parsed.action || 'add',
      },
      targetId: inferredTargetId,
    });
    notify('Voice parsed — review & click Approve to apply.', 'info');
  };

  const approveVoiceDraft = () => {
    if (!pendingVoiceDraft) return;
    const { parsed, targetId } = pendingVoiceDraft;
    const action = parsed.action || (targetId ? 'edit' : 'add');

    if (action === 'delete') {
      const snToDelete = parsed.targetSn;
      const deleteId =
        targetId || (snToDelete ? rows[snToDelete - 1]?.id : null);
      if (!deleteId) {
        notify(`Row S.N ${snToDelete || ''} not found to delete.`, 'warning');
        return;
      }
      removeRow(deleteId);
      setPendingVoiceDraft(null);
      notify(`Deleted S.N ${snToDelete || ''} row.`);
      return;
    }

    if (action === 'edit' || targetId) {
      const snToEdit = parsed.targetSn;
      const editId = targetId || (snToEdit ? rows[snToEdit - 1]?.id : null);
      if (!editId) {
        notify(`Row S.N ${snToEdit || ''} not found to edit.`, 'warning');
        return;
      }

      setRows((prev) =>
        prev.map((existing) => {
          if (existing.id !== editId) return existing;
          const replaced = applyStringReplacement(
            existing,
            parsed.replaceFrom,
            parsed.replaceTo
          );
          if (mode === 'handover') {
            return {
              ...replaced,
              snagDate: parsed.snagDate || replaced.snagDate,
              status: parsed.status || replaced.status || 'Closed',
              responsibleParty: parsed.responsibleParty || replaced.responsibleParty,
              targetDate: parsed.targetDate || replaced.targetDate,
              closureDate:
                parsed.closureDate ||
                (parsed.status === 'Closed'
                  ? replaced.closureDate || new Date().toLocaleDateString('en-GB')
                  : replaced.closureDate),
              unitRate: parsed.unitRate > 0 ? Number(parsed.unitRate) : replaced.unitRate,
              closurePhoto: parsed.closurePhoto || replaced.closurePhoto,
              beforePhoto: parsed.beforePhoto || replaced.beforePhoto,
              remarks: parsed.remarks || parsed.snagDescription || replaced.remarks,
            };
          }
          return {
            ...replaced,
            snagDate: parsed.snagDate || replaced.snagDate,
            category: parsed.category || replaced.category,
            equipmentName: parsed.equipmentName || replaced.equipmentName,
            description: parsed.snagDescription || replaced.description,
            qty: parsed.qty ? Number(parsed.qty) : replaced.qty || 1,
            unit: parsed.unit || replaced.unit || 'Job',
            priority: parsed.priority || replaced.priority || 'Normal',
            unitRate: parsed.unitRate > 0 ? Number(parsed.unitRate) : replaced.unitRate ?? 0,
            floor: parsed.floor || replaced.floor,
            location: parsed.location || replaced.location,
            flatArea: parsed.flatArea || replaced.flatArea,
            beforePhoto: parsed.beforePhoto || replaced.beforePhoto,
            closurePhoto: parsed.closurePhoto || replaced.closurePhoto,
            status: parsed.status || replaced.status,
            responsibleParty: parsed.responsibleParty || replaced.responsibleParty,
            targetDate: parsed.targetDate || replaced.targetDate,
            closureDate: parsed.closureDate || replaced.closureDate,
            remarks: parsed.remarks || replaced.remarks,
          };
        })
      );
      setPendingVoiceDraft(null);
      notify(`Updated S.N ${snToEdit || ''} row.`);
      return;
    }

    setRows((prev) => {
      const newRow = {
        ...createEmptyRow(prev.length + 1),
        snagDate: parsed.snagDate || new Date().toLocaleDateString('en-GB'),
        category: parsed.category || 'General Maintenance',
        equipmentName: parsed.equipmentName || '',
        description: parsed.snagDescription || parsed.transcript || '',
        qty: parsed.qty ? Number(parsed.qty) : 1,
        unit: parsed.unit || 'Job',
        priority: parsed.priority || 'Normal',
        unitRate: Number(parsed.unitRate || 0),
        floor: parsed.floor || '',
        location: parsed.location || meta.locationName || '',
        flatArea: parsed.flatArea || '',
        beforePhoto: parsed.beforePhoto || '',
        closurePhoto: parsed.closurePhoto || '',
        status: parsed.status || (mode === 'handover' ? 'Closed' : 'Open'),
        responsibleParty: parsed.responsibleParty || meta.managedBy || 'Al Bazzam Team',
        targetDate: parsed.targetDate || '',
        closureDate: parsed.closureDate || (parsed.status === 'Closed' ? new Date().toLocaleDateString('en-GB') : ''),
        remarks: parsed.remarks || '',
      };
      const isFirstBlank =
        prev.length === 1 && !prev[0].description && !prev[0].equipmentName;
      const next = isFirstBlank ? [{ ...newRow, sn: 1 }] : [...prev, newRow];
      return next.map((r, i) => ({ ...r, sn: i + 1 }));
    });
    setPendingVoiceDraft(null);
    notify('Approved & added new snag row.');
  };

  const startVoiceCapture = async (targetRowId = null) => {
    setVoiceTargetRowId(targetRowId);
    manualStopRef.current = false;
    voiceBufferRef.current = '';
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (SpeechRec) {
      const launchRecognition = () => {
        try {
          const rec = new SpeechRec();
          rec.lang = 'en-US';
          rec.interimResults = true;
          rec.continuous = true;
          let sessionFinal = '';

          rec.onresult = (event) => {
            let finalChunk = '';
            let interimChunk = '';
            for (let i = 0; i < event.results.length; i++) {
              const txt = event.results[i][0].transcript;
              if (event.results[i].isFinal) {
                finalChunk += `${txt} `;
              } else {
                interimChunk += `${txt} `;
              }
            }
            sessionFinal = finalChunk.trim();

            // Check the latest finalized phrase for instant hands-free voice commands & live field autofill
            const latestResult = event.results[event.results.length - 1];
            if (latestResult?.isFinal) {
              const rawPhrase = String(latestResult[0].transcript || '').trim();
              const spokenPhrase = rawPhrase.toLowerCase();
              if (/^(?:clear\s+all|clear|discard|cancel|reset)$/.test(spokenPhrase)) {
                voiceBufferRef.current = '';
                sessionFinal = '';
                setVoiceTranscript('');
                setPendingVoiceDraft(null);
                notify('Cleared voice text and preview draft.', 'info');
                return;
              }
              if (/^(?:stop\s+listening|stop\s+voice|stop)$/.test(spokenPhrase)) {
                stopVoiceCapture(true);
                notify('Voice listening stopped.', 'info');
                return;
              }
              if (/^(?:approve|confirm|apply)$/.test(spokenPhrase)) {
                approveVoiceDraft();
                return;
              }
              if (/^(?:download\s+excel|export\s+excel)$/.test(spokenPhrase)) {
                handleExportExcel();
                return;
              }

              // Live incremental autofill: parse each finalized phrase and merge into preview immediately
              if (rawPhrase) {
                parseVoiceSnagWithAI({ transcript: rawPhrase, mode }).then((parsed) => {
                  if (!parsed || parsed.error) return;
                  setPendingVoiceDraft((prev) => {
                    if (!prev || parsed.targetSn || targetRowId) {
                      const inferredId = targetRowId || (parsed.targetSn ? rows[parsed.targetSn - 1]?.id || null : null);
                      return {
                        parsed: {
                          ...parsed,
                          action: targetRowId && (!parsed.action || parsed.action === 'add')
                            ? 'edit'
                            : parsed.action || 'add',
                        },
                        targetId: prev?.targetId || inferredId,
                      };
                    }
                    let updated = applyStringReplacement(prev.parsed, parsed.replaceFrom, parsed.replaceTo);
                    const nonEmpty = Object.fromEntries(
                      Object.entries(parsed).filter(
                        ([k, v]) =>
                          !['action', 'targetSn', 'replaceFrom', 'replaceTo', 'transcript', 'source'].includes(k) &&
                          v !== '' &&
                          v !== null &&
                          v !== undefined &&
                          !(k === 'category' && v === 'General Maintenance' && prev.parsed.category && prev.parsed.category !== 'General Maintenance') &&
                          !(k === 'unitRate' && v === 0 && prev.parsed.unitRate > 0)
                      )
                    );
                    updated = { ...updated, ...nonEmpty };
                    return { ...prev, parsed: updated };
                  });
                });
              }
            }

            const combined = [voiceBufferRef.current, sessionFinal, interimChunk.trim()]
              .filter(Boolean)
              .join(' ');
            setVoiceTranscript(combined);
          };

          rec.onerror = (ev) => {
            // Keep listening through brief no-speech gaps unless user stopped manually
            if (ev.error === 'no-speech' && !manualStopRef.current) return;
            if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
              manualStopRef.current = true;
              setIsListening(false);
              notify('Microphone access denied.', 'error');
            }
          };

          rec.onend = async () => {
            if (sessionFinal) {
              voiceBufferRef.current = [voiceBufferRef.current, sessionFinal]
                .filter(Boolean)
                .join(' ');
            }

            // Do not auto-end on small pause gaps; restart until user clicks Stop Listening
            if (!manualStopRef.current) {
              launchRecognition();
              return;
            }

            setIsListening(false);
            if (skipNextOnEndRef.current) {
              skipNextOnEndRef.current = false;
              voiceBufferRef.current = '';
              setVoiceTranscript('');
              return;
            }
            const fullText = voiceBufferRef.current.trim();
            if (fullText) {
              setVoiceTranscript('');
              voiceBufferRef.current = '';
              setIsProcessingVoice(true);
              try {
                const parsed = await parseVoiceSnagWithAI({
                  transcript: fullText,
                  mode,
                });
                queueVoiceDraft(parsed, targetRowId);
              } finally {
                setIsProcessingVoice(false);
              }
            }
          };

          recognitionRef.current = rec;
          rec.start();
        } catch (e) {
          console.warn('SpeechRecognition failed:', e);
          setIsListening(false);
        }
      };

      setVoiceTranscript('');
      setIsListening(true);
      launchRecognition();
      return;
    }

    // Fallback: MediaRecorder -> Whisper
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setIsListening(false);
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setIsProcessingVoice(true);
        try {
          const parsed = await parseVoiceSnagWithAI({ audioBlob: blob, mode });
          if (parsed.transcript) setVoiceTranscript(parsed.transcript);
          queueVoiceDraft(parsed, targetRowId);
        } finally {
          setIsProcessingVoice(false);
        }
      };
      mediaRecorderRef.current = mr;
      setIsListening(true);
      mr.start();
    } catch (err) {
      setIsListening(false);
      notify('Microphone access denied or unavailable.', 'error');
    }
  };

  const stopVoiceCapture = (skipParse = false) => {
    skipNextOnEndRef.current = Boolean(skipParse);
    manualStopRef.current = true;
    if (recognitionRef.current && isListening) {
      recognitionRef.current.stop();
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsListening(false);
  };

  const handleVoiceFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsProcessingVoice(true);
    try {
      const parsed = await parseVoiceSnagWithAI({ audioBlob: file, mode });
      if (parsed.transcript) setVoiceTranscript(parsed.transcript);
      queueVoiceDraft(parsed, voiceTargetRowId);
    } finally {
      setIsProcessingVoice(false);
    }
  };

  const handleParseTypedVoiceText = async () => {
    const textToParse = voiceTranscript.trim();
    if (!textToParse) return;
    if (isListening) {
      stopVoiceCapture(true);
    }
    setVoiceTranscript('');
    voiceBufferRef.current = '';
    setIsProcessingVoice(true);
    try {
      const parsed = await parseVoiceSnagWithAI({
        transcript: textToParse,
        mode,
      });
      queueVoiceDraft(parsed, voiceTargetRowId);
    } finally {
      setIsProcessingVoice(false);
    }
  };

  const handleApplyBulkHandover = () => {
    const today = new Date().toLocaleDateString('en-GB');
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        status: bulkStatus || r.status,
        responsibleParty: bulkParty || r.responsibleParty,
        closureDate:
          bulkStatus === 'Closed' && !r.closureDate ? today : r.closureDate,
      }))
    );
    notify(`Applied "${bulkStatus}" & "${bulkParty}" to all ${rows.length} rows.`);
  };

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const res = await exportHandoverTakeoverExcel(rows, meta, mode);
      if (res.success) {
        notify(`Downloaded ${res.filename} (${res.jobCount} rows)`);
      } else {
        notify(res.reason || 'Export failed', 'error');
      }
    } finally {
      setIsExporting(false);
    }
  };

  const totalCost = rows.reduce(
    (sum, r) => sum + (Number(r.qty || 1) * Number(r.unitRate || 0)),
    0
  );
  const closedCount = rows.filter((r) => r.status === 'Closed').length;
  const handoverLocked = mode === 'handover' && !hasUploadedExcel;

  return (
    <div className="space-y-4">
      {/* Top Banner & Mode Selector */}
      <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-neutral-900 dark:text-white">
              Handover &amp; Takeover Snag Automation
            </h2>
            <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
              AI Photo &amp; Voice Enabled
            </span>
          </div>
          <p className="text-xs text-neutral-500 mt-1">
            {mode === 'handover'
              ? 'Handover Mode: Upload snag Excel, review incoming snags (A–N), and complete our responsible closure fields after the Before Photo column (O–T).'
              : 'Takeover Mode: Capture site snags up to Before Photo (A–N) using manual entry, AI Photo Detection, or Voice Notes, then export to the exact Building Snag Template.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1 border border-neutral-200 dark:border-neutral-700">
            <button
              onClick={() => {
                setMode('handover');
                setLockSnagCols(true);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                mode === 'handover'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900'
              }`}
            >
              Handover (Fill After Photo O–T)
            </button>
            <button
              onClick={() => {
                setMode('takeover');
                setLockSnagCols(false);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                mode === 'takeover'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900'
              }`}
            >
              Takeover (Fill Up to Photo A–N)
            </button>
          </div>

          <label className="cursor-pointer px-3 py-2 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1.5">
            {isImporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>Upload Snag Excel</span>
            <input
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={handleExcelUpload}
            />
          </label>

          <button
            onClick={handleExportExcel}
            disabled={isExporting || handoverLocked}
            className="px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-sm disabled:opacity-60"
          >
            {isExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Download Excel</span>
          </button>
        </div>
      </div>

      {/* Handover Upload-First Gate */}
      {handoverLocked ? (
        <div className="bg-amber-50 dark:bg-amber-950/30 border-2 border-dashed border-amber-300 dark:border-amber-700 rounded-xl p-8 text-center space-y-3">
          <FileSpreadsheet className="w-10 h-10 text-amber-600 mx-auto" />
          <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
            Upload Snag Excel File Required for Handover
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-300 max-w-lg mx-auto">
            In Handover mode, please upload the incoming Building Snag Excel file first. Once loaded, you can edit closure columns (O–T), use Voice/AI Photo updates, and download the completed Excel.
          </p>
          <label className="inline-flex cursor-pointer px-4 py-2.5 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white items-center gap-2 shadow-sm">
            {isImporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            <span>Upload Snag Excel (.xlsx)</span>
            <input
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={handleExcelUpload}
            />
          </label>
        </div>
      ) : (
        <>
      {/* Project Header Metadata */}
      <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
            Building / Project
          </label>
          <input
            type="text"
            list="ht-buildings-list"
            value={meta.buildingName}
            onChange={(e) => setMeta({ ...meta, buildingName: e.target.value })}
            placeholder="e.g. Tower A / UBS 295"
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-white"
          />
          <datalist id="ht-buildings-list">
            {buildings.map((b) => (
              <option key={b.id || b.name} value={b.name} />
            ))}
          </datalist>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
            Location / Cluster
          </label>
          <input
            type="text"
            value={meta.locationName}
            onChange={(e) => setMeta({ ...meta, locationName: e.target.value })}
            placeholder="e.g. Al Reem Island"
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-white"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
            Client
          </label>
          <select
            value={meta.clientName}
            onChange={(e) =>
              setMeta({
                ...meta,
                clientName: e.target.value,
                managedBy: e.target.value || meta.managedBy,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-white"
          >
            <option value="">Select Client...</option>
            {clients.map((c) => (
              <option key={c.id || c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
            Managed By
          </label>
          <input
            type="text"
            value={meta.managedBy}
            onChange={(e) => setMeta({ ...meta, managedBy: e.target.value })}
            placeholder="Al Bazzam Facilities"
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-white"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
            Inspection Date
          </label>
          <input
            type="text"
            value={meta.inspectionDate}
            onChange={(e) => setMeta({ ...meta, inspectionDate: e.target.value })}
            placeholder="DD/MM/YYYY"
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-900 dark:text-white"
          />
        </div>
      </div>

      {/* AI Voice & Quick-Fill Automation Bar */}
      <div className="bg-gradient-to-r from-indigo-50 via-blue-50 to-emerald-50 dark:from-indigo-950/30 dark:via-blue-950/20 dark:to-emerald-950/20 rounded-xl border border-indigo-200 dark:border-indigo-800/50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span className="text-xs font-bold text-neutral-900 dark:text-white">
              AI Voice &amp; Photo Auto-Fill Assistant
            </span>
            <span className="text-[11px] text-neutral-500">
              Speak a complaint or closure note to auto-create/fill a row, or upload a photo for auto-detection.
            </span>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoAiOnPhoto}
                onChange={(e) => setAutoAiOnPhoto(e.target.checked)}
                className="rounded border-neutral-300 text-indigo-600"
              />
              Auto-AI on Photo Upload
            </label>

            {mode === 'handover' && (
              <button
                onClick={() => setLockSnagCols((v) => !v)}
                className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 flex items-center gap-1"
              >
                {lockSnagCols ? (
                  <>
                    <Lock className="w-3 h-3 text-amber-600" />
                    <span>Snag Cols (A–N) Locked</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-3 h-3 text-emerald-600" />
                    <span>Snag Cols Unlocked</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-2">
          <button
            onClick={() => (isListening ? stopVoiceCapture() : startVoiceCapture(null))}
            disabled={isProcessingVoice}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-all ${
              isListening
                ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="w-3.5 h-3.5" />
                <span>Stop Listening</span>
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5" />
                <span>Speak to Add Snag</span>
              </>
            )}
          </button>

          <input
            type="text"
            value={voiceTranscript}
            onChange={(e) => setVoiceTranscript(e.target.value)}
            placeholder='Or type/paste voice note: e.g. "date 8 12 2026 category hvac description test"'
            className="flex-1 px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white"
          />

          <button
            onClick={handleParseTypedVoiceText}
            disabled={isProcessingVoice || !voiceTranscript.trim()}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 hover:opacity-90 disabled:opacity-40 flex items-center justify-center gap-1.5 shrink-0"
          >
            {isProcessingVoice ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>AI Parse &amp; Fill</span>
          </button>
        </div>

        {/* Bulk Coordinator/Manager Controls in Handover Mode */}
        {mode === 'handover' && (
          <div className="pt-2 border-t border-indigo-200/60 dark:border-indigo-800/40 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-emerald-800 dark:text-emerald-300">
              Coordinator Quick Bulk Fill (After Photo):
            </span>
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
              className="px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              type="text"
              list="ht-supervisors-list"
              value={bulkParty}
              onChange={(e) => setBulkParty(e.target.value)}
              placeholder="Responsible Party"
              className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs"
            />
            <datalist id="ht-supervisors-list">
              <option value="Al Bazzam Team" />
              {supervisors.map((s) => (
                <option key={s.id || s.name} value={s.name} />
              ))}
            </datalist>
            <button
              onClick={handleApplyBulkHandover}
              className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px]"
            >
              Apply to All Rows
            </button>
          </div>
        )}
      </div>

      {/* Voice Preview & Approval Card (must approve before adding/editing/deleting row) */}
      {pendingVoiceDraft && (
        <div className="bg-white dark:bg-neutral-900 rounded-xl border-2 border-indigo-400 dark:border-indigo-600 p-4 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200">
                {pendingVoiceDraft.parsed.action === 'delete'
                  ? `Delete Row S.N ${pendingVoiceDraft.parsed.targetSn || '?'}`
                  : pendingVoiceDraft.parsed.action === 'edit' || pendingVoiceDraft.targetId
                    ? `Edit Row S.N ${pendingVoiceDraft.parsed.targetSn || ''}`
                    : 'Add New Snag Row'}
              </span>
              <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Review Voice Data Before Applying
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPendingVoiceDraft(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100"
              >
                Discard
              </button>
              <button
                onClick={approveVoiceDraft}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 ${
                  pendingVoiceDraft.parsed.action === 'delete'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {pendingVoiceDraft.parsed.action === 'delete'
                    ? 'Approve Delete'
                    : pendingVoiceDraft.parsed.action === 'edit' || pendingVoiceDraft.targetId
                      ? 'Approve Update'
                      : 'Approve & Add Row'}
                </span>
              </button>
            </div>
          </div>

          {pendingVoiceDraft.parsed.action !== 'delete' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500">Date</label>
                <input
                  type="text"
                  value={pendingVoiceDraft.parsed.snagDate || ''}
                  onChange={(e) =>
                    setPendingVoiceDraft((d) => ({
                      ...d,
                      parsed: { ...d.parsed, snagDate: e.target.value },
                    }))
                  }
                  className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500">Category</label>
                <input
                  type="text"
                  value={pendingVoiceDraft.parsed.category || ''}
                  onChange={(e) =>
                    setPendingVoiceDraft((d) => ({
                      ...d,
                      parsed: { ...d.parsed, category: e.target.value },
                    }))
                  }
                  className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500">Equipment</label>
                <input
                  type="text"
                  value={pendingVoiceDraft.parsed.equipmentName || ''}
                  onChange={(e) =>
                    setPendingVoiceDraft((d) => ({
                      ...d,
                      parsed: { ...d.parsed, equipmentName: e.target.value },
                    }))
                  }
                  className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-[11px]"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] font-semibold text-neutral-500">Complaint / Description</label>
                <input
                  type="text"
                  value={pendingVoiceDraft.parsed.snagDescription || ''}
                  onChange={(e) =>
                    setPendingVoiceDraft((d) => ({
                      ...d,
                      parsed: { ...d.parsed, snagDescription: e.target.value },
                    }))
                  }
                  className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500">Priority</label>
                <select
                  value={pendingVoiceDraft.parsed.priority || 'Normal'}
                  onChange={(e) =>
                    setPendingVoiceDraft((d) => ({
                      ...d,
                      parsed: { ...d.parsed, priority: e.target.value },
                    }))
                  }
                  className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-[11px]"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500">Rate (AED)</label>
                <input
                  type="number"
                  min={0}
                  value={pendingVoiceDraft.parsed.unitRate || 0}
                  onChange={(e) =>
                    setPendingVoiceDraft((d) => ({
                      ...d,
                      parsed: { ...d.parsed, unitRate: Number(e.target.value) || 0 },
                    }))
                  }
                  className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500">Floor</label>
                <input
                  type="text"
                  value={pendingVoiceDraft.parsed.floor || ''}
                  onChange={(e) =>
                    setPendingVoiceDraft((d) => ({
                      ...d,
                      parsed: { ...d.parsed, floor: e.target.value },
                    }))
                  }
                  className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500">Flat / Area</label>
                <input
                  type="text"
                  value={pendingVoiceDraft.parsed.flatArea || ''}
                  onChange={(e) =>
                    setPendingVoiceDraft((d) => ({
                      ...d,
                      parsed: { ...d.parsed, flatArea: e.target.value },
                    }))
                  }
                  className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500">Status</label>
                <input
                  type="text"
                  value={pendingVoiceDraft.parsed.status || ''}
                  onChange={(e) =>
                    setPendingVoiceDraft((d) => ({
                      ...d,
                      parsed: { ...d.parsed, status: e.target.value },
                    }))
                  }
                  className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500">Responsible</label>
                <input
                  type="text"
                  value={pendingVoiceDraft.parsed.responsibleParty || ''}
                  onChange={(e) =>
                    setPendingVoiceDraft((d) => ({
                      ...d,
                      parsed: { ...d.parsed, responsibleParty: e.target.value },
                    }))
                  }
                  className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-[11px]"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] font-semibold text-neutral-500">Remarks</label>
                <input
                  type="text"
                  value={pendingVoiceDraft.parsed.remarks || ''}
                  onChange={(e) =>
                    setPendingVoiceDraft((d) => ({
                      ...d,
                      parsed: { ...d.parsed, remarks: e.target.value },
                    }))
                  }
                  className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-[11px]"
                />
              </div>

              {/* Upload Photo Options in Voice Review Card */}
              <div className="col-span-2 sm:col-span-3 lg:col-span-6 pt-2 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center gap-3">
                <label className="cursor-pointer px-3 py-1.5 rounded-lg border border-dashed border-blue-400 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-[11px] font-semibold flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" />
                  <span>{pendingVoiceDraft.parsed.beforePhoto ? 'Replace Before Photo (N)' : 'Upload Before Photo (N)'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const dataUrl = await compressImageFile(file);
                      setPendingVoiceDraft((d) => d ? { ...d, parsed: { ...d.parsed, beforePhoto: dataUrl } } : d);
                      if (autoAiOnPhoto) {
                        const aiRes = await analyzeSnagPhotoWithAI(dataUrl, mode, file.name);
                        setPendingVoiceDraft((d) => {
                          if (!d) return d;
                          return {
                            ...d,
                            parsed: {
                              ...d.parsed,
                              beforePhoto: dataUrl,
                              category: d.parsed.category && d.parsed.category !== 'General Maintenance' ? d.parsed.category : aiRes.category,
                              equipmentName: d.parsed.equipmentName || aiRes.equipmentName,
                              snagDescription: d.parsed.snagDescription || aiRes.snagDescription,
                              priority: d.parsed.priority || aiRes.priority,
                              unitRate: d.parsed.unitRate || aiRes.estimatedRate || 0,
                            },
                          };
                        });
                      }
                    }}
                  />
                </label>
                {pendingVoiceDraft.parsed.beforePhoto && (
                  <img
                    src={pendingVoiceDraft.parsed.beforePhoto}
                    alt="Before preview"
                    className="w-12 h-9 object-cover rounded border border-blue-300"
                  />
                )}

                <label className="cursor-pointer px-3 py-1.5 rounded-lg border border-dashed border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" />
                  <span>{pendingVoiceDraft.parsed.closurePhoto ? 'Replace Closure Photo (S)' : 'Upload Closure Photo (S)'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const dataUrl = await compressImageFile(file);
                      setPendingVoiceDraft((d) => d ? { ...d, parsed: { ...d.parsed, closurePhoto: dataUrl } } : d);
                    }}
                  />
                </label>
                {pendingVoiceDraft.parsed.closurePhoto && (
                  <img
                    src={pendingVoiceDraft.parsed.closurePhoto}
                    alt="Closure preview"
                    className="w-12 h-9 object-cover rounded border border-emerald-300"
                  />
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs">
        <div className="flex items-center gap-4 text-neutral-600 dark:text-neutral-400">
          <span>
            Total Items: <strong className="text-neutral-900 dark:text-white">{rows.length}</strong>
          </span>
          <span>
            Closed: <strong className="text-emerald-600">{closedCount}</strong>
          </span>
          <span>
            Total Cost (AED):{' '}
            <strong className="text-neutral-900 dark:text-white">
              {totalCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </strong>
          </span>
        </div>

        <button
          onClick={addRow}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Snag Row</span>
        </button>
      </div>

      {/* Mobile Card View (Android / iOS) */}
      <div className="md:hidden space-y-3">
        {rows.map((row, idx) => {
          const snagDisabled = mode === 'handover' && lockSnagCols;
          const isAiBusy = aiBusyRowId === row.id;
          return (
            <div
              key={row.id}
              className={`rounded-xl border p-3.5 space-y-3 ${
                (idx + 1) % 2 === 1
                  ? 'bg-[#D9E1F2]/40 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/40'
                  : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-amber-400/90 text-neutral-900 text-xs font-bold">
                    S.N {idx + 1}
                  </span>
                  <input
                    type="text"
                    disabled={snagDisabled}
                    value={row.snagDate}
                    onChange={(e) => updateRow(row.id, { snagDate: e.target.value })}
                    className="w-24 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white/90 dark:bg-neutral-800 text-xs disabled:opacity-70"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleRunPhotoAI(row.id)}
                    disabled={isAiBusy}
                    className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold flex items-center gap-1"
                  >
                    {isAiBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                    <span>AI</span>
                  </button>
                  <button
                    onClick={() =>
                      isListening && voiceTargetRowId === row.id
                        ? stopVoiceCapture()
                        : startVoiceCapture(row.id)
                    }
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 ${
                      isListening && voiceTargetRowId === row.id
                        ? 'bg-red-600 text-white'
                        : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                    }`}
                  >
                    <Mic className="w-3 h-3" />
                    <span>Voice</span>
                  </button>
                  <button
                    onClick={() => removeRow(row.id)}
                    className="p-1.5 text-neutral-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">Category</label>
                  <select
                    disabled={snagDisabled}
                    value={row.category}
                    onChange={(e) => updateRow(row.id, { category: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs disabled:opacity-70"
                  >
                    {[...new Set([...CATEGORIES, row.category].filter(Boolean))].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">Equipment / Asset</label>
                  <input
                    type="text"
                    disabled={snagDisabled}
                    value={row.equipmentName}
                    onChange={(e) => updateRow(row.id, { equipmentName: e.target.value })}
                    placeholder="Equipment"
                    className="w-full px-2 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs disabled:opacity-70"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">Snag Description</label>
                <textarea
                  rows={2}
                  disabled={snagDisabled}
                  value={row.description}
                  onChange={(e) => updateRow(row.id, { description: e.target.value })}
                  placeholder="Snag description..."
                  className="w-full px-2 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs disabled:opacity-70"
                />
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">Priority</label>
                  <select
                    disabled={snagDisabled}
                    value={row.priority}
                    onChange={(e) => updateRow(row.id, { priority: e.target.value })}
                    className="w-full px-2 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs disabled:opacity-70"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">Qty</label>
                  <input
                    type="number"
                    min={1}
                    disabled={snagDisabled}
                    value={row.qty}
                    onChange={(e) => updateRow(row.id, { qty: Number(e.target.value) || 1 })}
                    className="w-full px-2 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">Rate (AED)</label>
                  <input
                    type="number"
                    min={0}
                    disabled={snagDisabled}
                    value={row.unitRate}
                    onChange={(e) => updateRow(row.id, { unitRate: Number(e.target.value) || 0 })}
                    className="w-full px-2 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs disabled:opacity-70"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <input
                  type="text"
                  disabled={snagDisabled}
                  value={row.floor}
                  onChange={(e) => updateRow(row.id, { floor: e.target.value })}
                  placeholder="Floor"
                  className="w-full px-2 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs disabled:opacity-70"
                />
                <input
                  type="text"
                  disabled={snagDisabled}
                  value={row.flatArea}
                  onChange={(e) => updateRow(row.id, { flatArea: e.target.value })}
                  placeholder="Flat / Common Area"
                  className="w-full px-2 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs disabled:opacity-70"
                />
              </div>

              {/* Handover / Closure Fields */}
              <div className="p-2.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 space-y-2">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 mb-0.5">Status (O)</label>
                    <select
                      value={row.status}
                      onChange={(e) => {
                        const nextStatus = e.target.value;
                        updateRow(row.id, {
                          status: nextStatus,
                          closureDate:
                            nextStatus === 'Closed' && !row.closureDate
                              ? new Date().toLocaleDateString('en-GB')
                              : row.closureDate,
                        });
                      }}
                      className="w-full px-2 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-xs font-semibold"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 mb-0.5">Responsible (P)</label>
                    <input
                      type="text"
                      list="ht-supervisors-list"
                      value={row.responsibleParty}
                      onChange={(e) => updateRow(row.id, { responsibleParty: e.target.value })}
                      placeholder="Coordinator / Tech"
                      className="w-full px-2 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="cursor-pointer p-2 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-blue-600 bg-white/80 dark:bg-neutral-800">
                    <Camera className="w-3.5 h-3.5" />
                    <span>{row.beforePhoto ? 'Before Photo ✓' : 'Before Photo (N)'}</span>
                    {!snagDisabled && (
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handlePhotoUpload(row.id, 'beforePhoto', e.target.files?.[0])}
                      />
                    )}
                  </label>
                  <label className="cursor-pointer p-2 rounded-lg border border-dashed border-emerald-400 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-white/80 dark:bg-neutral-800">
                    <Camera className="w-3.5 h-3.5" />
                    <span>{row.closurePhoto ? 'After Photo ✓' : 'Closure Photo (S)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handlePhotoUpload(row.id, 'closurePhoto', e.target.files?.[0])}
                    />
                  </label>
                </div>

                <textarea
                  rows={2}
                  value={row.remarks}
                  onChange={(e) => updateRow(row.id, { remarks: e.target.value })}
                  placeholder="Coordinator / Manager remarks (T)..."
                  className="w-full px-2 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-xs"
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Snag Table */}
      <div className="hidden md:block bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1400px]">
          <thead>
            <tr className="bg-amber-400/90 text-neutral-900 text-[11px] font-bold uppercase">
              <th className="p-2 border-r border-amber-500/40 w-10 text-center">S.N</th>
              <th className="p-2 border-r border-amber-500/40 w-24">Date</th>
              <th className="p-2 border-r border-amber-500/40 w-36">Category</th>
              <th className="p-2 border-r border-amber-500/40 w-36">Equipment / Asset</th>
              <th className="p-2 border-r border-amber-500/40 w-56">Snag Description</th>
              <th className="p-2 border-r border-amber-500/40 w-14">Qty</th>
              <th className="p-2 border-r border-amber-500/40 w-20">Priority</th>
              <th className="p-2 border-r border-amber-500/40 w-20">Rate (AED)</th>
              <th className="p-2 border-r border-amber-500/40 w-28">Floor / Flat</th>
              <th className="p-2 border-r border-amber-500/40 w-32">Before Photo (N)</th>
              <th className="p-2 border-r border-emerald-600/40 bg-emerald-600 text-white w-28">
                Status (O)
              </th>
              <th className="p-2 border-r border-emerald-600/40 bg-emerald-600 text-white w-36">
                Responsible (P)
              </th>
              <th className="p-2 border-r border-emerald-600/40 bg-emerald-600 text-white w-28">
                Target / Closure (Q-R)
              </th>
              <th className="p-2 border-r border-emerald-600/40 bg-emerald-600 text-white w-36">
                Closure Photo / JCR (S)
              </th>
              <th className="p-2 border-r border-emerald-600/40 bg-emerald-600 text-white w-48">
                Remarks (T)
              </th>
              <th className="p-2 bg-neutral-800 text-white w-20 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="text-xs divide-y divide-neutral-200 dark:divide-neutral-800">
            {rows.map((row, idx) => {
              const isOddSn = (idx + 1) % 2 === 1;
              const snagDisabled = mode === 'handover' && lockSnagCols;
              const isAiBusy = aiBusyRowId === row.id;

              return (
                <tr
                  key={row.id}
                  className={
                    isOddSn
                      ? 'bg-[#D9E1F2]/60 dark:bg-blue-950/20'
                      : 'bg-white dark:bg-neutral-900'
                  }
                >
                  <td className="p-2 text-center font-bold text-neutral-700 dark:text-neutral-300">
                    {idx + 1}
                  </td>

                  <td className="p-1.5">
                    <input
                      type="text"
                      disabled={snagDisabled}
                      value={row.snagDate}
                      onChange={(e) => updateRow(row.id, { snagDate: e.target.value })}
                      className="w-full px-1.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white/80 dark:bg-neutral-800 disabled:opacity-70 text-[11px]"
                    />
                  </td>

                  <td className="p-1.5">
                    <select
                      disabled={snagDisabled}
                      value={row.category}
                      onChange={(e) => updateRow(row.id, { category: e.target.value })}
                      className="w-full px-1.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white/80 dark:bg-neutral-800 disabled:opacity-70 text-[11px]"
                    >
                      {[...new Set([...CATEGORIES, row.category].filter(Boolean))].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </td>

                  <td className="p-1.5">
                    <input
                      type="text"
                      disabled={snagDisabled}
                      value={row.equipmentName}
                      onChange={(e) => updateRow(row.id, { equipmentName: e.target.value })}
                      placeholder="Equipment / Asset"
                      className="w-full px-1.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white/80 dark:bg-neutral-800 disabled:opacity-70 text-[11px]"
                    />
                  </td>

                  <td className="p-1.5">
                    <textarea
                      rows={2}
                      disabled={snagDisabled}
                      value={row.description}
                      onChange={(e) => updateRow(row.id, { description: e.target.value })}
                      placeholder="Snag description..."
                      className="w-full px-1.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white/80 dark:bg-neutral-800 disabled:opacity-70 text-[11px]"
                    />
                  </td>

                  <td className="p-1.5">
                    <input
                      type="number"
                      min={1}
                      disabled={snagDisabled}
                      value={row.qty}
                      onChange={(e) => updateRow(row.id, { qty: Number(e.target.value) || 1 })}
                      className="w-full px-1.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white/80 dark:bg-neutral-800 disabled:opacity-70 text-[11px]"
                    />
                  </td>

                  <td className="p-1.5">
                    <select
                      disabled={snagDisabled}
                      value={row.priority}
                      onChange={(e) => updateRow(row.id, { priority: e.target.value })}
                      className="w-full px-1.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white/80 dark:bg-neutral-800 disabled:opacity-70 text-[11px]"
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </td>

                  <td className="p-1.5">
                    <input
                      type="number"
                      min={0}
                      disabled={snagDisabled}
                      value={row.unitRate}
                      onChange={(e) => updateRow(row.id, { unitRate: Number(e.target.value) || 0 })}
                      className="w-full px-1.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white/80 dark:bg-neutral-800 disabled:opacity-70 text-[11px]"
                    />
                  </td>

                  <td className="p-1.5 space-y-1">
                    <input
                      type="text"
                      disabled={snagDisabled}
                      value={row.floor}
                      onChange={(e) => updateRow(row.id, { floor: e.target.value })}
                      placeholder="Floor"
                      className="w-full px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-700 bg-white/80 dark:bg-neutral-800 disabled:opacity-70 text-[11px]"
                    />
                    <input
                      type="text"
                      disabled={snagDisabled}
                      value={row.flatArea}
                      onChange={(e) => updateRow(row.id, { flatArea: e.target.value })}
                      placeholder="Flat / Area"
                      className="w-full px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-700 bg-white/80 dark:bg-neutral-800 disabled:opacity-70 text-[11px]"
                    />
                  </td>

                  {/* Column N: Before Photo */}
                  <td className="p-1.5">
                    <div className="flex flex-col items-center gap-1">
                      {row.beforePhoto ? (
                        <img
                          src={row.beforePhoto}
                          alt="Before"
                          className="w-20 h-14 object-cover rounded border border-neutral-300"
                        />
                      ) : (
                        <div className="w-20 h-10 rounded border border-dashed border-neutral-300 flex items-center justify-center text-[10px] text-neutral-400">
                          {row.beforePhotoRef || 'No photo'}
                        </div>
                      )}
                      {!snagDisabled && (
                        <label className="cursor-pointer text-[10px] font-semibold text-blue-600 hover:underline flex items-center gap-0.5">
                          <Camera className="w-3 h-3" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handlePhotoUpload(row.id, 'beforePhoto', e.target.files?.[0])
                            }
                          />
                        </label>
                      )}
                    </div>
                  </td>

                  {/* Column O: Status (Handover Responsible) */}
                  <td className="p-1.5 bg-emerald-50/40 dark:bg-emerald-950/10">
                    <select
                      value={row.status}
                      onChange={(e) => {
                        const nextStatus = e.target.value;
                        updateRow(row.id, {
                          status: nextStatus,
                          closureDate:
                            nextStatus === 'Closed' && !row.closureDate
                              ? new Date().toLocaleDateString('en-GB')
                              : row.closureDate,
                        });
                      }}
                      className="w-full px-1.5 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-[11px] font-semibold"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>

                  {/* Column P: Responsible Party */}
                  <td className="p-1.5 bg-emerald-50/40 dark:bg-emerald-950/10">
                    <input
                      type="text"
                      list="ht-supervisors-list"
                      value={row.responsibleParty}
                      onChange={(e) =>
                        updateRow(row.id, { responsibleParty: e.target.value })
                      }
                      placeholder="Coordinator / Tech"
                      className="w-full px-1.5 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-[11px]"
                    />
                  </td>

                  {/* Columns Q-R: Target & Closure Date */}
                  <td className="p-1.5 bg-emerald-50/40 dark:bg-emerald-950/10 space-y-1">
                    <input
                      type="text"
                      value={row.targetDate}
                      onChange={(e) => updateRow(row.id, { targetDate: e.target.value })}
                      placeholder="Target DD/MM/YY"
                      className="w-full px-1.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-[11px]"
                    />
                    <input
                      type="text"
                      value={row.closureDate}
                      onChange={(e) => updateRow(row.id, { closureDate: e.target.value })}
                      placeholder="Closed DD/MM/YY"
                      className="w-full px-1.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-[11px]"
                    />
                  </td>

                  {/* Column S: Closure Photo / JCR */}
                  <td className="p-1.5 bg-emerald-50/40 dark:bg-emerald-950/10">
                    <div className="flex flex-col items-center gap-1">
                      {row.closurePhoto ? (
                        <img
                          src={row.closurePhoto}
                          alt="Closure"
                          className="w-20 h-14 object-cover rounded border border-emerald-400"
                        />
                      ) : (
                        <div className="w-20 h-10 rounded border border-dashed border-emerald-300 flex items-center justify-center text-[10px] text-emerald-700 dark:text-emerald-300">
                          After Photo
                        </div>
                      )}
                      <label className="cursor-pointer text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-0.5">
                        <Camera className="w-3 h-3" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            handlePhotoUpload(row.id, 'closurePhoto', e.target.files?.[0])
                          }
                        />
                      </label>
                      <input
                        type="text"
                        value={row.closureRef}
                        onChange={(e) => updateRow(row.id, { closureRef: e.target.value })}
                        placeholder="JCR Ref"
                        className="w-full px-1 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-neutral-800 text-[10px]"
                      />
                    </div>
                  </td>

                  {/* Column T: Remarks */}
                  <td className="p-1.5 bg-emerald-50/40 dark:bg-emerald-950/10">
                    <textarea
                      rows={2}
                      value={row.remarks}
                      onChange={(e) => updateRow(row.id, { remarks: e.target.value })}
                      placeholder="Coordinator / Manager remarks..."
                      className="w-full px-1.5 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-[11px]"
                    />
                  </td>

                  {/* Row Actions: AI Photo, AI Voice, Delete */}
                  <td className="p-1.5 text-center">
                    <div className="flex flex-col items-center gap-1">
                      <button
                        onClick={() => handleRunPhotoAI(row.id)}
                        disabled={isAiBusy}
                        title="AI Detect from Photo"
                        className="w-full px-1.5 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-semibold flex items-center justify-center gap-1"
                      >
                        {isAiBusy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>AI Photo</span>
                      </button>

                      <button
                        onClick={() =>
                          isListening && voiceTargetRowId === row.id
                            ? stopVoiceCapture()
                            : startVoiceCapture(row.id)
                        }
                        title="Fill this row by Voice"
                        className={`w-full px-1.5 py-1 rounded text-[10px] font-semibold flex items-center justify-center gap-1 ${
                          isListening && voiceTargetRowId === row.id
                            ? 'bg-red-600 text-white'
                            : 'bg-blue-50 hover:bg-blue-100 text-blue-700'
                        }`}
                      >
                        <Mic className="w-3 h-3" />
                        <span>Voice</span>
                      </button>

                      <button
                        onClick={() => removeRow(row.id)}
                        title="Remove row"
                        className="p-1 text-neutral-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
        </>
      )}
    </div>
  );
}
