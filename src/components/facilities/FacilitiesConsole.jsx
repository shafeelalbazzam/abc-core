import React, { useState, useEffect, useMemo } from 'react';
import {
  Wrench,
  Building2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Search,
  Filter,
  FileText,
  Printer,
  ShieldCheck,
  ChevronRight,
  Calendar,
  Layers,
  MapPin,
  TrendingUp,
  Tag,
  Phone,
  ArrowUpRight,
  RefreshCw,
  Eye,
  Radio,
  Settings,
  Send,
  Edit2,
  Trash2,
  XCircle,
  FileSpreadsheet,
  ArrowLeft,
  Mail,
} from 'lucide-react';
import { exportSnagReportToExcel } from '../../utils/excelExport';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import {
  FACILITY_ROLES,
  facilityRoleForUser,
  isJobAssignedToUser,
  JOB_STATUSES,
  hasFacilityPermission,
  isTerminalJobStatus,
  loadSavedJobs,
  saveJobsToStorage,
  loadSavedClusters,
  saveClustersToStorage,
  loadSavedBuildings,
  saveBuildingsToStorage,
  loadSavedUnits,
  saveUnitsToStorage,
  loadSavedCommonAreas,
  saveCommonAreasToStorage,
  loadSavedSupervisors,
  saveSupervisorsToStorage,
  loadSavedCoworkers,
  saveCoworkersToStorage,
  loadSavedClients,
  saveClientsToStorage,
  fetchClientsFromSupabase,
  syncClientToSupabase,
  deleteClientFromSupabase,
  generateJobPrintHtml,
  fetchJobsFromSupabase,
  syncJobToSupabase,
  deleteJobFromSupabase,
  subscribeToMaintenanceJobsRealtime,
  fetchClustersFromSupabase,
  fetchBuildingsFromSupabase,
  fetchFlatsFromSupabase,
  fetchCommonAreasFromSupabase,
  fetchComplaintCatalogFromSupabase,
  loadSavedComplaintCategories,
  saveComplaintCategoriesToStorage,
  fetchUserRolesFromSupabase,
  subscribeToUserRolesRealtime,
  sendTelegramJobNotification,
  notifyAssignedStaffViaTelegram,
  getTelegramConfig,
} from '../../services/facilitiesService';
import JobDetailModal from './JobDetailModal';
import CreateJobModal from './CreateJobModal';
import QuotationModal from './QuotationModal';
import LocationsManager from './LocationsManager';
import ClientsManager from './ClientsManager';
import HandoverTakeoverManager from './HandoverTakeoverManager';
import ComplaintCatalogManager from './ComplaintCatalogManager';
import EmailIntakeManager from './EmailIntakeManager';
import { useConfirmDialog } from '../../utils/useConfirmDialog';
import { generateScopeWithAI } from '../../services/aiService';

const normalizeDirectoryLabel = (value) => String(value || '')
  .toLowerCase()
  .replace(/\b(cluster|zone|building|tower|block)\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const findDirectoryMatches = (items, query, getLabels) => {
  const queryLabel = normalizeDirectoryLabel(query);
  if (!queryLabel) return [];
  const queryTokens = queryLabel.split(/\s+/).filter(Boolean);
  return items.filter((item) => getLabels(item).some((label) => {
    const candidate = normalizeDirectoryLabel(label);
    if (!candidate) return false;
    if (candidate === queryLabel || candidate.includes(queryLabel) || queryLabel.includes(candidate)) return true;
    const candidateTokens = candidate.split(/\s+/);
    return queryTokens.length === 1 && candidateTokens.includes(queryTokens[0]);
  }));
};

export default function FacilitiesConsole({
  currentUser,
  isAdmin = false,
  onShowToast,
}) {
  const { confirm, dialog } = useConfirmDialog();
  const [jobs, setJobs] = useState(loadSavedJobs);
  const [clusters, setClusters] = useState(() => isSupabaseConfigured() ? [] : loadSavedClusters());
  const [buildings, setBuildings] = useState(() => isSupabaseConfigured() ? [] : loadSavedBuildings());
  const [units, setUnits] = useState(() => isSupabaseConfigured() ? [] : loadSavedUnits());
  const [commonAreas, setCommonAreas] = useState(loadSavedCommonAreas);
  const [supervisors, setSupervisors] = useState(() => isSupabaseConfigured() ? [] : loadSavedSupervisors());
  const [coworkers, setCoworkers] = useState(() => isSupabaseConfigured() ? [] : loadSavedCoworkers());
  const [clients, setClients] = useState(() => isSupabaseConfigured() ? [] : loadSavedClients());
  const [complaintCategories, setComplaintCategories] = useState([]);

  const activeRole = facilityRoleForUser(currentUser, isAdmin);
  const isTechnician = activeRole === 'COWORKER';
  const canReviewEmail = hasFacilityPermission(activeRole, 'REVIEW_EMAIL');
  const canViewAllJobs = hasFacilityPermission(activeRole, 'VIEW_ALL_JOBS');
  const visibleJobs = useMemo(() => (
    canViewAllJobs ? jobs : jobs.filter((job) => isJobAssignedToUser(job, currentUser))
  ), [jobs, canViewAllJobs, currentUser]);
  const [consoleTab, setConsoleTab] = useState('jobs'); // jobs, mail, approvals, quotations, locations, clients, categories, handover
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [clusterFilter, setClusterFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [clientFilter, setClientFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isJobFilterOpen, setIsJobFilterOpen] = useState(false);

  const activeJobFiltersCount = [
    statusFilter !== 'ALL',
    clusterFilter !== 'ALL',
    priorityFilter !== 'ALL',
    clientFilter !== 'ALL',
  ].filter(Boolean).length;

  const [selectedJob, setSelectedJob] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [quotationJob, setQuotationJob] = useState(null);
  const [quotationDraft, setQuotationDraft] = useState(null);
  const [isSyncing, setIsSyncing] = useState(() => isSupabaseConfigured());
  const [pendingVoiceWorkOrder, setPendingVoiceWorkOrder] = useState(null);
  const [mobileSectionOpen, setMobileSectionOpen] = useState(false);

  useEffect(() => {
    if (isTechnician && ['handover', 'approvals'].includes(consoleTab)) {
      setConsoleTab('jobs');
    }
    if (!canReviewEmail && consoleTab === 'mail') setConsoleTab('jobs');
  }, [isTechnician, canReviewEmail, consoleTab]);

  useEffect(() => {
    const onMobileBack = (e) => {
      if (selectedJob) {
        e.preventDefault();
        setSelectedJob(null);
      } else if (showCreateModal) {
        e.preventDefault();
        setShowCreateModal(false);
      } else if (mobileSectionOpen) {
        e.preventDefault();
        setMobileSectionOpen(false);
      }
    };
    window.addEventListener('abc_mobile_back', onMobileBack);
    return () => window.removeEventListener('abc_mobile_back', onMobileBack);
  }, [selectedJob, showCreateModal, mobileSectionOpen]);

  useEffect(() => {
    const onVoiceCommand = async (e) => {
      const intent = e?.detail;
      if (!intent) return;
      if (intent.action === 'navigate' && intent.tab === 'facilities' && intent.subTab) {
        const restrictedTab = (isTechnician && ['handover', 'approvals'].includes(intent.subTab))
          || (!canReviewEmail && intent.subTab === 'mail');
        setConsoleTab(restrictedTab ? 'jobs' : intent.subTab);
        if (restrictedTab) {
          onShowToast?.('That Facilities section is not available for your role.', 'warning');
        }
        setSelectedJob(null);
        setShowCreateModal(false);
        setEditingJob(null);
        setMobileSectionOpen(true);
      } else if (['open_create_client', 'open_create_cluster', 'open_create_building', 'open_create_unit', 'open_create_category'].includes(intent.action)) {
        const targetTab = intent.subTab || (intent.action === 'open_create_client' ? 'clients' : intent.action === 'open_create_category' ? 'categories' : 'locations');
        setConsoleTab(targetTab);
        setSelectedJob(null);
        setShowCreateModal(false);
        setEditingJob(null);
        setMobileSectionOpen(true);
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('abc_voice_command', { detail: { ...intent, _routed: true } }));
        }, 60);
      } else if (intent.action === 'open_create_job') {
        if (hasFacilityPermission(activeRole, 'CREATE_JOB')) {
          setEditingJob(null);
          setSelectedJob(null);
          setShowCreateModal(true);
        } else {
          onShowToast?.('Only Admin, Facilities Manager, or Coordinator can create a new work order.', 'warning');
        }
      } else if (intent.action === 'create_work_order') {
        if (!hasFacilityPermission(activeRole, 'CREATE_JOB')) {
          onShowToast?.('Only Admin, Facilities Manager, or Coordinator can create a new work order.', 'error');
          return;
        }
        if (isSyncing) {
          setPendingVoiceWorkOrder(intent);
          onShowToast?.('Loading the cluster and building directory before registering the voice work order…', 'info');
          return;
        }

        const fields = intent.fields || {};
        const clusterQuery = fields.clusterName || fields.cluster || '';
        const buildingQuery = fields.buildingName || fields.buildingNumber || fields.building || '';
        const flatNumber = String(fields.flatNumber || fields.unitNumber || fields.flat || '').trim();
        const servicesDetail = String(fields.servicesDetail || fields.issue || fields.description || fields.problemName || '').trim();
        if (!clusterQuery || !buildingQuery || !flatNumber || !servicesDetail) {
          onShowToast?.('Voice work order needs the issue, cluster, building, and flat number. Please say the missing detail and try again.', 'warning');
          return;
        }

        const matchedClusters = findDirectoryMatches(
          clusters,
          clusterQuery,
          (cluster) => [cluster.name, cluster.code]
        );
        if (matchedClusters.length !== 1) {
          onShowToast?.(
            matchedClusters.length === 0
              ? `Could not find cluster "${clusterQuery}" in the directory. Add it first, then try again.`
              : `More than one cluster matches "${clusterQuery}". Say the full cluster name or code.`,
            'warning'
          );
          return;
        }

        const selectedCluster = matchedClusters[0];
        const matchedBuildings = findDirectoryMatches(
          buildings.filter((building) => String(building.clusterId) === String(selectedCluster.id)),
          buildingQuery,
          (building) => [building.name, building.buildingNumber]
        );
        if (matchedBuildings.length !== 1) {
          onShowToast?.(
            matchedBuildings.length === 0
              ? `Could not find building "${buildingQuery}" in ${selectedCluster.name}. Add it to that cluster first, then try again.`
              : `More than one building in ${selectedCluster.name} matches "${buildingQuery}". Say the full building name or code.`,
            'warning'
          );
          return;
        }

        const selectedBuilding = matchedBuildings[0];
        const matchedUnit = units.find((unit) =>
          String(unit.buildingId) === String(selectedBuilding.id) &&
          normalizeDirectoryLabel(unit.unitNumber || unit.flatNumber) === normalizeDirectoryLabel(flatNumber)
        );
        const floor = String(fields.floor || fields.floorNumber || '').replace(/^(?:floor|level)\s*/i, '').trim();
        const validPriorities = ['Normal', 'Urgent', 'Critical', 'Emergency'];
        const spokenPriority = validPriorities.find((value) =>
          value.toLowerCase() === String(fields.priority || '').toLowerCase()
        );
        const dayWordValues = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
        const requestedDaysRaw = fields.resolutionDays || fields.priorityDays;
        const requestedDays = Number(requestedDaysRaw) || dayWordValues[String(requestedDaysRaw || '').toLowerCase()];
        const resolutionDays = Number.isInteger(requestedDays) && requestedDays > 0 && requestedDays <= 365
          ? requestedDays
          : ['Urgent', 'Critical', 'Emergency'].includes(spokenPriority) ? 3 : 11;
        const priority = spokenPriority && spokenPriority !== 'Normal'
          ? spokenPriority
          : resolutionDays <= 3 ? 'Urgent' : spokenPriority || 'Normal';

        const normalizeName = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        const inferredCategoryName = /\b(fan|air\s*condition|\bac\b|cooling|ventilat)/i.test(servicesDetail)
          ? 'HVAC & Cooling'
          : 'General Maintenance';
        const requestedCategory = normalizeName(fields.categoryName || inferredCategoryName);
        const selectedCategory = complaintCategories.find((category) => {
          const name = normalizeName(category.name);
          return requestedCategory && (name === requestedCategory || name.includes(requestedCategory) || requestedCategory.includes(name));
        }) || complaintCategories.find((category) => /general maintenance/i.test(category.name || ''));
        const requestedProblem = normalizeName(fields.problemName || servicesDetail);
        const selectedProblem = selectedCategory?.problems?.find((problem) => {
          const name = normalizeName(problem.name);
          return name === requestedProblem || name.includes(requestedProblem) || requestedProblem.includes(name);
        });
        const selectedClient = matchedUnit?.clientId
          ? clients.find((client) => String(client.id) === String(matchedUnit.clientId))
          : null;
        const sequence = jobs.reduce((max, job) => {
          const match = String(job.jobNo || '').match(/^ALB-JOB-\d{4}-(\d+)$/i);
          return match ? Math.max(max, Number(match[1]) || 0) : max;
        }, 0) + 1;
        const year = new Date().getFullYear();
        const jobNo = `ALB-JOB-${year}-${String(sequence).padStart(5, '0')}`;
        const now = new Date().toISOString();
        const coordinatorName = currentUser?.name || currentUser?.fullName || currentUser?.username || currentUser?.email || FACILITY_ROLES[activeRole]?.name || 'Operations Coordinator';
        const requestedResolution = fields.resolutionDays || fields.priorityDays
          ? `Resolve within ${resolutionDays} day${resolutionDays === 1 ? '' : 's'} as requested by voice.`
          : '';
        const voiceInstructions = [fields.specialInstructions, requestedResolution].filter(Boolean).join(' ');
        const voiceTranscript = String(intent.transcript || intent.rawTranscript || '').trim();
        const newJob = {
          id: jobNo,
          jobNo,
          csrComplaintNo: `CSR-${98420 + sequence}`,
          dear: 'Unassigned',
          loggedDate: new Date().toLocaleDateString('en-GB'),
          priority,
          priorityDays: resolutionDays,
          clusterId: selectedCluster.id,
          clusterName: selectedCluster.name,
          buildingId: selectedBuilding.id,
          buildingNumber: selectedBuilding.buildingNumber || selectedBuilding.name,
          building: selectedBuilding.name || selectedBuilding.buildingNumber,
          flatId: matchedUnit?.id || `f_${selectedBuilding.id}_${flatNumber.replace(/[^a-zA-Z0-9]/g, '_')}`,
          flatNumber,
          floor,
          locationType: 'Flat',
          complaintType: 'Work Order',
          complaintSource: 'Voice Assistant',
          categoryId: selectedCategory?.id || null,
          categoryName: selectedCategory?.name || fields.categoryName || 'General Maintenance',
          problemId: selectedProblem?.id || null,
          problemName: selectedProblem?.name || fields.problemName || servicesDetail,
          servicesDetail,
          contractorNotes: String(fields.contractorNotes || '').trim(),
          clientName: matchedUnit?.clientName || selectedClient?.name || '',
          clientPhone: matchedUnit?.clientPhone || selectedClient?.phone || '',
          clientEmail: matchedUnit?.clientEmail || selectedClient?.email || '',
          coordinatorId: currentUser?.id ? String(currentUser.id) : 'coord_1',
          coordinatorName,
          createdBy: coordinatorName,
          engineerId: '',
          engineerName: '',
          assignedCoworkers: [],
          scheduledVisitDate: '',
          scheduledVisitTime: '',
          specialInstructions: voiceInstructions,
          status: 'NEW',
          beforePhotos: [],
          afterPhotos: [],
          notes: [
            `Work order created by Voice Assistant for ${coordinatorName}`,
            ...(voiceTranscript ? [`Voice request: ${voiceTranscript}`] : []),
          ],
          materials: [],
          statusHistory: [{
            status: 'NEW',
            userName: coordinatorName,
            timestamp: now,
            notes: 'Work order registered from a voice report; awaiting site engineer or supervisor assignment.',
          }],
          approvalHistory: [],
          createdAt: now,
          updatedAt: now,
        };

        setConsoleTab('jobs');
        setShowCreateModal(false);
        setEditingJob(null);
        setMobileSectionOpen(true);
        await handleCreateJob(newJob, { notifyViaTelegram: true });
      } else if (['query_work_order', 'prepare_quotation'].includes(intent.action)) {
        const query = String(intent.query || '').trim();
        const normalizedQuery = query.toLowerCase().replace(/[^a-z0-9]/g, '');
        const requestedNumber = /^\d+$/.test(query) ? Number(query) : null;
        const matched = visibleJobs.find((job) => {
          const ids = [job.jobNo, job.id, job.csrComplaintNo].map((value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
          if (ids.some((id) => id && (id === normalizedQuery || id.endsWith(normalizedQuery)))) return true;
          if (requestedNumber !== null) {
            return ids.some((id) => {
              const tail = id.match(/(\d+)$/)?.[1];
              return tail && Number(tail) === requestedNumber;
            });
          }
          return ids.some((id) => id && (id.includes(normalizedQuery) || normalizedQuery.includes(id)));
        });

        if (!matched) {
          window.dispatchEvent(new CustomEvent('abc_voice_assistant_reply', {
            detail: { action: 'NOT FOUND', message: `I couldn’t find a work order matching “${query}” in the records available to your role.` },
          }));
          return;
        }

        if (intent.action === 'query_work_order') {
          const status = JOB_STATUSES.find((item) => item.id === String(matched.status || '').toUpperCase())?.label
            || String(matched.status || 'Unknown').replace(/_/g, ' ');
          const location = [matched.clusterName, matched.building, matched.locationType === 'Flat' ? `Flat ${matched.flatNumber}` : matched.flatNumber]
            .filter(Boolean).join(', ');
          const technicians = (matched.assignedCoworkers || []).map((person) => person?.name || person).filter(Boolean).join(', ');
          const updated = matched.updatedAt ? new Date(matched.updatedAt).toLocaleString() : '';
          const summary = [
            `${matched.jobNo || matched.id} is ${status}.`,
            matched.problemName || matched.servicesDetail ? `Issue: ${matched.problemName || matched.servicesDetail}.` : '',
            location ? `Location: ${location}.` : '',
            matched.priority ? `Priority: ${matched.priority}.` : '',
            matched.engineerName ? `Site engineer: ${matched.engineerName}.` : '',
            technicians ? `Assigned technicians: ${technicians}.` : '',
            updated ? `Last updated ${updated}.` : '',
          ].filter(Boolean).join(' ');
          setConsoleTab('jobs');
          setShowCreateModal(false);
          setSelectedJob(matched);
          setMobileSectionOpen(true);
          window.dispatchEvent(new CustomEvent('abc_voice_assistant_reply', {
            detail: { action: 'WORK ORDER', message: summary },
          }));
        } else {
          if (!hasFacilityPermission(activeRole, 'MANAGE_QUOTATIONS')) {
            window.dispatchEvent(new CustomEvent('abc_voice_assistant_reply', {
              detail: { action: 'ACCESS', message: 'Your role can view this work order but cannot prepare quotations.' },
            }));
            return;
          }
          const scope = await generateScopeWithAI(
            matched.problemName || matched.servicesDetail || 'Facilities maintenance',
            matched.categoryName || 'General Maintenance',
            matched.problemName || 'Inspection and rectification',
            matched.building || matched.buildingNumber || 'Property',
            matched.flatNumber || matched.commonAreaSection || 'Common area',
          );
          const title = `${matched.problemName || matched.categoryName || 'Maintenance'} — ${matched.building || matched.buildingNumber || 'Property'}${matched.flatNumber ? `, Flat ${matched.flatNumber}` : ''}`;
          setSelectedJob(null);
          setShowCreateModal(false);
          setConsoleTab('quotations');
          setQuotationJob(matched);
          setQuotationDraft({
            description: `${title}\n\n${scope}`,
            items: [{
              description: matched.problemName || matched.servicesDetail || 'Inspection and rectification works',
              quantity: 1,
              unitPrice: 0,
              labourCharges: 0,
              vatRate: 0.05,
              total: 0,
            }],
            approvalRemarks: '',
          });
          setMobileSectionOpen(true);
          window.dispatchEvent(new CustomEvent('abc_voice_assistant_reply', {
            detail: { action: 'QUOTATION DRAFT', message: `The quotation draft for ${matched.jobNo || matched.id} is ready. The scope is suggested by AI, price fields are left at AED 0 for you to enter verified amounts, and nothing has been saved yet.` },
          }));
        }
      } else if (intent.action === 'query_work_orders') {
        const requestedStatus = String(intent.fields?.status || 'ALL').toUpperCase();
        const statusGroups = {
          OPEN: null,
          IN_PROGRESS: ['TRAVEL_STARTED', 'ARRIVED', 'WORK_IN_PROGRESS'],
          UNDER_REVIEW: ['UNDER_REVIEW', 'WORK_COMPLETED', 'VERIFIED', 'ENGINEER_VERIFICATION', 'COORDINATOR_REVIEW', 'MANAGER_APPROVAL', 'FINAL_CROSS_CHECK'],
          ON_HOLD: ['ON_HOLD', 'NEED_QUOTATION', 'NEED_MATERIALS'],
          CLOSED: ['CLOSED', 'COMPLETED', 'HANDOVER_COMPLETED'],
          CANCELLED: ['CANCELLED'],
        };
        const targetStatuses = statusGroups[requestedStatus];
        const now = new Date();
        const todaysJobs = visibleJobs.filter((job) => {
          const status = String(job.status || '').toUpperCase();
          const statusMatch = requestedStatus === 'ALL'
            ? true
            : requestedStatus === 'OPEN'
              ? !isTerminalJobStatus(status)
              : (targetStatuses || []).includes(status);
          if (!statusMatch) return false;
          if (!intent.fields?.today) return true;
          const dateValue = /CLOSED|COMPLETED/.test(status) ? job.updatedAt : job.createdAt;
          if (!dateValue) return false;
          const date = new Date(dateValue);
          return !Number.isNaN(date.getTime()) && date.getFullYear() === now.getFullYear()
            && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
        });
        const recent = todaysJobs.slice().sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)).slice(0, 5);
        const examples = recent.map((job) => {
          const statusLabel = JOB_STATUSES.find((item) => item.id === String(job.status || '').toUpperCase())?.label || String(job.status || '').replace(/_/g, ' ');
          const place = [job.building, job.flatNumber ? `Flat ${job.flatNumber}` : ''].filter(Boolean).join(', ');
          return `${job.jobNo || job.id}: ${statusLabel}${place ? ` at ${place}` : ''}`;
        });
        const scope = intent.fields?.today ? 'today' : 'matching';
        const filterText = requestedStatus === 'ALL' ? 'work orders' : `${requestedStatus.toLowerCase().replace(/_/g, ' ')} work orders`;
        const message = `${todaysJobs.length} ${filterText} ${scope} are visible to your role.${examples.length ? ` Recent: ${examples.join('; ')}.` : ''}`;
        setConsoleTab('jobs');
        setSelectedJob(null);
        setMobileSectionOpen(true);
        window.dispatchEvent(new CustomEvent('abc_voice_assistant_reply', {
          detail: { action: 'WORK ORDER REPORT', message },
        }));
      } else if (intent.action === 'open_job' || intent.action === 'edit_job' || intent.action === 'delete_job') {
        const q = String(intent.query || '').trim().toLowerCase();
        const num = Number(q.replace(/^#/, ''));
        const matched =
          (Number.isInteger(num) && num > 0 && num <= visibleJobs.length ? visibleJobs[num - 1] : null) ||
          visibleJobs.find((j) =>
            String(j.jobNo || '').toLowerCase().includes(q) ||
            String(j.id || '').toLowerCase().includes(q) ||
            String(j.problemName || '').toLowerCase().includes(q)
          );
        if (!matched) {
          onShowToast?.(`Work order "${intent.query}" not found.`, 'warning');
          return;
        }
        if (intent.action === 'open_job') {
          setSelectedJob(matched);
        } else if (intent.action === 'edit_job') {
          handleStartEdit(matched);
        } else if (intent.action === 'delete_job') {
          handleDeleteJob(matched);
        }
      } else if (intent.action === 'search') {
        setConsoleTab('jobs');
        setSearchQuery(intent.query || '');
        setMobileSectionOpen(true);
      } else if (intent.action === 'refresh') {
        loadDynamicData();
      } else if (intent.action === 'facilities_export_snag') {
        const res = await exportSnagReportToExcel(filteredJobs, { onlyCompleted: true });
        if (!res?.success) {
          onShowToast?.(res?.reason || 'No completed jobs to export', 'warning');
        } else {
          onShowToast?.(`Exported ${res.filename}`, 'success');
        }
      } else if (intent.action === 'close') {
        setSelectedJob(null);
        setShowCreateModal(false);
        setMobileSectionOpen(false);
      }
    };
    window.addEventListener('abc_voice_command', onVoiceCommand);
    return () => window.removeEventListener('abc_voice_command', onVoiceCommand);
  }, [activeRole, visibleJobs, clusters, buildings, units, complaintCategories, clients, currentUser, isSyncing, canReviewEmail]);

  useEffect(() => {
    if (!pendingVoiceWorkOrder || isSyncing) return undefined;
    const timer = window.setTimeout(() => {
      const intent = pendingVoiceWorkOrder;
      setPendingVoiceWorkOrder(null);
      window.dispatchEvent(new CustomEvent('abc_voice_command', { detail: intent }));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [pendingVoiceWorkOrder, isSyncing]);

  // Dynamic Initial Load & Realtime Sync with Supabase (Bridging Telegram Bot)
  const loadDynamicData = async () => {
    setIsSyncing(true);
    try {
      const [supaJobs, supaClusters, supaBuildings, supaFlats, supaUserRoles, supaClients, supaComplaintCatalog, supaCommonAreas] =
        await Promise.allSettled([
          fetchJobsFromSupabase(),
          fetchClustersFromSupabase(),
          fetchBuildingsFromSupabase(),
          fetchFlatsFromSupabase(),
          fetchUserRolesFromSupabase(),
          fetchClientsFromSupabase(),
          fetchComplaintCatalogFromSupabase(),
          fetchCommonAreasFromSupabase(),
        ]);

      if (supaCommonAreas.status === 'fulfilled' && Array.isArray(supaCommonAreas.value)) {
        setCommonAreas(supaCommonAreas.value);
        saveCommonAreasToStorage(supaCommonAreas.value);
      } else if (isSupabaseConfigured()) {
        setCommonAreas([]);
        saveCommonAreasToStorage([]);
      }

      if (supaComplaintCatalog.status === 'fulfilled' && Array.isArray(supaComplaintCatalog.value)) {
        setComplaintCategories(supaComplaintCatalog.value);
        saveComplaintCategoriesToStorage(supaComplaintCatalog.value);
      } else {
        const fallbackCatalog = isSupabaseConfigured() ? [] : loadSavedComplaintCategories();
        setComplaintCategories(fallbackCatalog);
        saveComplaintCategoriesToStorage(fallbackCatalog);
      }

      if (
        supaClients.status === 'fulfilled' &&
        Array.isArray(supaClients.value)
      ) {
        setClients(supaClients.value);
        saveClientsToStorage(supaClients.value);
      } else if (isSupabaseConfigured()) {
        setClients([]);
        saveClientsToStorage([]);
      }

      if (
        supaJobs.status === 'fulfilled' &&
        Array.isArray(supaJobs.value)
      ) {
        setJobs(supaJobs.value);
        saveJobsToStorage(supaJobs.value);
      }
      if (
        supaClusters.status === 'fulfilled' &&
        Array.isArray(supaClusters.value)
      ) {
        setClusters(supaClusters.value);
        saveClustersToStorage(supaClusters.value);
      } else if (isSupabaseConfigured()) {
        const cachedClusters = loadSavedClusters();
        setClusters(cachedClusters);
      }
      if (
        supaBuildings.status === 'fulfilled' &&
        Array.isArray(supaBuildings.value)
      ) {
        setBuildings(supaBuildings.value);
        saveBuildingsToStorage(supaBuildings.value);
      } else if (isSupabaseConfigured()) {
        const cachedBuildings = loadSavedBuildings();
        setBuildings(cachedBuildings);
      }
      if (
        supaFlats.status === 'fulfilled' &&
        Array.isArray(supaFlats.value)
      ) {
        setUnits(supaFlats.value);
        saveUnitsToStorage(supaFlats.value);
      } else if (isSupabaseConfigured()) {
        setUnits([]);
        saveUnitsToStorage([]);
      }
      // Hydrate Supervisors & Coworkers directly from user_roles
      if (
        supaUserRoles.status === 'fulfilled' &&
        supaUserRoles.value
      ) {
        const { supervisors: supaSups, coworkers: supaCws } = supaUserRoles.value;
        setSupervisors(supaSups || []);
        saveSupervisorsToStorage(supaSups || []);
        setCoworkers(supaCws || []);
        saveCoworkersToStorage(supaCws || []);
      } else if (isSupabaseConfigured()) {
        setSupervisors([]);
        saveSupervisorsToStorage([]);
        setCoworkers([]);
        saveCoworkersToStorage([]);
      }
    } catch (err) {
      console.warn('Initial Supabase fetch error:', err);
    }
    setIsSyncing(false);
  };

  useEffect(() => {
    loadDynamicData();

    // Subscribe to Realtime Supabase changes for jobs
    const unsubscribeJobs = subscribeToMaintenanceJobsRealtime({
      onInsert: (newJob) => {
        setJobs((prev) => {
          if (prev.some((x) => x.id === newJob.id)) return prev;
          const updated = [newJob, ...prev];
          saveJobsToStorage(updated);
          return updated;
        });
        onShowToast?.(`Telegram: New work order ${newJob.jobNo} received!`, 'info');
      },
      onUpdate: (updatedJob) => {
        setJobs((prev) => {
          const updated = prev.map((x) => (x.id === updatedJob.id ? updatedJob : x));
          saveJobsToStorage(updated);
          return updated;
        });
        setSelectedJob((curr) => (curr?.id === updatedJob.id ? updatedJob : curr));
        onShowToast?.(`Telegram: Work order ${updatedJob.jobNo} updated!`, 'info');
      },
      onDelete: (deletedId) => {
        setJobs((prev) => {
          const updated = prev.filter((x) => x.id !== deletedId);
          saveJobsToStorage(updated);
          return updated;
        });
      },
    });

    // Subscribe to Realtime Supabase changes for user_roles (Telegram Bot personnel changes)
    const unsubscribeUserRoles = subscribeToUserRolesRealtime({
      onInsert: (parsedRole) => {
        if (!parsedRole) return;
        if (parsedRole.type === 'supervisor') {
          setSupervisors((prev) => {
            if (
              prev.some(
                (s) =>
                  s.id === parsedRole.data.id ||
                  (parsedRole.data.userId && s.userId === parsedRole.data.userId)
              )
            )
              return prev;
            const next = [parsedRole.data, ...prev];
            saveSupervisorsToStorage(next);
            return next;
          });
          onShowToast?.(
            `Telegram: New Engineer / Supervisor "${parsedRole.data.name}" joined roster`,
            'info'
          );
        } else if (parsedRole.type === 'coworker') {
          setCoworkers((prev) => {
            if (
              prev.some(
                (c) =>
                  c.id === parsedRole.data.id ||
                  (parsedRole.data.userId && c.userId === parsedRole.data.userId)
              )
            )
              return prev;
            const next = [parsedRole.data, ...prev];
            saveCoworkersToStorage(next);
            return next;
          });
          onShowToast?.(
            `Telegram: New Field Tech "${parsedRole.data.name}" joined roster`,
            'info'
          );
        }
      },
      onUpdate: (parsedRole) => {
        if (!parsedRole) return;
        if (parsedRole.type === 'supervisor') {
          setSupervisors((prev) => {
            const next = prev.map((s) =>
              s.id === parsedRole.data.id ||
                (parsedRole.data.userId && s.userId === parsedRole.data.userId)
                ? parsedRole.data
                : s
            );
            saveSupervisorsToStorage(next);
            return next;
          });
        } else if (parsedRole.type === 'coworker') {
          setCoworkers((prev) => {
            const next = prev.map((c) =>
              c.id === parsedRole.data.id ||
                (parsedRole.data.userId && c.userId === parsedRole.data.userId)
                ? parsedRole.data
                : c
            );
            saveCoworkersToStorage(next);
            return next;
          });
        }
      },
      onDelete: (deletedUserId) => {
        setSupervisors((prev) => {
          const next = prev.filter(
            (s) =>
              s.id !== String(deletedUserId) && s.userId !== Number(deletedUserId)
          );
          saveSupervisorsToStorage(next);
          return next;
        });
        setCoworkers((prev) => {
          const next = prev.filter(
            (c) =>
              c.id !== String(deletedUserId) && c.userId !== Number(deletedUserId)
          );
          saveCoworkersToStorage(next);
          return next;
        });
      },
    });

    return () => {
      if (unsubscribeJobs) unsubscribeJobs();
      if (unsubscribeUserRoles) unsubscribeUserRoles();
    };
  }, []);

  useEffect(() => {
    if (!showCreateModal) return undefined;
    let active = true;
    Promise.allSettled([
      fetchComplaintCatalogFromSupabase(),
      fetchClustersFromSupabase(),
      fetchBuildingsFromSupabase(),
      fetchFlatsFromSupabase(),
    ]).then(([catalogResult, clusterResult, buildingResult, flatResult]) => {
      if (!active) return;
      const catalog = catalogResult.status === 'fulfilled' ? catalogResult.value : null;
      const freshCatalog = Array.isArray(catalog)
        ? catalog
        : isSupabaseConfigured() ? [] : loadSavedComplaintCategories();
      setComplaintCategories(freshCatalog);
      saveComplaintCategoriesToStorage(freshCatalog);

      const freshClusters = clusterResult.status === 'fulfilled' ? clusterResult.value : null;
      if (Array.isArray(freshClusters)) {
        setClusters(freshClusters);
        saveClustersToStorage(freshClusters);
      } else if (isSupabaseConfigured()) {
        setClusters(loadSavedClusters());
      }
      const freshBuildings = buildingResult.status === 'fulfilled' ? buildingResult.value : null;
      if (Array.isArray(freshBuildings)) {
        setBuildings(freshBuildings);
        saveBuildingsToStorage(freshBuildings);
      } else if (isSupabaseConfigured()) {
        setBuildings(loadSavedBuildings());
      }
      const freshUnits = flatResult.status === 'fulfilled' ? flatResult.value : null;
      if (Array.isArray(freshUnits)) {
        setUnits(freshUnits);
        saveUnitsToStorage(freshUnits);
      } else if (isSupabaseConfigured()) {
        setUnits([]);
        saveUnitsToStorage([]);
      }
    });
    return () => { active = false; };
  }, [showCreateModal]);

  // Sync jobs to localStorage & Supabase & Telegram
  const handleUpdateJob = async (updatedJob, options = {}) => {
    const previousJob = jobs.find((j) => j.id === updatedJob.id);

    // Terminal-State Protection: reject mutations on COMPLETED / CLOSED / CANCELLED jobs
    if (previousJob && isTerminalJobStatus(previousJob.status)) {
      onShowToast?.(
        `Work order ${previousJob.jobNo} is in terminal state (${previousJob.status}) and is read-only.`,
        'warning'
      );
      return;
    }

    setJobs((prev) => {
      const next = prev.map((j) => (j.id === updatedJob.id ? updatedJob : j));
      saveJobsToStorage(next);
      return next;
    });
    setSelectedJob(updatedJob);

    // 1. Persist to Supabase
    try {
      const res = await syncJobToSupabase(updatedJob);
      if (res?.success) {
        onShowToast?.(`Work order ${updatedJob.jobNo} updated in database`, 'success');
      } else {
        console.warn('Job DB update issue:', res?.error);
        onShowToast?.(`Updated locally. DB warning: ${res?.error || 'Sync issue'}`, 'warning');
      }
    } catch (err) {
      console.warn('Supabase update error:', err);
    }

    // 2. Dispatch status update to Telegram channel
    sendTelegramJobNotification(updatedJob, 'STATUS_UPDATE');

    // 3. Detect newly assigned Supervisor / Site Engineer or Technicians and send private Telegram messages
    if (options?.notifyViaTelegram !== false) {
      const prevSupId = String(previousJob?.engineerId || '');
      const nextSupId = String(updatedJob.engineerId || '');
      const supervisorChanged = Boolean(nextSupId && nextSupId !== prevSupId);

      const prevTechIds = new Set(
        (previousJob?.assignedCoworkers || []).map((c) => String(c.id || c))
      );
      const nextTechs = updatedJob.assignedCoworkers || [];
      const newlyAddedTechIds = nextTechs
        .map((c) => String(c.id || c))
        .filter((id) => !prevTechIds.has(id));

      const shouldNotifyAssignment =
        supervisorChanged || newlyAddedTechIds.length > 0 || Boolean(options?.forceNotifyAssignment);

      if (shouldNotifyAssignment) {
        notifyAssignedStaffViaTelegram(updatedJob, {
          notifySupervisor: supervisorChanged || Boolean(options?.forceNotifyAssignment),
          notifyTechnicians:
            newlyAddedTechIds.length > 0 || Boolean(options?.forceNotifyAssignment),
          onlyTechniciansIds: options?.forceNotifyAssignment ? null : newlyAddedTechIds,
          eventType: supervisorChanged ? 'SUPERVISOR_ASSIGNED' : 'TECHNICIAN_ASSIGNED',
          assignedByName: FACILITY_ROLES[activeRole]?.name || activeRole,
        }).then((dmRes) => {
          if (dmRes?.deliveredTo?.length > 0) {
            onShowToast?.(
              `Telegram DM sent to: ${dmRes.deliveredTo.join(', ')}`,
              'success'
            );
          } else if (dmRes?.failedTo?.length > 0) {
            onShowToast?.(
              `Telegram DM skipped for ${dmRes.failedTo.map((f) => f.name).join(', ')} (${dmRes.failedTo[0]?.error || 'No Telegram ID'})`,
              'warning'
            );
          }
        });
      }
    }
  };

  const handleCreateJob = async (newJob, options = { notifyViaTelegram: true }) => {
    if (!hasFacilityPermission(activeRole, 'CREATE_JOB')) {
      onShowToast?.('Only Admin, Facilities Manager, or Coordinator can create a new work order.', 'error');
      return;
    }
    // 1. Optimistic local update
    setJobs((prev) => {
      const next = [newJob, ...prev];
      saveJobsToStorage(next);
      return next;
    });
    setSelectedJob(newJob);

    // 2. Persist to Supabase
    try {
      const res = await syncJobToSupabase(newJob);
      if (res?.success) {
        onShowToast?.(`Work order ${newJob.jobNo} saved to database & dispatched`, 'success');
      } else {
        console.error('Supabase job insert failed:', res?.error);
        onShowToast?.(`DB Sync failed: ${res?.error || 'Check Supabase jobs table / RLS'}`, 'error');
      }
    } catch (err) {
      console.error('Job sync error:', err);
      onShowToast?.(`DB sync error: ${err.message}`, 'error');
    }

    // 3. Dispatch to Telegram channel directly
    sendTelegramJobNotification(newJob, 'CREATED').then((res) => {
      if (res?.success) {
        onShowToast?.(`Dispatched alert to Telegram channel!`, 'success');
      }
    });

    // 4. Automatically send Telegram Bot private notifications to assigned Supervisor/Engineer & Technicians
    if (options?.notifyViaTelegram !== false && (newJob.engineerId || newJob.engineerName || newJob.assignedCoworkers?.length > 0)) {
      notifyAssignedStaffViaTelegram(newJob, {
        notifySupervisor: true,
        notifyTechnicians: true,
        eventType: 'NEW_JOB_ASSIGNED',
        assignedByName: FACILITY_ROLES[activeRole]?.name || activeRole,
      }).then((dmRes) => {
        if (dmRes?.deliveredTo?.length > 0) {
          onShowToast?.(
            `Telegram private notification sent to: ${dmRes.deliveredTo.join(', ')}`,
            'success'
          );
        } else if (dmRes?.failedTo?.length > 0) {
          onShowToast?.(
            `Telegram DM note: ${dmRes.failedTo.map((f) => `${f.name} (${f.error})`).join('; ')}`,
            'warning'
          );
        } else if (dmRes?.reason) {
          onShowToast?.(`Telegram notification skipped: ${dmRes.reason}`, 'warning');
        }
      });
    }
  };

  const handleDeleteJob = async (job) => {
    if (!job) return;
    if (!hasFacilityPermission(activeRole, 'CREATE_JOB')) {
      onShowToast?.('Only Facilities Managers or Coordinators can delete work orders.', 'warning');
      return;
    }
    const confirmDelete = await confirm({
      title: 'Delete work order?',
      message: `Delete Work Order ${job.jobNo} (${job.problemName || job.servicesDetail})? This permanently removes it from the console and Supabase database.`,
      confirmText: 'Delete work order',
      variant: 'danger',
      icon: 'trash',
    });
    if (!confirmDelete) return;

    // 1. Optimistic removal
    setJobs((prev) => {
      const next = prev.filter((j) => j.id !== job.id);
      saveJobsToStorage(next);
      return next;
    });

    if (selectedJob?.id === job.id) {
      setSelectedJob(null);
    }

    // 2. Delete from Supabase
    try {
      const res = await deleteJobFromSupabase(job.id);
      if (res?.success) {
        onShowToast?.(`Work order ${job.jobNo} deleted from database`, 'success');
      } else {
        onShowToast?.(`Deleted locally. DB warning: ${res?.error || 'Could not delete from DB'}`, 'warning');
      }
    } catch (err) {
      console.warn('Error deleting job from DB:', err);
      onShowToast?.(`DB delete error: ${err.message}`, 'error');
    }
  };

  const handleStartEdit = (job) => {
    if (!hasFacilityPermission(activeRole, 'CREATE_JOB')) {
      onShowToast?.('Your role can update assigned work progress, but cannot edit the work order details.', 'warning');
      return;
    }
    setEditingJob(job);
    setShowCreateModal(true);
  };

  const handleSaveQuotation = (jobId, quotation) => {
    setJobs((prev) => {
      const next = prev.map((j) => {
        if (j.id === jobId) {
          const updated = {
            ...j,
            quotation,
            notes: [...(j.notes || []), `Quotation ${quotation.id} (AED ${quotation.totalAmount}) saved.`],
            updatedAt: new Date().toISOString(),
          };
          syncJobToSupabase(updated).catch((err) => console.warn('Supabase sync error:', err));
          sendTelegramJobNotification(updated, 'QUOTATION');
          return updated;
        }
        return j;
      });
      saveJobsToStorage(next);
      return next;
    });
    onShowToast?.(`Quotation ${quotation.id} saved successfully`, 'success');
  };

  // Dynamic Location Handlers
  const handleUpdateClusters = (updated) => {
    setClusters(updated);
    saveClustersToStorage(updated);
  };

  const handleUpdateBuildings = (updated) => {
    setBuildings(updated);
    saveBuildingsToStorage(updated);
  };

  const handleUpdateUnits = (updated) => {
    setUnits(updated);
    saveUnitsToStorage(updated);
  };

  const handleUpdateCommonAreas = (updated) => {
    setCommonAreas(updated);
    saveCommonAreasToStorage(updated);
  };

  const handleUpdateClients = async (updated) => {
    const changedClients = updated.filter((item) => {
      const previous = clients.find((client) => String(client.id) === String(item.id));
      return !previous || JSON.stringify(previous) !== JSON.stringify(item);
    });
    const nextIds = new Set(updated.map((client) => String(client.id)));
    const removedClients = clients.filter((client) => !nextIds.has(String(client.id)));

    const results = await Promise.all([
      ...changedClients.map((client) => syncClientToSupabase(client)),
      ...removedClients.map((client) => deleteClientFromSupabase(client.id)),
    ]);
    const failure = results.find((result) => !result?.success && !result?.localOnly);
    if (failure) {
      return { success: false, error: failure.error || 'Supabase could not sync the client directory.' };
    }

    setClients(updated);
    saveClientsToStorage(updated);
    return {
      success: true,
      localOnly: results.some((result) => result?.localOnly),
    };
  };

  const handleUpdateComplaintCategories = (updated) => {
    setComplaintCategories(updated);
    saveComplaintCategoriesToStorage(updated);
  };

  const handleRefreshComplaintCatalog = async () => {
    setIsSyncing(true);
    try {
      const catalog = await fetchComplaintCatalogFromSupabase();
      if (Array.isArray(catalog)) {
        setComplaintCategories(catalog);
        saveComplaintCategoriesToStorage(catalog);
        onShowToast?.(`Loaded ${catalog.length} complaint categories from database`, 'success');
      } else {
        onShowToast?.('Could not fetch complaint categories from Supabase', 'error');
      }
    } catch (e) {
      onShowToast?.('Failed to fetch complaint categories', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    if (selectedJob && !canViewAllJobs && !isJobAssignedToUser(selectedJob, currentUser)) {
      setSelectedJob(null);
    }
  }, [selectedJob, canViewAllJobs, currentUser]);

  // KPI Calculations use the same role-filtered work orders as the job lists.
  const stats = useMemo(() => {
    const total = visibleJobs.length;
    const active = visibleJobs.filter((j) =>
      ['TRAVEL_STARTED', 'ARRIVED', 'WORK_IN_PROGRESS'].includes(j.status)
    ).length;
    const onHold = visibleJobs.filter((j) =>
      ['ON_HOLD', 'NEED_QUOTATION', 'NEED_MATERIALS'].includes(j.status)
    ).length;
    const underReview = visibleJobs.filter((j) => j.status === 'UNDER_REVIEW').length;
    const pendingApproval = visibleJobs.filter((j) =>
      ['UNDER_REVIEW', 'ENGINEER_VERIFICATION', 'COORDINATOR_REVIEW', 'MANAGER_APPROVAL', 'FINAL_CROSS_CHECK', 'CANCELLATION_INSPECTION', 'CANCELLATION_REVIEW'].includes(j.status)
    ).length;
    const closed = visibleJobs.filter((j) => ['CLOSED', 'COMPLETED', 'HANDOVER_COMPLETED'].includes(j.status)).length;
    const cancelled = visibleJobs.filter((j) => j.status === 'CANCELLED').length;
    const quotationsCount = visibleJobs.filter((j) => j.quotation).length;
    return { total, active, onHold, underReview, pendingApproval, closed, cancelled, quotationsCount };
  }, [visibleJobs]);

  // Filtered jobs
  const filteredJobs = useMemo(() => {
    return visibleJobs.filter((j) => {
      // Status filter
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'ACTIVE') {
          if (!['TRAVEL_STARTED', 'ARRIVED', 'WORK_IN_PROGRESS', 'SCHEDULED'].includes(j.status)) return false;
        } else if (statusFilter === 'ON_HOLD') {
          if (!['ON_HOLD', 'NEED_QUOTATION', 'NEED_MATERIALS'].includes(j.status)) return false;
        } else if (statusFilter === 'UNDER_REVIEW') {
          if (j.status !== 'UNDER_REVIEW') return false;
        } else if (statusFilter === 'APPROVALS') {
          if (!['UNDER_REVIEW', 'ENGINEER_VERIFICATION', 'COORDINATOR_REVIEW', 'MANAGER_APPROVAL', 'FINAL_CROSS_CHECK', 'CANCELLATION_INSPECTION', 'CANCELLATION_REVIEW'].includes(j.status)) return false;
        } else if (statusFilter === 'NEW') {
          if (j.status !== 'NEW') return false;
        } else if (statusFilter === 'CLOSED') {
          if (!['CLOSED', 'COMPLETED', 'HANDOVER_COMPLETED'].includes(j.status)) return false;
        } else if (statusFilter === 'CANCELLED') {
          if (j.status !== 'CANCELLED') return false;
        } else if (j.status !== statusFilter) {
          return false;
        }
      }

      // Cluster filter
      if (clusterFilter !== 'ALL' && j.clusterId !== clusterFilter) return false;

      // Priority filter
      if (priorityFilter !== 'ALL' && j.priority !== priorityFilter) return false;

      // Client filter
      if (clientFilter !== 'ALL') {
        const cfLower = clientFilter.toLowerCase();
        if (!(j.clientName || '').toLowerCase().includes(cfLower)) return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          j.jobNo.toLowerCase().includes(q) ||
          (j.csrComplaintNo && j.csrComplaintNo.toLowerCase().includes(q)) ||
          j.building.toLowerCase().includes(q) ||
          j.flatNumber.toLowerCase().includes(q) ||
          (j.clientName && j.clientName.toLowerCase().includes(q)) ||
          j.servicesDetail.toLowerCase().includes(q) ||
          (j.dear && j.dear.toLowerCase().includes(q));
        if (!match) return false;
      }

      return true;
    });
  }, [visibleJobs, statusFilter, clusterFilter, priorityFilter, searchQuery]);

  const quickStatusTabs = [
    { id: 'ALL', label: 'All', count: visibleJobs.length },
    { id: 'ACTIVE', label: 'In Progress', count: stats.active },
    { id: 'ON_HOLD', label: 'On Hold', count: stats.onHold },
    { id: 'APPROVALS', label: 'Under Review', count: stats.pendingApproval },
    { id: 'CLOSED', label: 'Closed', count: stats.closed },
    { id: 'CANCELLED', label: 'Cancelled', count: stats.cancelled },
  ];


  // Dedicated Full-Page View: Create / Edit Work Order
  if (showCreateModal) {
    return (
      <div className="h-full overflow-y-auto bg-neutral-100/60 dark:bg-neutral-950 p-4 sm:p-6 font-sans">
        <div className="max-w-5xl mx-auto">
          <CreateJobModal
            activeRole={activeRole}
            currentUser={currentUser}
            initialJob={editingJob}
            onClose={() => {
              setShowCreateModal(false);
              setEditingJob(null);
            }}
            onCreateJob={handleCreateJob}
            onUpdateJob={handleUpdateJob}
            onShowToast={onShowToast}
            complaintCategories={complaintCategories}
            existingJobsCount={visibleJobs.length}
            clusters={clusters}
            buildings={buildings}
            units={units}
            commonAreaSections={commonAreas}
            supervisors={supervisors}
            coworkers={coworkers}
            clients={clients}
          />
        </div>
      </div>
    );
  }

  // Dedicated Full-Page View: Work Order Details
  if (selectedJob) {
    return (
      <div className="h-full overflow-y-auto bg-neutral-100/60 dark:bg-neutral-950 p-4 sm:p-6 font-sans">
        <div className="max-w-6xl mx-auto space-y-4">
          <JobDetailModal
            job={selectedJob}
            activeRole={activeRole}
            supervisors={supervisors}
            coworkers={coworkers}
            onClose={() => setSelectedJob(null)}
            onUpdateJob={handleUpdateJob}
            onEditJob={handleStartEdit}
            onDeleteJob={handleDeleteJob}
            onOpenQuotation={(j) => {
              if (!hasFacilityPermission(activeRole, 'MANAGE_QUOTATIONS')) {
                onShowToast?.('Quotations can only be managed by Facilities Manager or Coordinators.', 'warning');
                return;
              }
              setSelectedJob(null);
              setQuotationDraft(null);
              setQuotationJob(j);
            }}
          />
          {quotationJob && hasFacilityPermission(activeRole, 'MANAGE_QUOTATIONS') && (
            <QuotationModal
              key={quotationJob.id}
              job={quotationJob}
              activeRole={activeRole}
              initialDraft={quotationDraft}
              onClose={() => { setQuotationJob(null); setQuotationDraft(null); }}
              onSaveQuotation={handleSaveQuotation}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-neutral-100/60 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 select-none overflow-y-auto md:overflow-hidden font-sans">

      {/* 1. Operations Console Header */}
      <div className="px-3 sm:px-6 py-3 sm:py-4 bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white truncate">
                Facilities &amp; Engineering Console
              </h1>
              <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-600/10 text-blue-600 dark:text-blue-400 border border-blue-600/20">
                ENTERPRISE CONSOLE
              </span>
            </div>
            <p className="hidden sm:block text-xs text-neutral-500 font-mono truncate">
              Al Bazzam Group • Work Orders, Field Dispatch, Site Diagnostics &amp; Multi-Tier Approvals
            </p>
          </div>
        </div>

      </div>

      {/* 2. Top Stats Bar */}
      <div className="px-3 sm:px-6 py-3 bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 shrink-0">
        <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-950/50 border border-neutral-200/80 dark:border-neutral-800/80">
          <div className="flex items-center justify-between text-neutral-400 text-xs">
            <span className="font-mono text-[11px]">Total Jobs</span>
            <Layers className="w-3.5 h-3.5" />
          </div>
          <span className="text-xl font-bold text-neutral-900 dark:text-white block mt-1">
            {stats.total}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-amber-500/5 border border-amber-500/20">
          <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 text-xs">
            <span className="font-mono text-[11px]">In Progress</span>
            <Clock className="w-3.5 h-3.5" />
          </div>
          <span className="text-xl font-bold text-amber-700 dark:text-amber-300 block mt-1">
            {stats.active}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-rose-500/5 border border-rose-500/20">
          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 text-xs">
            <span className="font-mono text-[11px]">On Hold</span>
            <AlertTriangle className="w-3.5 h-3.5" />
          </div>
          <span className="text-xl font-bold text-rose-700 dark:text-rose-300 block mt-1">
            {stats.onHold}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-purple-500/5 border border-purple-500/20">
          <div className="flex items-center justify-between text-purple-600 dark:text-purple-400 text-xs">
            <span className="font-mono text-[11px]">In Review / Approvals</span>
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
          <span className="text-xl font-bold text-purple-700 dark:text-purple-300 block mt-1">
            {stats.pendingApproval}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 text-xs">
            <span className="font-mono text-[11px]">Completed / Closed</span>
            <CheckCircle2 className="w-3.5 h-3.5" />
          </div>
          <span className="text-xl font-bold text-emerald-700 dark:text-emerald-300 block mt-1">
            {stats.closed}
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-neutral-500/5 border border-neutral-500/20">
          <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-xs">
            <span className="font-mono text-[11px]">Cancelled</span>
            <XCircle className="w-3.5 h-3.5" />
          </div>
          <span className="text-xl font-bold text-neutral-700 dark:text-neutral-300 block mt-1">
            {stats.cancelled}
          </span>
        </div>
      </div>

      {/* 3A. Mobile List Menu (Page 1 on Mobile) & Mobile Back Header (Page 2 on Mobile) */}
      {!mobileSectionOpen ? (
        <div className="md:hidden p-3 space-y-2.5">
          {hasFacilityPermission(activeRole, 'CREATE_JOB') && (
            <button
              type="button"
              onClick={() => {
                setEditingJob(null);
                setShowCreateModal(true);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>New Work Order</span>
            </button>
          )}
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl divide-y divide-neutral-200 dark:divide-neutral-800 overflow-hidden shadow-xs">
            {[
              { id: 'jobs', label: 'Live Jobs & Work Orders Board', sub: `${stats.total} work orders`, icon: Wrench, color: 'text-blue-600 bg-blue-500/10' },
              ...(!isTechnician ? [
                { id: 'handover', label: 'Handover & Takeover', sub: 'AI Photo & Voice Snag Automation', icon: FileSpreadsheet, color: 'text-indigo-600 bg-indigo-500/10' },
                { id: 'approvals', label: 'Multi-Tier Approvals Pipeline', sub: `${stats.pendingApproval} pending review`, icon: ShieldCheck, color: 'text-purple-600 bg-purple-500/10' },
              ] : []),
              ...(canReviewEmail ? [{ id: 'mail', label: 'Email Conversations', sub: 'AI intake · manual review', icon: Mail, color: 'text-emerald-600 bg-emerald-500/10' }] : []),
              ...(hasFacilityPermission(activeRole, 'MANAGE_QUOTATIONS')
                ? [{ id: 'quotations', label: 'Quotations Studio', sub: `${stats.quotationsCount} quotations`, icon: FileText, color: 'text-emerald-600 bg-emerald-500/10' }]
                : []),
              ...(hasFacilityPermission(activeRole, 'MANAGE_SITES')
                ? [
                  { id: 'locations', label: 'Clusters & Buildings Directory', sub: `${buildings.length} buildings`, icon: MapPin, color: 'text-amber-600 bg-amber-500/10' },
                  { id: 'clients', label: 'Clients Directory', sub: `${clients.length} clients`, icon: Building2, color: 'text-sky-600 bg-sky-500/10' },
                  { id: 'categories', label: 'Complaint Categories', sub: `${complaintCategories.length} categories`, icon: Tag, color: 'text-teal-600 bg-teal-500/10' },
                ]
                : []),
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setConsoleTab(item.id);
                    setSelectedJob(null);
                    setShowCreateModal(false);
                    setEditingJob(null);
                    setMobileSectionOpen(true);
                  }}
                  className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/50 active:bg-neutral-100 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-neutral-900 dark:text-white truncate">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-neutral-500 truncate">
                        {item.sub}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="md:hidden px-3 py-2 bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => setMobileSectionOpen(false)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-xs font-bold text-neutral-800 dark:text-neutral-200"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Facilities</span>
          </button>
          <span className="truncate text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
            {{
              jobs: 'Live Jobs & Work Orders',
              approvals: 'Review Queue',
              quotations: 'Quotations Studio',
              locations: 'Clusters & Buildings',
              clients: 'Clients Directory',
              categories: 'Complaint Categories',
              handover: 'Handover & Takeover',
              mail: 'Email Conversations',
            }[consoleTab] || 'Facilities'}
          </span>
        </div>
      )}

      {/* 3B. Desktop Sub-Tab Navigation Bar */}
      <div className="hidden md:flex px-6 bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 items-center justify-between shrink-0 overflow-x-auto">
        <div className="flex items-center gap-6 text-xs font-semibold">
          {[
            { id: 'jobs', label: 'Live Jobs & Work Orders Board', count: stats.total },
            ...(!isTechnician ? [
              { id: 'handover', label: 'Handover & Takeover', count: 'AI' },
              { id: 'approvals', label: 'Multi-Tier Approvals Pipeline', count: stats.pendingApproval },
            ] : []),
            ...(canReviewEmail ? [{ id: 'mail', label: 'Email Conversations', count: 'AI' }] : []),
            ...(hasFacilityPermission(activeRole, 'MANAGE_QUOTATIONS')
              ? [{ id: 'quotations', label: 'Quotations Studio', count: stats.quotationsCount }]
              : []),
            ...(hasFacilityPermission(activeRole, 'MANAGE_SITES')
              ? [
                { id: 'locations', label: 'Clusters & Buildings Directory', count: buildings.length },
                { id: 'clients', label: 'Clients Directory', count: clients.length },
                { id: 'categories', label: 'Complaint Categories', count: complaintCategories.length },
              ]
              : []),
          ].map((tab) => {
            const isActive = consoleTab === tab.id && !selectedJob && !showCreateModal;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setConsoleTab(tab.id);
                  setSelectedJob(null);
                  setShowCreateModal(false);
                  setEditingJob(null);
                }}
                className={`py-3 border-b-2 flex items-center gap-2 transition-colors whitespace-nowrap ${
                  isActive
                    ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                    : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  isActive
                    ? 'bg-emerald-600 text-white font-bold'
                    : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                }`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Main Body Views */}
      <div className={`${mobileSectionOpen ? 'block' : 'hidden md:block'} md:flex-1 md:overflow-y-auto p-3 sm:p-6 space-y-4`}>

        {consoleTab === 'mail' && canReviewEmail && (
          <EmailIntakeManager
            jobs={visibleJobs}
            activeRole={activeRole}
            currentUser={currentUser}
            complaintCategories={complaintCategories}
            clusters={clusters}
            buildings={buildings}
            units={units}
            commonAreaSections={commonAreas}
            supervisors={supervisors}
            coworkers={coworkers}
            clients={clients}
            onShowToast={onShowToast}
            onJobsChanged={loadDynamicData}
          />
        )}

        {/* ================= VIEW 1: JOBS BOARD ================= */}
        {consoleTab === 'jobs' && (
          <div className="space-y-4">
            {/* Search, Filter & New Work Order Bar (Aligned with Tickets Section Design) */}
            <div className="p-3.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-mono font-bold tracking-wider text-neutral-700 dark:text-neutral-300 uppercase">
                  Work Orders ({filteredJobs.length})
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const selectedClientObj =
                        clientFilter !== 'ALL'
                          ? clients.find((c) => c.name === clientFilter)
                          : null;
                      const res = await exportSnagReportToExcel(filteredJobs, {
                        onlyCompleted: false,
                        clientName: selectedClientObj?.name || (clientFilter !== 'ALL' ? clientFilter : ''),
                        managedBy: selectedClientObj?.name || '',
                      });
                      if (res?.success) {
                        onShowToast?.(
                          `Exported ${res.jobCount} job(s) across ${res.categoryCount} category sheet(s) to ${res.filename}`,
                          'success'
                        );
                      } else {
                        onShowToast?.(res?.reason || 'No work orders match the current view to export', 'warning');
                      }
                    }}
                    title="Auto-fill & download Building Handover Snag Report Excel (category-wise)"
                    className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs shrink-0"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Snag Excel</span>
                  </button>

                  {hasFacilityPermission(activeRole, 'CREATE_JOB') && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingJob(null);
                        setShowCreateModal(true);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-bold shadow-xs transition-colors shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>New Work Order</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 flex items-center">
                  <Search className="w-4 h-4 absolute left-3 text-neutral-400 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search by Job #, CSR #, Building, Flat, Client, or Issue..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setIsJobFilterOpen(!isJobFilterOpen)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded text-xs font-mono font-bold transition-colors shrink-0 ${
                    activeJobFiltersCount > 0 || isJobFilterOpen
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>Filter</span>
                  {activeJobFiltersCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-white/25 text-white text-[10px]">
                      {activeJobFiltersCount}
                    </span>
                  )}
                </button>
              </div>

              {isJobFilterOpen && (
                <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 text-xs font-medium"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="ACTIVE">In Progress</option>
                    <option value="ON_HOLD">On Hold</option>
                    <option value="UNDER_REVIEW">Under Review</option>
                    <option value="APPROVALS">In Review</option>
                    <option value="CLOSED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                    <option value="NEW">New Intake</option>
                  </select>

                  <select
                    value={clusterFilter}
                    onChange={(e) => setClusterFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 text-xs font-medium"
                  >
                    <option value="ALL">All Clusters</option>
                    {clusters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 text-xs font-medium"
                  >
                    <option value="ALL">All Priorities</option>
                    <option value="Normal">Normal (11d SLA)</option>
                    <option value="Critical">Critical (3d SLA)</option>
                    <option value="Emergency">Emergency (3d SLA)</option>
                    <option value="Urgent">Urgent (3d SLA)</option>
                  </select>

                  <select
                    value={clientFilter}
                    onChange={(e) => setClientFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 text-xs font-medium"
                  >
                    <option value="ALL">All Clients</option>
                    {clients.map((cl) => (
                      <option key={cl.id} value={cl.name}>
                        {cl.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-neutral-100 pt-2 dark:border-neutral-800" aria-label="Filter work orders by status">
                {quickStatusTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={statusFilter === tab.id}
                    onClick={() => setStatusFilter(tab.id)}
                    className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold transition-colors sm:px-3 ${statusFilter === tab.id
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-emerald-50 hover:text-emerald-800 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${statusFilter === tab.id ? 'bg-white/20 text-white' : 'bg-white/80 text-neutral-500 dark:bg-neutral-900 dark:text-neutral-400'}`}>{tab.count}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile Job Cards (Android / iOS) */}
            <div className="md:hidden space-y-2.5">
              {filteredJobs.length > 0 ? (
                filteredJobs.map((j) => {
                  const stObj = JOB_STATUSES.find((s) => s.id === j.status) || {
                    label: j.status,
                  };
                  return (
                    <div
                      key={j.id}
                      onClick={() => setSelectedJob(j)}
                      className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3.5 space-y-2.5 shadow-xs active:scale-[0.99] transition-transform cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-xs text-neutral-900 dark:text-white font-mono block">
                            {j.jobNo}
                          </span>
                          <span className="text-[11px] text-neutral-400 font-mono">
                            {j.csrComplaintNo} • {j.loggedDate}
                          </span>
                        </div>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border shrink-0 ${j.priority === 'Emergency' || j.priority === 'Critical'
                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                          : j.priority === 'Urgent'
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                            : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
                          }`}>
                          {j.priority}
                        </span>
                      </div>

                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-neutral-900 dark:text-white">
                          {j.problemName}
                        </p>
                        {j.servicesDetail && (
                          <p className="text-[11px] text-neutral-500 line-clamp-2">
                            {j.servicesDetail}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-neutral-100 dark:border-neutral-800">
                        <div className="min-w-0">
                          <span className="text-neutral-400 block text-[10px]">Building &amp; Unit</span>
                          <span className="font-semibold text-neutral-800 dark:text-neutral-200 truncate block">
                            {j.building} • {j.flatNumber}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-neutral-400 block text-[10px]">Lead Engineer</span>
                          <span className="font-semibold text-neutral-800 dark:text-neutral-200 truncate block">
                            {j.engineerName || 'Pending Lead'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-700">
                          {stObj.label}
                        </span>

                        <div className="flex items-center gap-1.5">
                          {!isTerminalJobStatus(j.status) &&
                            hasFacilityPermission(activeRole, 'CREATE_JOB') && (
                              <>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStartEdit(j);
                                  }}
                                  className="px-2 py-1 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[11px] font-bold border border-amber-500/20"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteJob(j);
                                  }}
                                  className="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-400 text-[11px] font-bold border border-rose-500/20"
                                >
                                  Delete
                                </button>
                              </>
                            )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedJob(j);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold"
                          >
                            View
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-8 text-center text-xs text-neutral-500">
                  {visibleJobs.length === 0 ? 'No Work Orders Found.' : 'No work orders match the current filter.'}
                </div>
              )}
            </div>

            {/* Desktop Jobs Table */}
            <div className="hidden md:block bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-x-auto shadow-sm">
              <table className="w-full text-xs text-left">
                <thead className="bg-neutral-50 dark:bg-neutral-950/60 border-b border-neutral-200 dark:border-neutral-800 font-mono text-neutral-500">
                  <tr>
                    <th className="p-3 font-semibold">Job ID & CSR #</th>
                    <th className="p-3 font-semibold">Building & Unit Scope</th>
                    <th className="p-3 font-semibold">Complaint Issue</th>
                    <th className="p-3 font-semibold">Lead & Technicians</th>
                    <th className="p-3 font-semibold">Priority</th>
                    <th className="p-3 font-semibold">Current Lifecycle Status</th>
                    <th className="p-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {filteredJobs.length > 0 ? (
                    filteredJobs.map((j) => {
                      const stObj = JOB_STATUSES.find((s) => s.id === j.status) || {
                        label: j.status,
                      };
                      return (
                        <tr
                          key={j.id}
                          onClick={() => setSelectedJob(j)}
                          className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40 cursor-pointer transition-colors"
                        >
                          <td className="p-3">
                            <span className="font-bold text-neutral-900 dark:text-white block font-mono">
                              {j.jobNo}
                            </span>
                            <span className="text-[11px] text-neutral-400 font-mono">
                              {j.csrComplaintNo} • {j.loggedDate}
                            </span>
                          </td>
                          <td className="p-3">
                            <span className="font-semibold text-neutral-900 dark:text-white block">
                              {j.building}
                            </span>
                            <span className="text-neutral-500 text-[11px]">
                              {j.locationType}: <strong className="text-neutral-700 dark:text-neutral-300">{j.flatNumber}</strong>
                            </span>
                          </td>
                          <td className="p-3 max-w-[220px]">
                            <span className="font-medium text-neutral-800 dark:text-neutral-200 block truncate">
                              {j.problemName}
                            </span>
                            <span className="text-[11px] text-neutral-400 truncate block">
                              {j.servicesDetail}
                            </span>
                          </td>
                          <td className="p-3">
                            <span className="font-medium text-neutral-800 dark:text-neutral-200 block">
                              {j.engineerName || 'Pending Lead'}
                            </span>
                            <span className="text-[11px] text-neutral-500 font-mono truncate block">
                              {j.dear || 'Masmi Khan'}
                            </span>
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${j.priority === 'Emergency' || j.priority === 'Critical'
                              ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                              : j.priority === 'Urgent'
                                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                                : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
                              }`}>
                              {j.priority}
                              <span className="opacity-75 font-normal ml-1">
                                ({j.priorityDays || (j.priority === 'Normal' ? 11 : 3)}d)
                              </span>
                            </span>
                          </td>
                          <td className="p-3">
                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border ${j.status === 'CLOSED' || j.status === 'COMPLETED'
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                              : j.status === 'CANCELLED'
                                ? 'bg-neutral-500/10 text-neutral-600 dark:text-neutral-400 border-neutral-500/20'
                                : j.status === 'ON_HOLD'
                                  ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20'
                                  : j.status === 'UNDER_REVIEW'
                                    ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/20'
                                    : j.status === 'CANCELLATION_INSPECTION' || j.status === 'CANCELLATION_REVIEW'
                                      ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
                                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border-neutral-200 dark:border-neutral-700'
                              }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${j.status === 'CLOSED' || j.status === 'COMPLETED'
                                ? 'bg-emerald-500'
                                : j.status === 'CANCELLED'
                                  ? 'bg-neutral-400'
                                  : j.status === 'ON_HOLD'
                                    ? 'bg-rose-500'
                                    : j.status === 'UNDER_REVIEW'
                                      ? 'bg-indigo-500'
                                      : j.status === 'CANCELLATION_INSPECTION' || j.status === 'CANCELLATION_REVIEW'
                                        ? 'bg-amber-500 animate-pulse'
                                        : 'bg-blue-500'
                                }`} />
                              <span>{stObj.label}</span>
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Edit & Delete only for non-terminal jobs & authorized roles */}
                              {!isTerminalJobStatus(j.status) &&
                                hasFacilityPermission(activeRole, 'CREATE_JOB') && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleStartEdit(j);
                                      }}
                                      title="Edit Work Order"
                                      className="px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 text-[11px] font-bold flex items-center gap-1 transition-colors border border-amber-500/20"
                                    >
                                      <Edit2 className="w-3 h-3" />
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteJob(j);
                                      }}
                                      title="Delete Work Order"
                                      className="px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 text-[11px] font-bold flex items-center gap-1 transition-colors border border-rose-500/20"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Delete</span>
                                    </button>
                                  </>
                                )}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedJob(j);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors shadow-sm"
                              >
                                View Details
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={7} className="p-12 text-center text-neutral-400">
                        <div className="flex flex-col items-center justify-center space-y-3 py-6">
                          <Layers className="w-10 h-10 text-neutral-300 dark:text-neutral-700" />
                          <div className="space-y-1">
                            <p className="text-sm font-bold text-neutral-800 dark:text-neutral-200">
                              {visibleJobs.length === 0
                                ? 'No Work Orders Found in Database'
                                : 'No work orders match the current filter'}
                            </p>
                            <p className="text-xs text-neutral-500 max-w-sm">
                              {visibleJobs.length === 0
                                ? (hasFacilityPermission(activeRole, 'CREATE_JOB')
                                  ? 'Your Supabase "jobs" table has 0 records. Click below to create a new work order directly in the database.'
                                  : 'No work orders have been assigned yet.')
                                : 'Try adjusting or clearing your search, status, or priority filters.'}
                            </p>
                          </div>
                          {visibleJobs.length === 0 && hasFacilityPermission(activeRole, 'CREATE_JOB') && (
                            <button
                              onClick={() => {
                                setEditingJob(null);
                                setShowCreateModal(true);
                              }}
                              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 transition-colors shadow-sm"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Create First Work Order</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= VIEW 2: MULTI-TIER APPROVALS PIPELINE ================= */}
        {consoleTab === 'approvals' && !isTechnician && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-purple-500/5 border border-purple-500/20 text-xs text-purple-900 dark:text-purple-300 space-y-1">
              <h3 className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>Multi-Tier Quality Assurance Pipeline</span>
              </h3>
              <p className="opacity-90">
                Jobs progress sequentially: <strong>1. Technician sent</strong> ➔ <strong>2. Site engineer / supervisor review</strong> ➔ <strong>3. Manager / job coordinator review and close</strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Stage 1: Technician Sent */}
              <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
                    <span className="font-bold text-xs text-neutral-900 dark:text-white font-mono">
                    1. Technician Sent
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-500/10 text-violet-600 dark:text-violet-400">
                    {visibleJobs.filter((j) => j.status === 'UNDER_REVIEW').length}
                  </span>
                </div>
                <div className="space-y-2">
                  {visibleJobs.filter((j) => j.status === 'UNDER_REVIEW').map((j) => (
                    <div
                      key={j.id}
                      onClick={() => setSelectedJob(j)}
                      className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 hover:border-violet-500 cursor-pointer transition-all space-y-1 text-xs"
                    >
                      <span className="font-bold text-neutral-900 dark:text-white block font-mono">
                        {j.jobNo}
                      </span>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-300 font-medium">
                        {j.building} ({j.flatNumber})
                      </p>
                      <p className="text-[11px] text-neutral-400 truncate">
                        {j.problemName}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Stage 2: Site Engineer / Supervisor Review */}
              <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
                  <span className="font-bold text-xs text-neutral-900 dark:text-white font-mono">
                    2. Site Engineer / Supervisor Review
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-500/10 text-violet-600 dark:text-violet-400">
                    {visibleJobs.filter((j) => j.status === 'ENGINEER_VERIFICATION').length}
                  </span>
                </div>
                <div className="space-y-2">
                  {visibleJobs.filter((j) => j.status === 'ENGINEER_VERIFICATION').map((j) => (
                    <div
                      key={j.id}
                      onClick={() => setSelectedJob(j)}
                      className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 hover:border-violet-500 cursor-pointer transition-all space-y-1 text-xs"
                    >
                      <span className="font-bold text-neutral-900 dark:text-white block font-mono">
                        {j.jobNo}
                      </span>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-300 font-medium">
                        {j.building} ({j.flatNumber})
                      </p>
                      <p className="text-[11px] text-neutral-400 truncate">
                        {j.problemName}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Stage 3: Manager / Job Coordinator Review and Closure */}
              <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
                  <span className="font-bold text-xs text-neutral-900 dark:text-white font-mono">
                    3. Manager / Job Coordinator Review & Close
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400">
                    {visibleJobs.filter((j) => ['COORDINATOR_REVIEW', 'MANAGER_APPROVAL', 'FINAL_CROSS_CHECK'].includes(j.status)).length}
                  </span>
                </div>
                <div className="space-y-2">
                  {visibleJobs.filter((j) => ['COORDINATOR_REVIEW', 'MANAGER_APPROVAL', 'FINAL_CROSS_CHECK'].includes(j.status)).map((j) => (
                    <div
                      key={j.id}
                      onClick={() => setSelectedJob(j)}
                      className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 hover:border-sky-500 cursor-pointer transition-all space-y-1 text-xs"
                    >
                      <span className="font-bold text-neutral-900 dark:text-white block font-mono">
                        {j.jobNo}
                      </span>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-300 font-medium">
                        {j.building} ({j.flatNumber})
                      </p>
                      <p className="text-[11px] text-neutral-400 truncate">
                        {j.problemName}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          </div>
        )}

        {/* ================= VIEW 3: QUOTATIONS STUDIO ================= */}
        {consoleTab === 'quotations' && hasFacilityPermission(activeRole, 'MANAGE_QUOTATIONS') && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                  Work Order Commercial Quotations
                </h3>
                <p className="text-xs text-neutral-500">
                  Manage material supplies, labour charges, 5% UAE VAT, and managerial sign-offs.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleJobs.filter((j) => j.quotation).map((j) => (
                <div
                  key={j.id}
                  className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3 shadow-sm text-xs"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-mono text-[11px] text-neutral-400 block">
                        {j.quotation.id} • Attached to {j.jobNo}
                      </span>
                      <h4 className="text-sm font-bold text-neutral-900 dark:text-white">
                        {j.quotation.description}
                      </h4>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${j.quotation.status === 'APPROVED'
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      }`}>
                      {j.quotation.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200/60 dark:border-neutral-800/60 space-y-1 font-mono text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Materials Subtotal:</span>
                      <span>AED {j.quotation.subtotal}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Labour Charges:</span>
                      <span>AED {j.quotation.labourTotal}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500">UAE VAT (5%):</span>
                      <span>AED {j.quotation.vatAmount}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-neutral-200 dark:border-neutral-800 font-bold text-xs text-blue-600 dark:text-blue-400">
                      <span>Total Amount:</span>
                      <span>AED {j.quotation.totalAmount}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <span className="text-[11px] text-neutral-400">
                      Requested by: {j.quotation.requestedBy}
                    </span>
                    <button
                      onClick={() => { setQuotationDraft(null); setQuotationJob(j); }}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs"
                    >
                      Edit Quotation
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= VIEW 4: LOCATIONS DIRECTORY ================= */}
        {consoleTab === 'locations' && (
          <LocationsManager
            clusters={clusters}
            buildings={buildings}
            units={units}
            clients={clients}
            commonAreas={commonAreas}
            supervisors={supervisors}
            onUpdateClusters={handleUpdateClusters}
            onUpdateBuildings={handleUpdateBuildings}
            onUpdateUnits={handleUpdateUnits}
            onUpdateCommonAreas={handleUpdateCommonAreas}
            onShowToast={onShowToast}
          />
        )}

        {/* ================= VIEW 5: CLIENTS DIRECTORY ================= */}
        {consoleTab === 'clients' && (
          <ClientsManager
            clients={clients}
            jobs={jobs}
            onUpdateClients={handleUpdateClients}
            onShowToast={onShowToast}
          />
        )}

        {/* ================= VIEW 6: HANDOVER & TAKEOVER ================= */}
        {consoleTab === 'handover' && !isTechnician && (
          <HandoverTakeoverManager
            clients={clients}
            supervisors={supervisors}
            clusters={clusters}
            buildings={buildings}
            complaintCategories={complaintCategories}
            activeRole={activeRole}
            currentUser={currentUser}
            onUpdateComplaintCategories={handleUpdateComplaintCategories}
            isLoading={isSyncing}
            onShowToast={onShowToast}
          />
        )}

        {/* ================= VIEW 7: COMPLAINT CATEGORIES & SUBCATEGORIES ================= */}
        {consoleTab === 'categories' && (
          <ComplaintCatalogManager
            categories={complaintCategories}
            onUpdateCategories={handleUpdateComplaintCategories}
            onRefreshFromSupabase={handleRefreshComplaintCatalog}
            onShowToast={onShowToast}
          />
        )}

      </div>

      {/* Modals */}
      {quotationJob && hasFacilityPermission(activeRole, 'MANAGE_QUOTATIONS') && (
        <QuotationModal
          key={quotationJob.id}
          job={quotationJob}
          activeRole={activeRole}
          initialDraft={quotationDraft}
          onClose={() => { setQuotationJob(null); setQuotationDraft(null); }}
          onSaveQuotation={handleSaveQuotation}
        />
      )}
      {dialog}

    </div>
  );
}
