import React, { useRef, useState } from 'react';
import { showAppToast } from '../../utils/showAppToast';
import {
  X,
  Clock,
  MapPin,
  User,
  Phone,
  Mail,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Camera,
  FileText,
  Printer,
  Wrench,
  ShieldCheck,
  Send,
  Plus,
  ArrowRight,
  Eye,
  Check,
  FileCheck,
  ChevronRight,
  CornerDownRight,
  Sparkles,
  Edit2,
  Trash2,
  XCircle,
  Ban,
  RotateCcw,
  PauseCircle,
  PlayCircle,
  Lock,
  ArrowLeft,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { exportSnagReportToExcel } from '../../utils/excelExport';
import {
  JOB_STATUSES,
  FACILITY_ROLES,
  generateJobPrintHtml,
  isTerminalJobStatus,
  hasFacilityPermission,
} from '../../services/facilitiesService';

export default function JobDetailModal({
  job,
  activeRole,
  onClose,
  onUpdateJob,
  onOpenQuotation,
  onEditJob,
  onDeleteJob,
  supervisors = [],
  coworkers = [],
}) {
  const [activeTab, setActiveTab] = useState('overview'); // overview, execution, photos, quotation, audit
  const [newNote, setNewNote] = useState('');
  const [newMaterial, setNewMaterial] = useState('');
  const [approvalRemarks, setApprovalRemarks] = useState('');
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [signatureMode, setSignatureMode] = useState('draw'); // 'draw' | 'upload'
  const [clientSignName, setClientSignName] = useState(job?.clientName || '');
  const [uploadedSignData, setUploadedSignData] = useState('');
  const [hasDrawnSignature, setHasDrawnSignature] = useState(false);
  const [isDrawingSignature, setIsDrawingSignature] = useState(false);
  const signatureCanvasRef = useRef(null);
  const [showPhotoUpload, setShowPhotoUpload] = useState(false);
  const [photoType, setPhotoType] = useState('Before');
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [attachedPhotos, setAttachedPhotos] = useState([]);
  const [isReadingPhotos, setIsReadingPhotos] = useState(false);
  const [showCancellationModal, setShowCancellationModal] = useState(false);
  const [cancellationReason, setCancellationReason] = useState('Tenant / Client Refused Access');
  const [cancellationFindings, setCancellationFindings] = useState('');
  const [cancellationPhotoUrl, setCancellationPhotoUrl] = useState('');
  const [showHoldModal, setShowHoldModal] = useState(false);
  const [holdReason, setHoldReason] = useState('Waiting for Spare Parts / Materials');
  const [holdNotes, setHoldNotes] = useState('');

  // Inline Team / Technician Assignment State
  const [isAssigningTeam, setIsAssigningTeam] = useState(false);
  const [assignEngineerId, setAssignEngineerId] = useState(job?.engineerId || '');
  const [assignTechIds, setAssignTechIds] = useState(
    () => (job?.assignedCoworkers || []).map((c) => String(c.id || c))
  );
  const [assignTechSearch, setAssignTechSearch] = useState('');
  const [notifyAssignedViaTelegram, setNotifyAssignedViaTelegram] = useState(true);
  const [reportPreviewHtml, setReportPreviewHtml] = useState(null);

  if (!job) return null;

  const isTerminal = isTerminalJobStatus(job.status);
  const canEditOrDelete = !isTerminal && hasFacilityPermission(activeRole, 'CREATE_JOB');

  const currentStatusObj = JOB_STATUSES.find((s) => s.id === job.status) || {
    id: job.status,
    label: job.status,
    color: 'slate',
  };

  const managementReviewStatuses = ['COORDINATOR_REVIEW', 'MANAGER_APPROVAL', 'FINAL_CROSS_CHECK'];
  const workflowStep = job.status === 'UNDER_REVIEW' ? 1
    : job.status === 'ENGINEER_VERIFICATION' ? 2
      : managementReviewStatuses.includes(job.status) ? 3
        : ['CLOSED', 'COMPLETED', 'HANDOVER_COMPLETED'].includes(job.status) ? 3 : 0;
  const workflowComplete = ['CLOSED', 'COMPLETED', 'HANDOVER_COMPLETED'].includes(job.status);
  const reviewOwner = ['UNDER_REVIEW', 'ENGINEER_VERIFICATION', 'CANCELLATION_INSPECTION'].includes(job.status)
    ? 'Site Engineer / Supervisor'
    : ['COORDINATOR_REVIEW', 'MANAGER_APPROVAL', 'FINAL_CROSS_CHECK', 'CANCELLATION_REVIEW'].includes(job.status)
      ? 'Manager / Job Coordinator'
      : null;
  const canAssignEngineer = hasFacilityPermission(activeRole, 'ASSIGN_ENGINEER');
  const canAssignCoworkers = hasFacilityPermission(activeRole, 'ASSIGN_COWORKER');
  const canTechnicianRunWork = ['COWORKER', 'ADMIN', 'GROUP_CREATOR'].includes(activeRole);
  const canPlaceOnHold = ['COWORKER', 'ENGINEER', 'ADMIN', 'GROUP_CREATOR'].includes(activeRole);
  const canSubmitForVerification = canTechnicianRunWork && job.status === 'WORK_IN_PROGRESS';
  const canStartEngineerReview = ['ENGINEER', 'ADMIN', 'GROUP_CREATOR'].includes(activeRole) && job.status === 'UNDER_REVIEW';
  const canVerifyWork = ['ENGINEER', 'ADMIN', 'GROUP_CREATOR'].includes(activeRole) && job.status === 'ENGINEER_VERIFICATION';
  const canCompleteReview = ['COORDINATOR', 'MANAGER', 'ADMIN', 'GROUP_CREATOR'].includes(activeRole) &&
    managementReviewStatuses.includes(job.status);
  const canQuickComplete = canSubmitForVerification || canStartEngineerReview || canVerifyWork || canCompleteReview;
  const canRequestCancellation = ['COWORKER', 'ENGINEER', 'ADMIN', 'GROUP_CREATOR'].includes(activeRole) &&
    ['WORK_IN_PROGRESS', 'ON_HOLD', 'CANCELLATION_INSPECTION'].includes(job.status);
  const canFinalizeCancellation = ['COORDINATOR', 'MANAGER', 'ADMIN', 'GROUP_CREATOR'].includes(activeRole) && job.status === 'CANCELLATION_REVIEW';

  const handlePrint = () => {
    const html = generateJobPrintHtml(job);
    setReportPreviewHtml(html);
  };

  const triggerNativePrint = (html) => {
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 250);
      return;
    }
    // Mobile popup-blocker fallback: hidden iframe print
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => document.body.removeChild(iframe), 1500);
      }, 250);
    }
  };

  // Status transition helper
  const handleTransition = (newStatus, noteMsg, auditRecord = null) => {
    const transitionRoles = {
      TRAVEL_STARTED: ['COWORKER', 'ADMIN', 'GROUP_CREATOR'],
      ARRIVED: ['COWORKER', 'ADMIN', 'GROUP_CREATOR'],
      WORK_IN_PROGRESS: ['COWORKER', 'ENGINEER', 'COORDINATOR', 'MANAGER', 'ADMIN', 'GROUP_CREATOR'],
      ENGINEER_VERIFICATION: ['ENGINEER', 'ADMIN', 'GROUP_CREATOR'],
      UNDER_REVIEW: ['COWORKER', 'ADMIN', 'GROUP_CREATOR'],
      COORDINATOR_REVIEW: ['ENGINEER', 'ADMIN', 'GROUP_CREATOR'],
      MANAGER_APPROVAL: ['COORDINATOR', 'MANAGER', 'ADMIN', 'GROUP_CREATOR'],
      FINAL_CROSS_CHECK: ['COORDINATOR', 'MANAGER', 'ADMIN', 'GROUP_CREATOR'],
      CLOSED: ['COORDINATOR', 'MANAGER', 'ADMIN', 'GROUP_CREATOR'],
      CANCELLED: ['COORDINATOR', 'MANAGER', 'ADMIN', 'GROUP_CREATOR'],
      CANCELLATION_INSPECTION: ['COWORKER', 'ENGINEER', 'ADMIN', 'GROUP_CREATOR'],
      CANCELLATION_REVIEW: ['ENGINEER', 'ADMIN', 'GROUP_CREATOR'],
      ON_HOLD: ['COWORKER', 'ENGINEER', 'ADMIN', 'GROUP_CREATOR'],
    };
    if (transitionRoles[newStatus] && !transitionRoles[newStatus].includes(activeRole)) {
      showAppToast(`Your ${FACILITY_ROLES[activeRole]?.name || activeRole} role cannot move this job to ${newStatus.replaceAll('_', ' ').toLowerCase()}.`, 'warning');
      return false;
    }
    if (['ENGINEER_VERIFICATION', 'UNDER_REVIEW'].includes(newStatus) && (!(job.beforePhotos || []).length || !(job.afterPhotos || []).length)) {
      showAppToast('Add at least one before photo and one after photo before submitting the job for supervisor verification.', 'warning');
      setActiveTab('photos');
      return false;
    }
    const now = new Date().toISOString();
    const roleMeta = FACILITY_ROLES[activeRole] || FACILITY_ROLES.ADMIN;

    const newHistory = [
      ...(job.statusHistory || []),
      {
        status: newStatus,
        userName: `${roleMeta.name} (${activeRole})`,
        timestamp: now,
        notes: noteMsg || `Status transitioned to ${newStatus}`,
      },
    ];

    const updatedJob = {
      ...job,
      status: newStatus,
      statusHistory: newHistory,
      updatedAt: now,
    };

    if (auditRecord) {
      updatedJob.approvalHistory = [...(job.approvalHistory || []), auditRecord];
    }

    if (noteMsg) {
      updatedJob.notes = [...(job.notes || []), `[${roleMeta.name}]: ${noteMsg}`];
    }

    onUpdateJob(updatedJob);
    return true;
  };

  const handleAddNote = (e) => {
    e.preventDefault();
    if (!newNote.trim()) return;
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const noteText = `${newNote.trim()} (${FACILITY_ROLES[activeRole]?.name || activeRole} at ${now})`;
    const updated = {
      ...job,
      notes: [...(job.notes || []), noteText],
      updatedAt: new Date().toISOString(),
    };
    onUpdateJob(updated);
    setNewNote('');
  };

  const handleAddMaterial = (e) => {
    e.preventDefault();
    if (!newMaterial.trim()) return;
    const updated = {
      ...job,
      materials: [...(job.materials || []), newMaterial.trim()],
      updatedAt: new Date().toISOString(),
    };
    onUpdateJob(updated);
    setNewMaterial('');
  };

  const compressImageFile = (file) =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const dataUrl = ev.target?.result;
        if (!dataUrl || !file.type.startsWith('image/')) {
          resolve(dataUrl);
          return;
        }
        const img = new Image();
        img.onload = () => {
          const maxDim = 1280;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });

  const handlePhotoFileChange = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setIsReadingPhotos(true);
    try {
      const converted = await Promise.all(
        files.map(async (file) => ({
          name: file.name,
          dataUrl: await compressImageFile(file),
        }))
      );
      setAttachedPhotos((prev) => [
        ...prev,
        ...converted.filter((item) => Boolean(item.dataUrl)),
      ]);
    } finally {
      setIsReadingPhotos(false);
      e.target.value = '';
    }
  };

  const handleAddPhoto = () => {
    const newItems = [
      ...attachedPhotos.map((p) => p.dataUrl),
      ...(photoUrlInput.trim() ? [photoUrlInput.trim()] : []),
    ];
    if (newItems.length === 0) return;
    const key = photoType === 'Before' ? 'beforePhotos' : 'afterPhotos';
    const updatedList = [...(job[key] || []), ...newItems];
    const updated = {
      ...job,
      [key]: updatedList,
      notes: [
        ...(job.notes || []),
        `[Photo Attached]: ${newItems.length} ${photoType} photo(s) uploaded by ${FACILITY_ROLES[activeRole]?.name || activeRole}`,
      ],
      updatedAt: new Date().toISOString(),
    };
    onUpdateJob(updated);
    setPhotoUrlInput('');
    setAttachedPhotos([]);
    setShowPhotoUpload(false);
  };

  const handleRemovePhoto = (typeKey, index) => {
    if (isTerminal || !hasFacilityPermission(activeRole, 'UPLOAD_PHOTOS')) return;
    const currentList = job[typeKey] || [];
    const updatedList = currentList.filter((_, idx) => idx !== index);
    onUpdateJob({
      ...job,
      [typeKey]: updatedList,
      updatedAt: new Date().toISOString(),
    });
  };

  const getCanvasPoint = (e) => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleCanvasPointerDown = (e) => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const { x, y } = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    setIsDrawingSignature(true);
    setHasDrawnSignature(true);
  };

  const handleCanvasPointerMove = (e) => {
    if (!isDrawingSignature) return;
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleCanvasPointerUp = () => {
    setIsDrawingSignature(false);
  };

  const clearSignatureCanvas = () => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawnSignature(false);
  };

  const handleSignatureFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setUploadedSignData(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmSignature = () => {
    let finalSignData = '';
    if (signatureMode === 'upload') {
      if (!uploadedSignData) {
        showAppToast('Please upload a signature image first.', 'warning');
        return;
      }
      finalSignData = uploadedSignData;
    } else {
      if (!hasDrawnSignature || !signatureCanvasRef.current) {
        showAppToast('Please draw your signature on the pad first.', 'warning');
        return;
      }
      finalSignData = signatureCanvasRef.current.toDataURL('image/png');
    }

    const updated = {
      ...job,
      signature: {
        clientName: clientSignName || job.clientName || 'Valued Resident',
        signatureData: finalSignData,
        signMode: signatureMode,
        timestamp: new Date().toISOString(),
        remarks: 'Client accepted site execution and quality verification.',
      },
      updatedAt: new Date().toISOString(),
    };
    onUpdateJob(updated);
    setShowSignaturePad(false);
    setUploadedSignData('');
    setHasDrawnSignature(false);
    showAppToast('E-Signature saved to work order.', 'success');
  };

  const handleSaveTeamAssignment = () => {
    const now = new Date().toISOString();
    const roleMeta = FACILITY_ROLES[activeRole] || FACILITY_ROLES.ADMIN;
    const selectedSup = canAssignEngineer
      ? supervisors.find((s) => String(s.id) === String(assignEngineerId))
      : supervisors.find((s) => String(s.id) === String(job.engineerId));
    const selectedTechs = canAssignCoworkers
      ? coworkers.filter((cw) => assignTechIds.includes(String(cw.id)))
      : (job.assignedCoworkers || []);

    if (!canAssignEngineer && !canAssignCoworkers) {
      showAppToast('Your role cannot assign job staff.', 'warning');
      return;
    }

    const nextStatus =
      job.status === 'NEW' || job.status === 'ASSIGNED_TO_ENGINEER'
        ? selectedTechs.length > 0
          ? 'COWORKER_ASSIGNED'
          : selectedSup
            ? 'ASSIGNED_TO_ENGINEER'
            : job.status
        : job.status;

    const techNamesStr = selectedTechs.map((t) => t.name).join(', ') || 'None';
    const noteText = `[${roleMeta.name}]: Updated team assignment — Lead: ${selectedSup?.name || job.engineerName || 'Unassigned'}, Technicians: ${techNamesStr}`;

    const updated = {
      ...job,
      engineerId: canAssignEngineer ? (selectedSup?.id || assignEngineerId || null) : (job.engineerId || null),
      engineerUserId: canAssignEngineer ? (selectedSup?.userId || null) : (job.engineerUserId || null),
      engineerUsername: canAssignEngineer ? (selectedSup?.username || '') : (job.engineerUsername || ''),
      engineerName: canAssignEngineer ? (selectedSup?.name || '') : (job.engineerName || ''),
      engineerPhone: canAssignEngineer ? (selectedSup?.phone || '') : (job.engineerPhone || ''),
      assignedCoworkers: selectedTechs,
      dear: selectedTechs.map((c) => c.name).join('  ') || selectedSup?.name || 'Unassigned',
      status: nextStatus,
      notes: [...(job.notes || []), noteText],
      statusHistory:
        nextStatus !== job.status
          ? [
            ...(job.statusHistory || []),
            {
              status: nextStatus,
              userName: `${roleMeta.name} (${activeRole})`,
              timestamp: now,
              notes: noteText,
            },
          ]
          : job.statusHistory || [],
      updatedAt: now,
    };

    onUpdateJob(updated, {
      notifyViaTelegram: notifyAssignedViaTelegram,
      forceNotifyAssignment: notifyAssignedViaTelegram,
    });
    setIsAssigningTeam(false);
  };

  // Quick Status Transition Actions from View Details Header
  const handleQuickStart = () => {
    if (job.status === 'SCHEDULED') {
      handleTransition('TRAVEL_STARTED', 'Technician departed for site location');
    } else if (job.status === 'TRAVEL_STARTED') {
      handleTransition('ARRIVED', 'Technician arrived at site location');
    } else if (job.status === 'ARRIVED') {
      handleTransition('WORK_IN_PROGRESS', 'Work order execution started on site');
    }
  };

  const handleQuickInProgress = () => {
    handleTransition('WORK_IN_PROGRESS', 'Work order status updated to In Progress');
  };

  const handleQuickHold = () => {
    setShowHoldModal(true);
  };

  const handleQuickComplete = () => {
    // Enforce completion criteria
    if (['COWORKER', 'ADMIN', 'GROUP_CREATOR'].includes(activeRole) && job.status === 'WORK_IN_PROGRESS') {
      handleTransition(
        'UNDER_REVIEW',
        'Technician completed site work and submitted for Supervisor Inspection'
      );
    } else if (canStartEngineerReview) {
      handleTransition(
        'ENGINEER_VERIFICATION',
        'Site engineer / supervisor started reviewing the technician submission and before / after photos'
      );
    } else if (canVerifyWork) {
      const audit = {
        stage: 'ENGINEER_VERIFICATION',
        status: 'APPROVED',
        actionBy: FACILITY_ROLES[activeRole]?.name,
        actionByRole: 'Lead Site Engineer',
        remarks: approvalRemarks || 'Site work, photos, and materials verified on site.',
        timestamp: new Date().toISOString(),
      };
      handleTransition(
        'COORDINATOR_REVIEW',
        'Site Supervisor verified technical execution and forwarded to Coordinator',
        audit
      );
      setApprovalRemarks('');
    } else if (canCompleteReview) {
      const audit = {
        stage: 'COORDINATOR_REVIEW',
        status: 'APPROVED',
        actionBy: FACILITY_ROLES[activeRole]?.name,
        actionByRole: activeRole === 'MANAGER' ? 'Operations Manager' : 'Job Coordinator',
        remarks: approvalRemarks || 'Final review complete; work order closed.',
        timestamp: new Date().toISOString(),
      };
      handleTransition('CLOSED', 'Manager / Job Coordinator completed the final review and closed the job.', audit);
      setApprovalRemarks('');
    }
  };

  const handleQuickCancel = () => {
    // Enforce cancellation criteria
    if (activeRole === 'COWORKER' || (activeRole === 'ENGINEER' && job.status !== 'CANCELLATION_INSPECTION')) {
      setShowCancellationModal(true);
    } else if (activeRole === 'ENGINEER' && job.status === 'CANCELLATION_INSPECTION') {
      const audit = {
        stage: 'CANCELLATION_INSPECTION',
        status: 'VERIFIED',
        actionBy: FACILITY_ROLES[activeRole]?.name,
        actionByRole: 'Lead Site Engineer',
        remarks: approvalRemarks || 'Site inspected. Cancellation verified and forwarded to Coordinator / Manager.',
        timestamp: new Date().toISOString(),
      };
      handleTransition(
        'CANCELLATION_REVIEW',
        'Site Supervisor inspected findings and forwarded cancellation report to Coordinator / Manager',
        audit
      );
      setApprovalRemarks('');
    } else if ((activeRole === 'COORDINATOR' || activeRole === 'MANAGER' || activeRole === 'ADMIN') && job.status === 'CANCELLATION_REVIEW') {
      const audit = {
        stage: 'CANCELLATION_APPROVAL',
        status: 'CANCELLED',
        actionBy: FACILITY_ROLES[activeRole]?.name,
        actionByRole: activeRole === 'MANAGER' ? 'Operations Manager' : 'Job Coordinator',
        remarks: approvalRemarks || 'Management confirmed and authorized work order cancellation.',
        timestamp: new Date().toISOString(),
      };
      handleTransition('CANCELLED', 'Management authorized cancellation. Work order cancelled.', audit);
      setApprovalRemarks('');
    }
  };

  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full shadow-sm flex flex-col overflow-hidden">

      {/* Top Header */}
      <div className="px-3 sm:px-6 py-3 sm:py-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <div className="w-10 h-10 rounded-xl bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-sm shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-neutral-900 dark:text-white truncate">
                {job.jobNo}
              </h2>
              <span className="px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                {job.csrComplaintNo}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${job.priority === 'Emergency' || job.priority === 'Critical'
                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                : job.priority === 'Urgent'
                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                }`}>
                {job.priority} Priority ({job.priorityDays || (job.priority === 'Normal' ? 11 : 3)} Days SLA)
              </span>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
              {job.building} • {job.locationType}: <strong className="text-neutral-900 dark:text-white">{job.flatNumber}</strong> • {job.categoryName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onEditJob && canEditOrDelete && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditJob(job);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              title="Edit Work Order"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Edit</span>
            </button>
          )}
          {onDeleteJob && canEditOrDelete && (
            <button
              type="button"
              onClick={() => {
                onDeleteJob(job);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              title="Delete Work Order"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          )}
          {isTerminal && (
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              title={
                String(job.status || '').toUpperCase() === 'CANCELLED'
                  ? 'Print official Job Cancellation Report'
                  : 'Print official Job Closing Report'
              }
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {String(job.status || '').toUpperCase() === 'CANCELLED'
                  ? 'Print Cancellation Report'
                  : 'Print Closing Report'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Terminal State Read-Only Protection Banner OR Quick Status Controls */}
      {isTerminal ? (
        <div className="px-3 sm:px-6 py-2.5 bg-neutral-100 dark:bg-neutral-950 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 font-medium min-w-0">
            <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              <strong>Terminal State ({currentStatusObj.label}):</strong> This work order is locked and read-only. Only report viewing and official Excel/Print/PDF export are permitted.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                const isCancelled = String(job.status || '').toUpperCase() === 'CANCELLED';
                await exportSnagReportToExcel([job], {
                  onlyCompleted: false,
                  filenamePrefix: `${isCancelled ? 'JobCancelReport' : 'JobCompleteReport'}_${job.jobNo || job.id}`,
                });
              }}
              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
              title="Download auto-filled Building Snag Template Excel report"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>
                {String(job.status || '').toUpperCase() === 'CANCELLED'
                  ? 'Cancel Report Excel'
                  : 'Complete Report Excel'}
              </span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-xs font-bold flex items-center gap-1.5 shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Official Report</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="px-3 sm:px-6 py-2.5 bg-neutral-50 dark:bg-neutral-950/80 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 font-mono flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Update Status:
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* 1. Start */}
            {canTechnicianRunWork && ['SCHEDULED', 'TRAVEL_STARTED', 'ARRIVED'].includes(job.status) && <button
              type="button"
              onClick={handleQuickStart}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${['TRAVEL_STARTED', 'ARRIVED'].includes(job.status)
                ? 'bg-amber-500 text-white shadow-sm ring-2 ring-amber-500/30'
                : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-700'
                }`}
              title="Start Work Order travel and on-site execution"
            >
              <PlayCircle className="w-3.5 h-3.5" />
              <span>Start</span>
            </button>}

            {/* 2. In Progress */}
            {canTechnicianRunWork && ['SCHEDULED', 'ARRIVED', 'WORK_IN_PROGRESS'].includes(job.status) && <button
              type="button"
              onClick={handleQuickInProgress}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${job.status === 'WORK_IN_PROGRESS'
                ? 'bg-orange-500 text-white shadow-sm ring-2 ring-orange-500/30'
                : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-700'
                }`}
              title="Set work active in progress"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>In Progress</span>
            </button>}

            {/* 3. Hold */}
            {canPlaceOnHold && ['WORK_IN_PROGRESS', 'ON_HOLD', 'SCHEDULED', 'ARRIVED'].includes(job.status) && <button
              type="button"
              onClick={handleQuickHold}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${['ON_HOLD', 'NEED_MATERIALS', 'NEED_QUOTATION'].includes(job.status)
                ? 'bg-rose-600 text-white shadow-sm ring-2 ring-rose-500/30'
                : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-700'
                }`}
              title="Place work order on hold (parts, access, or quotation)"
            >
              <PauseCircle className="w-3.5 h-3.5" />
              <span>Hold</span>
            </button>}

            {/* 4. Complete */}
            {canQuickComplete && <button
              type="button"
              onClick={handleQuickComplete}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${['CLOSED', 'COMPLETED', 'WORK_COMPLETED', 'FINAL_CROSS_CHECK'].includes(job.status)
                ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-500/30'
                : 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-emerald-500/30'
                }`}
              title="Complete work order (follows multi-tier verification & sign-off criteria)"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{canSubmitForVerification ? 'Technician Sent' : canStartEngineerReview ? 'Start Site Review' : canVerifyWork ? 'Verify & Forward' : 'Review & Close'}</span>
            </button>}

            {/* 5. Cancelled */}
            {(canRequestCancellation || canFinalizeCancellation) && <button
              type="button"
              onClick={handleQuickCancel}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${['CANCELLED', 'CANCELLATION_INSPECTION', 'CANCELLATION_REVIEW'].includes(job.status)
                ? 'bg-neutral-700 text-white shadow-sm ring-2 ring-neutral-500/30'
                : 'bg-white dark:bg-neutral-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-500/30'
                }`}
              title="Cancel work order (follows technician report -> supervisor inspection -> manager authorization criteria)"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>Cancelled</span>
            </button>}
          </div>
        </div>
      )}

      {/* Role-based workflow route, kept visible on mobile so the current review owner is clear. */}
      <section className="px-3 sm:px-6 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shrink-0 space-y-2.5" aria-label="Work order workflow">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[11px] font-bold uppercase tracking-wider font-mono text-neutral-500 dark:text-neutral-400">Work Order Route</h3>
          <p className="text-[11px] text-right text-neutral-600 dark:text-neutral-300">
            {reviewOwner ? <><span className="font-semibold">Review owner:</span> {reviewOwner}</> : `Current status: ${currentStatusObj.label}`}
          </p>
        </div>
        <div className="overflow-x-auto pb-1">
          <ol className="flex min-w-max gap-2" aria-label="Work order dispatch route">
            {[
              '1. Manager / Job Coordinator',
              '2. Site Engineer / Supervisor',
              '3. Technician',
            ].map((label, index) => {
              const step = index + 1;
              const routeStep = ['NEW', ...managementReviewStatuses].includes(job.status)
                ? 1
                : ['ASSIGNED_TO_ENGINEER', 'ENGINEER_ACCEPTED', 'ENGINEER_VERIFICATION'].includes(job.status)
                  ? 2
                  : 3;
              const complete = workflowComplete || step < routeStep;
              const current = !workflowComplete && step === routeStep;
              return (
                <li key={label} aria-current={current ? 'step' : undefined}
                  className={`flex items-center gap-2 min-w-[165px] px-2.5 py-2 rounded-lg border text-[10px] font-semibold ${current
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : complete
                      ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300'
                      : 'border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-500'
                    }`}>
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[10px] ${current ? 'bg-emerald-600 text-white' : complete ? 'bg-emerald-600 text-white' : 'bg-neutral-200 dark:bg-neutral-800'}`}>
                    {complete ? '✓' : step}
                  </span>
                  <span className="whitespace-nowrap">{label}</span>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Work Completion Verification (1 -> 2 -> 3) */}
        <div className="pt-1 border-t border-neutral-100 dark:border-neutral-800/80">
          <h4 className="text-[10px] font-bold uppercase tracking-wider font-mono text-neutral-500 dark:text-neutral-400 mb-1.5">
            Work Completion Verification
          </h4>
          <div className="overflow-x-auto pb-1">
            <ol className="flex min-w-max gap-2" aria-label="Three-stage work completion verification">
              {[
                '1. Technician Sent (Work Finished)',
                '2. Site Engineer / Supervisor Verify',
                '3. Manager / Coordinator Review & Close',
              ].map((label, index) => {
                const step = index + 1;
                const complete = workflowComplete || (workflowStep > 0 && step < workflowStep);
                const current = !workflowComplete && step === workflowStep;
                return (
                  <li key={label} aria-current={current ? 'step' : undefined}
                    className={`flex items-center gap-2 min-w-[165px] px-2.5 py-2 rounded-lg border text-[10px] font-semibold ${current
                      ? 'border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                      : complete
                        ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300'
                        : 'border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-500'
                      }`}>
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[10px] ${current ? 'bg-indigo-600 text-white' : complete ? 'bg-emerald-600 text-white' : 'bg-neutral-200 dark:bg-neutral-800'}`}>
                      {complete ? '✓' : step}
                    </span>
                    <span className="whitespace-nowrap">{label}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      {/* Role Action Command Banner (Dynamic by Role) */}
      {!isTerminal && (
        <div className="px-3 sm:px-6 py-3 bg-gradient-to-r from-emerald-900/20 via-neutral-900/10 to-indigo-900/20 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">
              Signed-in role:
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono text-[11px] font-bold">
              {FACILITY_ROLES[activeRole]?.name || activeRole}
            </span>
            <span className="text-xs text-neutral-400 hidden md:inline">
              | Current Status: <strong className="text-emerald-600 dark:text-emerald-400">{currentStatusObj.label}</strong>
            </span>
          </div>

          {/* Action buttons mapped to active role permissions */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Optional Inspection / Review Remarks Input */}
            {['UNDER_REVIEW', 'ENGINEER_VERIFICATION', 'COORDINATOR_REVIEW', 'MANAGER_APPROVAL', 'CANCELLATION_INSPECTION', 'CANCELLATION_REVIEW'].includes(job.status) && (
              <input
                type="text"
                placeholder="Optional inspection / verification / cancellation notes..."
                value={approvalRemarks}
                onChange={(e) => setApprovalRemarks(e.target.value)}
                className="px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white w-full sm:w-64 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            )}

            {/* Coworker / Technician Action Buttons */}
            {(activeRole === 'COWORKER' || activeRole === 'ADMIN') && (
              <>
                {job.status === 'SCHEDULED' && (
                  <button
                    onClick={() => handleTransition('TRAVEL_STARTED', 'Technician departed for site location')}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                  >
                    <span>🚗 Start Travel</span>
                  </button>
                )}
                {job.status === 'TRAVEL_STARTED' && (
                  <button
                    onClick={() => handleTransition('ARRIVED', 'Technician arrived at site')}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                  >
                    <span>📍 Mark Arrived</span>
                  </button>
                )}
                {['ARRIVED', 'SCHEDULED', 'NEW', 'ASSIGNED_TO_ENGINEER', 'ENGINEER_ACCEPTED', 'COWORKER_ASSIGNED', 'COWORKER_ACCEPTED'].includes(job.status) && (
                  <button
                    onClick={() => handleTransition('WORK_IN_PROGRESS', 'Commenced on-site diagnostics and repair')}
                    className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                  >
                    <span>⚡ Start Work</span>
                  </button>
                )}
                {['WORK_IN_PROGRESS', 'ARRIVED', 'COWORKER_ASSIGNED', 'COWORKER_ACCEPTED'].includes(job.status) && (
                  <>
                    <button
                      onClick={() => handleTransition('UNDER_REVIEW', 'Technician finished site work and notified assigned Supervisor / Engineer for verification')}
                      className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                      title="Mark site work finished and notify assigned Supervisor / Site Engineer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Work Finished — Notify Supervisor / Eng</span>
                    </button>
                    <button
                      onClick={() => setShowHoldModal(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      title="Temporarily pause work on site (parts/access pending)"
                    >
                      <PauseCircle className="w-3.5 h-3.5" />
                      <span>Put On Hold</span>
                    </button>
                    <button
                      onClick={() => setShowCancellationModal(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      title="Report site issue and submit cancellation report to Supervisor"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Submit Cancellation Report</span>
                    </button>
                  </>
                )}
                {job.status === 'ON_HOLD' && (
                  <>
                    <button
                      onClick={() => handleTransition('WORK_IN_PROGRESS', 'Resumed work order from On Hold status')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>Resume Work</span>
                    </button>
                    <button
                      onClick={() => setShowCancellationModal(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Submit Cancellation Report</span>
                    </button>
                  </>
                )}
              </>
            )}

            {/* Engineer / Supervisor Verification & Cancellation Inspection Actions */}
            {(activeRole === 'ENGINEER' || activeRole === 'ADMIN') && (
              <>
                {['UNDER_REVIEW', 'ENGINEER_VERIFICATION'].includes(job.status) && (
                  <>
                    {job.status === 'UNDER_REVIEW' && (
                      <button
                        onClick={() => handleTransition('ENGINEER_VERIFICATION', 'Site engineer / supervisor started reviewing the technician submission and before / after photos')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Start Review</span>
                      </button>
                    )}
                    <button
                      onClick={() => {
                        const audit = {
                          stage: 'ENGINEER_VERIFICATION',
                          status: 'VERIFIED',
                          actionBy: FACILITY_ROLES[activeRole]?.name,
                          actionByRole: 'Lead Site Engineer / Supervisor',
                          remarks: approvalRemarks || 'Work verified complete on site and forwarded to Coordinator / Manager.',
                          timestamp: new Date().toISOString(),
                        };
                        handleTransition('COORDINATOR_REVIEW', 'Supervisor / Engineer verified work complete and sent status to Coordinator / Manager', audit);
                        setApprovalRemarks('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Verify Complete & Send to Coordinator / Manager</span>
                    </button>
                    <button
                      onClick={() => {
                        handleTransition('WORK_IN_PROGRESS', `Supervisor / Engineer marked not complete — rework requested: ${approvalRemarks || 'Please verify site execution'}`);
                        setApprovalRemarks('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Not Complete — Request Rework</span>
                    </button>
                  </>
                )}

                {job.status === 'CANCELLATION_INSPECTION' && (
                  <>
                    <button
                      onClick={() => {
                        const audit = {
                          stage: 'CANCELLATION_INSPECTION',
                          status: 'VERIFIED',
                          actionBy: FACILITY_ROLES[activeRole]?.name,
                          actionByRole: 'Lead Site Engineer',
                          remarks: approvalRemarks || 'Site inspected. Cancellation findings verified and forwarded to Coordinator / Manager.',
                          timestamp: new Date().toISOString(),
                        };
                        handleTransition('CANCELLATION_REVIEW', 'Site Supervisor inspected findings and forwarded cancellation report to Coordinator / Manager', audit);
                        setApprovalRemarks('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Inspect Site & Forward Cancellation to Manager</span>
                    </button>
                    <button
                      onClick={() => {
                        handleTransition('WORK_IN_PROGRESS', `Supervisor rejected cancellation: ${approvalRemarks || 'Site issue resolved; proceed with work'}`);
                        setApprovalRemarks('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reject Cancellation & Resume Work</span>
                    </button>
                  </>
                )}
              </>
            )}

            {/* Manager / Job Coordinator final review and closure */}
            {(['COORDINATOR', 'MANAGER', 'ADMIN', 'GROUP_CREATOR'].includes(activeRole)) && managementReviewStatuses.includes(job.status) && (
              <button
                onClick={() => {
                  const audit = {
                    stage: 'COORDINATOR_REVIEW',
                    status: 'APPROVED',
                    actionBy: FACILITY_ROLES[activeRole]?.name,
                    actionByRole: activeRole === 'MANAGER' ? 'Operations Manager' : 'Job Coordinator',
                    remarks: approvalRemarks || 'Final review complete; work order closed.',
                    timestamp: new Date().toISOString(),
                  };
                  handleTransition('CLOSED', 'Manager / Job Coordinator completed the final review and closed the job.', audit);
                  setApprovalRemarks('');
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <FileCheck className="w-3.5 h-3.5" />
                <span>Review & Close Job</span>
              </button>
            )}

            {/* Coordinator & Manager Final Cancellation Review Actions */}
            {(activeRole === 'COORDINATOR' || activeRole === 'MANAGER' || activeRole === 'ADMIN') && job.status === 'CANCELLATION_REVIEW' && (
              <>
                <button
                  onClick={() => {
                    const audit = {
                      stage: 'CANCELLATION_APPROVAL',
                      status: 'CANCELLED',
                      actionBy: FACILITY_ROLES[activeRole]?.name,
                      actionByRole: activeRole === 'MANAGER' ? 'Operations Manager' : 'Job Coordinator',
                      remarks: approvalRemarks || 'Management confirmed and authorized work order cancellation.',
                      timestamp: new Date().toISOString(),
                    };
                    handleTransition('CANCELLED', 'Job Coordinator / Manager authorized cancellation. Work order cancelled.', audit);
                    setApprovalRemarks('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Authorize & Finalize Cancellation</span>
                </button>
                <button
                  onClick={() => {
                    handleTransition('WORK_IN_PROGRESS', `Management declined cancellation: ${approvalRemarks || 'Work order returned for site execution'}`);
                    setApprovalRemarks('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Decline Cancellation & Return to Work</span>
                </button>
              </>
            )}

            {/* Direct Admin Overrides */}
            {activeRole === 'ADMIN' && job.status !== 'CLOSED' && job.status !== 'CANCELLED' && (
              <div className="flex items-center gap-1 pl-2 border-l border-neutral-300 dark:border-neutral-700">
                <button
                  onClick={() => handleTransition('CLOSED', 'Direct administrative closure')}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 text-xs font-medium"
                  title="Super Admin direct close"
                >
                  Admin Close
                </button>
                <button
                  onClick={() => {
                    const reason = window.prompt('Enter administrative cancellation reason:', 'Direct admin cancellation');
                    if (reason) {
                      handleTransition('CANCELLED', `Administrative cancellation: ${reason}`);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-400 text-xs font-medium"
                  title="Super Admin direct cancel"
                >
                  Admin Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="px-3 sm:px-6 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-3 sm:gap-6 text-xs font-semibold shrink-0 overflow-x-auto">
        {[
          { id: 'overview', label: 'Work Order Details' },
          { id: 'execution', label: 'Site Execution & Diagnostics' },
          { id: 'photos', label: `Photographic Evidence (${(job.beforePhotos?.length || 0) + (job.afterPhotos?.length || 0)})` },
          ...(hasFacilityPermission(activeRole, 'MANAGE_QUOTATIONS')
            ? [{ id: 'quotation', label: job.quotation ? `Quotation (AED ${job.quotation.totalAmount})` : 'Quotation' }]
            : []),
          { id: 'audit', label: `Quality & Approvals (${job.approvalHistory?.length || 0})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`py-3 border-b-2 transition-colors ${activeTab === t.id
              ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
              : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
              }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Body Content */}
      <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6">

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Left Column: Complaint Details */}
            <div className="md:col-span-2 space-y-4">
              {/* Cancellation Request & Review Report Banner if active/recorded */}
              {job.cancellationReport && (
                <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 dark:bg-rose-950/20 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      <h4 className="text-xs font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wider font-mono">
                        Cancellation Review Pipeline & Field Report
                      </h4>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                      {currentStatusObj.label}
                    </span>
                  </div>
                  <div className="text-xs text-neutral-800 dark:text-neutral-200">
                    <strong>Reported Reason:</strong> <span className="font-semibold text-rose-700 dark:text-rose-400">{job.cancellationReport.reason}</span>
                  </div>
                  <div className="text-xs text-neutral-700 dark:text-neutral-300 bg-white/60 dark:bg-neutral-900/60 p-2.5 rounded-lg border border-rose-500/20">
                    <strong>Technician Findings:</strong> {job.cancellationReport.findings}
                  </div>
                  {job.cancellationReport.photoUrl && (
                    <div className="pt-1">
                      <span className="text-[11px] text-neutral-500 font-mono block mb-1">Attached Evidence:</span>
                      <img
                        src={job.cancellationReport.photoUrl}
                        alt="Cancellation Evidence"
                        className="h-28 rounded-lg object-cover border border-neutral-200 dark:border-neutral-700"
                      />
                    </div>
                  )}
                  <div className="text-[11px] text-neutral-500 font-mono flex items-center justify-between pt-1 border-t border-rose-500/20">
                    <span>Submitted By: {job.cancellationReport.submittedBy}</span>
                    <span>{new Date(job.cancellationReport.submittedAt).toLocaleString()}</span>
                  </div>
                </div>
              )}

              {/* On Hold Status Alert */}
              {job.status === 'ON_HOLD' && (
                <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 dark:bg-amber-950/20 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <PauseCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <div>
                      <h4 className="text-xs font-bold text-amber-800 dark:text-amber-300">
                        Work Order Currently On Hold
                      </h4>
                      <p className="text-[11px] text-amber-700/80 dark:text-amber-400/80">
                        {job.notes?.find((n) => n.includes('On Hold')) || 'Execution paused pending spare parts, resident access, or management quotation.'}
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/20 text-amber-800 dark:text-amber-300">
                    Paused
                  </span>
                </div>
              )}

              {/* Under Review Status Alert */}
              {job.status === 'UNDER_REVIEW' && (
                <div className="p-3.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 dark:bg-indigo-950/20 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Eye className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <div>
                      <h4 className="text-xs font-bold text-indigo-800 dark:text-indigo-300">
                        Work Order Currently Under Review
                      </h4>
                      <p className="text-[11px] text-indigo-700/80 dark:text-indigo-400/80">
                        {job.notes?.find((n) => n.includes('Under Review')) || 'Work order is undergoing technical, diagnostic, or administrative assessment.'}
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-500/20 text-indigo-800 dark:text-indigo-300 border border-indigo-500/30">
                    Under Review
                  </span>
                </div>
              )}

              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-3">
                <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono">
                  Complaint & Problem Scope
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-2 border-b border-neutral-200 dark:border-neutral-800 text-xs">
                  <div>
                    <span className="text-[11px] text-neutral-400 font-mono block">Complaint Category:</span>
                    <span className="font-semibold text-neutral-900 dark:text-white">
                      {job.categoryName || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-neutral-400 font-mono block">Subcategory / Problem:</span>
                    <span className="font-semibold text-neutral-900 dark:text-white">
                      {job.problemName || '-'}
                    </span>
                  </div>
                </div>
                <div>
                  <span className="text-[11px] text-neutral-400 font-mono">Services Detail:</span>
                  <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200 mt-0.5 leading-relaxed">
                    {job.servicesDetail}
                  </p>
                </div>
                {job.contractorNotes && (
                  <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                    <span className="text-[11px] text-neutral-400 font-mono">Contractor Notes:</span>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300 italic mt-0.5">
                      "{job.contractorNotes}"
                    </p>
                  </div>
                )}
                {job.specialInstructions && (
                  <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-xs">
                    <strong>Special Instructions:</strong> {job.specialInstructions}
                  </div>
                )}
              </div>

              {/* Team Allocations */}
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono">
                    Assigned Personnel & Coordination
                  </h3>
                  {!isTerminal &&
                    (hasFacilityPermission(activeRole, 'ASSIGN_COWORKER') ||
                      hasFacilityPermission(activeRole, 'ASSIGN_ENGINEER')) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAssignEngineerId(job.engineerId || supervisors[0]?.id || '');
                          setAssignTechIds((job.assignedCoworkers || []).map((c) => String(c.id || c)));
                          setIsAssigningTeam(!isAssigningTeam);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 border border-emerald-600/20 text-[11px] font-bold flex items-center gap-1 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{isAssigningTeam ? 'Cancel' : 'Assign / Update Team'}</span>
                      </button>
                    )}
                </div>

                {isAssigningTeam ? (
                  <div className="p-3.5 rounded-xl bg-white dark:bg-neutral-900 border border-emerald-500/30 space-y-3">
                    {canAssignEngineer ? <div>
                      <label className="block text-[11px] text-neutral-500 font-mono mb-1">
                        Lead Site Engineer / Supervisor:
                      </label>
                      <select
                        value={assignEngineerId}
                        onChange={(e) => setAssignEngineerId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs text-neutral-900 dark:text-white font-medium"
                      >
                        <option value="">-- Select Site Engineer --</option>
                        {supervisors
                          .filter((s) => (s.role || '').toUpperCase().includes('ENGINEER'))
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.role || 'ENGINEER'})
                            </option>
                          ))}
                      </select>
                    </div> : <div className="text-xs text-neutral-600 dark:text-neutral-300">
                      Lead Site Engineer / Supervisor: <strong>{job.engineerName || 'Pending manager/coordinator assignment'}</strong>
                    </div>}

                    {canAssignCoworkers && <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] text-neutral-500 font-mono">
                          Assign Field Technicians (Coworkers):
                        </label>
                        <input
                          type="text"
                          value={assignTechSearch}
                          onChange={(e) => setAssignTechSearch(e.target.value)}
                          placeholder="Filter technicians..."
                          className="px-2 py-1 text-[11px] rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-white w-36"
                        />
                      </div>
                      {coworkers.length === 0 ? (
                        <p className="text-[11px] text-neutral-400 italic">
                          No technicians found in user_roles. Add technicians in Team Roster.
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto p-1">
                          {coworkers
                            .filter((cw) => {
                              if (!assignTechSearch.trim()) return true;
                              const s = assignTechSearch.toLowerCase();
                              return (
                                cw.name?.toLowerCase().includes(s) ||
                                cw.trade?.toLowerCase().includes(s)
                              );
                            })
                            .map((cw) => {
                              const selected = assignTechIds.includes(String(cw.id));
                              return (
                                <button
                                  key={cw.id}
                                  type="button"
                                  onClick={() =>
                                    setAssignTechIds((prev) =>
                                      prev.includes(String(cw.id))
                                        ? prev.filter((id) => id !== String(cw.id))
                                        : [...prev, String(cw.id)]
                                    )
                                  }
                                  className={`p-2 rounded-lg border text-left transition-all ${selected
                                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold'
                                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-600 dark:text-neutral-400'
                                    }`}
                                >
                                  <span className="block text-xs truncate">{cw.name}</span>
                                  <span className="block text-[10px] opacity-75 font-mono truncate">
                                    {cw.trade || 'Technician'}
                                  </span>
                                </button>
                              );
                            })}
                        </div>
                      )}
                    </div>}

                    <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notifyAssignedViaTelegram}
                        onChange={(e) => setNotifyAssignedViaTelegram(e.target.checked)}
                        className="w-3.5 h-3.5 rounded text-emerald-600"
                      />
                      <span>Send Telegram Bot private notification to assigned staff</span>
                    </label>

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsAssigningTeam(false)}
                        className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-600 dark:text-neutral-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveTeamAssignment}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Send className="w-3 h-3" />
                        <span>Save Assignment & Notify</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-[11px] text-neutral-400 block font-mono">Lead Site Engineer:</span>
                      <span className="font-semibold text-neutral-900 dark:text-white block mt-0.5">
                        {job.engineerName || 'Pending Assignment'}
                      </span>
                      {job.engineerPhone && (
                        <span className="text-neutral-500 text-[11px] flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3" /> {job.engineerPhone}
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-[11px] text-neutral-400 block font-mono">Created By / Dispatch Coordinator:</span>
                      <span className="font-semibold text-neutral-900 dark:text-white block mt-0.5">
                        {job.createdBy || job.coordinatorName || job.statusHistory?.[0]?.userName || 'System User'}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-[11px] text-neutral-400 block font-mono">Assigned Field Technicians (Coworkers):</span>
                      <div className="flex flex-wrap gap-2 mt-1.5">
                        {(job.assignedCoworkers || []).length > 0 ? (
                          job.assignedCoworkers.map((cw, i) => (
                            <span key={i} className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold text-xs flex items-center gap-1.5">
                              <User className="w-3 h-3" />
                              {cw.name || cw} {cw.trade ? `(${cw.trade})` : ''}
                            </span>
                          ))
                        ) : (
                          <span className="text-neutral-400 italic text-xs">No field technicians assigned yet</span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Site & Client Metadata */}
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-3">
                <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono">
                  Site & Location
                </h3>
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-neutral-400 block font-mono text-[11px]">Cluster:</span>
                    <span className="font-semibold text-neutral-900 dark:text-white">{job.clusterName || 'Cluster 2'}</span>
                  </div>
                  <div>
                    <span className="text-neutral-400 block font-mono text-[11px]">Building:</span>
                    <span className="font-semibold text-neutral-900 dark:text-white">{job.building}</span>
                  </div>
                  <div>
                    <span className="text-neutral-400 block font-mono text-[11px]">Location Scope:</span>
                    <span className="font-semibold text-neutral-900 dark:text-white">
                      {job.locationType}: {job.flatNumber}
                    </span>
                  </div>
                  {job.floor && (
                    <div>
                      <span className="text-neutral-400 block font-mono text-[11px]">Floor:</span>
                      <span className="font-semibold text-neutral-900 dark:text-white">{job.floor}</span>
                    </div>
                  )}
                  <div>
                    <span className="text-neutral-400 block font-mono text-[11px]">Scheduled Visit:</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {job.scheduledVisitDate || 'Pending Schedule'} {job.scheduledVisitTime ? `at ${job.scheduledVisitTime}` : ''}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-3">
                <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono">
                  Client / Resident
                </h3>
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-neutral-400 block font-mono text-[11px]">Name:</span>
                    <span className="font-semibold text-neutral-900 dark:text-white">{job.clientName || 'Valued Resident'}</span>
                  </div>
                  {job.clientPhone && (
                    <div className="flex items-center gap-1 text-neutral-600 dark:text-neutral-300">
                      <Phone className="w-3 h-3 text-neutral-400" />
                      <span>{job.clientPhone}</span>
                    </div>
                  )}
                  {job.clientEmail && (
                    <div className="flex items-center gap-1 text-neutral-600 dark:text-neutral-300 truncate">
                      <Mail className="w-3 h-3 text-neutral-400" />
                      <span className="truncate">{job.clientEmail}</span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex justify-between">
                    <span className="text-neutral-400 font-mono text-[11px]">Contract:</span>
                    <span className="font-bold text-neutral-700 dark:text-neutral-300">{job.complaintType}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: EXECUTION & DIAGNOSTICS */}
        {activeTab === 'execution' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Field Notes & Materials */}
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono">
                    Operational Remarks & Notes ({job.notes?.length || 0})
                  </h3>
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {(job.notes || []).length > 0 ? (
                    job.notes.map((n, i) => (
                      <div key={i} className="p-2.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200/60 dark:border-neutral-800/60 text-xs text-neutral-700 dark:text-neutral-300">
                        <span className="text-[10px] text-emerald-500 font-bold block mb-0.5">#{i + 1} Update:</span>
                        {n}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-neutral-400 italic">No notes logged yet.</p>
                  )}
                </div>
                {!isTerminal && hasFacilityPermission(activeRole, 'ADD_NOTES') && (
                  <form onSubmit={handleAddNote} className="flex gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                    <input
                      type="text"
                      placeholder="Add diagnostic finding or site update..."
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shrink-0"
                    >
                      Add Note
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Client E-Signature (Direct Sign or Upload Sign) */}
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono">
                    Client E-Signature
                  </h3>
                  {job.signature && !isTerminal && hasFacilityPermission(activeRole, 'CAPTURE_SIGNATURE') && (
                    <button
                      type="button"
                      onClick={() => setShowSignaturePad(true)}
                      className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      Replace Signature
                    </button>
                  )}
                </div>

                {job.signature ? (
                  <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 space-y-2">
                    <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold text-xs">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Client E-Signature Saved</span>
                    </div>
                    {typeof job.signature.signatureData === 'string' && job.signature.signatureData.startsWith('data:image/') && (
                      <div className="p-2 rounded-lg bg-white border border-emerald-200 inline-block">
                        <img
                          src={job.signature.signatureData}
                          alt="Client E-Signature"
                          className="max-h-24 w-auto object-contain"
                        />
                      </div>
                    )}
                    <p className="text-xs text-neutral-700 dark:text-neutral-300">
                      Signed by: <strong>{job.signature.clientName}</strong>
                    </p>
                    <p className="text-[11px] font-mono text-neutral-400">
                      Timestamp: {new Date(job.signature.timestamp).toLocaleString()}
                    </p>
                  </div>
                ) : (
                  <div className="text-center py-6 space-y-3">
                    <p className="text-xs text-neutral-500">
                      Add client e-signature (draw directly or upload signature image) for completion &amp; report.
                    </p>
                    {!isTerminal && hasFacilityPermission(activeRole, 'CAPTURE_SIGNATURE') && (
                      <button
                        type="button"
                        onClick={() => setShowSignaturePad(true)}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-sm"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>Add E-Signature</span>
                      </button>
                    )}
                  </div>
                )}

                {/* E-Sign Pad / Upload Modal */}
                {showSignaturePad && (
                  <div className="mt-3 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/20 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-neutral-900 dark:text-white">
                        Client E-Signature
                      </h4>
                      <div className="flex rounded-lg border border-neutral-300 dark:border-neutral-700 overflow-hidden text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setSignatureMode('draw')}
                          className={`px-2.5 py-1 ${signatureMode === 'draw' ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300'}`}
                        >
                          Direct Sign
                        </button>
                        <button
                          type="button"
                          onClick={() => setSignatureMode('upload')}
                          className={`px-2.5 py-1 ${signatureMode === 'upload' ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300'}`}
                        >
                          Upload Sign
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      placeholder="Client / Signatory Full Name"
                      value={clientSignName}
                      onChange={(e) => setClientSignName(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs text-neutral-900 dark:text-white focus:outline-none"
                    />

                    {signatureMode === 'draw' ? (
                      <div className="space-y-2">
                        <div className="rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 bg-white overflow-hidden">
                          <canvas
                            ref={signatureCanvasRef}
                            width={420}
                            height={150}
                            onPointerDown={handleCanvasPointerDown}
                            onPointerMove={handleCanvasPointerMove}
                            onPointerUp={handleCanvasPointerUp}
                            onPointerLeave={handleCanvasPointerUp}
                            className="w-full h-36 touch-none cursor-crosshair block"
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-neutral-500">Draw signature above</span>
                          <button
                            type="button"
                            onClick={clearSignatureCanvas}
                            className="text-rose-600 hover:underline font-semibold"
                          >
                            Clear Pad
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <label className="flex flex-col items-center justify-center gap-1.5 p-4 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 cursor-pointer hover:border-emerald-500">
                          <Upload className="w-5 h-5 text-emerald-600" />
                          <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                            Click to upload signature image (PNG / JPG)
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleSignatureFileUpload}
                            className="hidden"
                          />
                        </label>
                        {uploadedSignData && (
                          <div className="p-2 rounded-lg bg-white border border-neutral-200 inline-block">
                            <img
                              src={uploadedSignData}
                              alt="Uploaded Signature Preview"
                              className="max-h-24 w-auto object-contain"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSignaturePad(false)}
                        className="px-3 py-1 rounded text-xs text-neutral-500 hover:text-neutral-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmSignature}
                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded"
                      >
                        Save E-Signature
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Status Timeline History */}
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-3">
                <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono">
                  Lifecycle Audit Trail
                </h3>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {(job.statusHistory || []).map((sh, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold text-neutral-900 dark:text-white">
                          {sh.status.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[10px] text-neutral-400 ml-1.5 font-mono">
                          by {sh.userName} • {new Date(sh.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {sh.notes && (
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {sh.notes}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PHOTOS */}
        {activeTab === 'photos' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                  Photographic Evidence (Before & After)
                </h3>
                <p className="text-xs text-neutral-500">
                  Technician site inspection photos and verified completion evidence.
                </p>
              </div>
              {!isTerminal && hasFacilityPermission(activeRole, 'UPLOAD_PHOTOS') && (
                <button
                  onClick={() => setShowPhotoUpload(true)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Attach Photo</span>
                </button>
              )}
            </div>

            {showPhotoUpload && (
              <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/20 space-y-3">
                <h4 className="text-xs font-bold text-neutral-900 dark:text-white">
                  Attach Photo Evidence (Upload File or Paste Link)
                </h4>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-1.5 text-xs text-neutral-700 dark:text-neutral-300 font-semibold cursor-pointer">
                    <input
                      type="radio"
                      checked={photoType === 'Before'}
                      onChange={() => setPhotoType('Before')}
                    />
                    <span>Before Photo (Inspection / Problem)</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-neutral-700 dark:text-neutral-300 font-semibold cursor-pointer">
                    <input
                      type="radio"
                      checked={photoType === 'After'}
                      onChange={() => setPhotoType('After')}
                    />
                    <span>After Photo (Completed Repair)</span>
                  </label>
                </div>

                {/* File Attachment Picker */}
                <label className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed border-emerald-300 dark:border-emerald-800 bg-white/80 dark:bg-neutral-900/80 hover:border-emerald-500 cursor-pointer transition-colors text-center gap-1.5">
                  <Upload className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                    {isReadingPhotos ? 'Processing selected photos...' : 'Click to choose photo files from device'}
                  </span>
                  <span className="text-[11px] text-neutral-400 font-mono">
                    Supports JPG, PNG, WEBP (multiple files supported)
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoFileChange}
                    className="hidden"
                  />
                </label>

                {/* Preview of Attached Files */}
                {attachedPhotos.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {attachedPhotos.map((item, idx) => (
                      <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800">
                        <img
                          src={item.dataUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAttachedPhotos((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute top-1 right-1 p-0.5 rounded-full bg-black/70 text-white hover:bg-rose-600 transition-colors"
                          title="Remove"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Optional Photo URL Input */}
                <div>
                  <label className="block text-[11px] text-neutral-500 font-mono mb-1">
                    Or paste image URL (Optional):
                  </label>
                  <input
                    type="url"
                    placeholder="https://... (optional image URL)"
                    value={photoUrlInput}
                    onChange={(e) => setPhotoUrlInput(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs text-neutral-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowPhotoUpload(false);
                      setAttachedPhotos([]);
                      setPhotoUrlInput('');
                    }}
                    className="px-3 py-1.5 text-xs text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isReadingPhotos || (attachedPhotos.length === 0 && !photoUrlInput.trim())}
                    onClick={handleAddPhoto}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors"
                  >
                    Save Photo{attachedPhotos.length > 1 ? `s (${attachedPhotos.length})` : ''}
                  </button>
                </div>
              </div>
            )}

            {/* Photo Galleries */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Before Photos */}
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-neutral-900 dark:text-white uppercase font-mono">
                    Before Photos ({job.beforePhotos?.length || 0})
                  </h4>
                  <span className="text-[10px] text-amber-600 font-bold">PRE-REPAIR EVIDENCE</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {(job.beforePhotos || []).length > 0 ? (
                    job.beforePhotos.map((src, i) => (
                      <div key={i} className="aspect-video rounded-lg overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-neutral-200 dark:bg-neutral-800 group relative">
                        <img
                          src={src}
                          alt={`Before ${i + 1}`}
                          className="w-full h-full object-cover transition-transform group-hover:scale-105"
                        />
                        {!isTerminal && hasFacilityPermission(activeRole, 'UPLOAD_PHOTOS') && (
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto('beforePhotos', i)}
                            className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 hover:bg-rose-600 transition-all"
                            title="Delete photo"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="col-span-2 py-8 text-center text-neutral-400 text-xs italic">
                      No before photos uploaded yet.
                    </div>
                  )}
                </div>
              </div>

              {/* After Photos */}
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-neutral-900 dark:text-white uppercase font-mono">
                    After Photos ({job.afterPhotos?.length || 0})
                  </h4>
                  <span className="text-[10px] text-emerald-600 font-bold">COMPLETION EVIDENCE</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {(job.afterPhotos || []).length > 0 ? (
                    job.afterPhotos.map((src, i) => (
                      <div key={i} className="aspect-video rounded-lg overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-neutral-200 dark:bg-neutral-800 group relative">
                        <img
                          src={src}
                          alt={`After ${i + 1}`}
                          className="w-full h-full object-cover transition-transform group-hover:scale-105"
                        />
                        {!isTerminal && hasFacilityPermission(activeRole, 'UPLOAD_PHOTOS') && (
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto('afterPhotos', i)}
                            className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 hover:bg-rose-600 transition-all"
                            title="Delete photo"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="col-span-2 py-8 text-center text-neutral-400 text-xs italic">
                      No after photos uploaded yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: QUOTATION */}
        {activeTab === 'quotation' && hasFacilityPermission(activeRole, 'MANAGE_QUOTATIONS') && (
          <div className="space-y-4">
            {job.quotation ? (
              <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                  <div>
                    <span className="text-[11px] font-mono text-neutral-400">Official Quotation ID:</span>
                    <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                      {job.quotation.id} • {job.quotation.description}
                    </h3>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${job.quotation.status === 'APPROVED'
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                    : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                    }`}>
                    {job.quotation.status.replace(/_/g, ' ')}
                  </span>
                </div>

                {/* Line Items Table */}
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-400 font-mono">
                      <th className="pb-2">Description</th>
                      <th className="pb-2 text-center">Qty</th>
                      <th className="pb-2 text-right">Unit Price</th>
                      <th className="pb-2 text-right">Labour</th>
                      <th className="pb-2 text-right">VAT (5%)</th>
                      <th className="pb-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {(job.quotation.items || []).map((item, idx) => (
                      <tr key={idx} className="py-2 text-neutral-800 dark:text-neutral-200">
                        <td className="py-2 font-medium">{item.description}</td>
                        <td className="py-2 text-center">{item.quantity}</td>
                        <td className="py-2 text-right">AED {item.unitPrice}</td>
                        <td className="py-2 text-right">AED {item.labourCharges}</td>
                        <td className="py-2 text-right">AED {((item.unitPrice * item.quantity + item.labourCharges) * 0.05).toFixed(2)}</td>
                        <td className="py-2 text-right font-bold">AED {item.total || (item.unitPrice * item.quantity + item.labourCharges) * 1.05}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Quotation Summary */}
                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex justify-end">
                  <div className="w-64 space-y-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                    <div className="flex justify-between">
                      <span>Materials Subtotal:</span>
                      <span>AED {job.quotation.subtotal}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Labour Total:</span>
                      <span>AED {job.quotation.labourTotal}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>UAE VAT (5%):</span>
                      <span>AED {job.quotation.vatAmount}</span>
                    </div>
                    <div className="flex justify-between text-sm font-bold text-neutral-900 dark:text-white pt-1 border-t border-neutral-200 dark:border-neutral-800">
                      <span>Grand Total:</span>
                      <span className="text-emerald-600 dark:text-emerald-400">AED {job.quotation.totalAmount}</span>
                    </div>
                  </div>
                </div>

                {/* Manager / Coordinator Approval for Quotation */}
                {hasFacilityPermission(activeRole, 'APPROVE_QUOTATION') && job.quotation.status === 'PENDING_APPROVAL' && (
                  <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                    <span className="text-xs text-neutral-500">
                      Managerial authorization required to execute quotation items.
                    </span>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          const updatedJob = {
                            ...job,
                            quotation: {
                              ...job.quotation,
                              status: 'APPROVED',
                              approvedBy: FACILITY_ROLES[activeRole]?.name,
                              approvedAt: new Date().toISOString(),
                            },
                            notes: [...(job.notes || []), `Quotation ${job.quotation.id} APPROVED by ${FACILITY_ROLES[activeRole]?.name}`],
                            updatedAt: new Date().toISOString(),
                          };
                          onUpdateJob(updatedJob);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        Approve Quotation
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-8 text-center border border-dashed border-neutral-300 dark:border-neutral-700 rounded-xl space-y-3">
                <FileText className="w-8 h-8 text-neutral-400 mx-auto" />
                <p className="text-xs text-neutral-500">
                  No quotation has been attached to this work order yet.
                </p>
                <button
                  onClick={() => onOpenQuotation && onOpenQuotation(job)}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Work Order Quotation</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: AUDIT & QUALITY APPROVALS */}
        {activeTab === 'audit' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-4">
              <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider font-mono">
                Multi-Tier Quality Assurance History
              </h3>

              {(job.approvalHistory || []).length > 0 ? (
                <div className="space-y-3">
                  {job.approvalHistory.map((step, idx) => (
                    <div key={idx} className="p-3.5 rounded-lg border border-neutral-200/80 dark:border-neutral-800/80 bg-white dark:bg-neutral-900 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-neutral-900 dark:text-white uppercase font-mono">
                          {step.stage.replace(/_/g, ' ')}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          {step.status}
                        </span>
                      </div>
                      <p className="text-neutral-600 dark:text-neutral-300">
                        Officer: <strong>{step.actionBy}</strong> ({step.actionByRole})
                      </p>
                      {step.remarks && (
                        <p className="text-neutral-500 italic">
                          "{step.remarks}"
                        </p>
                      )}
                      <span className="text-[10px] font-mono text-neutral-400 block pt-1">
                        {new Date(step.timestamp).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-neutral-400 text-xs italic">
                  No sign-off milestones recorded yet. Steps will populate as the job moves through Engineer Verification, Coordinator Review, and Manager Approval.
                </div>
              )}
            </div>
          </div>
        )}

      </div>

      {/* Cancellation Submission Modal Overlay */}
      {showCancellationModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-lg shadow-2xl p-4 sm:p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                    Submit Cancellation Report
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Technician site report sent to Site Supervisor for site inspection
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCancellationModal(false)}
                className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-500 font-mono mb-1 font-semibold">
                  Primary Cancellation Reason *
                </label>
                <select
                  value={cancellationReason}
                  onChange={(e) => setCancellationReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-medium"
                >
                  <option value="Tenant / Client Refused Access">Tenant / Client Refused Access</option>
                  <option value="Tenant Cancelled Request / Problem Resolved">Tenant Cancelled Request / Problem Resolved</option>
                  <option value="Out of Scope / Requires Major Civil Contract">Out of Scope / Requires Major Civil Contract</option>
                  <option value="Safety Hazard / Unsafe Site Condition">Safety Hazard / Unsafe Site Condition</option>
                  <option value="Property Vacant / Locked Door / No Answer">Property Vacant / Locked Door / No Answer</option>
                  <option value="Duplicate Work Order">Duplicate Work Order</option>
                  <option value="Other (Specified Below)">Other (Specified Below)</option>
                </select>
              </div>

              <div>
                <label className="block text-neutral-500 font-mono mb-1 font-semibold">
                  Site Findings & Detailed Report *
                </label>
                <textarea
                  rows={3}
                  value={cancellationFindings}
                  onChange={(e) => setCancellationFindings(e.target.value)}
                  placeholder="Describe specific reasons (e.g., resident departed for travel, door locked after 3 contact attempts, structural defect)..."
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-neutral-500 font-mono mb-1 font-semibold">
                  Photo Evidence URL (Optional)
                </label>
                <input
                  type="url"
                  value={cancellationPhotoUrl}
                  onChange={(e) => setCancellationPhotoUrl(e.target.value)}
                  placeholder="https://example.com/site-photo.jpg (or paste image URL)"
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setShowCancellationModal(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!cancellationFindings.trim()) {
                    showAppToast('Please enter detailed site findings for the cancellation report.');
                    return;
                  }
                  const report = {
                    reason: cancellationReason,
                    findings: cancellationFindings.trim(),
                    submittedBy: `${FACILITY_ROLES[activeRole]?.name || 'Technician'} (${activeRole})`,
                    submittedAt: new Date().toISOString(),
                    photoUrl: cancellationPhotoUrl.trim() || null,
                  };
                  const updated = {
                    ...job,
                    status: 'CANCELLATION_INSPECTION',
                    cancellationReport: report,
                    beforePhotos: cancellationPhotoUrl.trim()
                      ? [...(job.beforePhotos || []), cancellationPhotoUrl.trim()]
                      : (job.beforePhotos || []),
                    statusHistory: [
                      ...(job.statusHistory || []),
                      {
                        status: 'CANCELLATION_INSPECTION',
                        userName: `${FACILITY_ROLES[activeRole]?.name || 'Technician'} (${activeRole})`,
                        timestamp: new Date().toISOString(),
                        notes: `Technician submitted Cancellation Report to Site Supervisor: ${cancellationReason} - ${cancellationFindings.trim()}`,
                      },
                    ],
                    notes: [
                      ...(job.notes || []),
                      `[Technician Cancellation Report]: ${cancellationReason} - ${cancellationFindings.trim()}`,
                    ],
                    updatedAt: new Date().toISOString(),
                  };
                  onUpdateJob(updated);
                  setShowCancellationModal(false);
                  setCancellationFindings('');
                  setCancellationPhotoUrl('');
                }}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors shadow-sm"
              >
                Submit Cancellation Report to Site Supervisor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hold Modal Overlay */}
      {showHoldModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-md shadow-2xl p-4 sm:p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <PauseCircle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                    Place Work Order On Hold
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Temporarily pause execution on site
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowHoldModal(false)}
                className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-500 font-mono mb-1 font-semibold">
                  Hold Reason *
                </label>
                <select
                  value={holdReason}
                  onChange={(e) => setHoldReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-medium"
                >
                  <option value="Waiting for Spare Parts / Materials">Waiting for Spare Parts / Materials</option>
                  <option value="Awaiting Resident Access / Availability">Awaiting Resident Access / Availability</option>
                  <option value="Awaiting Commercial Quotation Approval">Awaiting Commercial Quotation Approval</option>
                  <option value="Specialist Contractor Required">Specialist Contractor Required</option>
                  <option value="Other Hold Reason">Other Hold Reason</option>
                </select>
              </div>

              <div>
                <label className="block text-neutral-500 font-mono mb-1 font-semibold">
                  Additional Notes
                </label>
                <textarea
                  rows={2}
                  value={holdNotes}
                  onChange={(e) => setHoldNotes(e.target.value)}
                  placeholder="Details on what parts or access is pending..."
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setShowHoldModal(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const msg = `Job placed On Hold: ${holdReason}${holdNotes.trim() ? ` (${holdNotes.trim()})` : ''}`;
                  handleTransition('ON_HOLD', msg);
                  setShowHoldModal(false);
                  setHoldNotes('');
                }}
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors shadow-sm"
              >
                Confirm Place On Hold
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official Report Preview Modal (Responsive Mobile & Desktop) */}
      {reportPreviewHtml && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-6">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-4xl h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2 shrink-0 bg-neutral-50 dark:bg-neutral-950">
              <div className="flex items-center gap-2 min-w-0">
                <Printer className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-neutral-900 dark:text-white truncate">
                  {String(job.status || '').toUpperCase().includes('CANCEL')
                    ? `Job Cancellation Report — ${job.jobNo || job.id}`
                    : `Job Closing Report — ${job.jobNo || job.id}`}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => triggerNativePrint(reportPreviewHtml)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportPreviewHtml(null)}
                  className="p-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              title="Official Job Report Preview"
              srcDoc={reportPreviewHtml}
              className="flex-1 w-full bg-white"
            />
          </div>
        </div>
      )}

    </div>
  );
}
