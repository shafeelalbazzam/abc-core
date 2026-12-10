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
} from '../../services/facilitiesService';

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

  useEffect(() => setQuery(value || ''), [value]);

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

  const selectOption = (option) => {
    onSelect?.(option.value);
    setQuery(option.label || String(option.value));
    setIsOpen(false);
  };

  const createOption = async () => {
    const name = String(query || '').trim();
    if (!name || !canCreate || hasExactMatch) return;
    await onCreate?.(name);
    setIsOpen(false);
  };

  return (
    <div className="relative min-w-0" ref={containerRef}>
      {label && <label className={`mb-1 block font-semibold text-neutral-500 ${compact ? 'text-[10px]' : 'text-[10px]'}`}>{label}</label>}
      <input
        type="text"
        value={query}
        disabled={disabled}
        onFocus={() => setIsOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setIsOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || !isOpen) return;
          event.preventDefault();
          if (matchingOptions.length) selectOption(matchingOptions[0]);
          else createOption();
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
              onClick={createOption}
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
  const [rows, setRows] = useState([createEmptyRow(1)]);
  const [complaintCatalog, setComplaintCatalog] = useState(complaintCategories);
  const canAddComplaintCatalog = ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR', 'ENGINEER']
    .includes(String(activeRole || '').toUpperCase());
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

  useEffect(() => {
    setComplaintCatalog(Array.isArray(complaintCategories) ? complaintCategories : []);
  }, [complaintCategories]);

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
    const selectedBuilding = buildings.find((building) =>
      String(building.id) === String(meta.buildingId) ||
      (meta.buildingName && building.name?.toLowerCase() === meta.buildingName.toLowerCase())
    );
    if (!selectedBuilding) {
      if (isLoading) return;
      const selectedCluster = clusters.find((cluster) => String(cluster.id) === String(meta.clusterId));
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
    const selectedCluster = clusters.find((cluster) => String(cluster.id) === String(selectedBuilding.clusterId));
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
  }, [buildings, clusters, isLoading, meta.buildingId, meta.buildingName, meta.clusterId, meta.locationName]);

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

    const nextCatalog = [...complaintCatalog, record].sort((a, b) => a.name.localeCompare(b.name));
    saveComplaintCatalog(nextCatalog);
    if (onSelect) onSelect(record.name);
    else updateRow(rowId, { category: record.name, equipmentName: '' });
    notify(
      result.localOnly ? `Category "${name}" added locally.` : `Category "${name}" added to the complaint catalog.`,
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
    const targetCategory = inferredCategory || selectedCategory;
    if (!targetCategory) {
      notify(
        normalizeCatalogName(categoryGuess) === 'general maintenance'
          ? 'Select a complaint category first, or add the inferred category from the category dropdown.'
          : `No active "${categoryGuess}" category was found in the complaint catalog. Add it from the category dropdown, then add this problem.`,
        'warning'
      );
      return;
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

    const nextCatalog = complaintCatalog.map((category) =>
      String(category.id) === String(targetCategory.id)
        ? { ...category, problems: [...(category.problems || []), record].sort((a, b) => a.name.localeCompare(b.name)) }
        : category
    );
    saveComplaintCatalog(nextCatalog);
    if (onSelect) onSelect(targetCategory.name, record.name);
    else updateRow(row.id, { category: targetCategory.name, equipmentName: record.name });
    notify(
      result.localOnly
        ? `Problem "${name}" added locally under ${targetCategory.name}.`
        : `Problem "${name}" saved under ${targetCategory.name}.`,
      result.localOnly ? 'warning' : 'success'
    );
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
  const mobileRows = rows.map((row, idx) => ({ row, idx }));
  if (mode === 'takeover') mobileRows.reverse();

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
              AI Voice Enabled
            </span>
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
              <SearchableCombobox
                label="Cluster"
                value={meta.clusterId}
                onChange={(clusterId) => {
                  const cluster = clusters.find((item) => String(item.id) === String(clusterId));
                  setMeta((current) => ({
                    ...current,
                    clusterId,
                    locationName: cluster?.name || '',
                    buildingId: '',
                    buildingName: '',
                  }));
                }}
                options={clusters.map((cluster) => ({
                  value: cluster.id,
                  label: `${cluster.name} (${cluster.code || 'Cluster'})`,
                  sublabel: cluster.code || '',
                }))}
                placeholder="Search cluster..."
                searchPlaceholder="Filter clusters..."
                allowCreate={false}
              />
            </div>

            <div>
              <SearchableCombobox
                label="Building / Project"
                value={meta.buildingId}
                onChange={(buildingId) => {
                  const building = buildings.find((item) => String(item.id) === String(buildingId));
                  const cluster = clusters.find((item) => String(item.id) === String(building?.clusterId));
                  setMeta((current) => ({
                    ...current,
                    buildingId,
                    buildingName: building?.name || '',
                    clusterId: building?.clusterId || '',
                    locationName: cluster?.name || '',
                  }));
                }}
                options={buildings
                  .filter((building) => !meta.clusterId || String(building.clusterId) === String(meta.clusterId))
                  .map((building) => ({
                    value: building.id,
                    label: `${building.name} (${building.buildingNumber || 'No code'})`,
                    sublabel: clusters.find((cluster) => String(cluster.id) === String(building.clusterId))?.name || '',
                  }))}
                placeholder="Search building..."
                searchPlaceholder="Filter buildings..."
                allowCreate={false}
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
          <div className="order-2 bg-gradient-to-r from-indigo-50 via-blue-50 to-emerald-50 dark:from-indigo-950/30 dark:via-blue-950/20 dark:to-emerald-950/20 rounded-xl border border-indigo-200 dark:border-indigo-800/50 p-4 space-y-3">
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

            {/* Voice Format Guide */}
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

          {/* Summary Strip */}
          <div className="order-3 flex flex-wrap items-center justify-between gap-3 px-1 text-xs">


            <button
              onClick={addRow}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Snag Row</span>
            </button>
          </div>

          {/* Mobile Card View (Android / iOS) */}
          <div className="order-4 md:hidden space-y-3">
            {mobileRows.map(({ row, idx }) => {
              const snagDisabled = mode === 'handover' && lockSnagCols;
              return (
                <div
                  key={row.id}
                  className={`rounded-xl border p-3.5 space-y-3 ${(idx + 1) % 2 === 1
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
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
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
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) handleRowPhotoUploadAndDetect(row.id, file);
                            }}
                          />
                        )}
                        {photoAiRowId === row.id && <span className="text-[10px] text-indigo-600">Analyzing…</span>}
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

                      {/* Row Actions: Delete */}
                      <td className="p-1.5 text-center">
                        <div className="flex flex-col items-center gap-1">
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
        </div>
      )}
    </div>
  );
}
