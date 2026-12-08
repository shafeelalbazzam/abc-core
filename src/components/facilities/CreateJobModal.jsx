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
} from 'lucide-react';
import {
  MOCK_CLUSTERS,
  MOCK_BUILDINGS,
  MOCK_UNITS,
  COMMON_AREA_SECTIONS,
  MOCK_COMPLAINT_CATEGORIES,
  MOCK_SUPERVISORS,
  MOCK_COWORKERS,
  FACILITY_ROLES,
  hasFacilityPermission,
  loadSavedComplaintCategories,
  saveComplaintCategoriesToStorage,
  saveClustersToStorage,
  saveBuildingsToStorage,
  saveUnitsToStorage,
  saveCommonAreasToStorage,
  saveSupervisorsToStorage,
} from '../../services/facilitiesService';
import {
  parseWorkOrderNotificationWithAI,
  detectCategoryRule,
} from '../../services/aiService';

/**
 * Reusable Searchable Combobox Select with inline Create Option
 */
function SearchableCombobox({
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

export default function CreateJobModal({
  activeRole,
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
}) {
  const isEditMode = Boolean(initialJob);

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

  const engineerSupervisors = supervisors.filter((s) =>
    (s.role || '').toUpperCase().includes('ENGINEER')
  );

  useEffect(() => {
    setSupervisors(propSupervisors);
    const propEngineers = propSupervisors.filter((s) =>
      (s.role || '').toUpperCase().includes('ENGINEER')
    );
    if (!engineerId && propEngineers.length > 0) {
      setEngineerId(propEngineers[0].id);
    }
  }, [propSupervisors]);

  useEffect(() => {
    setCoworkers(propCoworkers);
  }, [propCoworkers]);

  // Complaint Categories (persisted dynamically)
  const [categories, setCategories] = useState(() => loadSavedComplaintCategories());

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
  const [commonAreaSection, setCommonAreaSection] = useState(() => {
    if (initialJob?.commonAreaSection) return initialJob.commonAreaSection;
    if (initialJob?.locationType === 'Common Area') return initialJob.flatNumber;
    return propCommonAreas[0] || 'Main Entrance & Lobby';
  });

  const [categoryId, setCategoryId] = useState(() => initialJob?.categoryId || 'plumbing');
  const [customCategoryName, setCustomCategoryName] = useState(() => {
    if (initialJob?.categoryId === 'other') return initialJob.categoryName || '';
    return '';
  });

  const [problemId, setProblemId] = useState(() => initialJob?.problemId || 'leakage');
  const [customProblemName, setCustomProblemName] = useState(() => {
    if (initialJob?.problemId === 'other_custom') return initialJob.problemName || '';
    return '';
  });

  const [servicesDetail, setServicesDetail] = useState(() => initialJob?.servicesDetail || '');
  const [contractorNotes, setContractorNotes] = useState(() => initialJob?.contractorNotes || '');

  const [priority, setPriority] = useState(() => initialJob?.priority || 'Normal');
  const [contractType, setContractType] = useState(() => initialJob?.complaintType || 'AMC');
  const [complaintSource, setComplaintSource] = useState(() => initialJob?.complaintSource || 'Client Portal');

  const [clientName, setClientName] = useState(() => initialJob?.clientName || propUnits[0]?.clientName || '');
  const [clientPhone, setClientPhone] = useState(() => initialJob?.clientPhone || propUnits[0]?.clientPhone || '');
  const [clientEmail, setClientEmail] = useState(() => initialJob?.clientEmail || propUnits[0]?.clientEmail || '');

  const [engineerId, setEngineerId] = useState(() => {
    if (initialJob?.engineerId) return initialJob.engineerId;
    const firstEng = propSupervisors.find((s) =>
      (s.role || '').toUpperCase().includes('ENGINEER')
    );
    return firstEng?.id || '';
  });

  const [selectedCoworkerIds, setSelectedCoworkerIds] = useState(() => {
    if (initialJob?.assignedCoworkers && Array.isArray(initialJob.assignedCoworkers)) {
      return initialJob.assignedCoworkers.map((c) => c.id || c);
    }
    return propCoworkers.slice(0, 2).map((c) => c.id);
  });

  const [technicianSearch, setTechnicianSearch] = useState('');
  const [notifyViaTelegram, setNotifyViaTelegram] = useState(true);
  const [manualJobId, setManualJobId] = useState('');
  const [parsedCsrNo, setParsedCsrNo] = useState('');
  const [parsedLoggedDate, setParsedLoggedDate] = useState('');
  const [parsedPriorityDays, setParsedPriorityDays] = useState(null);
  const [parsedDear, setParsedDear] = useState('');
  const [parsedBuildingName, setParsedBuildingName] = useState('');
  const [showPasteParser, setShowPasteParser] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [isParsingPaste, setIsParsingPaste] = useState(false);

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
          const newProb = {
            id: `prob_paste_${Date.now()}`,
            name: targetProbName,
            estimatedCost: 200,
          };
          const updatedCats = categories.map((c) =>
            c.id === targetCat.id
              ? { ...c, problems: [...(c.problems || []), newProb] }
              : c
          );
          setCategories(updatedCats);
          saveComplaintCategoriesToStorage(updatedCats);
          setProblemId(newProb.id);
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

  // Inline creation modals/prompts
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatProblemName, setNewCatProblemName] = useState('');

  const [showAddProblemModal, setShowAddProblemModal] = useState(false);
  const [newProblemName, setNewProblemName] = useState('');
  const [newProblemCost, setNewProblemCost] = useState('200');

  // Available buildings for chosen cluster
  const availableBuildings = buildings.filter((b) => !clusterId || b.clusterId === clusterId);

  // When cluster changes, update building
  const handleClusterChange = (newClusterId) => {
    setClusterId(newClusterId);
    const blds = buildings.filter((b) => b.clusterId === newClusterId);
    if (blds.length > 0) {
      setBuildingId(blds[0].id);
      updateClientDefaults(blds[0].id);
    }
  };

  const handleBuildingChange = (newBuildingId) => {
    setBuildingId(newBuildingId);
    updateClientDefaults(newBuildingId);
  };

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

  // Inline Category creation
  const handleSaveNewCategory = (e) => {
    e?.preventDefault();
    if (!newCatName.trim()) return;
    const catId = `cat_${Date.now()}`;
    const probId = `prob_${Date.now()}`;
    const newProbName = newCatProblemName.trim() || 'General Issue';
    const newCat = {
      id: catId,
      name: newCatName.trim(),
      icon: 'wrench',
      problems: [
        { id: probId, name: newProbName, estimatedCost: 200 },
        { id: `${catId}_other`, name: 'Other Custom Issue', estimatedCost: 150 },
      ],
    };
    const next = [...categories, newCat];
    setCategories(next);
    saveComplaintCategoriesToStorage(next);
    setCategoryId(catId);
    setProblemId(probId);
    setNewCatName('');
    setNewCatProblemName('');
    setShowAddCategoryModal(false);
  };

  // Inline Subcategory / Problem creation
  const handleSaveNewProblem = (e) => {
    e?.preventDefault();
    if (!newProblemName.trim() || !categoryId) return;
    const probId = `prob_${Date.now()}`;
    const newProb = {
      id: probId,
      name: newProblemName.trim(),
      estimatedCost: Number(newProblemCost) || 200,
    };
    const next = categories.map((c) => {
      if (c.id === categoryId) {
        return {
          ...c,
          problems: [...(c.problems || []), newProb],
        };
      }
      return c;
    });
    setCategories(next);
    saveComplaintCategoriesToStorage(next);
    setProblemId(probId);
    setNewProblemName('');
    setShowAddProblemModal(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const selectedCluster = clusters.find((c) => c.id === clusterId);
    const selectedBuilding = buildings.find((b) => b.id === buildingId);
    const selectedCategory = categories.find((c) => c.id === categoryId);
    const selectedProblem = selectedCategory?.problems?.find((p) => p.id === problemId);
    const selectedEngineer = supervisors.find((s) => s.id === engineerId);
    const assignedCoworkers = coworkers.filter((cw) => selectedCoworkerIds.includes(cw.id));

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
        coordinatorId: 'coord_1',
        coordinatorName: 'Fatima Al-Nuaimi (Coordinator)',
        engineerId,
        engineerUserId: selectedEngineer?.userId || null,
        engineerUsername: selectedEngineer?.username || '',
        engineerName: selectedEngineer?.name,
        engineerPhone: selectedEngineer?.phone,
        assignedCoworkers,
        scheduledVisitDate,
        scheduledVisitTime,
        specialInstructions: specialInstructions.trim(),
        status: 'NEW',
        beforePhotos: [],
        afterPhotos: [],
        notes: [`Work order created via Operations Console by ${FACILITY_ROLES[activeRole]?.name || activeRole}`],
        materials: [],
        statusHistory: [
          {
            status: 'NEW',
            userName: `${FACILITY_ROLES[activeRole]?.name || activeRole}`,
            timestamp: now,
            notes: 'Work order initialized in intake queue',
          },
        ],
        approvalHistory: [],
        createdAt: now,
        updatedAt: now,
      };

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
      <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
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
            <button
              type="button"
              onClick={() => setShowPasteParser(!showPasteParser)}
              className="px-3 py-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{showPasteParser ? 'Hide Paste Parser' : 'One-Click Paste Parser'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="p-6 space-y-6 flex-1 text-xs">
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
          <div className="pt-2">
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
          </div>
        </div>

        {/* Section 2: Problem Category & Description */}
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono flex items-center gap-2">
              <Wrench className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              2. Complaint Category & Problem Specification
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddCategoryModal(true)}
                className="px-2.5 py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-blue-600 dark:text-blue-400 font-bold text-[11px] flex items-center gap-1 hover:bg-neutral-50 dark:hover:bg-neutral-700 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add New Category</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddProblemModal(true)}
                className="px-2.5 py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-indigo-600 dark:text-indigo-400 font-bold text-[11px] flex items-center gap-1 hover:bg-neutral-50 dark:hover:bg-neutral-700 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Problem</span>
              </button>
            </div>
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
                }
              }}
              options={categories.map((c) => ({
                value: c.id,
                label: c.name,
                sublabel: `${c.problems?.length || 0} standard issue subcategories`,
              }))}
              placeholder="Search complaint category..."
              searchPlaceholder="Filter categories..."
              allowCreate={true}
              createPrompt="+ Add Custom Category"
              onCreate={(name) => {
                setNewCatName(name);
                setShowAddCategoryModal(true);
              }}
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
              allowCreate={true}
              createPrompt="+ Add Custom Problem"
              onCreate={(name) => {
                setNewProblemName(name);
                setShowAddProblemModal(true);
              }}
            />
          </div>

          {/* Quick Category Grid Selection */}
          <div>
            <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1.5">
              Quick Category Selector:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {categories.map((cat) => (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => {
                    setCategoryId(cat.id);
                    setProblemId(cat.problems?.[0]?.id || 'other_custom');
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all ${categoryId === cat.id
                    ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 shadow-sm font-bold'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:border-neutral-300'
                    }`}
                >
                  <span className="text-xs block truncate">{cat.name}</span>
                </button>
              ))}
            </div>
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

          {/* Specific Problem Chips */}
          <div>
            <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1.5">
              Quick Subcategory / Issue Chips:
            </label>
            <div className="flex flex-wrap gap-2">
              {currentCategory?.problems?.map((prob) => (
                <button
                  type="button"
                  key={prob.id}
                  onClick={() => setProblemId(prob.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${problemId === prob.id
                    ? 'border-blue-600 bg-blue-600 text-white font-bold'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                >
                  <span>{prob.name}</span>
                  {prob.estimatedCost && (
                    <span className="text-[10px] opacity-75 ml-1.5 font-mono">~AED {prob.estimatedCost}</span>
                  )}
                </button>
              ))}
            </div>
          </div>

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
            <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">
              Services Detail / Problem Description:
            </label>
            <textarea
              rows={2}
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
              <div className="w-full sm:w-72">
                <SearchableCombobox
                  value=""
                  onChange={(clientId) => {
                    const matched = propClients.find((c) => String(c.id) === String(clientId));
                    if (matched) {
                      setClientName(matched.name || '');
                      setClientPhone(matched.phone || '');
                      setClientEmail(matched.email || '');
                      if (matched.contractType) setContractType(matched.contractType);
                      onShowToast?.(`Auto-filled client details for "${matched.name}"`, 'info');
                    }
                  }}
                  options={propClients.map((c) => ({
                    value: c.id,
                    label: c.name,
                    sublabel: `${c.company || c.contractType || 'Client'}${c.phone ? ` • ${c.phone}` : ''}`,
                  }))}
                  placeholder="Quick Auto-Fill from Clients (e.g. Relaam)..."
                  searchPlaceholder="Search registered client..."
                  allowCreate={false}
                />
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">Contact Name:</label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-medium"
              />
            </div>
            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">Phone Number:</label>
              <input
                type="text"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-medium"
              />
            </div>
            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">Email Address:</label>
              <input
                type="email"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-medium"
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
            {/* Lead Engineer Combobox (from user_roles where role = ENGINEER) */}
            <SearchableCombobox
              label="Lead Site Engineer / Supervisor:"
              value={engineerId}
              onChange={(val) => setEngineerId(val)}
              options={engineerSupervisors.map((s) => ({
                value: s.id,
                label: s.name,
                sublabel: `${s.role || 'ENGINEER'}${s.username ? ` • @${s.username}` : ''}${s.phone && !s.phone.startsWith('@') ? ` • ${s.phone}` : ''}`,
              }))}
              placeholder={
                engineerSupervisors.length === 0
                  ? 'No ENGINEER users in user_roles...'
                  : 'Select Lead Engineer...'
              }
              searchPlaceholder="Search engineer..."
              allowCreate={false}
              required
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

          {/* Coworkers Search & Multiselect */}
          <div className="space-y-2">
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
        </div>
      </form>

      {/* Modal: Add New Category Inline */}
      {showAddCategoryModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 w-full max-w-md shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-100">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-neutral-900 dark:text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-600" />
                <span>Add New Complaint Category</span>
              </h4>
              <button
                onClick={() => setShowAddCategoryModal(false)}
                className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNewCategory} className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Category Name:</label>
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="e.g. Swimming Pool & Filtration, Security Systems"
                  required
                  autoFocus
                  className="w-full px-3 py-2 rounded-lg bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-neutral-500 font-mono mb-1">First Problem / Issue Subcategory:</label>
                <input
                  type="text"
                  value={newCatProblemName}
                  onChange={(e) => setNewCatProblemName(e.target.value)}
                  placeholder="e.g. Pump Cavitation & Pressure Drop"
                  className="w-full px-3 py-2 rounded-lg bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddCategoryModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold"
                >
                  Add Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add New Subcategory / Problem Inline */}
      {showAddProblemModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 w-full max-w-md shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-100">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-neutral-900 dark:text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-600" />
                <span>Add Subcategory to {currentCategory?.name || 'Category'}</span>
              </h4>
              <button
                onClick={() => setShowAddProblemModal(false)}
                className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNewProblem} className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Problem / Issue Subcategory Name:</label>
                <input
                  type="text"
                  value={newProblemName}
                  onChange={(e) => setNewProblemName(e.target.value)}
                  placeholder="e.g. Thermostat sensor replacement"
                  required
                  autoFocus
                  className="w-full px-3 py-2 rounded-lg bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-neutral-500 font-mono mb-1">Estimated Cost (AED):</label>
                <input
                  type="number"
                  value={newProblemCost}
                  onChange={(e) => setNewProblemCost(e.target.value)}
                  placeholder="e.g. 250"
                  className="w-full px-3 py-2 rounded-lg bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddProblemModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                >
                  Add Subcategory
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
