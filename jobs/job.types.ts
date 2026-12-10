import { CoworkerItem } from '../mock-data/mock-data';

export type JobStatus =
  // Initial & Assignment States
  | 'NEW'
  | 'ASSIGNED_TO_ENGINEER'
  | 'ENGINEER_ACCEPTED'
  | 'COWORKER_ASSIGNED'
  | 'COWORKER_ACCEPTED'
  | 'SCHEDULED'
  // Site Execution States
  | 'TRAVEL_STARTED'
  | 'ARRIVED'
  | 'WORK_IN_PROGRESS'
  // Intermediate States
  | 'ON_HOLD'
  | 'NEED_QUOTATION'
  | 'NEED_MATERIALS'
  | 'NEED_APPROVAL'
  | 'RESCHEDULED'
  // Completion & Multi-Tier Approval States
  | 'WORK_COMPLETED'
  | 'UNDER_REVIEW'
  | 'ENGINEER_VERIFICATION'
  | 'COORDINATOR_REVIEW'
  | 'MANAGER_APPROVAL'
  | 'FINAL_CROSS_CHECK'
  | 'CANCELLATION_INSPECTION'
  | 'CANCELLATION_REVIEW'
  | 'CLOSED'
  | 'CANCELLED'
  // Backward compatibility aliases
  | 'PENDING'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'AWAITING_PARTS'
  | 'COMPLETED';

export type LocationType = 'Common Area' | 'Flat';
export type PriorityLevel = 'Low' | 'Medium' | 'High' | 'Emergency' | 'Normal';
export type PortalSource = 'Client Portal' | 'Call Portal';
export type ContractType = 'Contractual' | 'AMC' | 'Work Order';

export interface JobPhotoData {
  ref: string;
  type: 'Before' | 'After' | 'Material' | 'Document' | 'JCR';
  buffer?: Buffer;
  capturedAt?: string;
  uploadedBy?: string;
}

export interface JobStatusUpdate {
  status: JobStatus;
  userId: number;
  userName: string;
  timestamp: string;
  notes?: string;
  attachments?: string[];
}

export interface JobSignature {
  clientName?: string;
  signatureData?: string; // base64 or file reference
  timestamp: string;
  signatureUnavailable?: boolean;
  unavailableReason?: string;
  remarks?: string;
}

export interface QuotationItem {
  description: string;
  quantity: number;
  unitPrice: number;
  labourCharges: number;
  vatRate: number; // e.g. 0.05 (5%)
  total?: number;
}

export interface JobQuotation {
  id: string;
  jobId: string;
  description: string;
  items: QuotationItem[];
  subtotal: number;
  labourTotal: number;
  vatAmount: number;
  totalAmount: number;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  requestedBy: string;
  requestedAt: string;
  approvedBy?: string;
  approvedAt?: string;
  approvalRemarks?: string;
  pdfReportPath?: string;
}

export interface ApprovalStepRecord {
  stage: 'ENGINEER_VERIFICATION' | 'COORDINATOR_REVIEW' | 'MANAGER_APPROVAL' | 'FINAL_CROSS_CHECK';
  status: 'APPROVED' | 'REJECTED' | 'FORWARDED';
  actionBy: string;
  actionByRole: string;
  remarks: string;
  timestamp: string;
}

export interface Job {
  id: string; // Formatted e.g. ALB-JOB-2026-00001
  jobNo: string;
  csrComplaintNo: string;
  dear: string; // Assigned personnel display
  loggedDate: string;
  priority: PriorityLevel;
  priorityDays: number;

  // Location Hierarchy
  clusterId?: string;
  clusterName?: string;
  buildingId?: string;
  buildingNumber?: string;
  building: string;
  locationType: LocationType;
  flatNumber: string;
  floor?: string;
  flatId?: string;
  commonAreaSection?: string;

  // Complaint Details
  complaintType: string; // "Work Order", "AMC", "Contractual"
  complaintSource: string;
  categoryId?: string;
  categoryName?: string;
  problemId?: string;
  problemName?: string;
  servicesDetail: string;
  contractorNotes: string;

  // Client Details
  clientName?: string;
  clientPhone?: string;
  clientEmail?: string;

  // Assignments
  creatorId?: number;
  creatorName?: string;
  coordinatorId?: string;
  coordinatorName?: string;
  engineerId?: string;
  engineerName?: string;
  engineerPhone?: string;
  supervisorId?: string; // Legacy alias
  supervisorName?: string;
  supervisorPhone?: string;
  assignedCoworkers: CoworkerItem[];

  // Scheduling
  scheduledVisitDate?: string;
  scheduledVisitTime?: string;
  specialInstructions?: string;

  // Execution & Artifacts
  status: JobStatus;
  beforePhotos: string[];
  afterPhotos: string[];
  photosData?: JobPhotoData[];
  notes: string[];
  materials: string[];
  statusHistory: JobStatusUpdate[];
  signature?: JobSignature;
  quotation?: JobQuotation;
  cancellationReport?: Record<string, unknown>;
  approvalHistory: ApprovalStepRecord[];

  createdAt: Date;
  updatedAt: Date;
}

export interface JobDraft {
  customJobId?: string;
  jobNo?: string;
  csrComplaintNo?: string;
  dear?: string;
  loggedDate?: string;
  priority?: PriorityLevel;
  priorityDays?: number;

  // Location fields
  clusterId?: string;
  clusterName?: string;
  buildingId?: string;
  buildingNumber?: string;
  building?: string;
  locationType?: LocationType;
  flatNumber?: string;
  floor?: string;
  flatId?: string;
  commonAreaSection?: string;
  unitId?: string;
  unitNumber?: string;
  buildingName?: string;

  // Metadata
  date?: string;
  portal?: PortalSource;
  contractType?: ContractType;
  complaintType?: string;
  complaintSource?: string;
  servicesDetail?: string;
  contractorNotes?: string;

  // Client
  clientName?: string;
  clientPhone?: string;
  clientEmail?: string;

  // Category
  categoryId?: string;
  categoryName?: string;
  problemId?: string;
  problemName?: string;

  // Assignments
  coordinatorId?: string;
  coordinatorName?: string;
  engineerId?: string;
  engineerName?: string;
  engineerPhone?: string;
  supervisorId?: string;
  supervisorName?: string;
  supervisorPhone?: string;
  assignedCoworkers?: CoworkerItem[];
}
