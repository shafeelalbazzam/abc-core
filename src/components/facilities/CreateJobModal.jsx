import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Wrench,
  Building2,
  MapPin,
  User,
  Phone,
  Mail,
  Calendar,
  AlertTriangle,
  Clock,
  Sparkles,
  Search,
  ChevronDown,
  Check,
  Plus,
  Layers,
  Edit2,
  Shield,
  HelpCircle,
  ArrowLeft,
  Camera,
  Loader2,
  ScanLine,
} from 'lucide-react';
import {
  COMMON_AREA_SECTIONS,
  FACILITY_ROLES,
  hasFacilityPermission,
  saveClustersToStorage,
  saveBuildingsToStorage,
  saveUnitsToStorage,
  saveCommonAreasToStorage,
  saveSupervisorsToStorage,
} from '../../services/facilitiesService';
import {
  parseWorkOrderNotificationWithAI,
  parseWorkOrderImageWithAI,
  detectCategoryRule,
  analyzeSnagPhotoWithAI,
  fixGrammarWithAI,
} from '../../services/aiService';

/**
 * Reusable Searchable Combobox Select with inline Create Option
 */
export function SearchableCombobox({
  label,
  value,
  onChange,
  options = [],
  placeholder = 'Select or search...',
  searchPlaceholder = 'Filter options...',
  allowCreate = false,
  createPrompt = '+ Create New Option',
  onCreate = null,
  disabled = false,
  required = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [isCreatingInline, setIsCreatingInline] = useState(false);
  const [inlineInput, setInlineInput] = useState('');
  const containerRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setIsCreatingInline(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedOption =
    options.find((o) => String(o.value) === String(value)) ||
    (value ? { value, label: String(value) } : null);

  const filtered = options.filter((o) => {
    const s = search.toLowerCase();
    return (
      (o.label && o.label.toLowerCase().includes(s)) ||
      (o.sublabel && o.sublabel.toLowerCase().includes(s)) ||
      (o.value && String(o.value).toLowerCase().includes(s))
    );
  });

  const handleSelect = (val) => {
    onChange(val);
    setIsOpen(false);
    setSearch('');
  };

  const handleCreateSubmit = (e) => {
    e?.preventDefault();
    const val = inlineInput.trim() || search.trim();
    if (!val) return;
    if (onCreate) {
      onCreate(val);
    } else {
      onChange(val);
    }
    setInlineInput('');
    setIsCreatingInline(false);
    setIsOpen(false);
    setSearch('');
  };

  return (
    <div className="relative" ref={containerRef}>
      <input
        type="hidden"
        data-draft-include
        data-draft-field={`combobox-${String(label || placeholder).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
        name={`combobox-${String(label || placeholder).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
        value={value ?? ''}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
      {label && (
        <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1 text-xs">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      {/* Button Trigger */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-medium text-left flex items-center justify-between gap-2 text-xs hover:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50 transition-colors shadow-sm"
      >
        <span className="truncate">
          {selectedOption ? selectedOption.label : <span className="text-neutral-400">{placeholder}</span>}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-neutral-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute left-0 right-0 mt-1 z-50 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-100 max-h-64 flex flex-col">
          {/* Search Header */}
          <div className="p-2 border-b border-neutral-100 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/50 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                autoFocus
                className="w-full pl-8 pr-2.5 py-1 text-xs rounded-md bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Option List */}
          <div className="overflow-y-auto flex-1 divide-y divide-neutral-100 dark:divide-neutral-800/40">
            {filtered.length > 0 ? (
              filtered.map((opt) => (
                <button
                  type="button"
                  key={opt.value}
                  onClick={() => handleSelect(opt.value)}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors ${String(opt.value) === String(value)
                    ? 'bg-blue-50/80 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                    : 'text-neutral-800 dark:text-neutral-200'
                    }`}
                >
                  <div className="truncate">
                    <span className="block truncate">{opt.label}</span>
                    {opt.sublabel && (
                      <span className="block text-[10px] text-neutral-400 font-mono truncate">{opt.sublabel}</span>
                    )}
                  </div>
                  {String(opt.value) === String(value) && (
                    <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  )}
                </button>
              ))
            ) : (
              <div className="p-3 text-center text-xs text-neutral-400 italic">No matching options found</div>
            )}
          </div>

          {/* Create New Inline Section */}
          {allowCreate && (
            <div className="p-2 border-t border-neutral-100 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-950/80 shrink-0">
              {isCreatingInline ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={inlineInput}
                    onChange={(e) => setInlineInput(e.target.value)}
                    placeholder="Type name & press Enter..."
                    className="flex-1 px-2.5 py-1 text-xs rounded-md bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateSubmit();
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleCreateSubmit}
                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-md"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCreatingInline(false)}
                    className="px-2 py-1 bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300 text-xs rounded-md"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setInlineInput(search);
                    setIsCreatingInline(true);
                  }}
                  className="w-full py-1.5 px-2 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-lg flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{search ? `+ Create "${search}"` : createPrompt}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const compressWorkOrderImage = async (file) => {
  if (!file?.type?.startsWith('image/')) throw new Error('Choose an image file to scan.');
  if (typeof createImageBitmap !== 'function') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read the selected image.'));
      reader.readAsDataURL(file);
    });
  }

  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image scanning is unavailable in this browser.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.84);
  } finally {
    bitmap.close?.();
  }
};

export default function CreateJobModal({
  activeRole,
  currentUser = null,
  onClose,
  onCreateJob,
  onUpdateJob,
  onShowToast,
  initialJob = null,
  existingJobsCount = 0,
  clusters: propClusters = [],
  buildings: propBuildings = [],
  units: propUnits = [],
  commonAreaSections: propCommonAreas = COMMON_AREA_SECTIONS,
  supervisors: propSupervisors = [],
  coworkers: propCoworkers = [],
  clients: propClients = [],
  complaintCategories: propComplaintCategories = [],
  embeddedEmailMode = false,
  emailReviewAs = 'NEW_REQUEST',
  onEmailSubmit = null,
  onEmailDecline = null,
  emailSubmitting = false,
}) {
  const isEditMode = Boolean(initialJob && (!embeddedEmailMode || emailReviewAs === 'JOB_UPDATE'));
  const canAssignCoworkers = hasFacilityPermission(activeRole, 'ASSIGN_COWORKER');

  // Dynamic state for options so inline creates immediately reflect
  const [clusters, setClusters] = useState(propClusters);
  const [buildings, setBuildings] = useState(propBuildings);
  const [units, setUnits] = useState(propUnits);
  const [commonAreaSections, setCommonAreaSections] = useState(propCommonAreas);
  const [supervisors, setSupervisors] = useState(propSupervisors);
  const [coworkers, setCoworkers] = useState(propCoworkers);

  // Sync state when props arrive asynchronously from Supabase
  useEffect(() => {
    setClusters(propClusters);
    if (!clusterId && propClusters.length > 0) {
      setClusterId(propClusters[0].id);
    }
  }, [propClusters]);

  useEffect(() => {
    setBuildings(propBuildings);
    if (!buildingId && propBuildings.length > 0) {
      setBuildingId(propBuildings[0].id);
    }
  }, [propBuildings]);

  useEffect(() => {
    setUnits(propUnits);
    if (!flatNumber && propUnits.length > 0) {
      setFlatNumber(propUnits[0].unitNumber || propUnits[0].flatNumber || '');
    }
  }, [propUnits]);

  const engineerSupervisors = supervisors.filter((s) => {
    const r = (s.role || '').toUpperCase();
    const t = (s.title || '').toUpperCase();
    return r.includes('ENGINEER') || r.includes('SUPERVISOR') || t.includes('ENGINEER') || t.includes('SUPERVISOR');
  });

  useEffect(() => {
    setSupervisors(propSupervisors);
  }, [propSupervisors]);

  useEffect(() => {
    setCoworkers(propCoworkers);
  }, [propCoworkers]);

  // Complaint Categories (persisted dynamically)
  const [categories, setCategories] = useState(propComplaintCategories);

  useEffect(() => {
    setCategories(Array.isArray(propComplaintCategories) ? propComplaintCategories : []);
  }, [propComplaintCategories]);

  // Match text-based initialJob fields (e.g. from email intake) to directory IDs
  useEffect(() => {
    if (!initialJob) return;
    if (initialJob.clusterName && clusters.length > 0 && !initialJob.clusterId) {
      const target = initialJob.clusterName.trim().toLowerCase();
      const matched = clusters.find(
        (c) => (c.name || '').toLowerCase() === target || (c.code || '').toLowerCase() === target || (c.name || '').toLowerCase().includes(target)
      );
      if (matched) setClusterId(matched.id);
    }
    if (initialJob.building && buildings.length > 0 && !initialJob.buildingId) {
      const target = initialJob.building.trim().toLowerCase();
      const matched = buildings.find(
        (b) => (b.name || '').toLowerCase() === target || (b.buildingNumber || '').toLowerCase() === target || (b.name || '').toLowerCase().includes(target)
      );
      if (matched) setBuildingId(matched.id);
    }
    if (initialJob.categoryName && categories.length > 0 && !initialJob.categoryId) {
      const target = initialJob.categoryName.trim().toLowerCase();
      const matchedCat = categories.find(
        (c) => (c.name || '').toLowerCase() === target || (c.name || '').toLowerCase().includes(target) || target.includes((c.name || '').toLowerCase())
      );
      if (matchedCat) {
        setCategoryId(matchedCat.id);
        if (initialJob.problemName && !initialJob.problemId) {
          const pTarget = initialJob.problemName.trim().toLowerCase();
          const matchedProb = (matchedCat.problems || []).find(
            (p) => (p.name || '').toLowerCase() === pTarget || (p.name || '').toLowerCase().includes(pTarget)
          );
          if (matchedProb) {
            setProblemId(matchedProb.id);
          } else {
            setProblemId('other_custom');
            setCustomProblemName(initialJob.problemName);
          }
        }
      } else {
        setCategoryId('other');
        setCustomCategoryName(initialJob.categoryName);
        if (initialJob.problemName) {
          setProblemId('other_custom');
          setCustomProblemName(initialJob.problemName);
        }
      }
    }
  }, [initialJob, clusters, buildings, categories]);

  // Form Fields
  const [clusterId, setClusterId] = useState(() => {
    if (initialJob?.clusterId) return initialJob.clusterId;
    return propClusters[0]?.id || '';
  });

  const [buildingId, setBuildingId] = useState(() => {
    if (initialJob?.buildingId) return initialJob.buildingId;
    return propBuildings[0]?.id || '';
  });

  const [locationType, setLocationType] = useState(() => initialJob?.locationType || 'Flat');
  const [flatNumber, setFlatNumber] = useState(() => initialJob?.flatNumber || (propUnits[0]?.unitNumber || propUnits[0]?.flatNumber || ''));
  const [floorNumber, setFloorNumber] = useState(() => initialJob?.floor || '');
  const [commonAreaSection, setCommonAreaSection] = useState(() => {
    if (initialJob?.commonAreaSection) return initialJob.commonAreaSection;
    if (initialJob?.locationType === 'Common Area') return initialJob.flatNumber;
    return propCommonAreas[0] || 'Main Entrance & Lobby';
  });

  const [categoryId, setCategoryId] = useState(() => initialJob?.categoryId || '');
  const [customCategoryName, setCustomCategoryName] = useState(() => {
    if (initialJob?.categoryId === 'other') return initialJob.categoryName || '';
    return '';
  });

  const [problemId, setProblemId] = useState(() => initialJob?.problemId || '');
  const [customProblemName, setCustomProblemName] = useState(() => {
    if (initialJob?.problemId === 'other_custom') return initialJob.problemName || '';
    return '';
  });

  const [servicesDetail, setServicesDetail] = useState(() => initialJob?.servicesDetail || '');
  const [contractorNotes, setContractorNotes] = useState(() => initialJob?.contractorNotes || '');

  const [priority, setPriority] = useState(() => initialJob?.priority || 'Normal');
  const [contractType, setContractType] = useState(() => initialJob?.complaintType || 'AMC');
  const [complaintSource, setComplaintSource] = useState(() => initialJob?.complaintSource || 'Client Portal');

  const [selectedClientId, setSelectedClientId] = useState('');
  const [clientName, setClientName] = useState(() => initialJob?.clientName || propUnits[0]?.clientName || '');
  const [clientPhone, setClientPhone] = useState(() => initialJob?.clientPhone || propUnits[0]?.clientPhone || '');
  const [clientEmail, setClientEmail] = useState(() => initialJob?.clientEmail || propUnits[0]?.clientEmail || '');

  const [engineerId, setEngineerId] = useState(() => {
    if (initialJob?.engineerId) return initialJob.engineerId;
    return '';
  });

  const [selectedCoworkerIds, setSelectedCoworkerIds] = useState(() => {
    if (initialJob?.assignedCoworkers && Array.isArray(initialJob.assignedCoworkers)) {
      return initialJob.assignedCoworkers.map((c) => c.id || c);
    }
    return [];
  });

  const [technicianSearch, setTechnicianSearch] = useState('');
  const [notifyViaTelegram, setNotifyViaTelegram] = useState(true);
  const [manualJobId, setManualJobId] = useState('');
  const [parsedCsrNo, setParsedCsrNo] = useState(() => (embeddedEmailMode ? initialJob?.csrComplaintNo || '' : ''));
  const [parsedLoggedDate, setParsedLoggedDate] = useState(() => (embeddedEmailMode ? initialJob?.loggedDate || '' : ''));
  const [parsedPriorityDays, setParsedPriorityDays] = useState(() => (embeddedEmailMode && initialJob?.priorityDays ? Number(initialJob.priorityDays) : null));
  const [parsedDear, setParsedDear] = useState('');
  const [parsedBuildingName, setParsedBuildingName] = useState(() => (embeddedEmailMode ? initialJob?.building || '' : ''));
  const formRef = useRef(null);
  const scanInputRef = useRef(null);
  const complaintPhotoInputRef = useRef(null);
  const [ocrImage, setOcrImage] = useState(null);
  const [ocrRecognizedText, setOcrRecognizedText] = useState('');
  const [isParsingOcr, setIsParsingOcr] = useState(false);
  const [complaintPhotos, setComplaintPhotos] = useState([]);
  const [isAnalyzingComplaintPhotos, setIsAnalyzingComplaintPhotos] = useState(false);
  const complaintPhotoUrlsRef = useRef(new Set());

  useEffect(() => () => {
    if (ocrImage?.previewUrl) URL.revokeObjectURL(ocrImage.previewUrl);
  }, [ocrImage?.previewUrl]);

  useEffect(() => () => {
    complaintPhotoUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    complaintPhotoUrlsRef.current.clear();
  }, []);

  useEffect(() => {
    const onVoiceCommand = (e) => {
      const intent = e?.detail;
      if (!intent) return;
      if (intent.action === 'fill_form' && intent.fields) {
        const f = intent.fields;
        const normalize = (value) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        const findMatch = (items, value, keys) => {
          const target = normalize(value);
          if (!target) return null;
          const labels = (item) => keys.map((key) => item?.[key]).filter(Boolean).map(normalize);
          const exact = items.filter((item) => labels(item).some((label) => label === target));
          if (exact.length === 1) return exact[0];
          if (exact.length > 1 || target.length < 3) return null;
          const partial = items.filter((item) => labels(item).some((label) => label.length >= 3 && (label.includes(target) || target.includes(label))));
          return partial.length === 1 ? partial[0] : null;
        };
        if (['Normal', 'Critical', 'Emergency', 'Urgent'].includes(f.priority)) setPriority(f.priority);
        if (f.flatNumber) setFlatNumber(f.flatNumber);
        if (f.floor || f.floorNumber) setFloorNumber(String(f.floor || f.floorNumber));
        if (f.resolutionDays || f.priorityDays) setParsedPriorityDays(Number(f.resolutionDays || f.priorityDays) || null);
        if (String(f.locationType || '').toLowerCase().includes('common')) setLocationType('Common Area');
        else if (String(f.locationType || '').toLowerCase().includes('flat')) setLocationType('Flat');
        if (f.commonAreaSection) setCommonAreaSection(f.commonAreaSection);
        if (['AMC', 'Contractual', 'Work Order'].includes(f.complaintType)) setContractType(f.complaintType);
        if (['Client Portal', 'Call Portal', 'Building Security'].includes(f.complaintSource)) setComplaintSource(f.complaintSource);
        if (f.clusterName || f.cluster) {
          const matchedCluster = findMatch(clusters, f.clusterName || f.cluster, ['name', 'code']);
          if (matchedCluster) setClusterId(matchedCluster.id);
        }
        if (f.buildingName || f.building) {
          const clusterLabel = f.clusterName || f.cluster;
          const requestedCluster = findMatch(clusters, clusterLabel, ['name', 'code']);
          const matchedBuilding = clusterLabel && !requestedCluster
            ? null
            : findMatch(
              buildings.filter((building) => !requestedCluster || String(building.clusterId) === String(requestedCluster.id)),
              f.buildingName || f.building,
              ['name', 'buildingNumber']
            );
          if (matchedBuilding) setBuildingId(matchedBuilding.id);
        }
        if (f.clientName) {
          setSelectedClientId('');
          setClientName(f.clientName);
        }
        if (f.clientPhone) setClientPhone(f.clientPhone);
        if (f.clientEmail) setClientEmail(f.clientEmail);
        if (f.servicesDetail) setServicesDetail(f.servicesDetail);
        if (f.contractorNotes) setContractorNotes(f.contractorNotes);
        if (f.specialInstructions) setSpecialInstructions(f.specialInstructions);
        if (f.jobNo) setManualJobId(f.jobNo);
        if (f.csrComplaintNo) setParsedCsrNo(f.csrComplaintNo);
        if (f.loggedDate) setParsedLoggedDate(f.loggedDate);
        if (f.categoryName) {
          const cat = findMatch(categories, f.categoryName, ['name']);
          if (cat) {
            setCategoryId(cat.id);
            setCustomCategoryName('');
            const prob = f.problemName && findMatch(cat.problems || [], f.problemName, ['name']);
            if (prob) {
              setProblemId(prob.id);
              setCustomProblemName('');
            } else if (f.problemName) {
              setProblemId('other_custom');
              setCustomProblemName(f.problemName);
            } else {
              setProblemId('');
            }
          } else {
            setCategoryId('other');
            setCustomCategoryName(f.categoryName);
            if (f.problemName) {
              setProblemId('other_custom');
              setCustomProblemName(f.problemName);
            }
          }
        }
        if (f.engineerName) {
          const matchedEngineer = findMatch(engineerSupervisors, f.engineerName, ['name']);
          if (matchedEngineer) setEngineerId(matchedEngineer.id);
        }
        onShowToast?.(
          intent.source === 'ocr'
            ? 'Work-order scan filled matching fields. Review them before saving.'
            : intent.source === 'complaint-photo-ai'
              ? 'Complaint photo analyzed. Suggested fields are filled; verify them before saving.'
            : 'Voice Assistant filled work order fields.',
          'success'
        );
      } else if (intent.action === 'submit_form') {
        formRef.current?.requestSubmit();
      }
    };
    window.addEventListener('abc_voice_command', onVoiceCommand);
    return () => window.removeEventListener('abc_voice_command', onVoiceCommand);
  }, [categories, clusters, buildings, engineerSupervisors]);
  const [showPasteParser, setShowPasteParser] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [isParsingPaste, setIsParsingPaste] = useState(false);

  const handleOcrImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setOcrImage({ name: file.name, previewUrl });
    setOcrRecognizedText('');
    setIsParsingOcr(true);
    try {
      const imageDataUrl = await compressWorkOrderImage(file);
      const fields = await parseWorkOrderImageWithAI(imageDataUrl, categories);
      setOcrRecognizedText(fields.recognizedText || '');
      window.dispatchEvent(new CustomEvent('abc_voice_command', {
        detail: { action: 'fill_form', source: 'ocr', fields },
      }));
    } catch (error) {
      onShowToast?.(error?.message || 'Could not scan that work-order image.', 'error');
    } finally {
      setIsParsingOcr(false);
    }
  };

  const handleComplaintPhotos = async (event) => {
    const files = Array.from(event.target.files || []).filter((file) => file.type.startsWith('image/')).slice(0, 5);
    event.target.value = '';
    if (!files.length) return;
    setIsAnalyzingComplaintPhotos(true);
    try {
      const results = await Promise.all(files.map(async (file) => {
        const dataUrl = await compressWorkOrderImage(file);
        const diagnosis = await analyzeSnagPhotoWithAI(
          dataUrl,
          'complaint',
          'New work order intake. Suggest complaint category and problem only when supported by visible evidence.',
          categories,
        );
        const previewUrl = URL.createObjectURL(file);
        complaintPhotoUrlsRef.current.add(previewUrl);
        return { name: file.name, dataUrl, previewUrl, diagnosis };
      }));
      setComplaintPhotos((previous) => [...previous, ...results]);
      const lead = results.find(({ diagnosis }) =>
        diagnosis.category && !/^unclear$/i.test(diagnosis.category) && diagnosis.equipmentName && !/^unclear$/i.test(diagnosis.equipmentName)
      ) || results[0];
      const visibleNotes = results
        .map(({ diagnosis }, index) => diagnosis.snagDescription ? `Photo ${index + 1}: ${diagnosis.snagDescription}` : '')
        .filter(Boolean);
      const fields = {
        ...(lead?.diagnosis?.category && !/^unclear$/i.test(lead.diagnosis.category) ? { categoryName: lead.diagnosis.category } : {}),
        ...(lead?.diagnosis?.equipmentName && !/^unclear$/i.test(lead.diagnosis.equipmentName) ? { problemName: lead.diagnosis.equipmentName } : {}),
        ...(visibleNotes.length ? { servicesDetail: visibleNotes.join('\n') } : {}),
        ...(lead?.diagnosis?.priority && ['Normal', 'Urgent', 'Emergency'].includes(lead.diagnosis.priority) ? { priority: lead.diagnosis.priority } : {}),
      };
      if (Object.keys(fields).length) {
        window.dispatchEvent(new CustomEvent('abc_voice_command', {
          detail: { action: 'fill_form', source: 'complaint-photo-ai', fields },
        }));
      } else {
        onShowToast?.('Photos were attached, but AI could not confidently identify a complaint. Please enter the fields manually.', 'info');
      }
    } catch (error) {
      onShowToast?.(error?.message || 'Could not analyze the complaint photo. You can still fill the work order manually.', 'error');
    } finally {
      setIsAnalyzingComplaintPhotos(false);
    }
  };

  const removeComplaintPhoto = (index) => {
    setComplaintPhotos((previous) => {
      const removed = previous[index];
      if (removed?.previewUrl) {
        URL.revokeObjectURL(removed.previewUrl);
        complaintPhotoUrlsRef.current.delete(removed.previewUrl);
      }
      return previous.filter((_, photoIndex) => photoIndex !== index);
    });
  };

  const clearOcrImage = () => {
    setOcrImage(null);
    setOcrRecognizedText('');
  };

  const handleParseWorkOrder = async () => {
    const raw = pasteText.trim();
    if (!raw) return;
    setIsParsingPaste(true);

    const getField = (regex) => {
      const m = raw.match(regex);
      return m ? m[1].trim() : '';
    };

    // Support numbered NOTIFICATION format (e.g. "1. Dear   Masmi Khan  Inus Khan", "7. Job No: JRF/ABC/201544")
    const getNumberedLine = (labelPattern) => {
      const re = new RegExp(
        `(?:^|\\n)\\s*(?:\\d+\\.?\\s*)?(?:${labelPattern})\\s*[:\\-]?\\s+([^\\n\\r]+)`,
        'i'
      );
      const m = raw.match(re);
      return m ? m[1].trim() : '';
    };

    const dearLine = getNumberedLine('Dear');
    if (dearLine) {
      setParsedDear(dearLine);
      const dearLower = dearLine.toLowerCase();
      // Match mentioned engineer in supervisors first, then coworkers
      const matchedSup = supervisors.find((s) => {
        const n = (s.name || '').toLowerCase().trim();
        if (!n) return false;
        const firstToken = n.split(/\s+/)[0];
        return dearLower.includes(n) || (firstToken.length >= 3 && dearLower.includes(firstToken));
      });
      if (matchedSup) {
        setEngineerId(matchedSup.id);
      } else {
        // Add the engineer name directly so the Lead Engineer dropdown displays & assigns it
        const newEng = {
          id: `eng_paste_${Date.now()}`,
          name: dearLine,
          role: 'SITE_ENGINEER',
          phone: '',
          email: '',
        };
        const updatedSups = [...supervisors, newEng];
        setSupervisors(updatedSups);
        saveSupervisorsToStorage(updatedSups);
        setEngineerId(newEng.id);
      }
      const matchedCoworkers = coworkers
        .filter((c) => {
          const n = (c.name || '').toLowerCase().trim();
          if (!n) return false;
          const firstToken = n.split(/\s+/)[0];
          return dearLower.includes(n) || (firstToken.length >= 3 && dearLower.includes(firstToken));
        })
        .map((c) => c.id);
      if (matchedCoworkers.length > 0) {
        setSelectedCoworkerIds(matchedCoworkers);
      }
    }

    const loggedDateLine = getNumberedLine('Logged\\s*Date');
    if (loggedDateLine) setParsedLoggedDate(loggedDateLine);

    const priorityDaysLine = getNumberedLine('Priority\\s*Days');
    if (priorityDaysLine && /^\d+$/.test(priorityDaysLine)) {
      setParsedPriorityDays(Number(priorityDaysLine));
    }

    const parsedJobId =
      getField(/(?:\d+\.?\s*)?(?:job\s*(?:id|no|#)|work\s*order)\s*[:\-]\s*([^\n\r]+)/i) ||
      getNumberedLine('Job\\s*No');
    if (parsedJobId) setManualJobId(parsedJobId);

    const csrLine =
      getField(/(?:\d+\.?\s*)?CSR\s*(?:Complaint\s*)?(?:No|#)\s*[:\-]\s*([^\n\r]+)/i) ||
      getNumberedLine('CSR\\s*Complaint\\s*No');
    if (csrLine) setParsedCsrNo(csrLine);

    const parsedClient = getField(/(?:client|tenant|resident)\s*[:\-]\s*([^\n\r]+)/i);
    if (parsedClient) setClientName(parsedClient);

    const parsedPhone = getField(/(?:phone|mobile|tel|contact)\s*[:\-]\s*([+\d\s\-()]{7,})/i) ||
      (raw.match(/(\+?\d[\d\s\-]{7,15}\d)/)?.[1]?.trim() || '');
    if (parsedPhone) setClientPhone(parsedPhone);

    const parsedEmail = raw.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/)?.[1] || '';
    if (parsedEmail) setClientEmail(parsedEmail);

    const parsedBuilding =
      getField(/(?:\d+\.?\s*)?(?:building|tower|property)\s*[:\-]\s*([^\n\r]+)/i) ||
      getNumberedLine('Building');
    let resolvedBuildingId = buildingId;
    if (parsedBuilding) {
      setParsedBuildingName(parsedBuilding);
      const bLower = parsedBuilding.toLowerCase();
      const matchedBld = buildings.find((b) => {
        const name = (b.name || '').toLowerCase();
        const num = (b.buildingNumber || '').toLowerCase();
        return (
          (name && (bLower.includes(name) || name.includes(bLower))) ||
          (num && (bLower.includes(num) || num.includes(bLower)))
        );
      });
      if (matchedBld) {
        resolvedBuildingId = matchedBld.id;
        setBuildingId(matchedBld.id);
        if (matchedBld.clusterId) setClusterId(matchedBld.clusterId);
      } else {
        const newBld = {
          id: `bld_paste_${Date.now()}`,
          clusterId: clusterId || clusters[0]?.id || '',
          name: parsedBuilding,
          buildingNumber: parsedBuilding,
        };
        const updatedBlds = [...buildings, newBld];
        setBuildings(updatedBlds);
        saveBuildingsToStorage(updatedBlds);
        resolvedBuildingId = newBld.id;
        setBuildingId(newBld.id);
      }
    }

    const parsedFlat =
      getField(/(?:\d+\.?\s*)?(?:flat|unit|apt|apartment|suite)\s*(?:no|number|#)?\s*[:\-]\s*([^\n\r]+)/i) ||
      getNumberedLine('Flat\\s*#?');
    if (parsedFlat) {
      if (/common\s*area/i.test(parsedFlat)) {
        setLocationType('Common Area');
        if (!commonAreas.some((ca) => ca.toLowerCase() === parsedFlat.toLowerCase())) {
          const updatedAreas = [...commonAreas, parsedFlat];
          setCommonAreas(updatedAreas);
          saveCommonAreasToStorage(updatedAreas);
        }
        setCommonAreaSection(parsedFlat);
      } else {
        setLocationType('Flat');
        const existsUnit = units.some(
          (u) =>
            (u.unitNumber || u.flatNumber || '').toLowerCase() === parsedFlat.toLowerCase() &&
            (!resolvedBuildingId || u.buildingId === resolvedBuildingId)
        );
        if (!existsUnit) {
          const updatedUnits = [
            ...units,
            {
              id: `unit_paste_${Date.now()}`,
              buildingId: resolvedBuildingId || '',
              unitNumber: parsedFlat,
              flatNumber: parsedFlat,
            },
          ];
          setUnits(updatedUnits);
          saveUnitsToStorage(updatedUnits);
        }
      }
      setFlatNumber(parsedFlat);
    }

    const priorityLine = getNumberedLine('Priority') || raw;
    if (/emergency/i.test(priorityLine)) setPriority('Emergency');
    else if (/critical/i.test(priorityLine)) setPriority('Critical');
    else if (/urgent/i.test(priorityLine)) setPriority('Urgent');
    else if (/normal/i.test(priorityLine)) setPriority('Normal');

    const compTypeLine = getNumberedLine('Complaint\\s*Type') || raw;
    if (/amc/i.test(compTypeLine)) setContractType('AMC');
    else if (/contractual/i.test(compTypeLine)) setContractType('Contractual');
    else if (/work\s*order/i.test(compTypeLine)) setContractType('Work Order');

    const compSourceLine = getNumberedLine('Complaint\\s*Source') || raw;
    if (/call\s*(?:portal|center)/i.test(compSourceLine)) setComplaintSource('Call Portal');
    else if (/security/i.test(compSourceLine)) setComplaintSource('Building Security');
    else if (/client\s*portal/i.test(compSourceLine)) setComplaintSource('Client Portal');

    const servicesLine = getNumberedLine('Services\\s*Detail');
    const contractorNotesLine = getNumberedLine('Contractor\\s*Notes');
    const detailNotesLine = getNumberedLine('Detail\\s*Notes');

    // Fast-path: structured NOTIFICATION texts already contain explicit fields,
    // so classify instantly (0ms) without waiting on a remote AI network round-trip.
    const isStructuredNotification = Boolean(
      dearLine || servicesLine || contractorNotesLine || parsedJobId || csrLine
    );
    let aiComplaint;
    if (isStructuredNotification) {
      const matched = detectCategoryRule(`${servicesLine} ${contractorNotesLine} ${detailNotesLine} ${raw}`);
      aiComplaint = {
        source: 'instant-local',
        categoryName: matched.category,
        problemName: servicesLine || matched.equipment,
      };
    } else {
      aiComplaint = await parseWorkOrderNotificationWithAI(raw, categories);
    }

    const finalContractorNotes = contractorNotesLine || aiComplaint.contractorNotes || '';
    const finalDetailNotes = detailNotesLine || aiComplaint.detailNotes || '';
    if (finalContractorNotes) setContractorNotes(finalContractorNotes);
    if (finalDetailNotes) setSpecialInstructions(finalDetailNotes);

    const combinedDetail =
      servicesLine ||
      aiComplaint.servicesDetail ||
      getField(/(?:issue|problem|description|services?\s*detail|complaint|scope)\s*[:\-]\s*([^\n\r]+)/i) ||
      raw;
    setServicesDetail(
      [servicesLine || aiComplaint.servicesDetail, finalDetailNotes].filter(Boolean).join(' — ') || combinedDetail
    );

    if (aiComplaint.priority && !getNumberedLine('Priority')) {
      setPriority(aiComplaint.priority);
    }
    if (aiComplaint.complaintType && !getNumberedLine('Complaint\\s*Type')) {
      setContractType(aiComplaint.complaintType);
    }
    if (aiComplaint.complaintSource && !getNumberedLine('Complaint\\s*Source')) {
      setComplaintSource(aiComplaint.complaintSource);
    }

    // Match or add Complaint Category & Specific Problem so both dropdowns display cleanly
    const targetCatName = (aiComplaint.categoryName || '').trim();
    const targetProbName = (servicesLine || aiComplaint.problemName || '').trim();
    let targetCat = categories.find((c) => {
      const cn = (c.name || '').toLowerCase();
      return targetCatName && (cn === targetCatName.toLowerCase() || cn.includes(targetCatName.toLowerCase()) || targetCatName.toLowerCase().includes(cn));
    });

    if (!targetCat) {
      const catSearchText = `${servicesLine} ${contractorNotesLine} ${detailNotesLine} ${raw}`.toLowerCase();
      targetCat = categories.find((c) => {
        const cn = (c.name || '').toLowerCase();
        if (catSearchText.includes('fan') || catSearchText.includes('ac') || catSearchText.includes('hvac') || catSearchText.includes('chiller')) {
          return cn.includes('hvac') || cn.includes('cool');
        }
        if (catSearchText.includes('light') || catSearchText.includes('elect') || catSearchText.includes('switch')) {
          return cn.includes('elect');
        }
        if (catSearchText.includes('water') || catSearchText.includes('leak') || catSearchText.includes('plumb')) {
          return cn.includes('plumb');
        }
        return false;
      }) || categories[0];
    }

    if (targetCat) {
      setCategoryId(targetCat.id);
      if (targetProbName) {
        const existingProb = (targetCat.problems || []).find(
          (p) =>
            p.name.toLowerCase() === targetProbName.toLowerCase() ||
            p.name.toLowerCase().includes(targetProbName.toLowerCase())
        );
        if (existingProb) {
          setProblemId(existingProb.id);
        } else {
          setProblemId('other_custom');
          setCustomProblemName(targetProbName);
        }
      }
    }

    setIsParsingPaste(false);
    setShowPasteParser(false);
    onShowToast?.(
      dearLine
        ? `Notification parsed (${aiComplaint.source})! Assigned engineer: "${dearLine}". Please cross-check & save.`
        : 'Work order text parsed into form — please cross-check before saving',
      'info'
    );
  };

  const [scheduledVisitDate, setScheduledVisitDate] = useState(() => {
    if (initialJob?.scheduledVisitDate) return initialJob.scheduledVisitDate;
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [scheduledVisitTime, setScheduledVisitTime] = useState(() => initialJob?.scheduledVisitTime || '10:00 AM');
  const [specialInstructions, setSpecialInstructions] = useState(() => initialJob?.specialInstructions || '');

  // Available buildings for chosen cluster
  const availableBuildings = buildings.filter((b) => !clusterId || b.clusterId === clusterId);

  // When cluster changes, update building
  const handleClusterChange = (newClusterId) => {
    setClusterId(newClusterId);
    const blds = buildings.filter((b) => b.clusterId === newClusterId);
    if (blds.length > 0) {
      setBuildingId(blds[0].id);
      updateClientDefaults(blds[0].id);
      applyBuildingAssignedUser(blds[0]);
    }
  };

  const handleBuildingChange = (newBuildingId) => {
    setBuildingId(newBuildingId);
    updateClientDefaults(newBuildingId);
    const bld = buildings.find((b) => String(b.id) === String(newBuildingId));
    applyBuildingAssignedUser(bld);
  };

  const applyBuildingAssignedUser = (bld) => {
    if (!bld) return;
    if (bld.supervisorId) {
      const matched = engineerSupervisors.find((s) => String(s.id) === String(bld.supervisorId));
      if (matched) {
        setEngineerId(matched.id);
        return;
      }
    }
    if (bld.supervisorName && bld.supervisorName !== 'Not assigned') {
      const matchedByName = engineerSupervisors.find(
        (s) => (s.name || '').toLowerCase().trim() === bld.supervisorName.toLowerCase().trim()
      );
      if (matchedByName) {
        setEngineerId(matchedByName.id);
        return;
      }
    }
    if (bld.supervisorId) {
      setEngineerId(bld.supervisorId);
    }
  };

  useEffect(() => {
    if (isEditMode || engineerId || !buildingId) return;
    const bld = buildings.find((b) => String(b.id) === String(buildingId));
    if (bld) {
      applyBuildingAssignedUser(bld);
    }
  }, [buildingId, buildings, supervisors]);

  const updateClientDefaults = (bldId) => {
    const unit = units.find((u) => u.buildingId === bldId);
    if (unit) {
      setFlatNumber(unit.flatNumber || unit.unitNumber || 'P/528');
      setClientName(unit.clientName || 'Mr. Tariq Al-Mansoor');
      setClientPhone(unit.clientPhone || '+971 50 123 4567');
      setClientEmail(unit.clientEmail || 'tariq.mansoor@al-bazzam.ae');
      setContractType(unit.contractType || 'AMC');
    }
  };

  const currentCategory = categories.find((c) => c.id === categoryId);

  const toggleCoworker = (cwId) => {
    if (selectedCoworkerIds.includes(cwId)) {
      setSelectedCoworkerIds(selectedCoworkerIds.filter((id) => id !== cwId));
    } else {
      setSelectedCoworkerIds([...selectedCoworkerIds, cwId]);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isEditMode && (!categoryId || (!problemId && !customProblemName.trim()))) {
      onShowToast?.('Choose a complaint category and subcategory from the Supabase catalog, or add them first.', 'warning');
      return;
    }

    const selectedCluster = clusters.find((c) => c.id === clusterId);
    const selectedBuilding = buildings.find((b) => b.id === buildingId);
    const selectedCategory = categories.find((c) => c.id === categoryId);
    const selectedProblem = selectedCategory?.problems?.find((p) => p.id === problemId);
    const selectedEngineer = supervisors.find((s) => String(s.id) === String(engineerId));
    const assignedCoworkers = canAssignCoworkers
      ? coworkers.filter((cw) => selectedCoworkerIds.includes(cw.id))
      : (initialJob?.assignedCoworkers || []);

    const finalCategoryName =
      categoryId === 'other' && customCategoryName.trim()
        ? customCategoryName.trim()
        : selectedCategory?.name || 'General Maintenance';

    const finalProblemName =
      problemId === 'other_custom' && customProblemName.trim()
        ? customProblemName.trim()
        : selectedProblem?.name || 'General Issue';

    const priorityDaysMap = {
      Normal: 11,
      Critical: 3,
      Emergency: 3,
      Urgent: 3,
    };

    const finalFlatNumber = locationType === 'Flat' ? flatNumber : commonAreaSection;
    const finalServicesDetail =
      servicesDetail.trim() ||
      `${finalProblemName} reported at ${selectedBuilding?.name || 'Building'} (${finalFlatNumber}).`;

    // Determine flatId from existing registered units
    let finalFlatId = null;
    if (locationType === 'Flat') {
      const existingUnit = units.find(
        (u) =>
          (!buildingId || u.buildingId === buildingId) &&
          (u.flatNumber === finalFlatNumber || u.unitNumber === finalFlatNumber)
      );
      finalFlatId = existingUnit?.id || (finalFlatNumber ? `f_${buildingId || 'b'}_${finalFlatNumber.replace(/[^a-zA-Z0-9]/g, '_')}` : null);
    }

    const now = new Date().toISOString();

    if (isEditMode && initialJob) {
      // Edit existing job
      const updatedJob = {
        ...initialJob,
        priority,
        priorityDays: priorityDaysMap[priority] || (priority === 'Normal' ? 11 : 3),
        clusterId,
        clusterName: selectedCluster?.name || initialJob.clusterName || 'Cluster',
        buildingId,
        buildingNumber: selectedBuilding?.buildingNumber || initialJob.buildingNumber || '',
        building: selectedBuilding?.name || initialJob.building || 'Building',
        flatId: finalFlatId || initialJob.flatId || null,
        locationType,
        flatNumber: finalFlatNumber,
        floor: floorNumber.trim(),
        commonAreaSection: locationType === 'Common Area' ? commonAreaSection : undefined,
        complaintType: contractType,
        complaintSource,
        categoryId,
        categoryName: finalCategoryName,
        problemId,
        problemName: finalProblemName,
        servicesDetail: finalServicesDetail,
        contractorNotes: contractorNotes.trim(),
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        clientEmail: clientEmail.trim(),
        engineerId,
        engineerUserId: selectedEngineer?.userId || initialJob.engineerUserId || null,
        engineerUsername: selectedEngineer?.username || initialJob.engineerUsername || '',
        engineerName: selectedEngineer?.name || initialJob.engineerName,
        engineerPhone: selectedEngineer?.phone || initialJob.engineerPhone,
        assignedCoworkers,
        dear: assignedCoworkers.map((c) => c.name).join('  ') || selectedEngineer?.name || 'Unassigned',
        scheduledVisitDate,
        scheduledVisitTime,
        specialInstructions: specialInstructions.trim(),
        notes: [
          ...(initialJob.notes || []),
          `Updated via Operations Console by ${FACILITY_ROLES[activeRole]?.name || activeRole} on ${new Date().toLocaleDateString('en-GB')}`,
        ],
        updatedAt: now,
      };

      if (embeddedEmailMode && onEmailSubmit) {
        onEmailSubmit({ ...updatedJob, reviewAs: 'JOB_UPDATE', linkedJobId: initialJob.id }, { notifyViaTelegram });
        return;
      }
      if (onUpdateJob) {
        onUpdateJob(updatedJob, { notifyViaTelegram });
      }
      onClose();
    } else {
      // Create brand new job
      const nextNum = existingJobsCount + 1;
      const padded = String(nextNum).padStart(5, '0');
      const cleanedManualId = manualJobId.trim();
      const newJobNo = cleanedManualId || `ALB-JOB-2026-${padded}`;
      const newCsrNo = parsedCsrNo.trim() || `CSR-${98420 + nextNum}`;

      const newJob = {
        id: newJobNo,
        jobNo: newJobNo,
        csrComplaintNo: newCsrNo,
        dear:
          selectedEngineer?.name ||
          assignedCoworkers.map((c) => c.name).join('  ') ||
          parsedDear.trim() ||
          'Unassigned',
        loggedDate: parsedLoggedDate.trim() || new Date().toLocaleDateString('en-GB'),
        priority,
        priorityDays: parsedPriorityDays || priorityDaysMap[priority] || (priority === 'Normal' ? 11 : 3),
        clusterId: clusterId || null,
        clusterName: selectedCluster?.name || (clusterId ? 'Cluster' : ''),
        buildingId: buildingId || null,
        buildingNumber: selectedBuilding?.buildingNumber || parsedBuildingName.trim() || '',
        building:
          selectedBuilding?.name ||
          selectedBuilding?.buildingNumber ||
          parsedBuildingName.trim() ||
          (buildingId ? 'Building' : 'Main Property'),
        flatId: finalFlatId,
        locationType,
        flatNumber: finalFlatNumber || '101',
        floor: floorNumber.trim(),
        commonAreaSection: locationType === 'Common Area' ? commonAreaSection : undefined,
        complaintType: contractType,
        complaintSource,
        categoryId,
        categoryName: finalCategoryName,
        problemId,
        problemName: finalProblemName,
        servicesDetail: finalServicesDetail,
        contractorNotes: contractorNotes.trim(),
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        clientEmail: clientEmail.trim(),
        coordinatorId: currentUser?.id ? String(currentUser.id) : 'coord_1',
        coordinatorName:
          currentUser?.name ||
          currentUser?.fullName ||
          currentUser?.username ||
          currentUser?.email ||
          FACILITY_ROLES[activeRole]?.name ||
          'Operations Coordinator',
        createdBy: currentUser?.name || currentUser?.fullName || currentUser?.email || FACILITY_ROLES[activeRole]?.name || '',
        engineerId,
        engineerUserId: selectedEngineer?.userId || null,
        engineerUsername: selectedEngineer?.username || '',
        engineerName: selectedEngineer?.name,
        engineerPhone: selectedEngineer?.phone,
        assignedCoworkers,
        scheduledVisitDate,
        scheduledVisitTime,
        specialInstructions: specialInstructions.trim(),
        status: engineerId ? 'ASSIGNED_TO_ENGINEER' : 'NEW',
        beforePhotos: complaintPhotos.map((photo) => photo.dataUrl),
        afterPhotos: [],
        notes: [`Work order created via Operations Console by ${FACILITY_ROLES[activeRole]?.name || activeRole}`],
        materials: [],
        statusHistory: [
          {
            status: engineerId ? 'ASSIGNED_TO_ENGINEER' : 'NEW',
            userName: `${FACILITY_ROLES[activeRole]?.name || activeRole}`,
            timestamp: now,
            notes: engineerId
              ? `Work order created and assigned to site engineer ${selectedEngineer?.name || engineerId}`
              : 'Work order initialized in intake queue; awaiting site engineer assignment',
          },
        ],
        approvalHistory: [],
        createdAt: now,
        updatedAt: now,
      };

      if (embeddedEmailMode && onEmailSubmit) {
        onEmailSubmit({ ...newJob, reviewAs: 'NEW_REQUEST' }, { notifyViaTelegram });
        return;
      }
      onCreateJob(newJob, { notifyViaTelegram });
      onClose();
    }
  };

  // Filter coworkers for technician search
  const filteredCoworkers = coworkers.filter((cw) => {
    if (!technicianSearch) return true;
    const s = technicianSearch.toLowerCase();
    return (
      cw.name?.toLowerCase().includes(s) ||
      cw.trade?.toLowerCase().includes(s) ||
      cw.phone?.toLowerCase().includes(s)
    );
  });

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full shadow-sm flex flex-col overflow-hidden">
      {/* Page Header */}
      <div className="px-4 sm:px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          {!embeddedEmailMode && (
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          )}
          <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
            {isEditMode ? <Edit2 className="w-5 h-5" /> : <Wrench className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2">
              <span>{isEditMode ? `Edit Work Order ${initialJob.jobNo}` : 'Create New Work Order & Dispatch'}</span>
              {isEditMode && (
                <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300">
                  {initialJob.status}
                </span>
              )}
            </h2>
            <p className="text-xs text-neutral-500">
              {isEditMode
                ? 'Update location scope, complaint specifications, and technical team dispatch.'
                : 'Fast-track intake for Client Portal, 24/7 Call Center, or AMC scheduled visits.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!isEditMode && (
            <>
              <input
                ref={scanInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleOcrImage}
              />
              <button
                type="button"
                onClick={() => scanInputRef.current?.click()}
                disabled={isParsingOcr}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
              >
                {isParsingOcr ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                <span>{isParsingOcr ? 'Scanning…' : 'Scan / Upload'}</span>
              </button>
              <input
                ref={complaintPhotoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                className="hidden"
                onChange={handleComplaintPhotos}
              />
              <button
                type="button"
                onClick={() => complaintPhotoInputRef.current?.click()}
                disabled={isAnalyzingComplaintPhotos}
                className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
              >
                {isAnalyzingComplaintPhotos ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{isAnalyzingComplaintPhotos ? 'Analyzing…' : 'Complaint Photo AI'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPasteParser(!showPasteParser)}
                className="px-3 py-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{showPasteParser ? 'Hide Paste Parser' : 'One-Click Paste Parser'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Form Body */}
      <form ref={formRef} onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-6 flex-1 text-xs overflow-y-auto">
        {/* One-Click Paste Work-Order Parser */}
        {!isEditMode && showPasteParser && (
          <div className="p-4 rounded-xl border border-indigo-500/30 bg-indigo-500/5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider font-mono flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                <span>One-Click Paste Work-Order Parser</span>
              </h3>
              <span className="text-[10px] text-neutral-500 font-mono">
                Paste text from WhatsApp / Email / Call Portal & validate before saving
              </span>
            </div>
            <textarea
              rows={4}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'Example:\nBuilding: Tower Palm 5\nFlat: P/528\nClient: Mr. Tariq\nPhone: +971 50 123 4567\nPriority: Urgent\nIssue: AC not cooling in master bedroom'}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-indigo-300 dark:border-indigo-700 text-neutral-900 dark:text-white font-mono text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteParser(false)}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleParseWorkOrder}
                disabled={!pasteText.trim() || isParsingPaste}
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {isParsingPaste ? 'AI Parsing...' : 'Parse & Auto-Fill Form'}
              </button>
            </div>
          </div>
        )}
        {!isEditMode && ocrImage && (
          <div className="p-3 sm:p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <img
                src={ocrImage.previewUrl}
                alt="Selected work order scan"
                className="w-full sm:w-28 h-32 sm:h-20 rounded-lg object-cover border border-emerald-500/20 bg-white"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold">
                  {isParsingOcr ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <ScanLine className="w-4 h-4 shrink-0" />}
                  <span>{isParsingOcr ? 'Reading work order…' : 'Work order scan ready'}</span>
                </div>
                <p className="mt-1 text-neutral-600 dark:text-neutral-300 break-all">{ocrImage.name}</p>
                <p className="mt-1 text-neutral-500 dark:text-neutral-400">
                  Readable values are filled into the form below. Check every field and select the correct database options before saving.
                </p>
              </div>
              <button
                type="button"
                onClick={clearOcrImage}
                disabled={isParsingOcr}
                className="self-start sm:self-center px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 font-medium disabled:opacity-50"
              >
                Clear scan
              </button>
            </div>
            {ocrRecognizedText && (
              <details className="text-neutral-600 dark:text-neutral-300">
                <summary className="cursor-pointer font-semibold">Show recognized text</summary>
                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-white/80 dark:bg-neutral-950/70 p-3 text-[11px] font-mono">{ocrRecognizedText}</pre>
              </details>
            )}
          </div>
        )}
        {!isEditMode && complaintPhotos.length > 0 && (
          <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-3 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-violet-800 dark:text-violet-300">Complaint photos ({complaintPhotos.length})</h3>
                <p className="mt-1 text-[11px] text-neutral-600 dark:text-neutral-400">AI suggestions are filled into the form. Review the category, problem and description before saving.</p>
              </div>
              {isAnalyzingComplaintPhotos && <Loader2 className="h-4 w-4 animate-spin text-violet-600" />}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {complaintPhotos.map((photo, index) => (
                <div key={`${photo.name}-${index}`} className="relative overflow-hidden rounded-lg border border-violet-500/20 bg-white dark:bg-neutral-900">
                  <img src={photo.previewUrl} alt={photo.name} className="h-24 w-full object-cover" />
                  <div className="truncate p-1.5 text-[10px] text-neutral-600 dark:text-neutral-300" title={photo.name}>{photo.name}</div>
                  <button type="button" onClick={() => removeComplaintPhoto(index)} className="absolute right-1 top-1 rounded-full bg-neutral-950/75 p-1 text-white" aria-label={`Remove ${photo.name}`}>
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        {/* Section 1: Location & Property Scope */}
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-3">
          <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            1. Location & Property Scope
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Cluster Combobox */}
            <SearchableCombobox
              label="Cluster Zone:"
              value={clusterId}
              onChange={handleClusterChange}
              options={clusters.map((c) => ({
                value: c.id,
                label: `${c.name} (${c.code})`,
                sublabel: c.code,
              }))}
              placeholder="Select Cluster Zone..."
              searchPlaceholder="Search cluster..."
              allowCreate={false}
              required
            />

            {/* Building Combobox */}
            <SearchableCombobox
              label="Building:"
              value={buildingId}
              onChange={handleBuildingChange}
              options={availableBuildings.map((b) => ({
                value: b.id,
                label: `${b.name} (${b.buildingNumber || 'No ID'})`,
                sublabel: b.buildingNumber,
              }))}
              placeholder="Select Building..."
              searchPlaceholder="Search building..."
              allowCreate={false}
              required
            />

            {/* Location Type */}
            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">Location Type:</label>
              <input
                type="hidden"
                data-draft-include
                data-draft-field="location-type"
                name="locationType"
                value={locationType}
                onChange={(event) => setLocationType(event.currentTarget.value)}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setLocationType('Flat')}
                  className={`flex-1 py-2 rounded-lg font-bold border transition-colors ${locationType === 'Flat'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                    }`}
                >
                  Residential Flat
                </button>
                <button
                  type="button"
                  onClick={() => setLocationType('Common Area')}
                  className={`flex-1 py-2 rounded-lg font-bold border transition-colors ${locationType === 'Common Area'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                    }`}
                >
                  Common Area
                </button>
              </div>
            </div>
          </div>

          {/* Flat # or Common Area dropdown */}
          <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {locationType === 'Flat' ? (
              <div className="w-full sm:w-2/3">
                <SearchableCombobox
                  label="Unit / Flat Number:"
                  value={flatNumber}
                  onChange={(val) => {
                    setFlatNumber(val);
                    const unit = units.find(
                      (u) =>
                        (!buildingId || u.buildingId === buildingId) &&
                        (u.flatNumber === val || u.unitNumber === val)
                    );
                    if (unit) {
                      if (unit.clientName) setClientName(unit.clientName);
                      if (unit.clientPhone) setClientPhone(unit.clientPhone);
                      if (unit.clientEmail) setClientEmail(unit.clientEmail);
                      if (unit.contractType) setContractType(unit.contractType);
                    }
                  }}
                  options={units
                    .filter((u) => !buildingId || u.buildingId === buildingId)
                    .map((u) => ({
                      value: u.flatNumber || u.unitNumber,
                      label: `${u.flatNumber || u.unitNumber} - ${u.clientName || 'Tenant'}`,
                      sublabel: `${u.clientPhone || ''} • ${u.contractType || 'AMC'}`,
                    }))}
                  placeholder="Search Flat / Unit..."
                  searchPlaceholder="Search flat number..."
                  allowCreate={false}
                  required
                />
              </div>
            ) : (
              <div className="w-full sm:w-2/3">
                <SearchableCombobox
                  label="Common Area Section:"
                  value={commonAreaSection}
                  onChange={(val) => setCommonAreaSection(val)}
                  options={commonAreaSections.map((sec) => ({
                    value: sec,
                    label: sec,
                  }))}
                  placeholder="Search common area..."
                  searchPlaceholder="Search section..."
                  allowCreate={false}
                  required
                />
              </div>
            )}
            <div className="w-full sm:w-2/3">
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">Floor (optional):</label>
              <input
                type="text"
                data-draft-include
                data-draft-field="floor-number"
                name="floor"
                value={floorNumber}
                onChange={(e) => setFloorNumber(e.target.value)}
                placeholder="e.g. 01"
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Problem Category & Description */}
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono flex items-center gap-2">
              <Wrench className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              2. Complaint Category & Problem Specification
            </h3>
          </div>

          {/* Category Searchable Combobox */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SearchableCombobox
              label="Complaint Category (Searchable):"
              value={categoryId}
              onChange={(newId) => {
                setCategoryId(newId);
                const cat = categories.find((c) => c.id === newId);
                if (cat && cat.problems && cat.problems.length > 0) {
                  setProblemId(cat.problems[0].id);
                } else setProblemId('');
              }}
              options={categories.map((c) => ({
                value: c.id,
                label: c.name,
                sublabel: `${c.problems?.length || 0} standard issue subcategories`,
              }))}
              placeholder="Search complaint category..."
              searchPlaceholder="Filter categories..."
            />

            {/* Subcategory Combobox */}
            <SearchableCombobox
              label="Specific Problem / Subcategory (Searchable):"
              value={problemId}
              onChange={(newProbId) => setProblemId(newProbId)}
              options={(currentCategory?.problems || []).map((p) => ({
                value: p.id,
                label: p.name,
                sublabel: `Estimated ~AED ${p.estimatedCost || 200}`,
              }))}
              placeholder="Search problem specification..."
              searchPlaceholder="Filter problems..."
            />
          </div>

          {/* Custom Category Input if "other" is selected */}
          {categoryId === 'other' && (
            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-1">
              <label className="block text-amber-700 dark:text-amber-400 font-bold text-xs">
                Specify Custom Category Name:
              </label>
              <input
                type="text"
                value={customCategoryName}
                onChange={(e) => setCustomCategoryName(e.target.value)}
                placeholder="e.g. Swimming Pool Pump & Filtration, Smart Automation, Elevator Audio"
                className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-amber-400 dark:border-amber-600 text-neutral-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>
          )}

          {/* Custom Problem Input if "other_custom" is selected */}
          {problemId === 'other_custom' && (
            <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl space-y-1">
              <label className="block text-indigo-700 dark:text-indigo-400 font-bold text-xs">
                Specify Custom Problem / Subcategory:
              </label>
              <input
                type="text"
                value={customProblemName}
                onChange={(e) => setCustomProblemName(e.target.value)}
                placeholder="e.g. Unidentified hum behind master bath false ceiling"
                className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-indigo-400 dark:border-indigo-600 text-neutral-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          )}

          {/* Detailed Description */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono">
                Services Detail / Problem Description:
              </label>
              <button
                type="button"
                disabled={!servicesDetail.trim()}
                onClick={async () => {
                  const fixed = await fixGrammarWithAI(servicesDetail);
                  if (fixed) setServicesDetail(fixed);
                  onShowToast?.('Grammar & spelling corrected.', 'success');
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold hover:bg-indigo-100 disabled:opacity-40"
              >
                <Sparkles className="w-2.5 h-2.5" />
                <span>Fix Grammar</span>
              </button>
            </div>
            <textarea
              rows={2}
              spellCheck={true}
              value={servicesDetail}
              onChange={(e) => setServicesDetail(e.target.value)}
              placeholder="Describe specific symptoms, exact leak location, or tenant observations..."
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
            />
          </div>

          {/* SLA Priority, Contract, Intake Source & Optional Manual Job ID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">Priority / SLA:</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-bold"
              >
                <option value="Normal">Normal (11 Days SLA)</option>
                <option value="Critical">Critical (3 Days SLA)</option>
                <option value="Emergency">Emergency (3 Days SLA)</option>
                <option value="Urgent">Urgent (3 Days SLA)</option>
              </select>
            </div>

            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">Contract Type:</label>
              <select
                value={contractType}
                onChange={(e) => setContractType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-medium"
              >
                <option value="AMC">Annual Maintenance Contract (AMC)</option>
                <option value="Work Order">On-Demand Work Order</option>
                <option value="Contractual">Contractual Guarantee</option>
              </select>
            </div>

            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">
                Intake Portal Source:
              </label>
              <select
                value={complaintSource}
                onChange={(e) => setComplaintSource(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-medium"
              >
                <option value="Client Portal">Resident / Client Portal</option>
                <option value="Call Portal">24/7 Operations Call Center</option>
                <option value="Building Security">Building Security Desk</option>
              </select>
            </div>

            {!isEditMode && (
              <div>
                <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">
                  Manual Job ID (Optional):
                </label>
                <input
                  type="text"
                  value={manualJobId}
                  onChange={(e) => setManualJobId(e.target.value)}
                  placeholder="Auto-generated if blank"
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono"
                />
              </div>
            )}
          </div>
        </div>

        {/* Section 3: Client / Resident Contact */}
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono flex items-center gap-2">
              <User className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              3. Client / Resident Information
            </h3>
            {propClients.length > 0 && (
              <div className="w-full sm:w-80 flex items-center gap-2">
                <div className="flex-1">
                  <SearchableCombobox
                    value={selectedClientId}
                    onChange={(clientId) => {
                      if (!clientId) {
                        setSelectedClientId('');
                        return;
                      }
                      const matched = propClients.find((c) => String(c.id) === String(clientId));
                      if (matched) {
                        setSelectedClientId(String(matched.id));
                        setClientName(matched.name || '');
                        setClientPhone(matched.phone || '');
                        setClientEmail(matched.email || '');
                        if (matched.contractType) setContractType(matched.contractType);
                        onShowToast?.(`Auto-filled client details for "${matched.name}"`, 'info');
                      }
                    }}
                    options={[
                      {
                        value: '',
                        label: '-- Enter Manually --',
                        sublabel: 'Type custom client details below',
                      },
                      ...propClients.map((c) => ({
                        value: String(c.id),
                        label: c.name,
                        sublabel: `${c.contractType || 'Client'}${c.phone ? ` • ${c.phone}` : ''}`,
                      })),
                    ]}
                    placeholder="Select Client or Enter Manually..."
                    searchPlaceholder="Search registered client..."
                    allowCreate={false}
                  />
                </div>
                {selectedClientId && (
                  <button
                    type="button"
                    onClick={() => setSelectedClientId('')}
                    className="px-2.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-[11px] font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 shrink-0"
                    title="Switch to manual entry"
                  >
                    Manual
                  </button>
                )}
              </div>
            )}
          </div>
          {selectedClientId && (
            <p className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">
              Client selected from directory — fields are locked. Switch to &quot;-- Enter Manually --&quot; to edit manually.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">Contact Name:</label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => {
                  if (!selectedClientId) setClientName(e.target.value);
                }}
                readOnly={Boolean(selectedClientId)}
                placeholder="Client / Resident Name"
                className={`w-full px-3 py-2 rounded-lg border font-medium ${
                  selectedClientId
                    ? 'bg-neutral-100 dark:bg-neutral-800/70 border-neutral-200 dark:border-neutral-700 text-neutral-500 dark:text-neutral-400 cursor-not-allowed'
                    : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white'
                }`}
              />
            </div>
            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">Phone Number:</label>
              <input
                type="text"
                value={clientPhone}
                onChange={(e) => {
                  if (!selectedClientId) setClientPhone(e.target.value);
                }}
                readOnly={Boolean(selectedClientId)}
                className={`w-full px-3 py-2 rounded-lg border font-medium ${
                  selectedClientId
                    ? 'bg-neutral-100 dark:bg-neutral-800/70 border-neutral-200 dark:border-neutral-700 text-neutral-500 dark:text-neutral-400 cursor-not-allowed'
                    : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white'
                }`}
              />
            </div>
            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">Email Address:</label>
              <input
                type="text"
                value={clientEmail}
                onChange={(e) => {
                  if (!selectedClientId) setClientEmail(e.target.value);
                }}
                readOnly={Boolean(selectedClientId)}
                className={`w-full px-3 py-2 rounded-lg border font-medium ${
                  selectedClientId
                    ? 'bg-neutral-100 dark:bg-neutral-800/70 border-neutral-200 dark:border-neutral-700 text-neutral-500 dark:text-neutral-400 cursor-not-allowed'
                    : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white'
                }`}
              />
            </div>
          </div>
        </div>

        {/* Section 4: Team Allocation & Scheduling */}
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-4">
          <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono flex items-center gap-2">
            <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            4. Dispatch Assignment & Site Scheduling
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Lead Engineer Combobox (from user_roles where role = ENGINEER / SUPERVISOR) */}
            <SearchableCombobox
              label="Assign Lead Site Engineer / Supervisor (optional):"
              value={engineerId}
              onChange={(val) => setEngineerId(val)}
              options={(() => {
                const baseOpts = engineerSupervisors.map((s) => ({
                  value: s.id,
                  label: s.name,
                  sublabel: `${s.role || 'ENGINEER'}${s.username ? ` • @${s.username}` : ''}${s.phone && !s.phone.startsWith('@') ? ` • ${s.phone}` : ''}`,
                }));
                const currentBld = buildings.find((b) => String(b.id) === String(buildingId));
                if (
                  currentBld?.supervisorId &&
                  !baseOpts.some((o) => String(o.value) === String(currentBld.supervisorId))
                ) {
                  baseOpts.unshift({
                    value: currentBld.supervisorId,
                    label: currentBld.supervisorName || 'Building Assigned Lead',
                    sublabel: 'Assigned on Building',
                  });
                }
                return baseOpts;
              })()}
              placeholder={
                engineerSupervisors.length === 0
                  ? 'No ENGINEER/SUPERVISOR users in user_roles...'
                  : 'Assign now or after creating the job...'
              }
              searchPlaceholder="Search engineer..."
              allowCreate={false}
            />

            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">Visit Date:</label>
              <input
                type="date"
                value={scheduledVisitDate}
                onChange={(e) => setScheduledVisitDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-medium"
              />
            </div>

            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">Visit Time:</label>
              <select
                value={scheduledVisitTime}
                onChange={(e) => setScheduledVisitTime(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-medium"
              >
                <option value="09:00 AM">09:00 AM</option>
                <option value="10:00 AM">10:00 AM</option>
                <option value="11:30 AM">11:30 AM</option>
                <option value="02:00 PM">02:00 PM</option>
                <option value="04:00 PM">04:00 PM</option>
              </select>
            </div>
          </div>

          {/* Technician assignment belongs to the assigned site engineer. */}
          {canAssignCoworkers && (
          <div className="space-y-2">
            <input
              type="hidden"
              data-draft-include
              data-draft-field="selected-technicians"
              name="selectedCoworkerIds"
              value={JSON.stringify(selectedCoworkerIds)}
              onChange={(event) => {
                try {
                  const ids = JSON.parse(event.currentTarget.value);
                  if (Array.isArray(ids)) setSelectedCoworkerIds(ids);
                } catch { /* Ignore a malformed saved selection. */ }
              }}
            />
            <div className="flex items-center justify-between">
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono">
                Assign Field Technicians (Coworkers):
              </label>
              <div className="relative w-48">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={technicianSearch}
                  onChange={(e) => setTechnicianSearch(e.target.value)}
                  placeholder="Search technician..."
                  className="w-full pl-7 pr-2 py-0.5 text-xs rounded-md bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white"
                />
              </div>
            </div>

            {coworkers.length === 0 ? (
              <p className="text-xs text-neutral-400 font-mono italic p-3 bg-neutral-50 dark:bg-neutral-900 rounded-lg">
                No technicians registered in database yet. Add technicians in the Team Roster tab.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {filteredCoworkers.map((cw) => {
                  const isSelected = selectedCoworkerIds.includes(cw.id);
                  return (
                    <button
                      type="button"
                      key={cw.id}
                      onClick={() => toggleCoworker(cw.id)}
                      className={`p-2.5 rounded-lg border text-left transition-all ${isSelected
                        ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold'
                        : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400'
                        }`}
                    >
                      <span className="block text-xs font-semibold truncate">{cw.name}</span>
                      <span className="block text-[10px] opacity-75 font-mono truncate">{cw.trade}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          )}

          <div>
            <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">
              Special Site Instructions / Gate Pass Notes:
            </label>
            <input
              type="text"
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              placeholder="e.g. Bring 1/2-inch braided flex hose, security requires Emirates ID at gate"
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
            />
          </div>

          {/* Telegram Direct Bot Notification Toggle */}
          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-blue-500/5 border border-blue-500/20 cursor-pointer hover:bg-blue-500/10 transition-colors">
            <input
              type="checkbox"
              checked={notifyViaTelegram}
              onChange={(e) => setNotifyViaTelegram(e.target.checked)}
              className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
            />
            <div>
              <span className="font-bold text-neutral-900 dark:text-white text-xs block">
                Auto-send Telegram Bot private notification to assigned Supervisor & Technicians
              </span>
              <span className="text-[11px] text-neutral-500 font-mono">
                Resolves Telegram ID from your user_roles table (username / user_id) automatically
              </span>
            </div>
          </label>
        </div>

        {/* Form Actions Footer */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-200 dark:border-neutral-800">
          {embeddedEmailMode ? (
            <>
              {onEmailDecline && (
                <button
                  type="button"
                  onClick={onEmailDecline}
                  disabled={emailSubmitting}
                  className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-medium disabled:opacity-50"
                >
                  Mark unrelated
                </button>
              )}
              <button
                type="submit"
                disabled={emailSubmitting}
                className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors shadow-sm flex items-center gap-2 disabled:opacity-50"
              >
                {emailSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>{emailReviewAs === 'JOB_UPDATE' ? 'Approve work-order update' : 'Approve & create work order'}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold transition-colors shadow-sm flex items-center gap-2"
              >
                {isEditMode ? <Edit2 className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                <span>{isEditMode ? 'Save Changes & Update Work Order' : 'Create & Dispatch Work Order'}</span>
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
