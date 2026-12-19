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
  Lock,
  Unlock,
  Download,
  RefreshCw,
  Volume2,
  AlertCircle,
  Loader2,
  Building2,
  Save,
  CheckCircle2,
} from 'lucide-react';
import {
  parseSnagExcelFile,
  exportHandoverTakeoverExcel,
} from '../../utils/excelExport';
import {
  analyzeSnagPhotoWithAI,
  parseVoiceSnagWithAI,
  detectCategoryRule,
  getOpenAIConfig,
  DEFAULT_GEMINI_MODEL,
} from '../../services/aiService';
import {
  SearchableCombobox,
} from './CreateJobModal';
import {
  saveComplaintCategoriesToStorage,
  syncComplaintCategoryToSupabase,
  syncComplaintProblemToSupabase,
  saveBuildingsToStorage,
  syncBuildingToSupabase,
  saveClustersToStorage,
  syncClusterToSupabase,
  saveClientsToStorage,
  syncClientToSupabase,
  fetchSnagBatchesFromSupabase,
  syncSnagBatchToSupabase,
  deleteSnagBatchFromSupabase,
  subscribeToSnagBatchesRealtime,
} from '../../services/facilitiesService';
import { isSupabaseConfigured, getSupabaseClient } from '../../lib/supabaseClient';
import { saveAppSettingToSupabase } from '../../services/supabaseService';

const STORAGE_KEY = 'abc_handover_takeover_v1';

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
  assignedEngineerId: '',
  assignedEngineerName: '',
});

function CatalogAutocomplete({
  label,
  value = '',
  options = [],
  placeholder = 'Type to search...',
  disabled = false,
  canCreate = false,
  createLabel = 'Add',
  compact = false,
  onSelect,
  onCreate,
}) {
  const [query, setQuery] = useState(value || '');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const blurTimerRef = useRef(null);

  useEffect(() => setQuery(value || ''), [value]);

  useEffect(() => () => {
    if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
  }, []);

  useEffect(() => {
    const onPointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, []);

  const normalizedQuery = String(query || '').trim().toLowerCase();
  const matchingOptions = options.filter((option) =>
    `${option.label || ''} ${option.sublabel || ''}`.toLowerCase().includes(normalizedQuery)
  );
  const hasExactMatch = options.some((option) =>
    option.isCatalog !== false && String(option.label || '').trim().toLowerCase() === normalizedQuery
  );

  const cancelPendingBlur = () => {
    if (blurTimerRef.current) {
      clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
  };

  const selectOption = (option) => {
    cancelPendingBlur();
    onSelect?.(option.value);
    setQuery(option.label || String(option.value));
    setIsOpen(false);
  };

  const createOption = async () => {
    cancelPendingBlur();
    const name = String(query || '').trim();
    if (!name || !canCreate || hasExactMatch) return;
    setIsOpen(false);
    await onCreate?.(name);
  };

  const handleInputBlur = () => {
    cancelPendingBlur();
    blurTimerRef.current = setTimeout(() => {
      const name = String(query || '').trim();
      if (!name || disabled) {
        setIsOpen(false);
        return;
      }
      const exactOpt = options.find(
        (option) => option.isCatalog !== false && String(option.label || '').trim().toLowerCase() === name.toLowerCase()
      );
      if (exactOpt) {
        if (String(exactOpt.value) !== String(value) && String(exactOpt.label) !== String(value)) {
          onSelect?.(exactOpt.value);
        }
        setIsOpen(false);
        return;
      }
      if (canCreate && name !== String(value || '').trim()) {
        void createOption();
      } else {
        setIsOpen(false);
      }
    }, 180);
  };

  return (
    <div className="relative min-w-0" ref={containerRef}>
      {label && <label className={`mb-1 block font-semibold text-neutral-500 ${compact ? 'text-[10px]' : 'text-[10px]'}`}>{label}</label>}
      <input
        type="text"
        value={query}
        disabled={disabled}
        onFocus={() => {
          cancelPendingBlur();
          setIsOpen(true);
        }}
        onBlur={handleInputBlur}
        onChange={(event) => {
          setQuery(event.target.value);
          setIsOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          if (hasExactMatch && matchingOptions.length) {
            selectOption(matchingOptions[0]);
          } else if (canCreate && normalizedQuery && !hasExactMatch) {
            void createOption();
          } else if (matchingOptions.length) {
            selectOption(matchingOptions[0]);
          }
        }}
        placeholder={placeholder}
        className={`w-full rounded-lg border border-neutral-200 bg-white text-neutral-900 outline-none placeholder:text-neutral-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white disabled:opacity-60 ${compact ? 'px-1.5 py-1 text-[11px]' : 'px-2 py-1.5 text-xs'}`}
      />
      {isOpen && !disabled && (
        <div className="absolute left-0 right-0 top-full z-[70] mt-1 max-h-56 overflow-y-auto rounded-lg border border-neutral-200 bg-white py-1 shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
          {matchingOptions.map((option) => (
            <button
              key={`${option.value}-${option.sublabel || ''}`}
              type="button"
              role="option"
              onPointerDown={() => cancelPendingBlur()}
              onMouseDown={(event) => {
                event.preventDefault();
                cancelPendingBlur();
              }}
              onClick={() => selectOption(option)}
              className="block w-full px-2.5 py-2 text-left text-xs text-neutral-800 hover:bg-blue-50 dark:text-neutral-100 dark:hover:bg-blue-950/50"
            >
              <span className="block truncate font-medium">{option.label}</span>
              {option.sublabel && <span className="block truncate text-[10px] text-neutral-500">{option.sublabel}</span>}
            </button>
          ))}
          {canCreate && normalizedQuery && !hasExactMatch && (
            <button
              type="button"
              onPointerDown={() => cancelPendingBlur()}
              onMouseDown={(event) => {
                event.preventDefault();
                cancelPendingBlur();
              }}
              onClick={() => void createOption()}
              className="flex w-full items-center gap-1.5 border-t border-neutral-100 px-2.5 py-2 text-left text-xs font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-neutral-800 dark:text-indigo-300 dark:hover:bg-indigo-950/40"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{createLabel} “{query.trim()}”</span>
            </button>
          )}
          {!matchingOptions.length && !(canCreate && normalizedQuery && !hasExactMatch) && (
            <p className="px-2.5 py-2 text-xs text-neutral-500">No matching catalog item.</p>
          )}
        </div>
      )}
    </div>
  );
}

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
  clusters = [],
  buildings = [],
  complaintCategories = [],
  activeRole = 'ADMIN',
  currentUser = null,
  onUpdateComplaintCategories,
  isLoading = false,
  onShowToast,
}) {
  const [mode, setMode] = useState('handover'); // 'handover' | 'takeover'
  const [meta, setMeta] = useState({
    clusterId: '',
    buildingId: '',
    buildingName: '',
    locationName: '',
    managedBy: 'Al Bazzam Facilities',
    clientName: '',
    inspectionDate: new Date().toLocaleDateString('en-GB'),
  });
  const [handoverRows, setHandoverRows] = useState([createEmptyRow(1)]);
  const [takeoverRows, setTakeoverRows] = useState([createEmptyRow(1)]);
  const rows = mode === 'handover' ? handoverRows : takeoverRows;
  const setRows = (updater) => {
    if (mode === 'handover') {
      setHandoverRows(updater);
    } else {
      setTakeoverRows(updater);
    }
  };
  const [savedHandoverBatches, setSavedHandoverBatches] = useState([]);
  const [savedTakeoverBatches, setSavedTakeoverBatches] = useState([]);
  const [isSavingBatch, setIsSavingBatch] = useState(false);
  const [complaintCatalog, setComplaintCatalog] = useState(complaintCategories);
  const [localBuildings, setLocalBuildings] = useState(buildings);
  useEffect(() => {
    setLocalBuildings((prev) => {
      const incoming = Array.isArray(buildings) ? buildings : [];
      const incomingIds = new Set(incoming.map((b) => String(b.id)));
      const localOnly = (prev || []).filter((b) => b && !incomingIds.has(String(b.id)));
      return [...localOnly, ...incoming];
    });
  }, [buildings]);

  const [localClusters, setLocalClusters] = useState(clusters);
  useEffect(() => {
    setLocalClusters((prev) => {
      const incoming = Array.isArray(clusters) ? clusters : [];
      const incomingIds = new Set(incoming.map((c) => String(c.id)));
      const localOnly = (prev || []).filter((c) => c && !incomingIds.has(String(c.id)));
      return [...localOnly, ...incoming];
    });
  }, [clusters]);

  const [localClients, setLocalClients] = useState(clients);
  useEffect(() => {
    setLocalClients((prev) => {
      const incoming = Array.isArray(clients) ? clients : [];
      const incomingIds = new Set(incoming.map((c) => String(c.id || c.name)));
      const localOnly = (prev || []).filter((c) => c && !incomingIds.has(String(c.id || c.name)));
      return [...localOnly, ...incoming];
    });
  }, [clients]);
  const roleUpper = String(activeRole || '').toUpperCase();
  const canAddComplaintCatalog =
    ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR', 'ENGINEER', 'SUPERVISOR'].includes(roleUpper) ||
    /ADMIN|MANAGER|COORDINATOR|ENGINEER|SUPERVISOR/.test(roleUpper);
  const [showQuickCatalogAdd, setShowQuickCatalogAdd] = useState(false);
  const [quickCategoryName, setQuickCategoryName] = useState('');
  const [quickSubcategoryName, setQuickSubcategoryName] = useState('');
  const [isSavingQuickCatalog, setIsSavingQuickCatalog] = useState(false);
  const [lockSnagCols, setLockSnagCols] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [photoAiRowId, setPhotoAiRowId] = useState(null);

  // Voice Input state
  const [hasUploadedExcel, setHasUploadedExcel] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceLang, setVoiceLang] = useState('en-US');
  const [voiceTargetRowId, setVoiceTargetRowId] = useState(null);

  const aiConfig = getOpenAIConfig();
  const useGeminiAi = Boolean(
    (aiConfig.provider === 'gemini' && aiConfig.geminiApiKey?.trim()) ||
    (!aiConfig.apiKey?.trim() && aiConfig.geminiApiKey?.trim())
  );
  const isAiConnected = useGeminiAi || Boolean(aiConfig.apiKey?.trim());
  const aiStatusLabel = useGeminiAi
    ? `AI Connected: Gemini (${aiConfig.geminiModel || DEFAULT_GEMINI_MODEL})`
    : aiConfig.apiKey?.trim()
      ? `AI Connected: OpenAI (${aiConfig.model || 'gpt-4o-mini'})`
      : 'AI Not Connected — Local Smart Mode (Configure API key in Settings)';
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const voiceBufferRef = useRef('');
  const latestTranscriptRef = useRef('');
  const manualStopRef = useRef(false);
  const skipNextOnEndRef = useRef(false);
  const voiceDraftEpochRef = useRef(0);
  const activeVoiceRowIdRef = useRef(null);

  // Bulk fill helpers for Coordinator/Manager in Handover mode
  const [bulkStatus, setBulkStatus] = useState('Closed');
  const [bulkParty, setBulkParty] = useState('Al Bazzam Team');
  const [assignSnFrom, setAssignSnFrom] = useState('');
  const [assignSnTo, setAssignSnTo] = useState('');
  const [assignEngineerId, setAssignEngineerId] = useState('');
  const [engineerViewFilter, setEngineerViewFilter] = useState('ALL'); // 'ALL' | 'MINE' | engineerId
  const [photoMenu, setPhotoMenu] = useState(null); // { rowId, field: 'beforePhoto' | 'closurePhoto' }

  const normalizedRole = String(activeRole || 'ADMIN').toUpperCase();
  const isCoordinatorOrManager = ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'].includes(normalizedRole);
  const isEngineerRole = normalizedRole === 'ENGINEER';

  const engineerOptions = supervisors.filter((s) => {
    const r = String(s.role || '').toUpperCase();
    const t = String(s.title || '').toUpperCase();
    return r.includes('ENGINEER') || r.includes('SUPERVISOR') || t.includes('ENGINEER') || t.includes('SUPERVISOR') || !r;
  });

  const isRowAssignedToCurrentEngineer = (row) => {
    if (!row) return false;
    const assignedId = String(row.assignedEngineerId || '').trim();
    const assignedName = String(row.assignedEngineerName || '').trim().toLowerCase();
    if (!assignedId && !assignedName) return false;
    if (!currentUser) return false;

    const userIds = [currentUser.id, currentUser.userId]
      .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
      .map((v) => String(v).trim());
    const userNames = [currentUser.name, currentUser.fullName, currentUser.username, currentUser.email]
      .filter(Boolean)
      .map((v) => String(v).trim().toLowerCase());

    if (assignedId && userIds.includes(assignedId)) return true;
    if (assignedName && userNames.includes(assignedName)) return true;

    const matchedSup = supervisors.find((s) => String(s.id) === assignedId);
    if (matchedSup) {
      const supKeys = [matchedSup.id, matchedSup.userId, matchedSup.email, matchedSup.name, matchedSup.username]
        .filter(Boolean)
        .map((v) => String(v).trim().toLowerCase());
      if (userIds.some((uid) => supKeys.includes(uid.toLowerCase()))) return true;
      if (userNames.some((uname) => supKeys.includes(uname))) return true;
    }
    return false;
  };

  const canEditRow = (row) => {
    if (mode === 'takeover') return true;
    if (isCoordinatorOrManager) return true;
    if (isEngineerRole) return isRowAssignedToCurrentEngineer(row);
    return true;
  };

  const handleAssignSnRange = () => {
    const isUnassign = assignEngineerId === '__UNASSIGN__';
    const sup = isUnassign ? null : engineerOptions.find((s) => String(s.id) === String(assignEngineerId));
    if (!isUnassign && !sup) {
      notify('Select an Engineer / Site Supervisor (or Unassign) first.', 'warning');
      return;
    }
    const rawFrom = assignSnFrom.trim();
    const rawTo = assignSnTo.trim();
    const parsedFrom = rawFrom ? Number(rawFrom) : null;
    const parsedTo = rawTo ? Number(rawTo) : null;
    const minSn =
      parsedFrom !== null && parsedTo !== null
        ? Math.min(parsedFrom, parsedTo)
        : parsedFrom !== null
          ? parsedFrom
          : parsedTo !== null
            ? parsedTo
            : 1;
    const maxSn =
      parsedFrom !== null && parsedTo !== null
        ? Math.max(parsedFrom, parsedTo)
        : parsedFrom !== null
          ? parsedFrom
          : parsedTo !== null
            ? parsedTo
            : rows.length;

    let updatedCount = 0;
    const nextRows = rows.map((r, idx) => {
      const snNum = idx + 1;
      const inRange = snNum >= minSn && snNum <= maxSn;
      if (!inRange) return { ...r, sn: snNum };
      updatedCount += 1;
      return {
        ...r,
        sn: snNum,
        assignedEngineerId: isUnassign ? '' : String(sup.id),
        assignedEngineerName: isUnassign ? '' : sup.name,
        responsibleParty: isUnassign ? 'Al Bazzam Team' : (sup.name || r.responsibleParty),
      };
    });

    if (updatedCount === 0) {
      notify('No matching S.N rows found in that range.', 'warning');
      return;
    }

    setRows(nextRows);
    notify(
      isUnassign
        ? `Unassigned ${updatedCount} S.N row(s).`
        : `Assigned ${updatedCount} S.N row(s) to ${sup.name}.`,
      'success'
    );
  };

  useEffect(() => {
    setComplaintCatalog(Array.isArray(complaintCategories) ? complaintCategories : []);
  }, [complaintCategories]);

  useEffect(() => {
    const supabaseReady = isSupabaseConfigured();
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.mode) setMode(parsed.mode);
        if (typeof parsed.hasUploadedExcel === 'boolean') setHasUploadedExcel(parsed.hasUploadedExcel);
        if (parsed.meta) setMeta((prev) => ({ ...prev, ...parsed.meta }));
        if (Array.isArray(parsed.handoverRows) && parsed.handoverRows.length > 0) {
          setHandoverRows(parsed.handoverRows.map((r, i) => ({ ...r, sn: i + 1 })));
        } else if (Array.isArray(parsed.rows) && parsed.rows.length > 0) {
          setHandoverRows(parsed.rows.map((r, i) => ({ ...r, sn: i + 1 })));
        }
        if (Array.isArray(parsed.takeoverRows) && parsed.takeoverRows.length > 0) {
          setTakeoverRows(parsed.takeoverRows.map((r, i) => ({ ...r, sn: i + 1 })));
        }
        if (!supabaseReady) {
          if (Array.isArray(parsed.savedHandoverBatches)) setSavedHandoverBatches(parsed.savedHandoverBatches);
          if (Array.isArray(parsed.savedTakeoverBatches)) setSavedTakeoverBatches(parsed.savedTakeoverBatches);
        }
      }
    } catch (e) {
      console.warn('Failed to restore Handover/Takeover state:', e);
    }

    if (supabaseReady) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('app_settings')
          .select('value')
          .eq('key', 'handover_takeover_state')
          .maybeSingle()
          .then(({ data }) => {
            const remote = data?.value;
            if (!remote) return;
            if (typeof remote.hasUploadedExcel === 'boolean') {
              setHasUploadedExcel(remote.hasUploadedExcel);
            }
            if (remote.meta) setMeta((prev) => ({ ...prev, ...remote.meta }));
            if (Array.isArray(remote.handoverRows) && remote.handoverRows.length > 0) {
              setHandoverRows(remote.handoverRows.map((r, i) => ({ ...r, sn: i + 1 })));
            } else if (Array.isArray(remote.rows) && remote.rows.length > 0) {
              setHandoverRows(remote.rows.map((r, i) => ({ ...r, sn: i + 1 })));
            }
            if (Array.isArray(remote.takeoverRows) && remote.takeoverRows.length > 0) {
              setTakeoverRows(remote.takeoverRows.map((r, i) => ({ ...r, sn: i + 1 })));
            }
          })
          .catch(() => { });

        fetchSnagBatchesFromSupabase().then((res) => {
          if (res?.success && Array.isArray(res.data)) {
            setSavedHandoverBatches(res.data.filter((b) => b.mode === 'handover'));
            setSavedTakeoverBatches(res.data.filter((b) => b.mode === 'takeover'));
          } else {
            setSavedHandoverBatches([]);
            setSavedTakeoverBatches([]);
          }
        });
      }
    }

    const unsubscribeSnags = supabaseReady
      ? subscribeToSnagBatchesRealtime(() => {
          fetchSnagBatchesFromSupabase().then((res) => {
            if (res?.success && Array.isArray(res.data)) {
              setSavedHandoverBatches(res.data.filter((b) => b.mode === 'handover'));
              setSavedTakeoverBatches(res.data.filter((b) => b.mode === 'takeover'));
            }
          });
        })
      : null;

    return () => {
      if (unsubscribeSnags) unsubscribeSnags();
    };
  }, []);

  useEffect(() => {
    const supabaseReady = isSupabaseConfigured();
    const payload = {
      mode,
      hasUploadedExcel,
      meta,
      handoverRows,
      takeoverRows,
      rows,
      ...(supabaseReady ? {} : { savedHandoverBatches, savedTakeoverBatches }),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) { }
    if (!supabaseReady) return;
    const timer = setTimeout(() => {
      saveAppSettingToSupabase('handover_takeover_state', payload);
    }, 800);
    return () => clearTimeout(timer);
  }, [mode, hasUploadedExcel, meta, handoverRows, takeoverRows, savedHandoverBatches, savedTakeoverBatches]);

  const handleSaveCurrentSnags = async () => {
    const activeList = mode === 'handover' ? handoverRows : takeoverRows;
    const populated = activeList.filter(
      (r) => r.description || r.equipmentName || r.beforePhoto || r.closurePhoto || r.remarks
    );
    const rowsToSave = populated.length > 0 ? activeList : activeList;
    if (!rowsToSave.length) {
      notify('No snag rows to save.', 'warning');
      return;
    }

    const creatorId = currentUser?.id ? String(currentUser.id) : '';
    const creatorName = currentUser?.name || currentUser?.fullName || currentUser?.username || currentUser?.email || activeRole || 'User';
    const batch = {
      id: `batch_${Date.now()}`,
      mode,
      title: `${meta.buildingName || meta.locationName || (mode === 'handover' ? 'Handover Excel' : 'Takeover Snags')} (${rowsToSave.length} rows)`,
      buildingName: meta.buildingName || '',
      locationName: meta.locationName || '',
      clientName: meta.clientName || '',
      savedAt: new Date().toISOString(),
      savedBy: creatorName,
      savedById: creatorId,
      meta: { ...meta, savedById: creatorId },
      rows: rowsToSave.map((r, i) => ({ ...r, sn: i + 1 })),
    };

    setIsSavingBatch(true);
    try {
      if (isSupabaseConfigured()) {
        const batchRes = await syncSnagBatchToSupabase(batch);
        if (!batchRes?.success) {
          notify(
            `Could not save to Supabase DB: ${batchRes?.error || 'Check facility_snag_batches table'}. Run supabase/migrations/20261217_snag_batches.sql first.`,
            'error'
          );
          return;
        }
        if (mode === 'handover') {
          setSavedHandoverBatches((prev) => [batch, ...prev]);
        } else {
          setSavedTakeoverBatches((prev) => [batch, ...prev]);
        }
        notify(
          `Saved ${rowsToSave.length} ${mode === 'handover' ? 'Handover' : 'Takeover'} snag row(s) to Supabase DB!`,
          'success'
        );
      } else {
        if (mode === 'handover') {
          setSavedHandoverBatches((prev) => [batch, ...prev]);
        } else {
          setSavedTakeoverBatches((prev) => [batch, ...prev]);
        }
        notify(
          `Saved ${rowsToSave.length} ${mode === 'handover' ? 'Handover' : 'Takeover'} snag row(s) locally!`,
          'success'
        );
      }
    } finally {
      setIsSavingBatch(false);
    }
  };

  const handleLoadSavedBatch = (batch) => {
    if (!batch) return;
    if (batch.meta) setMeta((prev) => ({ ...prev, ...batch.meta }));
    const loadedRows = (batch.rows || []).map((r, i) => ({ ...r, sn: i + 1 }));
    if (batch.mode === 'handover') {
      setMode('handover');
      setHasUploadedExcel(true);
      setHandoverRows(loadedRows.length ? loadedRows : [createEmptyRow(1)]);
    } else {
      setMode('takeover');
      setTakeoverRows(loadedRows.length ? loadedRows : [createEmptyRow(1)]);
    }
    notify(`Loaded "${batch.title}"`, 'info');
  };

  const handleDeleteSavedBatch = async (batchId, batchMode) => {
    if (batchMode === 'handover') {
      setSavedHandoverBatches((prev) => prev.filter((b) => b.id !== batchId));
    } else {
      setSavedTakeoverBatches((prev) => prev.filter((b) => b.id !== batchId));
    }
    if (isSupabaseConfigured()) {
      await deleteSnagBatchFromSupabase(batchId);
    }
    notify('Deleted saved snag batch.', 'info');
  };

  useEffect(() => {
    const selectedBuilding = localBuildings.find((building) =>
      String(building.id) === String(meta.buildingId) ||
      (meta.buildingName && building.name?.toLowerCase() === meta.buildingName.toLowerCase())
    );
    if (!selectedBuilding) {
      if (isLoading) return;
      const selectedCluster = localClusters.find((cluster) => String(cluster.id) === String(meta.clusterId));
      if (meta.buildingId || meta.buildingName || (meta.clusterId && !selectedCluster)) {
        setMeta((current) => ({
          ...current,
          buildingId: '',
          buildingName: '',
          clusterId: selectedCluster?.id || '',
          locationName: selectedCluster?.name || '',
        }));
      }
      return;
    }
    const selectedCluster = localClusters.find((cluster) => String(cluster.id) === String(selectedBuilding.clusterId));
    if (String(meta.buildingId || '') !== String(selectedBuilding.id) ||
      String(meta.clusterId || '') !== String(selectedBuilding.clusterId || '') ||
      (selectedCluster && meta.locationName !== selectedCluster.name)) {
      setMeta((current) => ({
        ...current,
        buildingId: selectedBuilding.id,
        clusterId: selectedBuilding.clusterId || '',
        buildingName: selectedBuilding.name,
        locationName: selectedCluster?.name || '',
      }));
    }
  }, [localBuildings, localClusters, isLoading, meta.buildingId, meta.buildingName, meta.clusterId, meta.locationName]);

  const notify = (msg, type = 'success') => {
    if (onShowToast) onShowToast(msg, type);
  };

  const updateRow = (rowId, patch) => {
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, ...patch } : r))
    );
  };

  const normalizeCatalogName = (value) => String(value || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  const findCatalogCategory = (name) => {
    const normalized = normalizeCatalogName(name);
    if (!normalized) return null;
    return complaintCatalog.find((category) => normalizeCatalogName(category.name) === normalized) ||
      complaintCatalog.find((category) => {
        const current = normalizeCatalogName(category.name);
        if (current.length >= 4 && normalized.length >= 4 && (current.includes(normalized) || normalized.includes(current))) {
          return true;
        }
        const requestedWords = normalized.split(' ').filter((word) => word.length >= 5);
        const catalogWords = current.split(' ').filter((word) => word.length >= 5);
        return requestedWords.some((requested) => catalogWords.some((candidate) =>
          requested.slice(0, 6) === candidate.slice(0, 6)
        ));
      }) || null;
  };

  const resolveComplaintCatalogFields = (categoryName, problemName) => {
    const normalizedProblem = normalizeCatalogName(problemName);
    const allProblems = complaintCatalog.flatMap((category) =>
      (category.problems || []).map((problem) => ({ ...problem, category }))
    );
    const exactProblem = allProblems.find((item) => normalizeCatalogName(item.name) === normalizedProblem);
    const partialProblems = normalizedProblem
      ? allProblems.filter((item) => {
        const candidate = normalizeCatalogName(item.name);
        return candidate.length >= 4 && normalizedProblem.length >= 4 &&
          (candidate.includes(normalizedProblem) || normalizedProblem.includes(candidate));
      })
      : [];
    const matched = exactProblem || (partialProblems.length === 1 ? partialProblems[0] : null);
    const problemOwner = matched?.category;
    const matchedProblem = matched;
    const category = problemOwner || findCatalogCategory(categoryName);
    return {
      ...(category ? { category: category.name } : {}),
      ...(matchedProblem ? { equipmentName: matchedProblem.name } : {}),
    };
  };

  const saveComplaintCatalog = (nextCatalog) => {
    setComplaintCatalog(nextCatalog);
    saveComplaintCategoriesToStorage(nextCatalog);
    onUpdateComplaintCategories?.(nextCatalog);
  };

  const handleCreateComplaintCategory = async (rowId, rawName, onSelect = null) => {
    const name = String(rawName || '').trim();
    if (!name) return;
    const duplicate = findCatalogCategory(name);
    if (duplicate) {
      if (onSelect) onSelect(duplicate.name);
      else updateRow(rowId, { category: duplicate.name, equipmentName: '' });
      return;
    }
    if (!canAddComplaintCatalog) {
      notify('Only staff with complaint catalog access can add a category.', 'warning');
      return;
    }

    const record = { id: `cat_${Date.now()}`, name, problems: [] };
    const result = await syncComplaintCategoryToSupabase(record);
    if (!result.success && !result.localOnly) {
      notify(`Category was not saved: ${result.error || 'Supabase sync failed.'}`, 'error');
      return;
    }

    const nextCatalog = [record, ...complaintCatalog.filter((c) => String(c.id) !== String(record.id))];
    saveComplaintCatalog(nextCatalog);
    if (onSelect) onSelect(record.name);
    else updateRow(rowId, { category: record.name, equipmentName: '' });
    notify(
      result.localOnly ? `Category "${name}" added locally and set first.` : `Category "${name}" added and set first.`,
      result.localOnly ? 'warning' : 'success'
    );
  };

  const selectComplaintProblem = (rowId, problemName) => {
    const owner = complaintCatalog.find((category) =>
      (category.problems || []).some((problem) =>
        String(problem.name).toLowerCase() === String(problemName).toLowerCase()
      )
    );
    updateRow(rowId, {
      ...(owner ? { category: owner.name } : {}),
      equipmentName: problemName,
    });
  };

  const handleCreateComplaintProblem = async (row, rawName, onSelect = null) => {
    const name = String(rawName || '').trim();
    if (!name) return;
    const existingCategory = complaintCatalog.find((category) =>
      (category.problems || []).some((problem) =>
        normalizeCatalogName(problem.name) === normalizeCatalogName(name)
      )
    );
    if (existingCategory) {
      const existingProblem = existingCategory.problems.find((problem) =>
        normalizeCatalogName(problem.name) === normalizeCatalogName(name)
      );
      if (onSelect) onSelect(existingCategory.name, existingProblem.name);
      else updateRow(row.id, { category: existingCategory.name, equipmentName: existingProblem.name });
      return;
    }
    if (!canAddComplaintCatalog) {
      notify('Only staff with complaint catalog access can add a problem.', 'warning');
      return;
    }

    const categoryGuess = detectCategoryRule(name).category;
    const inferredCategory = normalizeCatalogName(categoryGuess) === 'general maintenance'
      ? null
      : findCatalogCategory(categoryGuess);
    const selectedCategory = findCatalogCategory(row.category);
    let targetCategory = inferredCategory || selectedCategory;
    if (!targetCategory) {
      const fallbackCatName = String(row.category || '').trim() || categoryGuess || 'General Maintenance';
      const newCat = { id: `cat_${Date.now()}`, name: fallbackCatName, problems: [] };
      const catRes = await syncComplaintCategoryToSupabase(newCat);
      if (!catRes.success && !catRes.localOnly) {
        notify(`Category was not saved: ${catRes.error || 'Supabase sync failed.'}`, 'error');
        return;
      }
      targetCategory = newCat;
      saveComplaintCatalog([newCat, ...complaintCatalog]);
    }

    const record = {
      id: `prob_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
    };
    const result = await syncComplaintProblemToSupabase(record, targetCategory.id);
    if (!result.success && !result.localOnly) {
      notify(`Problem was not saved: ${result.error || 'Supabase sync failed.'}`, 'error');
      return;
    }

    const updatedTargetCategory = {
      ...targetCategory,
      problems: [record, ...(targetCategory.problems || []).filter((p) => String(p.id) !== String(record.id))],
    };
    const nextCatalog = [
      updatedTargetCategory,
      ...complaintCatalog.filter((category) => String(category.id) !== String(targetCategory.id)),
    ];
    saveComplaintCatalog(nextCatalog);
    if (onSelect) onSelect(targetCategory.name, record.name);
    else updateRow(row.id, { category: targetCategory.name, equipmentName: record.name });
    notify(
      result.localOnly
        ? `Subcategory "${name}" added locally under ${targetCategory.name} and set first.`
        : `Subcategory "${name}" saved under ${targetCategory.name} and set first.`,
      result.localOnly ? 'warning' : 'success'
    );
  };

  const handleCreateCluster = async (rawName) => {
    const name = String(rawName || '').trim();
    if (!name) return;
    const normalized = normalizeCatalogName(name);
    const existing = localClusters.find(
      (c) => normalizeCatalogName(c.name) === normalized || normalizeCatalogName(c.code) === normalized
    );
    if (existing) {
      setMeta((current) => ({
        ...current,
        clusterId: existing.id,
        locationName: existing.name,
        buildingId: String(current.clusterId) === String(existing.id) ? current.buildingId : '',
        buildingName: String(current.clusterId) === String(existing.id) ? current.buildingName : '',
      }));
      return;
    }
    if (!canAddComplaintCatalog) {
      notify('Only authorized staff can add a cluster.', 'warning');
      return;
    }

    const newCluster = {
      id: `cls_${Date.now()}`,
      name,
      code: name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'CLS',
      isActive: true,
    };
    const nextClusters = [newCluster, ...localClusters];
    setLocalClusters(nextClusters);
    saveClustersToStorage(nextClusters);
    setMeta((current) => ({
      ...current,
      clusterId: newCluster.id,
      locationName: newCluster.name,
      buildingId: '',
      buildingName: '',
    }));

    const res = await syncClusterToSupabase(newCluster);
    if (!res.success && !res.localOnly) {
      notify(`Cluster "${name}" set locally (Supabase sync: ${res.error || 'failed'}).`, 'warning');
      return;
    }
    notify(
      res.localOnly ? `Cluster "${name}" added locally.` : `Cluster "${name}" added & saved.`,
      res.localOnly ? 'warning' : 'success'
    );
  };

  const handleCreateClient = async (rawName) => {
    const name = String(rawName || '').trim();
    if (!name) return;
    const normalized = normalizeCatalogName(name);
    const existing = localClients.find((c) => normalizeCatalogName(c.name) === normalized);
    if (existing) {
      setMeta((current) => ({
        ...current,
        clientName: existing.name,
        managedBy: existing.name || current.managedBy,
      }));
      return;
    }
    if (!canAddComplaintCatalog) {
      notify('Only authorized staff can add a client.', 'warning');
      return;
    }

    const newClient = {
      id: `cli_${Date.now()}`,
      name,
    };
    const nextClients = [newClient, ...localClients];
    setLocalClients(nextClients);
    saveClientsToStorage(nextClients);
    setMeta((current) => ({
      ...current,
      clientName: newClient.name,
      managedBy: newClient.name || current.managedBy,
    }));

    const res = await syncClientToSupabase(newClient);
    if (!res.success && !res.localOnly) {
      notify(`Client "${name}" set locally (Supabase sync: ${res.error || 'failed'}).`, 'warning');
      return;
    }
    notify(
      res.localOnly ? `Client "${name}" added locally.` : `Client "${name}" added & saved.`,
      res.localOnly ? 'warning' : 'success'
    );
  };

  const handleCreateBuilding = async (rawName) => {
    const name = String(rawName || '').trim();
    if (!name) return;
    const normalized = normalizeCatalogName(name);
    const existing = localBuildings.find(
      (b) =>
        (!meta.clusterId || String(b.clusterId) === String(meta.clusterId)) &&
        (normalizeCatalogName(b.name) === normalized || normalizeCatalogName(b.buildingNumber) === normalized)
    );
    if (existing) {
      const cluster = clusters.find((c) => String(c.id) === String(existing.clusterId));
      setMeta((current) => ({
        ...current,
        buildingId: existing.id,
        buildingName: existing.name,
        clusterId: existing.clusterId || current.clusterId,
        locationName: cluster?.name || current.locationName,
      }));
      return;
    }
    if (!canAddComplaintCatalog) {
      notify('Only authorized staff can add a building.', 'warning');
      return;
    }

    const targetClusterId = meta.clusterId || clusters[0]?.id || '';
    const targetCluster = clusters.find((c) => String(c.id) === String(targetClusterId));
    const newBld = {
      id: `bld_${Date.now()}`,
      clusterId: targetClusterId || null,
      buildingNumber: name,
      name,
      supervisorId: null,
      supervisorName: 'Not assigned',
      isActive: true,
    };
    const nextBuildings = [newBld, ...localBuildings];
    setLocalBuildings(nextBuildings);
    saveBuildingsToStorage(nextBuildings);
    setMeta((current) => ({
      ...current,
      buildingId: newBld.id,
      buildingName: newBld.name,
      clusterId: targetClusterId || current.clusterId,
      locationName: targetCluster?.name || current.locationName,
    }));

    const res = await syncBuildingToSupabase(newBld);
    if (!res.success && !res.localOnly) {
      notify(`Building "${name}" set locally (Supabase sync: ${res.error || 'failed'}).`, 'warning');
      return;
    }
    notify(
      res.localOnly ? `Building "${name}" added locally.` : `Building "${name}" added & saved.`,
      res.localOnly ? 'warning' : 'success'
    );
  };

  const handleQuickAddCategoryAndSubcategory = async () => {
    if (!canAddComplaintCatalog) {
      notify('Only Admin, Manager, Coordinator, Site Supervisor, or Site Engineer can add categories.', 'warning');
      return;
    }
    const catName = quickCategoryName.trim();
    const subName = quickSubcategoryName.trim();
    if (!catName) {
      notify('Enter a Category name first.', 'warning');
      return;
    }

    setIsSavingQuickCatalog(true);
    try {
      let targetCat = findCatalogCategory(catName);
      let workingCatalog = [...complaintCatalog];

      if (!targetCat) {
        const newCat = { id: `cat_${Date.now()}`, name: catName, problems: [] };
        const catRes = await syncComplaintCategoryToSupabase(newCat);
        if (!catRes.success && !catRes.localOnly) {
          notify(`Category was not saved: ${catRes.error || 'Supabase sync failed.'}`, 'error');
          return;
        }
        targetCat = newCat;
        workingCatalog = [newCat, ...workingCatalog];
      } else {
        workingCatalog = [targetCat, ...workingCatalog.filter((c) => String(c.id) !== String(targetCat.id))];
      }

      let addedProblemName = '';
      if (subName) {
        const existingProb = (targetCat.problems || []).find(
          (p) => normalizeCatalogName(p.name) === normalizeCatalogName(subName)
        );
        if (existingProb) {
          addedProblemName = existingProb.name;
          targetCat = {
            ...targetCat,
            problems: [existingProb, ...(targetCat.problems || []).filter((p) => String(p.id) !== String(existingProb.id))],
          };
        } else {
          const newProb = {
            id: `prob_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: subName,
          };
          const probRes = await syncComplaintProblemToSupabase(newProb, targetCat.id);
          if (!probRes.success && !probRes.localOnly) {
            notify(`Subcategory was not saved: ${probRes.error || 'Supabase sync failed.'}`, 'error');
            return;
          }
          addedProblemName = newProb.name;
          targetCat = {
            ...targetCat,
            problems: [newProb, ...(targetCat.problems || [])],
          };
        }
        workingCatalog = [targetCat, ...workingCatalog.filter((c) => String(c.id) !== String(targetCat.id))];
      }

      saveComplaintCatalog(workingCatalog);
      setQuickCategoryName('');
      setQuickSubcategoryName('');
      setShowQuickCatalogAdd(false);
      notify(
        addedProblemName
          ? `Added "${targetCat.name} → ${addedProblemName}" and set first in catalog.`
          : `Added "${targetCat.name}" and set first in catalog.`,
        'success'
      );
    } finally {
      setIsSavingQuickCatalog(false);
    }
  };

  const complaintCategoryOptions = (currentName = '') => {
    const options = complaintCatalog.map((category) => ({
      value: category.name,
      label: category.name,
    }));
    if (currentName && !options.some((option) => option.value === currentName)) {
      options.push({ value: currentName, label: currentName, isCatalog: false });
    }
    return options;
  };

  const complaintProblemOptions = () => {
    const seen = new Set();
    return complaintCatalog.flatMap((category) =>
      (category.problems || [])
        .filter((problem) => {
          const key = normalizeCatalogName(problem.name);
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .map((problem) => ({
          value: problem.name,
          label: problem.name,
          sublabel: category.name,
        }))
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
    if (!file) return null;
    try {
      const dataUrl = await compressImageFile(file);
      updateRow(rowId, { [field]: dataUrl });
      return dataUrl;
    } catch (err) {
      console.error('Photo upload error:', err);
      notify('Could not process photo.', 'error');
      return null;
    }
  };

  const handleRowPhotoUploadAndDetect = async (rowId, file) => {
    if (!file) return;
    const dataUrl = await handlePhotoUpload(rowId, 'beforePhoto', file);
    if (!dataUrl || mode !== 'takeover') return;

    setPhotoAiRowId(rowId);
    try {
      const aiRes = await analyzeSnagPhotoWithAI(dataUrl, mode, '', complaintCatalog);
      const catalogFields = resolveComplaintCatalogFields(aiRes.category, aiRes.equipmentName);
      const patch = {};
      if (catalogFields.category || aiRes.category) patch.category = catalogFields.category || aiRes.category;
      if (catalogFields.equipmentName || aiRes.equipmentName) patch.equipmentName = catalogFields.equipmentName || aiRes.equipmentName;
      if (aiRes.snagDescription) patch.description = aiRes.snagDescription;
      if (aiRes.priority) patch.priority = aiRes.priority;
      if (aiRes.remarks) patch.remarks = aiRes.remarks;
      const estimatedRate = Number(aiRes.estimatedRate);
      if (estimatedRate > 0) patch.unitRate = estimatedRate;
      updateRow(rowId, patch);
      const detected = [patch.category, patch.equipmentName].filter(Boolean).join(' → ');
      notify('Photo analyzed and filled into this snag row.' + (detected ? ' Detected: ' + detected + '.' : ''));
    } catch (error) {
      console.error('Snag row photo analysis failed:', error);
      notify('Photo attached, but AI analysis failed: ' + (error?.message || 'enter the fields manually.'), 'error');
    } finally {
      setPhotoAiRowId((current) => current === rowId ? null : current);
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

  const mergeVoiceFieldsIntoRow = (row, parsed) => {
    const replaced = applyStringReplacement(row, parsed.replaceFrom, parsed.replaceTo);
    const catalogFields = resolveComplaintCatalogFields(parsed.category, parsed.equipmentName);
    const transcript = String(parsed.transcript || '');
    const hasExplicitPriority = /\b(normal|urgent|emergency|critical|high|asap)\b/i.test(transcript);
    const hasExplicitStatus = /\b(open|closed|close|done|fixed|rectified|in progress|ongoing|working on)\b/i.test(transcript);
    const hasExplicitQuantity = /\b(?:qty|quantity)\b|\b\d+\s*(?:nos?|pcs?|pieces?|units?|jobs?|meters?|m2)\b/i.test(transcript);
    const parsedCategory = catalogFields.category || parsed.category;
    const preserveCategory = normalizeCatalogName(parsedCategory) === 'general maintenance' &&
      normalizeCatalogName(replaced.category) !== 'general maintenance';
    const status = hasExplicitStatus
      ? parsed.status || replaced.status
      : replaced.status || (mode === 'handover' ? 'Closed' : 'Open');
    return {
      ...replaced,
      snagDate: parsed.snagDate || replaced.snagDate,
      category: preserveCategory ? replaced.category : parsedCategory || replaced.category,
      equipmentName: catalogFields.equipmentName || parsed.equipmentName || replaced.equipmentName,
      description: parsed.snagDescription || parsed.description || replaced.description,
      qty: parsed.qty && Number(parsed.qty) > 0 && (Number(parsed.qty) !== 1 || hasExplicitQuantity)
        ? Number(parsed.qty)
        : replaced.qty || 1,
      unit: parsed.unit || replaced.unit || 'Job',
      priority: parsed.priority && (hasExplicitPriority || parsed.priority !== 'Normal')
        ? parsed.priority
        : replaced.priority || 'Normal',
      unitRate: Number(parsed.unitRate) > 0 ? Number(parsed.unitRate) : replaced.unitRate ?? 0,
      floor: parsed.floor || replaced.floor,
      location: parsed.location || replaced.location || meta.locationName || '',
      flatArea: parsed.flatArea || replaced.flatArea,
      beforePhoto: parsed.beforePhoto || replaced.beforePhoto,
      closurePhoto: parsed.closurePhoto || replaced.closurePhoto,
      status,
      responsibleParty: parsed.responsibleParty || replaced.responsibleParty || meta.managedBy || 'Al Bazzam Team',
      targetDate: parsed.targetDate || replaced.targetDate,
      closureDate: parsed.closureDate || (status === 'Closed'
        ? replaced.closureDate || new Date().toLocaleDateString('en-GB')
        : replaced.closureDate),
      remarks: parsed.remarks || replaced.remarks,
    };
  };

  const isBlankSnagRow = (row) =>
    !String(row.equipmentName || '').trim() &&
    !String(row.description || '').trim() &&
    !String(row.beforePhoto || '').trim() &&
    !String(row.flatArea || '').trim();

  const resetVoiceInput = () => {
    voiceDraftEpochRef.current += 1;
    if (isListening) stopVoiceCapture(true);
    setVoiceTranscript('');
    setVoiceTargetRowId(null);
    activeVoiceRowIdRef.current = null;
    voiceBufferRef.current = '';
    latestTranscriptRef.current = '';
  };

  const releaseVoiceRowTarget = () => {
    activeVoiceRowIdRef.current = null;
    setVoiceTargetRowId(null);
  };

  const applyVoiceResult = (parsedInput, targetId = null, draftEpoch = voiceDraftEpochRef.current, silent = false) => {
    if (draftEpoch !== voiceDraftEpochRef.current) return;
    if (!parsedInput || parsedInput.error) {
      notify(parsedInput?.error || 'Could not extract fields from voice.', 'warning');
      return;
    }

    let parsed = parsedInput;
    if (parsed.action === 'clear_all') {
      resetVoiceInput();
      notify('Cleared voice text.', 'info');
      return;
    }
    if (parsed.action === 'clear_rows') {
      resetVoiceInput();
      setRows([createEmptyRow(1)]);
      notify('Cleared all table rows.', 'info');
      return;
    }
    if (parsed.action === 'approve') {
      if (!silent) releaseVoiceRowTarget();
      notify('Voice fields are already filled in the snag row.', 'info');
      return;
    }
    if (parsed.action === 'export_excel') {
      if (!silent) releaseVoiceRowTarget();
      handleExportExcel();
      return;
    }
    if (parsed.action === 'stop_voice') {
      stopVoiceCapture(true);
      if (!silent) releaseVoiceRowTarget();
      notify('Voice listening stopped.', 'info');
      return;
    }

    parsed = { ...parsed, ...resolveComplaintCatalogFields(parsed.category, parsed.equipmentName) };
    if (!parsed.location && (parsed.clusterName || parsed.buildingName)) {
      const clusterLabel = parsed.clusterName
        ? 'Cluster ' + String(parsed.clusterName).replace(/^cluster\s+/i, '')
        : '';
      const buildingLabel = parsed.buildingName
        ? 'Building ' + String(parsed.buildingName).replace(/^(?:building|tower|block|wing)\s+/i, '')
        : '';
      parsed.location = [clusterLabel, buildingLabel].filter(Boolean).join(', ');
    }
    const comparableName = (value) => normalizeCatalogName(value)
      .replace(/^(?:cluster|building|tower|block|wing)\s+/, '');
    const spokenCluster = comparableName(parsed.clusterName);
    const spokenBuilding = comparableName(parsed.buildingName);
    const matchedBuilding = spokenBuilding
      ? buildings.find((building) => [building.name, building.buildingNumber, building.code, building.number]
        .some((value) => comparableName(value) === spokenBuilding))
      : null;
    const matchedCluster = matchedBuilding
      ? clusters.find((cluster) => String(cluster.id) === String(matchedBuilding.clusterId))
      : spokenCluster
        ? clusters.find((cluster) => [cluster.name, cluster.code]
          .some((value) => comparableName(value) === spokenCluster))
        : null;
    const matchedClient = parsed.clientName
      ? clients.find((client) => normalizeCatalogName(client.name) === normalizeCatalogName(parsed.clientName))
      : null;
    if (matchedBuilding || matchedCluster || matchedClient) {
      setMeta((current) => ({
        ...current,
        ...(matchedCluster ? {
          clusterId: matchedCluster.id,
          locationName: matchedCluster.name,
        } : {}),
        ...(matchedBuilding ? {
          buildingId: matchedBuilding.id,
          buildingName: matchedBuilding.name,
          clusterId: matchedBuilding.clusterId || matchedCluster?.id || current.clusterId,
          locationName: matchedCluster?.name || current.locationName,
        } : spokenCluster && matchedCluster ? { buildingId: '', buildingName: '' } : {}),
        ...(matchedClient ? { clientName: matchedClient.name } : {}),
      }));
    }
    const explicitTargetId = parsed.targetSn
      ? rows[Number(parsed.targetSn) - 1]?.id || null
      : null;
    const resolvedTargetId = explicitTargetId || targetId || activeVoiceRowIdRef.current;
    const action = parsed.action || (resolvedTargetId ? 'edit' : 'add');

    if (action === 'delete') {
      if (!resolvedTargetId) {
        notify('The row to delete could not be found.', 'warning');
        return;
      }
      removeRow(resolvedTargetId);
      if (activeVoiceRowIdRef.current === resolvedTargetId || !silent) releaseVoiceRowTarget();
      if (!silent) notify('Deleted the requested snag row.');
      return;
    }
    if (action === 'edit' && !resolvedTargetId) {
      notify('The row to update could not be found.', 'warning');
      return;
    }

    let rowId = resolvedTargetId;
    let newRow = null;
    if (!rowId) {
      const blankRow = rows.find(isBlankSnagRow);
      rowId = blankRow?.id || null;
      if (!rowId) {
        newRow = {
          ...createEmptyRow(rows.length + 1),
          status: mode === 'handover' ? 'Closed' : 'Open',
          location: meta.locationName || '',
          responsibleParty: meta.managedBy || 'Al Bazzam Team',
        };
        rowId = newRow.id;
      }
    }

    activeVoiceRowIdRef.current = rowId;
    setVoiceTargetRowId(rowId);
    setRows((previous) => {
      const exists = previous.some((row) => row.id === rowId);
      if (exists) {
        return previous.map((row) => row.id === rowId
          ? mergeVoiceFieldsIntoRow(row, parsed)
          : row).map((row, index) => ({ ...row, sn: index + 1 }));
      }
      const nextRow = mergeVoiceFieldsIntoRow(newRow || createEmptyRow(previous.length + 1), parsed);
      return [...previous, nextRow].map((row, index) => ({ ...row, sn: index + 1 }));
    });

    if (!silent) {
      const rowNumber = rows.findIndex((row) => row.id === rowId) + 1 || rows.length + 1;
      notify('Voice filled snag row S.N ' + rowNumber + '. You can edit the fields directly.');
      releaseVoiceRowTarget();
    }
  };
  const startVoiceCapture = async (targetRowId = null) => {
    let draftEpoch = ++voiceDraftEpochRef.current;
    let voiceRowId = targetRowId || activeVoiceRowIdRef.current || rows.find(isBlankSnagRow)?.id || null;
    if (!voiceRowId) {
      const emptyRow = {
        ...createEmptyRow(rows.length + 1),
        status: mode === 'handover' ? 'Closed' : 'Open',
        location: meta.locationName || '',
        responsibleParty: meta.managedBy || 'Al Bazzam Team',
      };
      voiceRowId = emptyRow.id;
      setRows((previous) => [...previous, emptyRow].map((row, index) => ({ ...row, sn: index + 1 })));
    }
    activeVoiceRowIdRef.current = voiceRowId;
    targetRowId = voiceRowId;
    setVoiceTargetRowId(targetRowId);
    manualStopRef.current = false;
    skipNextOnEndRef.current = false;
    voiceBufferRef.current = '';
    latestTranscriptRef.current = '';
    setVoiceTranscript('');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (SpeechRec) {
      const launchRecognition = () => {
        try {
          const rec = new SpeechRec();
          rec.lang = voiceLang || 'en-US';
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
                draftEpoch = ++voiceDraftEpochRef.current;
                voiceBufferRef.current = '';
                sessionFinal = '';
                latestTranscriptRef.current = '';
                setVoiceTranscript('');
                activeVoiceRowIdRef.current = null;
                setVoiceTargetRowId(null);
                notify('Cleared voice text.', 'info');
                return;
              }
              if (/^(?:stop\s+listening|stop\s+voice|stop)$/.test(spokenPhrase)) {
                stopVoiceCapture(true);
                notify('Voice listening stopped.', 'info');
                return;
              }
              if (/^(?:approve|confirm|apply)$/.test(spokenPhrase)) {
                notify('Voice fields are filled directly in the snag row.', 'info');
                return;
              }
              if (/^(?:download\s+excel|export\s+excel)$/.test(spokenPhrase)) {
                handleExportExcel();
                return;
              }

              // Fill the active editable row as finalized speech is recognized.
              if (rawPhrase) {
                const parseEpoch = draftEpoch;
                parseVoiceSnagWithAI({ transcript: rawPhrase, mode }).then((parsedResult) => {
                  if (!parsedResult || parsedResult.error) return;
                  if (parseEpoch !== voiceDraftEpochRef.current) return;
                  if (!['delete', 'clear_all', 'clear_rows', 'export_excel', 'stop_voice'].includes(parsedResult.action)) {
                    applyVoiceResult(parsedResult, targetRowId, parseEpoch, true);
                  }
                });
              }
            }

            const combined = [voiceBufferRef.current, sessionFinal, interimChunk.trim()]
              .filter(Boolean)
              .join(' ');
            latestTranscriptRef.current = combined;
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
              latestTranscriptRef.current = '';
              setVoiceTranscript('');
              activeVoiceRowIdRef.current = null;
              setVoiceTargetRowId(null);
              return;
            }
            const fullText = (voiceBufferRef.current || latestTranscriptRef.current || '').trim();
            voiceBufferRef.current = '';
            latestTranscriptRef.current = '';
            if (fullText) {
              setVoiceTranscript(fullText);
              setIsProcessingVoice(true);
              draftEpoch = ++voiceDraftEpochRef.current;
              const parseEpoch = draftEpoch;
              try {
                const parsed = await parseVoiceSnagWithAI({
                  transcript: fullText,
                  mode,
                });
                applyVoiceResult(parsed, targetRowId, parseEpoch);
              } finally {
                setIsProcessingVoice(false);
              }
            } else {
              activeVoiceRowIdRef.current = null;
              setVoiceTargetRowId(null);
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
        if (skipNextOnEndRef.current) {
          skipNextOnEndRef.current = false;
          audioChunksRef.current = [];
          return;
        }
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setIsProcessingVoice(true);
        const parseEpoch = draftEpoch;
        try {
          const parsed = await parseVoiceSnagWithAI({ audioBlob: blob, mode });
          if (parsed.transcript) setVoiceTranscript(parsed.transcript);
          applyVoiceResult(parsed, targetRowId, parseEpoch);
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
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch { }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch { }
    }
    setIsListening(false);
  };

  const handleVoiceFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const draftEpoch = ++voiceDraftEpochRef.current;
    const targetRowId = activeVoiceRowIdRef.current || voiceTargetRowId;
    setIsProcessingVoice(true);
    try {
      const parsed = await parseVoiceSnagWithAI({ audioBlob: file, mode });
      if (parsed.transcript) setVoiceTranscript(parsed.transcript);
      applyVoiceResult(parsed, targetRowId, draftEpoch);
    } finally {
      setIsProcessingVoice(false);
    }
  };

  const handleParseTypedVoiceText = async () => {
    const textToParse = voiceTranscript.trim();
    if (!textToParse) return;
    const targetRowId = activeVoiceRowIdRef.current || voiceTargetRowId;
    if (isListening) {
      stopVoiceCapture(true);
    }
    const draftEpoch = ++voiceDraftEpochRef.current;
    setVoiceTranscript('');
    voiceBufferRef.current = '';
    setIsProcessingVoice(true);
    try {
      const parsed = await parseVoiceSnagWithAI({
        transcript: textToParse,
        mode,
      });
      applyVoiceResult(parsed, targetRowId, draftEpoch);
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
      const currentPreparedBy = currentUser?.name || currentUser?.fullName || currentUser?.username || currentUser?.email || '';
      const res = await exportHandoverTakeoverExcel(rows, { ...meta, preparedBy: currentPreparedBy }, mode);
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
  const visibleRows = rows
    .map((row, idx) => ({ row, idx }))
    .filter(({ row }) => {
      if (mode === 'takeover' || engineerViewFilter === 'ALL') return true;
      if (engineerViewFilter === 'MINE') return isRowAssignedToCurrentEngineer(row);
      return String(row.assignedEngineerId || '') === String(engineerViewFilter);
    });
  const mobileRows = [...visibleRows];
  if (mode === 'takeover') mobileRows.reverse();

  return (
    <div className="space-y-4">
      {/* Top Banner & Mode Selector */}
      <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-neutral-900 dark:text-white">
              Handover &amp; Takeover Snag Automation
            </h2>
          </div>
          <p className="text-xs text-neutral-500 mt-1">
            {mode === 'handover'
              ? 'Handover Mode: Upload snag Excel, review incoming snags, and complete our responsible closure fields.'
              : 'Takeover Mode: Capture site snags using manual entry, AI Photo Detection, or Voice Notes, then export to the exact Building Snag Template.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1 border border-neutral-200 dark:border-neutral-700">
            <button
              onClick={() => {
                setMode('handover');
                setLockSnagCols(true);
              }}
              className={`min-h-9 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${mode === 'handover'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900'
                }`}
            >
              Handover
            </button>
            <button
              onClick={() => {
                setMode('takeover');
                setLockSnagCols(false);
              }}
              className={`min-h-9 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${mode === 'takeover'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900'
                }`}
            >
              Takeover
            </button>
          </div>

          <label className="min-h-9 cursor-pointer px-3 py-2 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center gap-1.5">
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
            className="min-h-9 px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-60"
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
        <div className="flex flex-col gap-4">
          {/* Project Header Metadata */}
          <div className="order-1 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <CatalogAutocomplete
                label="Cluster"
                value={meta.locationName || localClusters.find((c) => String(c.id) === String(meta.clusterId))?.name || ''}
                onSelect={(selectedVal) => {
                  const cluster = localClusters.find(
                    (item) => String(item.id) === String(selectedVal) || String(item.name) === String(selectedVal)
                  );
                  setMeta((current) => ({
                    ...current,
                    clusterId: cluster?.id || '',
                    locationName: cluster?.name || String(selectedVal || ''),
                    buildingId: String(current.clusterId) === String(cluster?.id || '') ? current.buildingId : '',
                    buildingName: String(current.clusterId) === String(cluster?.id || '') ? current.buildingName : '',
                  }));
                }}
                options={localClusters.map((cluster) => ({
                  value: cluster.name,
                  label: cluster.name,
                  sublabel: cluster.code || '',
                }))}
                placeholder="Type or select cluster..."
                canCreate={canAddComplaintCatalog}
                createLabel="Add Cluster"
                onCreate={handleCreateCluster}
              />
            </div>

            <div>
              <CatalogAutocomplete
                label="Building / Project"
                value={meta.buildingName || localBuildings.find((b) => String(b.id) === String(meta.buildingId))?.name || ''}
                onSelect={(selectedVal) => {
                  const building = localBuildings.find(
                    (item) => String(item.id) === String(selectedVal) || String(item.name) === String(selectedVal)
                  );
                  const cluster = localClusters.find((item) => String(item.id) === String(building?.clusterId));
                  setMeta((current) => ({
                    ...current,
                    buildingId: building?.id || '',
                    buildingName: building?.name || String(selectedVal || ''),
                    clusterId: building?.clusterId || current.clusterId,
                    locationName: cluster?.name || current.locationName,
                  }));
                }}
                options={localBuildings
                  .filter((building) => !meta.clusterId || String(building.clusterId) === String(meta.clusterId))
                  .map((building) => ({
                    value: building.name,
                    label: building.name,
                    sublabel: [
                      building.buildingNumber && building.buildingNumber !== building.name ? building.buildingNumber : '',
                      localClusters.find((cluster) => String(cluster.id) === String(building.clusterId))?.name || '',
                    ].filter(Boolean).join(' · '),
                  }))}
                placeholder="Type or select building..."
                canCreate={canAddComplaintCatalog}
                createLabel="Add Building"
                onCreate={handleCreateBuilding}
              />
            </div>

            <div>
              <CatalogAutocomplete
                label="Client"
                value={meta.clientName || ''}
                onSelect={(selectedVal) => {
                  const clientName = String(selectedVal || '').trim();
                  setMeta((current) => ({
                    ...current,
                    clientName,
                    managedBy: clientName || current.managedBy,
                  }));
                }}
                options={localClients.map((c) => ({
                  value: c.name,
                  label: c.name,
                  sublabel: c.contactPerson || c.phone || '',
                }))}
                placeholder="Type or select client..."
                canCreate={canAddComplaintCatalog}
                createLabel="Add Client"
                onCreate={handleCreateClient}
              />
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

          {/* AI Voice & Quick-Fill Automation Bar (Voice Assistant commented out) */}
          {mode === 'handover' && (
            <div className="order-2 bg-gradient-to-r from-indigo-50 via-blue-50 to-emerald-50 dark:from-indigo-950/30 dark:via-blue-950/20 dark:to-emerald-950/20 rounded-xl border border-indigo-200 dark:border-indigo-800/50 p-4 space-y-3">
              {/* Voice Assistant section commented out as requested:
            {mode === 'takeover' && (
              <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs font-bold text-neutral-900 dark:text-white">
                  AI Voice Assistant
                </span>
                <span className="text-[11px] text-neutral-500">
                  Speak a complaint to fill the editable snag row.
                </span>
              </div>


            </div>

            <div className="px-3 py-2 rounded-lg bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/50 text-[11px] text-indigo-900 dark:text-indigo-200 flex flex-wrap items-center gap-1.5">
              <span className="font-bold">Voice Format Guide:</span>
              <span>
                Speak naturally with <strong>Issue + Floor / Flat ...</strong> — e.g.{' '}
                <code className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-neutral-900 font-mono">
                  &quot;Water leakage 10th Floor ........&quot;
                </code>{' '}

              </span>
            </div>

            <div className="flex flex-col md:flex-row gap-2">
              <button
                onClick={() => (isListening ? stopVoiceCapture() : startVoiceCapture(null))}
                disabled={isProcessingVoice}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-all ${isListening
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
              </>
            )}
            */}

              {/* Bulk Coordinator/Manager Controls in Handover Mode */}
              {mode === 'handover' && (
                <div className="pt-2 border-t border-indigo-200/60 dark:border-indigo-800/40 space-y-2 text-xs">
                  {isCoordinatorOrManager && (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-blue-800 dark:text-blue-300">
                          Assign S.N (Sl. No) to Engineer / Supervisor:
                        </span>
                        <input
                          type="number"
                          min={1}
                          value={assignSnFrom}
                          onChange={(e) => setAssignSnFrom(e.target.value)}
                          placeholder="S.N From"
                          className="w-24 px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          value={assignSnTo}
                          onChange={(e) => setAssignSnTo(e.target.value)}
                          placeholder="S.N To"
                          className="w-24 px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs"
                        />
                        <select
                          value={assignEngineerId}
                          onChange={(e) => setAssignEngineerId(e.target.value)}
                          className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs min-w-[170px]"
                        >
                          <option value="">Select Engineer / Supervisor...</option>
                          <option value="__UNASSIGN__">Unassigned (Clear Assignment)</option>
                          {engineerOptions.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.role || 'ENGINEER'})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={handleAssignSnRange}
                          className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px]"
                        >
                          Assign S.N
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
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
                    </>
                  )}

                  {isEngineerRole && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200">
                      <span>
                        <strong>Engineer Access:</strong> You can fill only the Handover S.N rows assigned to you by Manager / Coordinator.
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEngineerViewFilter('MINE')}
                          className={`px-2 py-0.5 rounded font-bold ${engineerViewFilter === 'MINE' ? 'bg-blue-600 text-white' : 'bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700'}`}
                        >
                          My Assigned S.N
                        </button>
                        <button
                          type="button"
                          onClick={() => setEngineerViewFilter('ALL')}
                          className={`px-2 py-0.5 rounded font-bold ${engineerViewFilter === 'ALL' ? 'bg-blue-600 text-white' : 'bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700'}`}
                        >
                          All Rows
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Summary Strip */}
          <div className="order-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveCurrentSnags}
                disabled={isSavingBatch}
                className="flex-1 sm:flex-none justify-center px-3.5 py-2 sm:py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-sm disabled:opacity-60"
              >
                {isSavingBatch ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{mode === 'handover' ? 'Save Handover Snags' : 'Save Takeover Snags'}</span>
              </button>
              <button
                type="button"
                onClick={addRow}
                className="flex-1 sm:flex-none justify-center px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Snag Row</span>
              </button>
              {canAddComplaintCatalog && (
                <button
                  type="button"
                  onClick={() => setShowQuickCatalogAdd((prev) => !prev)}
                  className="w-full sm:w-auto justify-center px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold border border-amber-400/70 bg-amber-50 hover:bg-amber-100 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Category / Subcategory</span>
                </button>
              )}
            </div>
            <span className="text-[11px] font-mono text-neutral-500 self-end sm:self-auto">
              {rows.length} row(s) • {closedCount} closed
            </span>
          </div>

          {canAddComplaintCatalog && showQuickCatalogAdd && (
            <div className="order-3 rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/20 p-3 flex flex-col sm:flex-row sm:items-end gap-2.5 text-xs">
              <div className="flex-1 min-w-0">
                <label className="block text-[10px] font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200 mb-1">
                  Category (New or Existing)
                </label>
                <input
                  type="text"
                  list="snag-quick-categories-list"
                  value={quickCategoryName}
                  onChange={(e) => setQuickCategoryName(e.target.value)}
                  placeholder="e.g. HVAC, Plumbing, Civil..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white text-xs"
                />
                <datalist id="snag-quick-categories-list">
                  {complaintCatalog.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </div>
              <div className="flex-1 min-w-0">
                <label className="block text-[10px] font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200 mb-1">
                  Subcategory / Problem (Optional)
                </label>
                <input
                  type="text"
                  value={quickSubcategoryName}
                  onChange={(e) => setQuickSubcategoryName(e.target.value)}
                  placeholder="e.g. Chiller Valve Leak..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white text-xs"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleQuickAddCategoryAndSubcategory}
                  disabled={isSavingQuickCatalog || !quickCategoryName.trim()}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSavingQuickCatalog ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Save &amp; Set First</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowQuickCatalogAdd(false)}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 text-xs"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Mobile Card View (Android / iOS) */}
          <div className="order-4 md:hidden space-y-3">
            {mobileRows.map(({ row, idx }) => {
              const rowEditable = canEditRow(row);
              const snagDisabled = !rowEditable || (mode === 'handover' && lockSnagCols);
              const handoverDisabled = !rowEditable;
              return (
                <div
                  key={row.id}
                  className={`rounded-xl border p-3.5 space-y-3 min-w-0 ${(idx + 1) % 2 === 1
                    ? 'bg-[#EBF1FA]/70 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/40'
                    : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800'
                    }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded-md bg-[#009933] text-white text-xs font-bold shrink-0">
                        S.N {idx + 1}
                      </span>
                      <input
                        type="text"
                        disabled={snagDisabled}
                        value={row.snagDate}
                        onChange={(e) => updateRow(row.id, { snagDate: e.target.value })}
                        className="w-24 min-w-0 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white/90 dark:bg-neutral-800 text-xs disabled:opacity-70"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0">
                      {mode === 'handover' && !rowEditable && (
                        <span className="px-2 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 text-[10px] font-bold flex items-center gap-1 max-w-full truncate">
                          <Lock className="w-3 h-3 shrink-0" />
                          <span className="truncate">{row.assignedEngineerName ? `Assigned: ${row.assignedEngineerName}` : 'Unassigned'}</span>
                        </span>
                      )}
                      {rowEditable && (
                        <button
                          onClick={() => removeRow(row.id)}
                          className="p-1.5 text-neutral-400 hover:text-red-600 shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="min-w-0">
                      <CatalogAutocomplete
                        label="Complaint Category"
                        value={row.category}
                        onSelect={(categoryName) => {
                          const category = complaintCatalog.find((item) => item.name === categoryName);
                          const keepProblem = category?.problems?.some((problem) =>
                            normalizeCatalogName(problem.name) === normalizeCatalogName(row.equipmentName)
                          );
                          updateRow(row.id, {
                            category: categoryName,
                            ...(!keepProblem ? { equipmentName: '' } : {}),
                          });
                        }}
                        options={complaintCategoryOptions(row.category)}
                        placeholder="Type or select category..."
                        canCreate={canAddComplaintCatalog && !snagDisabled}
                        createLabel="Add Category"
                        onCreate={(name) => handleCreateComplaintCategory(row.id, name)}
                        disabled={snagDisabled}
                      />
                    </div>
                    <div>
                      <CatalogAutocomplete
                        label="Problem / Equipment"
                        value={row.equipmentName}
                        onSelect={(problemName) => selectComplaintProblem(row.id, problemName)}
                        options={complaintProblemOptions()}
                        placeholder="Type or select problem..."
                        canCreate={canAddComplaintCatalog && !snagDisabled}
                        createLabel="Add Problem"
                        onCreate={(name) => handleCreateComplaintProblem(row, name)}
                        disabled={snagDisabled}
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
                    {mode === 'handover' && (
                      <div>
                        <label className="block text-[10px] font-semibold text-blue-800 dark:text-blue-300 mb-0.5">
                          Assigned Engineer / Supervisor (S.N {idx + 1})
                        </label>
                        {isCoordinatorOrManager ? (
                          <select
                            value={row.assignedEngineerId || ''}
                            onChange={(e) => {
                              const sup = engineerOptions.find((s) => String(s.id) === String(e.target.value));
                              updateRow(row.id, {
                                assignedEngineerId: sup ? String(sup.id) : '',
                                assignedEngineerName: sup ? sup.name : '',
                                ...(sup?.name ? { responsibleParty: sup.name } : {}),
                              });
                            }}
                            className="w-full px-2 py-1.5 rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-neutral-800 text-xs font-semibold"
                          >
                            <option value="">Unassigned (Coordinator / Manager only)</option>
                            {engineerOptions.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.role || 'ENGINEER'})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="px-2 py-1 rounded bg-white/80 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px] font-semibold">
                            {row.assignedEngineerName || 'Unassigned'}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <label className="block text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 mb-0.5">Status (O)</label>
                        <select
                          disabled={handoverDisabled}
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
                          className="w-full px-2 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-xs font-semibold disabled:opacity-60"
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
                          disabled={handoverDisabled}
                          list="ht-supervisors-list"
                          value={row.responsibleParty}
                          onChange={(e) => updateRow(row.id, { responsibleParty: e.target.value })}
                          placeholder="Coordinator / Tech"
                          className="w-full px-2 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-xs disabled:opacity-60"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="min-w-0">
                        <label className="block text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 mb-0.5">Target Date (Q)</label>
                        <input
                          type="text"
                          disabled={handoverDisabled}
                          value={row.targetDate}
                          onChange={(e) => updateRow(row.id, { targetDate: e.target.value })}
                          placeholder="DD/MM/YYYY"
                          className="w-full px-2 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-xs disabled:opacity-60"
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="block text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 mb-0.5">Closure Date (R)</label>
                        <input
                          type="text"
                          disabled={handoverDisabled}
                          value={row.closureDate}
                          onChange={(e) => updateRow(row.id, { closureDate: e.target.value })}
                          placeholder="DD/MM/YYYY"
                          className="w-full px-2 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-xs disabled:opacity-60"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div className="space-y-1.5 min-w-0">
                        <span className="block text-[10px] font-semibold text-blue-700 dark:text-blue-300">Before Photo (N)</span>
                        {row.beforePhoto && (
                          <img src={row.beforePhoto} alt="Before" className="w-full h-20 object-cover rounded-lg border border-neutral-200 dark:border-neutral-700" />
                        )}
                        <button
                          type="button"
                          disabled={snagDisabled}
                          onClick={() =>
                            setPhotoMenu((prev) =>
                              prev?.rowId === row.id && prev?.field === 'beforePhoto'
                                ? null
                                : { rowId: row.id, field: 'beforePhoto' }
                            )
                          }
                          className="w-full p-2 rounded-lg border border-dashed border-blue-400/80 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50/60 dark:bg-blue-950/30 disabled:opacity-60"
                        >
                          <Upload className="w-3.5 h-3.5 shrink-0" />
                          <span>{row.beforePhoto ? 'Change / Upload Photo' : 'Upload Before Photo'}</span>
                        </button>
                        {!snagDisabled && photoMenu?.rowId === row.id && photoMenu?.field === 'beforePhoto' && (
                          <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-neutral-900 shadow-sm">
                            <label className="cursor-pointer px-2 py-1.5 rounded-md bg-blue-600 text-white text-[11px] font-semibold flex items-center justify-center gap-1">
                              <Camera className="w-3.5 h-3.5 shrink-0" />
                              <span>Camera</span>
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  setPhotoMenu(null);
                                  if (file) handleRowPhotoUploadAndDetect(row.id, file);
                                }}
                              />
                            </label>
                            <label className="cursor-pointer px-2 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-100 text-[11px] font-semibold flex items-center justify-center gap-1">
                              <Upload className="w-3.5 h-3.5 shrink-0" />
                              <span>From Device</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  setPhotoMenu(null);
                                  if (file) handleRowPhotoUploadAndDetect(row.id, file);
                                }}
                              />
                            </label>
                          </div>
                        )}
                        {photoAiRowId === row.id && <span className="block text-[10px] text-indigo-600">Analyzing photo…</span>}
                      </div>

                      <div className="space-y-1.5 min-w-0">
                        <span className="block text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">Closure Photo (S)</span>
                        {row.closurePhoto && (
                          <img src={row.closurePhoto} alt="Closure" className="w-full h-20 object-cover rounded-lg border border-emerald-300 dark:border-emerald-700" />
                        )}
                        <button
                          type="button"
                          disabled={handoverDisabled}
                          onClick={() =>
                            setPhotoMenu((prev) =>
                              prev?.rowId === row.id && prev?.field === 'closurePhoto'
                                ? null
                                : { rowId: row.id, field: 'closurePhoto' }
                            )
                          }
                          className="w-full p-2 rounded-lg border border-dashed border-emerald-400 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/30 disabled:opacity-60"
                        >
                          <Upload className="w-3.5 h-3.5 shrink-0" />
                          <span>{row.closurePhoto ? 'Change / Upload Photo' : 'Upload Closure Photo'}</span>
                        </button>
                        {!handoverDisabled && photoMenu?.rowId === row.id && photoMenu?.field === 'closurePhoto' && (
                          <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-neutral-900 shadow-sm">
                            <label className="cursor-pointer px-2 py-1.5 rounded-md bg-emerald-600 text-white text-[11px] font-semibold flex items-center justify-center gap-1">
                              <Camera className="w-3.5 h-3.5 shrink-0" />
                              <span>Camera</span>
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  setPhotoMenu(null);
                                  if (file) handlePhotoUpload(row.id, 'closurePhoto', file);
                                }}
                              />
                            </label>
                            <label className="cursor-pointer px-2 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-100 text-[11px] font-semibold flex items-center justify-center gap-1">
                              <Upload className="w-3.5 h-3.5 shrink-0" />
                              <span>From Device</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  setPhotoMenu(null);
                                  if (file) handlePhotoUpload(row.id, 'closurePhoto', file);
                                }}
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      disabled={handoverDisabled}
                      value={row.remarks}
                      onChange={(e) => updateRow(row.id, { remarks: e.target.value })}
                      placeholder="Coordinator / Manager remarks (T)..."
                      className="w-full px-2 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-xs disabled:opacity-60"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Snag Table */}
          <div className="order-5 hidden md:block bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1400px]">
              <thead>
                <tr className="bg-amber-400/90 text-neutral-900 text-[11px] font-bold uppercase">
                  <th className="p-2 border-r border-amber-500/40 w-10 text-center">S.N</th>
                  <th className="p-2 border-r border-amber-500/40 w-24">Date</th>
                  <th className="p-2 border-r border-amber-500/40 w-36">Category</th>
                  <th className="p-2 border-r border-amber-500/40 w-36">Problem / Equipment</th>
                  <th className="p-2 border-r border-amber-500/40 w-56">Snag Description</th>
                  <th className="p-2 border-r border-amber-500/40 w-14">Qty</th>
                  <th className="p-2 border-r border-amber-500/40 w-20">Priority</th>
                  <th className="p-2 border-r border-amber-500/40 w-20">Rate (AED)</th>
                  <th className="p-2 border-r border-amber-500/40 w-28">Floor / Flat</th>
                  <th className="p-2 border-r border-amber-500/40 w-32">Before Photo (N)</th>
                  <th className="p-2 border-r border-emerald-600/40 bg-emerald-600 text-white w-28">
                    Status (O)
                  </th>
                  {mode === 'handover' && (
                    <th className="p-2 border-r border-blue-600/40 bg-blue-600 text-white w-40">
                      Assigned Eng / Sup
                    </th>
                  )}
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
                {visibleRows.map(({ row, idx }) => {
                  const isOddSn = (idx + 1) % 2 === 1;
                  const rowEditable = canEditRow(row);
                  const snagDisabled = !rowEditable || (mode === 'handover' && lockSnagCols);
                  const handoverDisabled = !rowEditable;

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
                        <CatalogAutocomplete
                          label=""
                          disabled={snagDisabled}
                          value={row.category}
                          onSelect={(categoryName) => {
                            const category = complaintCatalog.find((item) => item.name === categoryName);
                            const keepProblem = category?.problems?.some((problem) =>
                              normalizeCatalogName(problem.name) === normalizeCatalogName(row.equipmentName)
                            );
                            updateRow(row.id, {
                              category: categoryName,
                              ...(!keepProblem ? { equipmentName: '' } : {}),
                            });
                          }}
                          options={complaintCategoryOptions(row.category)}
                          placeholder="Type or select category..."
                          compact
                          canCreate={canAddComplaintCatalog && !snagDisabled}
                          createLabel="Add Category"
                          onCreate={(name) => handleCreateComplaintCategory(row.id, name)}
                        />
                      </td>

                      <td className="p-1.5">
                        <CatalogAutocomplete
                          label=""
                          disabled={snagDisabled}
                          value={row.equipmentName}
                          onSelect={(problemName) => selectComplaintProblem(row.id, problemName)}
                          options={complaintProblemOptions()}
                          placeholder="Type or select problem..."
                          compact
                          canCreate={canAddComplaintCatalog && !snagDisabled}
                          createLabel="Add Problem"
                          onCreate={(name) => handleCreateComplaintProblem(row, name)}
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
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (file) handleRowPhotoUploadAndDetect(row.id, file);
                                }}
                              />
                            </label>
                          )}
                          {photoAiRowId === row.id && <span className="text-[10px] text-indigo-600">Analyzing…</span>}
                        </div>
                      </td>

                      {/* Column O: Status (Handover Responsible) */}
                      <td className="p-1.5 bg-emerald-50/40 dark:bg-emerald-950/10">
                        <select
                          disabled={handoverDisabled}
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
                          className="w-full px-1.5 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-[11px] font-semibold disabled:opacity-60"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Assigned Engineer / Site Supervisor (per S.N) */}
                      {mode === 'handover' && (
                        <td className="p-1.5 bg-blue-50/40 dark:bg-blue-950/10">
                          {isCoordinatorOrManager ? (
                            <select
                              value={row.assignedEngineerId || ''}
                              onChange={(e) => {
                                const sup = engineerOptions.find((s) => String(s.id) === String(e.target.value));
                                updateRow(row.id, {
                                  assignedEngineerId: sup ? String(sup.id) : '',
                                  assignedEngineerName: sup ? sup.name : '',
                                  ...(sup?.name ? { responsibleParty: sup.name } : {}),
                                });
                              }}
                              className="w-full px-1.5 py-1 rounded border border-blue-300 dark:border-blue-700 bg-white dark:bg-neutral-800 text-[11px] font-semibold"
                            >
                              <option value="">Unassigned</option>
                              {engineerOptions.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${rowEditable ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300' : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'}`}>
                              {!rowEditable && <Lock className="w-3 h-3" />}
                              <span>{row.assignedEngineerName || 'Unassigned'}</span>
                            </span>
                          )}
                        </td>
                      )}

                      {/* Column P: Responsible Party */}
                      <td className="p-1.5 bg-emerald-50/40 dark:bg-emerald-950/10">
                        <input
                          type="text"
                          disabled={handoverDisabled}
                          list="ht-supervisors-list"
                          value={row.responsibleParty}
                          onChange={(e) =>
                            updateRow(row.id, { responsibleParty: e.target.value })
                          }
                          placeholder="Coordinator / Tech"
                          className="w-full px-1.5 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-[11px] disabled:opacity-60"
                        />
                      </td>

                      {/* Columns Q-R: Target & Closure Date */}
                      <td className="p-1.5 bg-emerald-50/40 dark:bg-emerald-950/10 space-y-1">
                        <input
                          type="text"
                          disabled={handoverDisabled}
                          value={row.targetDate}
                          onChange={(e) => updateRow(row.id, { targetDate: e.target.value })}
                          placeholder="Target DD/MM/YY"
                          className="w-full px-1.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-[11px] disabled:opacity-60"
                        />
                        <input
                          type="text"
                          disabled={handoverDisabled}
                          value={row.closureDate}
                          onChange={(e) => updateRow(row.id, { closureDate: e.target.value })}
                          placeholder="Closed DD/MM/YY"
                          className="w-full px-1.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-[11px] disabled:opacity-60"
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
                          {!handoverDisabled && (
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
                          )}
                          <input
                            type="text"
                            disabled={handoverDisabled}
                            value={row.closureRef}
                            onChange={(e) => updateRow(row.id, { closureRef: e.target.value })}
                            placeholder="JCR Ref"
                            className="w-full px-1 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-neutral-800 text-[10px] disabled:opacity-60"
                          />
                        </div>
                      </td>

                      {/* Column T: Remarks */}
                      <td className="p-1.5 bg-emerald-50/40 dark:bg-emerald-950/10">
                        <textarea
                          rows={2}
                          disabled={handoverDisabled}
                          value={row.remarks}
                          onChange={(e) => updateRow(row.id, { remarks: e.target.value })}
                          placeholder="Coordinator / Manager remarks..."
                          className="w-full px-1.5 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-neutral-800 text-[11px] disabled:opacity-60"
                        />
                      </td>

                      {/* Row Actions: Delete */}
                      <td className="p-1.5 text-center">
                        <div className="flex flex-col items-center gap-1">
                          {rowEditable ? (
                            <button
                              onClick={() => removeRow(row.id)}
                              title="Remove row"
                              className="p-1 text-neutral-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-neutral-400" title="Locked for your role" />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Saved Snags Section (Separate for Handover vs Takeover) */}
          {(() => {
            const rawBatches = mode === 'handover' ? savedHandoverBatches : savedTakeoverBatches;
            const userIds = [currentUser?.id, currentUser?.userId]
              .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
              .map((v) => String(v).trim());
            const userNames = [currentUser?.name, currentUser?.fullName, currentUser?.username, currentUser?.email]
              .filter(Boolean)
              .map((v) => String(v).trim().toLowerCase());
            const activeBatches = isCoordinatorOrManager
              ? rawBatches
              : rawBatches.filter((batch) => {
                const bId = String(batch.savedById || batch.meta?.savedById || '').trim();
                const bName = String(batch.savedBy || '').trim().toLowerCase();
                if (bId && userIds.includes(bId)) return true;
                if (bName && userNames.includes(bName)) return true;
                return false;
              });
            return (
              <div className="order-6 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono">
                      {mode === 'handover'
                        ? `Saved Handover Snags (${activeBatches.length})`
                        : `Saved Takeover Snags (${activeBatches.length})`}
                    </h3>
                    <p className="text-[11px] text-neutral-500">
                      {mode === 'handover'
                        ? 'All saved Handover snag batches synced with your database.'
                        : 'All generated & saved Takeover snag batches.'}
                    </p>
                  </div>
                </div>

                {activeBatches.length === 0 ? (
                  <p className="text-xs text-neutral-500 italic py-2">
                    No saved {mode === 'handover' ? 'Handover' : 'Takeover'} snags yet. Click &quot;{mode === 'handover' ? 'Save Handover Snags' : 'Save Takeover Snags'}&quot; above to save.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {activeBatches.map((batch) => {
                      const batchClosed = (batch.rows || []).filter((r) => r.status === 'Closed').length;
                      return (
                        <div
                          key={batch.id}
                          className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-950/30 space-y-2 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-bold text-neutral-900 dark:text-white truncate">
                                {batch.title}
                              </p>
                              <p className="text-[11px] text-neutral-500 truncate">
                                {(batch.rows || []).length} rows • {batchClosed} closed • By {batch.savedBy || 'User'}
                              </p>
                              <p className="text-[10px] font-mono text-neutral-400">
                                {batch.savedAt ? new Date(batch.savedAt).toLocaleString() : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => handleLoadSavedBatch(batch)}
                              className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px]"
                            >
                              Open / Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => exportHandoverTakeoverExcel(
                                batch.rows || [],
                                {
                                  ...(batch.meta || meta),
                                  preparedBy: currentUser?.name || currentUser?.fullName || currentUser?.username || currentUser?.email || '',
                                },
                                batch.mode || mode
                              )}
                              className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] flex items-center gap-1"
                            >
                              <Download className="w-3 h-3" />
                              <span>Excel</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedBatch(batch.id, batch.mode || mode)}
                              className="p-1 rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 ml-auto"
                              title="Delete saved batch"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
