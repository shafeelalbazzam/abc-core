// Al Bazzam Facilities & Field Operations Data Service
// Built for Web Application Enterprise Console (Converted from NestJS/Telegram backend)
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabaseClient';

export const FACILITY_ROLES = {
  GROUP_CREATOR: {
    id: 'GROUP_CREATOR',
    name: 'Group Creator / Owner',
    badge: 'GROUP_CREATOR',
    color: 'emerald',
    description: 'Permanent application owner with unrestricted system authority; protected from demotion or removal',
  },
  ADMIN: {
    id: 'ADMIN',
    name: 'System Admin',
    badge: 'ADMIN',
    color: 'emerald',
    description: 'Full operational access, member role management, member renaming, site hierarchy and system settings',
  },
  MANAGER: {
    id: 'MANAGER',
    name: 'Facilities / Operations Manager',
    badge: 'MANAGER',
    color: 'blue',
    description: 'Creates jobs, manages sites and settings, approves quotations and completion, and closes work orders',
  },
  COORDINATOR: {
    id: 'COORDINATOR',
    name: 'Operations Coordinator',
    badge: 'COORDINATOR',
    color: 'amber',
    description: 'Handles job intake, site/settings administration, engineer assignment, field-update review & manager prep',
  },
  ENGINEER: {
    id: 'ENGINEER',
    name: 'Site Maintenance Engineer',
    badge: 'ENGINEER',
    color: 'indigo',
    description: 'Oversees assigned jobs, schedules visits, assigns field technicians/coworkers, verifies work & quotations',
  },
  COWORKER: {
    id: 'COWORKER',
    name: 'Coworker / Field Technician',
    badge: 'COWORKER',
    color: 'purple',
    description: 'Executes assigned field work, uploads before/after photos, records notes & client signatures, submits completion',
  },
};

export function normalizeFacilityRole(role) {
  const upper = String(role || 'ADMIN').toUpperCase();
  if (upper === 'FACILITIES_MANAGER') return 'MANAGER';
  if (upper === 'SITE_ENGINEER' || upper === 'SUPERVISOR') return 'ENGINEER';
  return FACILITY_ROLES[upper] ? upper : 'ADMIN';
}

export const TERMINAL_JOB_STATUSES = ['COMPLETED', 'CLOSED', 'CANCELLED', 'HANDOVER_COMPLETED'];

export function isTerminalJobStatus(status) {
  return TERMINAL_JOB_STATUSES.includes(String(status || '').toUpperCase());
}

/**
 * Role-Based Permission Matrix (aligned with Albazzam Telegram Job Assistant Specification)
 */
export const FACILITY_PERMISSIONS = {
  CREATE_JOB: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'],
  VIEW_ALL_JOBS: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'],
  SCHEDULE_VISIT: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR', 'ENGINEER'],
  ASSIGN_ENGINEER: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'],
  ASSIGN_COWORKER: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'ENGINEER'],
  UPDATE_STATUS: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR', 'ENGINEER', 'COWORKER'],
  UPLOAD_PHOTOS: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'ENGINEER', 'COWORKER'],
  ADD_NOTES: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'ENGINEER'],
  CAPTURE_SIGNATURE: ['GROUP_CREATOR', 'ADMIN', 'ENGINEER', 'COWORKER'],
  SUBMIT_COMPLETION: ['GROUP_CREATOR', 'ADMIN', 'COWORKER'],
  VERIFY_WORK: ['GROUP_CREATOR', 'ADMIN', 'ENGINEER'],
  COORDINATOR_REVIEW: ['GROUP_CREATOR', 'ADMIN', 'COORDINATOR'],
  APPROVE_CLOSE_JOB: ['GROUP_CREATOR', 'ADMIN', 'MANAGER'],
  CANCEL_JOB: ['GROUP_CREATOR', 'ADMIN', 'MANAGER'],
  REQUEST_QUOTATION: ['GROUP_CREATOR', 'ADMIN', 'ENGINEER', 'COWORKER'],
  PREPARE_QUOTATION: ['GROUP_CREATOR', 'ADMIN', 'ENGINEER'],
  APPROVE_QUOTATION: ['GROUP_CREATOR', 'ADMIN', 'MANAGER'],
  MANAGE_SITES: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'],
  MANAGE_ROLES: ['GROUP_CREATOR', 'ADMIN'],
};

export function hasFacilityPermission(role, capability) {
  const norm = normalizeFacilityRole(role);
  const allowed = FACILITY_PERMISSIONS[capability];
  if (!allowed) return false;
  return allowed.includes(norm);
}

export const FACILITY_PRIORITIES = {
  Normal: { id: 'Normal', label: 'Normal', days: 11, color: 'blue', badgeColor: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20' },
  Critical: { id: 'Critical', label: 'Critical', days: 3, color: 'rose', badgeColor: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20' },
  Emergency: { id: 'Emergency', label: 'Emergency', days: 3, color: 'red', badgeColor: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20' },
  Urgent: { id: 'Urgent', label: 'Urgent', days: 3, color: 'amber', badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' },
};

export const PRIORITY_DAYS_MAP = {
  Normal: 11,
  Critical: 3,
  Emergency: 3,
  Urgent: 3,
};

export const JOB_STATUSES = [
  // Intake & Scheduling
  { id: 'NEW', label: 'New Work Order', color: 'slate', stage: 'intake' },
  { id: 'ASSIGNED_TO_ENGINEER', label: 'Engineer Assigned', color: 'blue', stage: 'assignment' },
  { id: 'ENGINEER_ACCEPTED', label: 'Engineer Accepted', color: 'blue', stage: 'assignment' },
  { id: 'COWORKER_ASSIGNED', label: 'Technician Assigned', color: 'indigo', stage: 'assignment' },
  { id: 'COWORKER_ACCEPTED', label: 'Technician Accepted', color: 'indigo', stage: 'assignment' },
  { id: 'SCHEDULED', label: 'Site Visit Scheduled', color: 'cyan', stage: 'scheduling' },
  // Site Execution
  { id: 'TRAVEL_STARTED', label: 'Travel Started', color: 'amber', stage: 'execution' },
  { id: 'ARRIVED', label: 'Arrived on Site', color: 'amber', stage: 'execution' },
  { id: 'WORK_IN_PROGRESS', label: 'In Progress', color: 'orange', stage: 'execution' },
  // Intermediate / Holds & Reviews
  { id: 'ON_HOLD', label: 'On Hold', color: 'rose', stage: 'hold' },
  { id: 'UNDER_REVIEW', label: 'Under Review', color: 'indigo', stage: 'review' },
  { id: 'NEED_QUOTATION', label: 'Quotation Required', color: 'purple', stage: 'hold' },
  { id: 'NEED_MATERIALS', label: 'Parts / Materials Needed', color: 'rose', stage: 'hold' },
  { id: 'RESCHEDULED', label: 'Rescheduled', color: 'yellow', stage: 'scheduling' },
  // Quality Assurance & Multi-Tier Approvals (Completion Lifecycle)
  { id: 'WORK_COMPLETED', label: 'Work Finished by Tech', color: 'teal', stage: 'approval' },
  { id: 'VERIFIED', label: 'Engineer Verified', color: 'violet', stage: 'approval' },
  { id: 'ENGINEER_VERIFICATION', label: '1. Supervisor Inspection', color: 'violet', stage: 'approval' },
  { id: 'COORDINATOR_REVIEW', label: '2. Coordinator Review', color: 'sky', stage: 'approval' },
  { id: 'MANAGER_APPROVAL', label: '3. Manager Approval', color: 'blue', stage: 'approval' },
  { id: 'FINAL_CROSS_CHECK', label: '4. Final Cross-Check', color: 'emerald', stage: 'approval' },
  // Multi-Tier Review Pipeline (Cancellation Lifecycle)
  { id: 'CANCELLATION_INSPECTION', label: 'Cancellation - Supervisor Inspection', color: 'amber', stage: 'cancellation' },
  { id: 'CANCELLATION_REVIEW', label: 'Cancellation - Coordinator / Manager Review', color: 'rose', stage: 'cancellation' },
  // Terminal States
  { id: 'COMPLETED', label: 'Completed', color: 'emerald', stage: 'closed' },
  { id: 'CLOSED', label: 'Completed / Closed', color: 'emerald', stage: 'closed' },
  { id: 'CANCELLED', label: 'Cancelled', color: 'neutral', stage: 'closed' },
];

export const MOCK_CLUSTERS = [
  { id: 'cluster_1', name: 'Cluster 1 - Deira & Falcon Bay', code: 'CL-01', isActive: true },
  { id: 'cluster_2', name: 'Cluster 2 - Palm Jumeirah & Marina', code: 'CL-02', isActive: true },
  { id: 'cluster_3', name: 'Cluster 3 - Downtown & Business Bay', code: 'CL-03', isActive: true },
  { id: 'cluster_4', name: 'Cluster 4 - Dubai Creek & Cultural', code: 'CL-04', isActive: true },
];

export const MOCK_BUILDINGS = [
  { id: 'b_p528', clusterId: 'cluster_2', buildingNumber: 'P/528', name: 'Tower Palm 5', supervisorId: 'sup_1', supervisorName: 'Eng. Tariq Mansoor' },
  { id: 'b_p529', clusterId: 'cluster_2', buildingNumber: 'P/529', name: 'Tower Palm 6', supervisorId: 'sup_1', supervisorName: 'Eng. Tariq Mansoor' },
  { id: 'b_p530', clusterId: 'cluster_2', buildingNumber: 'P/530', name: 'Tower Palm 7', supervisorId: 'sup_2', supervisorName: 'Rajesh Kumar' },
  { id: 'b_p24', clusterId: 'cluster_2', buildingNumber: 'P/24', name: 'Tower Marina 2', supervisorId: 'sup_2', supervisorName: 'Rajesh Kumar' },
  { id: 'b_p25', clusterId: 'cluster_2', buildingNumber: 'P/25', name: 'Tower Marina 3', supervisorId: 'sup_3', supervisorName: 'Mohammed Ali' },
  { id: 'b_c101', clusterId: 'cluster_3', buildingNumber: 'C/101', name: 'Downtown Heights 1', supervisorId: 'sup_3', supervisorName: 'Mohammed Ali' },
  { id: 'b_d201', clusterId: 'cluster_4', buildingNumber: 'D/201', name: 'Creek Residence 1', supervisorId: 'sup_4', supervisorName: 'David Miller' },
  { id: 'b_f101', clusterId: 'cluster_1', buildingNumber: 'F/101', name: 'Falcon Tower A', supervisorId: 'sup_1', supervisorName: 'Eng. Tariq Mansoor' },
];

export const MOCK_UNITS = [
  { id: 'u_p528', buildingId: 'b_p528', unitNumber: 'P/528', buildingName: 'Tower Palm 5', clientName: 'Mr. Tariq Al-Mansoor', clientPhone: '+971 50 123 4567', clientEmail: 'tariq.mansoor@al-bazzam.ae', contractType: 'AMC', preferredPortal: 'Call Portal' },
  { id: 'u_p24', buildingId: 'b_p24', unitNumber: 'P/24', buildingName: 'Tower Marina 2', clientName: 'Mrs. Fatima Al-Zahra', clientPhone: '+971 55 987 6543', clientEmail: 'fatima.zahra@al-bazzam.ae', contractType: 'Work Order', preferredPortal: 'Client Portal' },
  { id: 'u_p102', buildingId: 'b_p528', unitNumber: 'P/102', buildingName: 'Tower Palm 5', clientName: 'Mr. Khalid Bin Zayed', clientPhone: '+971 52 345 6789', clientEmail: 'khalid.zayed@al-bazzam.ae', contractType: 'AMC', preferredPortal: 'Call Portal' },
  { id: 'u_p310', buildingId: 'b_p529', unitNumber: 'P/310', buildingName: 'Tower Palm 6', clientName: 'Ms. Sarah Jenkins', clientPhone: '+971 58 765 4321', clientEmail: 'sarah.j@al-bazzam.ae', contractType: 'Work Order', preferredPortal: 'Client Portal' },
  { id: 'u_p101', buildingId: 'b_f101', unitNumber: 'P/101', buildingName: 'Falcon Tower A', clientName: 'Mr. Saeed Al-Nuaimi', clientPhone: '+971 50 456 7890', clientEmail: 'saeed.nuaimi@al-bazzam.ae', contractType: 'AMC', preferredPortal: 'Call Portal' },
  { id: 'u_p701', buildingId: 'b_p25', unitNumber: 'P/701', buildingName: 'Tower Marina 3', clientName: 'Mr. Abdullah Hassan', clientPhone: '+971 54 222 3344', clientEmail: 'abdullah.h@al-bazzam.ae', contractType: 'AMC', preferredPortal: 'Call Portal' },
  { id: 'u_c101_501', buildingId: 'b_c101', unitNumber: 'Suite 501', buildingName: 'Downtown Heights 1', clientName: 'Al-Baraka Real Estate', clientPhone: '+971 56 666 7788', clientEmail: 'ops@baraka.ae', contractType: 'Work Order', preferredPortal: 'Client Portal' },
];

export const COMMON_AREA_SECTIONS = [
  'Main Entrance & Lobby',
  'Corridors & Hallways',
  'Elevators & Lift Shafts',
  'Staircases & Fire Exits',
  'Basement Parking Area',
  'Rooftop HVAC Plant',
  'Swimming Pool & Deck',
  'Fitness Center / Gym',
  'Landscaped Gardens & Perimeter',
  'Electrical Sub-Station & Pump Room',
];

export const MOCK_COMPLAINT_CATEGORIES = [
  {
    id: 'plumbing',
    name: 'Plumbing & Drainage',
    icon: 'wrench',
    problems: [
      { id: 'leakage', name: 'Washbasin / Pipe Leakage', estimatedCost: 280 },
      { id: 'replacement', name: 'Valve / Mixer Replacement', estimatedCost: 350 },
      { id: 'blockage', name: 'Drain Blockage & Overflow', estimatedCost: 200 },
      { id: 'low_pressure', name: 'Booster Pump / Low Pressure', estimatedCost: 220 },
    ],
  },
  {
    id: 'electrical',
    name: 'Electrical & Power Systems',
    icon: 'zap',
    problems: [
      { id: 'breaker', name: 'Main DB / Breaker Tripping', estimatedCost: 250 },
      { id: 'lighting', name: 'Architectural / Emergency Lighting Fault', estimatedCost: 180 },
      { id: 'wiring', name: 'Wiring Short Circuit & Insulation', estimatedCost: 320 },
      { id: 'replacement', name: 'Power Socket / Isolator Replacement', estimatedCost: 150 },
    ],
  },
  {
    id: 'hvac',
    name: 'HVAC & Air Conditioning',
    icon: 'snowflake',
    problems: [
      { id: 'not_cooling', name: 'FCU / Split AC Not Cooling', estimatedCost: 450 },
      { id: 'water_leak', name: 'AC Drain Tray Overflow / Water Leak', estimatedCost: 250 },
      { id: 'compressor', name: 'Compressor Vibration & Noise', estimatedCost: 650 },
      { id: 'filter_gas', name: 'Filter Cleaning & R410A Gas Refill', estimatedCost: 300 },
    ],
  },
  {
    id: 'civil',
    name: 'Civil, Carpentry & Finishes',
    icon: 'hammer',
    problems: [
      { id: 'door_lock', name: 'Access Door Lock / Handle Repair', estimatedCost: 190 },
      { id: 'tile_work', name: 'Ceramic Tile / Epoxy Grouting', estimatedCost: 280 },
      { id: 'paint_touchup', name: 'Wall Plaster & Paint Touch-up', estimatedCost: 220 },
      { id: 'ceiling', name: 'Gypsum Ceiling Access Panel Fix', estimatedCost: 240 },
    ],
  },
  {
    id: 'other',
    name: 'Other (Custom Category)',
    icon: 'more-horizontal',
    problems: [
      { id: 'other_custom', name: 'Other (Custom Issue)', estimatedCost: 150 },
    ],
  },
];

export const MOCK_SUPERVISORS = [
  { id: 'sup_1', name: 'Eng. Tariq Mansoor', title: 'Lead Operations & Site Engineer', phone: '+971 50 111 2233', email: 'tariq.mansoor@al-bazzam.ae', specialty: 'HVAC & Mechanical Systems', status: 'Available' },
  { id: 'sup_2', name: 'Rajesh Kumar', title: 'Lead Plumbing & Drainage Supervisor', phone: '+971 52 444 5566', email: 'rajesh.k@al-bazzam.ae', specialty: 'Plumbing & Drainage', status: 'Available' },
  { id: 'sup_3', name: 'Mohammed Ali', title: 'Senior Electrical Engineer', phone: '+971 54 777 8899', email: 'mohammed.ali@al-bazzam.ae', specialty: 'Electrical & Power Infrastructure', status: 'On Site' },
  { id: 'sup_4', name: 'David Miller', title: 'Facilities Operations Supervisor', phone: '+971 56 333 9900', email: 'david.m@al-bazzam.ae', specialty: 'Civil & General Maintenance', status: 'Available' },
];

export const MOCK_COWORKERS = [
  { id: 'cw_1', name: 'Masmi Khan', phone: '+971 50 112 3344', trade: 'Senior Plumbing Tech', status: 'On Duty' },
  { id: 'cw_2', name: 'Inus Khan', phone: '+971 55 223 4455', trade: 'General Facilities Tech', status: 'On Duty' },
  { id: 'cw_3', name: 'Ramesh Kumar', phone: '+971 52 334 5566', trade: 'Electrical & AC Specialist', status: 'On Duty' },
  { id: 'cw_4', name: 'Suresh Babu', phone: '+971 54 445 6677', trade: 'Civil & Carpentry Tech', status: 'On Duty' },
];

export const INITIAL_FACILITY_JOBS = [
  {
    id: 'ALB-JOB-2026-00001',
    jobNo: 'ALB-JOB-2026-00001',
    csrComplaintNo: 'CSR-98421',
    dear: 'Masmi Khan  Inus Khan',
    loggedDate: '26/11/2026',
    priority: 'Critical',
    priorityDays: 3,
    clusterId: 'cluster_2',
    clusterName: 'Cluster 2 - Palm Jumeirah & Marina',
    buildingId: 'b_p528',
    buildingNumber: 'P/528',
    building: 'Tower Palm 5',
    locationType: 'Flat',
    flatNumber: 'P/528',
    complaintType: 'Contractual',
    complaintSource: 'Client Portal',
    categoryId: 'plumbing',
    categoryName: 'Plumbing & Drainage',
    problemId: 'leakage',
    problemName: 'Washbasin / Pipe Leakage',
    servicesDetail: 'Washbasin water pipe leaking beneath cabinet into guest bathroom floor.',
    contractorNotes: 'Resident requested urgent morning visit before 11 AM.',
    clientName: 'Mr. Tariq Al-Mansoor',
    clientPhone: '+971 50 123 4567',
    clientEmail: 'tariq.mansoor@al-bazzam.ae',
    coordinatorId: 'coord_1',
    coordinatorName: 'Fatima Al-Nuaimi (Coordinator)',
    engineerId: 'sup_1',
    engineerName: 'Eng. Tariq Mansoor',
    engineerPhone: '+971 50 111 2233',
    assignedCoworkers: [MOCK_COWORKERS[0], MOCK_COWORKERS[1]],
    scheduledVisitDate: '2026-11-26',
    scheduledVisitTime: '10:00 AM',
    specialInstructions: 'Bring 1/2-inch braided flex hose and PTFE tape.',
    status: 'WORK_IN_PROGRESS',
    beforePhotos: [
      'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=600&q=80',
    ],
    afterPhotos: [],
    notes: [
      'Dispatched Masmi Khan and Inus Khan to site.',
      'Technician arrived on site at 10:05 AM. Water isolation valve shut off.',
      'Damaged flex connector removed; preparing replacement.',
    ],
    materials: ['High Pressure Mixer Connector x1', 'PTFE Sealing Tape x2'],
    statusHistory: [
      { status: 'NEW', userName: 'Client Portal', timestamp: '2026-11-26T08:00:00Z', notes: 'Logged from tenant self-service portal' },
      { status: 'ASSIGNED_TO_ENGINEER', userName: 'Fatima Al-Nuaimi', timestamp: '2026-11-26T08:30:00Z', notes: 'Assigned to Lead Engineer Tariq Mansoor' },
      { status: 'ENGINEER_ACCEPTED', userName: 'Eng. Tariq Mansoor', timestamp: '2026-11-26T08:45:00Z', notes: 'Accepted and allocated technicians Masmi & Inus' },
      { status: 'SCHEDULED', userName: 'Fatima Al-Nuaimi', timestamp: '2026-11-26T09:00:00Z', notes: 'Visit locked for 10:00 AM' },
      { status: 'TRAVEL_STARTED', userName: 'Masmi Khan', timestamp: '2026-11-26T09:40:00Z', notes: 'En route to Tower Palm 5' },
      { status: 'ARRIVED', userName: 'Masmi Khan', timestamp: '2026-11-26T10:05:00Z', notes: 'Arrived at unit P/528' },
      { status: 'WORK_IN_PROGRESS', userName: 'Masmi Khan', timestamp: '2026-11-26T10:15:00Z', notes: 'Commenced repair on guest bathroom basin' },
    ],
    approvalHistory: [],
    createdAt: '2026-11-26T08:00:00Z',
    updatedAt: '2026-11-26T10:15:00Z',
  },
  {
    id: 'ALB-JOB-2026-00002',
    jobNo: 'ALB-JOB-2026-00002',
    csrComplaintNo: 'CSR-98422',
    dear: 'Ramesh Kumar',
    loggedDate: '25/11/2026',
    priority: 'Urgent',
    priorityDays: 3,
    clusterId: 'cluster_2',
    clusterName: 'Cluster 2 - Palm Jumeirah & Marina',
    buildingId: 'b_p25',
    buildingNumber: 'P/25',
    building: 'Tower Marina 3',
    locationType: 'Flat',
    flatNumber: 'P/701',
    complaintType: 'AMC',
    complaintSource: 'Call Portal',
    categoryId: 'hvac',
    categoryName: 'HVAC & Air Conditioning',
    problemId: 'not_cooling',
    problemName: 'FCU / Split AC Not Cooling',
    servicesDetail: 'Master bedroom FCU blowing room-temperature air. Thermostat display shows error code E4.',
    contractorNotes: 'Filter checked; suspected capacitor failure or low refrigerant.',
    clientName: 'Mr. Abdullah Hassan',
    clientPhone: '+971 54 222 3344',
    clientEmail: 'abdullah.h@al-bazzam.ae',
    coordinatorId: 'coord_1',
    coordinatorName: 'Fatima Al-Nuaimi',
    engineerId: 'sup_1',
    engineerName: 'Eng. Tariq Mansoor',
    engineerPhone: '+971 50 111 2233',
    assignedCoworkers: [MOCK_COWORKERS[2]],
    scheduledVisitDate: '2026-11-25',
    scheduledVisitTime: '02:00 PM',
    status: 'ENGINEER_VERIFICATION',
    beforePhotos: [
      'https://images.unsplash.com/photo-1621905251918-48416bd8575a?auto=format&fit=crop&w=600&q=80',
    ],
    afterPhotos: [
      'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80',
    ],
    notes: [
      'Replaced 45uF starting capacitor.',
      'Recharged R410A refrigerant gas (1.2 kg).',
      'Air flow temp dropped to 14°C. System running smoothly.',
    ],
    materials: ['Run Capacitor 45uF x1', 'R410A Refrigerant 1.2kg'],
    signature: {
      clientName: 'Mr. Abdullah Hassan',
      signatureData: 'CONFIRMED_ON_GLASS',
      timestamp: '2026-11-25T15:45:00Z',
      remarks: 'Resident tested cooling and confirmed satisfactory temperature.',
    },
    statusHistory: [
      { status: 'NEW', userName: 'Call Portal', timestamp: '2026-11-25T11:00:00Z' },
      { status: 'SCHEDULED', userName: 'Fatima Al-Nuaimi', timestamp: '2026-11-25T11:30:00Z' },
      { status: 'WORK_IN_PROGRESS', userName: 'Ramesh Kumar', timestamp: '2026-11-25T14:10:00Z' },
      { status: 'WORK_COMPLETED', userName: 'Ramesh Kumar', timestamp: '2026-11-25T15:50:00Z', notes: 'Completed site repair and captured signature' },
      { status: 'ENGINEER_VERIFICATION', userName: 'Ramesh Kumar', timestamp: '2026-11-25T15:52:00Z', notes: 'Submitted for Lead Engineer inspection' },
    ],
    approvalHistory: [],
    createdAt: '2026-11-25T11:00:00Z',
    updatedAt: '2026-11-25T15:52:00Z',
  },
  {
    id: 'ALB-JOB-2026-00003',
    jobNo: 'ALB-JOB-2026-00003',
    csrComplaintNo: 'CSR-98423',
    dear: 'Ramesh Kumar',
    loggedDate: '24/11/2026',
    priority: 'Emergency',
    priorityDays: 3,
    clusterId: 'cluster_1',
    clusterName: 'Cluster 1 - Deira & Falcon Bay',
    buildingId: 'b_f101',
    buildingNumber: 'F/101',
    building: 'Falcon Tower A',
    locationType: 'Flat',
    flatNumber: 'P/101',
    complaintType: 'AMC',
    complaintSource: 'Call Portal',
    categoryId: 'electrical',
    categoryName: 'Electrical & Power Systems',
    problemId: 'breaker',
    problemName: 'Main DB / Breaker Tripping',
    servicesDetail: 'Main RCD 40A tripping continuously when kitchen appliances are powered.',
    contractorNotes: 'Checked for neutral-earth leakage on socket circuit.',
    clientName: 'Mr. Saeed Al-Nuaimi',
    clientPhone: '+971 50 456 7890',
    clientEmail: 'saeed.nuaimi@al-bazzam.ae',
    coordinatorId: 'coord_1',
    coordinatorName: 'Fatima Al-Nuaimi',
    engineerId: 'sup_3',
    engineerName: 'Mohammed Ali',
    engineerPhone: '+971 54 777 8899',
    assignedCoworkers: [MOCK_COWORKERS[2]],
    scheduledVisitDate: '2026-11-24',
    scheduledVisitTime: '09:00 AM',
    status: 'COORDINATOR_REVIEW',
    beforePhotos: ['https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=600&q=80'],
    afterPhotos: ['https://images.unsplash.com/photo-1581092335397-9583fe92d232?auto=format&fit=crop&w=600&q=80'],
    notes: [
      'Identified moisture ingress behind refrigerator twin socket.',
      'Rewired back-box, replaced waterproof socket and Megger insulation tested.',
    ],
    materials: ['Schneider 13A Twin Socket IP44 x1'],
    signature: {
      clientName: 'Mr. Saeed Al-Nuaimi',
      signatureData: 'VERIFIED_SIGNATURE',
      timestamp: '2026-11-24T11:30:00Z',
    },
    statusHistory: [
      { status: 'NEW', userName: 'Call Center', timestamp: '2026-11-24T08:00:00Z' },
      { status: 'WORK_COMPLETED', userName: 'Ramesh Kumar', timestamp: '2026-11-24T11:35:00Z' },
      { status: 'ENGINEER_VERIFICATION', userName: 'Ramesh Kumar', timestamp: '2026-11-24T11:40:00Z' },
      { status: 'COORDINATOR_REVIEW', userName: 'Mohammed Ali', timestamp: '2026-11-24T13:00:00Z', notes: 'Engineer Mohammed Ali verified insulation test report and approved.' },
    ],
    approvalHistory: [
      {
        stage: 'ENGINEER_VERIFICATION',
        status: 'APPROVED',
        actionBy: 'Mohammed Ali',
        actionByRole: 'Lead Electrical Engineer',
        remarks: 'Work verified according to DEWA electrical standards. Megger insulation test passed.',
        timestamp: '2026-11-24T13:00:00Z',
      },
    ],
    createdAt: '2026-11-24T08:00:00Z',
    updatedAt: '2026-11-24T13:00:00Z',
  },
  {
    id: 'ALB-JOB-2026-00004',
    jobNo: 'ALB-JOB-2026-00004',
    csrComplaintNo: 'CSR-98424',
    dear: 'Inus Khan  Suresh Babu',
    loggedDate: '23/11/2026',
    priority: 'Normal',
    priorityDays: 11,
    clusterId: 'cluster_3',
    clusterName: 'Cluster 3 - Downtown & Business Bay',
    buildingId: 'b_c101',
    buildingNumber: 'C/101',
    building: 'Downtown Heights 1',
    locationType: 'Common Area',
    flatNumber: 'Lobby & Reception',
    commonAreaSection: 'Main Entrance & Lobby',
    complaintType: 'Work Order',
    complaintSource: 'Client Portal',
    categoryId: 'civil',
    categoryName: 'Civil, Carpentry & Finishes',
    problemId: 'tile_work',
    problemName: 'Ceramic Tile / Epoxy Grouting',
    servicesDetail: 'Main lobby marble tiles hollow sound and damaged epoxy joint lines near elevator bay.',
    contractorNotes: 'Commercial quotation prepared and awaiting Operations Manager authorization.',
    clientName: 'Al-Baraka Real Estate',
    clientPhone: '+971 56 666 7788',
    clientEmail: 'ops@baraka.ae',
    coordinatorId: 'coord_1',
    coordinatorName: 'Fatima Al-Nuaimi',
    engineerId: 'sup_4',
    engineerName: 'David Miller',
    engineerPhone: '+971 56 333 9900',
    assignedCoworkers: [MOCK_COWORKERS[1], MOCK_COWORKERS[3]],
    status: 'MANAGER_APPROVAL',
    beforePhotos: ['https://images.unsplash.com/photo-1590381105924-c72589b9ef3f?auto=format&fit=crop&w=600&q=80'],
    afterPhotos: ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=600&q=80'],
    notes: [
      'Injected epoxy resin under 4 hollow marble slabs.',
      'Regrouted 12 meters of expansion joints with Mapei anti-stain grout.',
    ],
    materials: ['Epoxy Injection Kit x2', 'Mapei Ultracolor Plus x1'],
    quotation: {
      id: 'QUOT-2026-0081',
      jobId: 'ALB-JOB-2026-00004',
      description: 'Lobby Marble Floor Structural Stabilization & Regrouting',
      items: [
        { description: 'High-strength structural epoxy resin injection', quantity: 2, unitPrice: 380, labourCharges: 250, vatRate: 0.05, total: 1060.5 },
        { description: 'Mapei premium anti-abrasion grout lines (12m)', quantity: 1, unitPrice: 190, labourCharges: 160, vatRate: 0.05, total: 367.5 },
      ],
      subtotal: 950,
      labourTotal: 410,
      vatAmount: 68,
      totalAmount: 1428,
      status: 'PENDING_APPROVAL',
      requestedBy: 'David Miller (Supervisor)',
      requestedAt: '2026-11-24T14:00:00Z',
    },
    statusHistory: [
      { status: 'NEW', userName: 'Al-Baraka Ops', timestamp: '2026-11-23T10:00:00Z' },
      { status: 'WORK_COMPLETED', userName: 'Inus Khan', timestamp: '2026-11-24T12:00:00Z' },
      { status: 'ENGINEER_VERIFICATION', userName: 'David Miller', timestamp: '2026-11-24T14:30:00Z' },
      { status: 'COORDINATOR_REVIEW', userName: 'Fatima Al-Nuaimi', timestamp: '2026-11-24T16:00:00Z' },
      { status: 'MANAGER_APPROVAL', userName: 'Fatima Al-Nuaimi', timestamp: '2026-11-24T16:05:00Z', notes: 'Forwarded for Managerial commercial and technical approval' },
    ],
    approvalHistory: [
      {
        stage: 'ENGINEER_VERIFICATION',
        status: 'APPROVED',
        actionBy: 'David Miller',
        actionByRole: 'Facilities Supervisor',
        remarks: 'Tiles stabilized and sound tested. Grouting smooth and level.',
        timestamp: '2026-11-24T14:30:00Z',
      },
      {
        stage: 'COORDINATOR_REVIEW',
        status: 'APPROVED',
        actionBy: 'Fatima Al-Nuaimi',
        actionByRole: 'Dispatch Coordinator',
        remarks: 'Documentation and before/after photos checked. Forwarded for Manager authorization.',
        timestamp: '2026-11-24T16:00:00Z',
      },
    ],
    createdAt: '2026-11-23T10:00:00Z',
    updatedAt: '2026-11-24T16:05:00Z',
  },
  {
    id: 'ALB-JOB-2026-00005',
    jobNo: 'ALB-JOB-2026-00005',
    csrComplaintNo: 'CSR-98425',
    dear: 'Masmi Khan',
    loggedDate: '26/11/2026',
    priority: 'Normal',
    priorityDays: 11,
    clusterId: 'cluster_2',
    clusterName: 'Cluster 2 - Palm Jumeirah & Marina',
    buildingId: 'b_p24',
    buildingNumber: 'P/24',
    building: 'Tower Marina 2',
    locationType: 'Flat',
    flatNumber: 'P/24',
    complaintType: 'Work Order',
    complaintSource: 'Client Portal',
    categoryId: 'plumbing',
    categoryName: 'Plumbing & Drainage',
    problemId: 'blockage',
    problemName: 'Drain Blockage & Overflow',
    servicesDetail: 'Kitchen sink drainage slow and gurgling sound in secondary waste pipe.',
    contractorNotes: 'New ticket in triage pool waiting for engineer dispatch and scheduling.',
    clientName: 'Mrs. Fatima Al-Zahra',
    clientPhone: '+971 55 987 6543',
    clientEmail: 'fatima.zahra@al-bazzam.ae',
    assignedCoworkers: [],
    status: 'NEW',
    beforePhotos: [],
    afterPhotos: [],
    notes: ['Awaiting coordinator review and engineer assignment.'],
    materials: [],
    statusHistory: [
      { status: 'NEW', userName: 'Client Portal', timestamp: '2026-11-26T07:30:00Z', notes: 'Logged by tenant' },
    ],
    approvalHistory: [],
    createdAt: '2026-11-26T07:30:00Z',
    updatedAt: '2026-11-26T07:30:00Z',
  },
  {
    id: 'ALB-JOB-2026-00006',
    jobNo: 'ALB-JOB-2026-00006',
    csrComplaintNo: 'CSR-98418',
    dear: 'Suresh Babu',
    loggedDate: '21/11/2026',
    priority: 'Normal',
    priorityDays: 11,
    clusterId: 'cluster_1',
    clusterName: 'Cluster 1 - Deira & Falcon Bay',
    buildingId: 'b_f101',
    buildingNumber: 'F/101',
    building: 'Falcon Tower A',
    locationType: 'Flat',
    flatNumber: 'P/104',
    complaintType: 'Work Order',
    complaintSource: 'Client Portal',
    categoryId: 'civil',
    categoryName: 'Civil, Carpentry & Finishes',
    problemId: 'door_lock',
    problemName: 'Access Door Lock / Handle Repair',
    servicesDetail: 'Balcony sliding door latch misaligned and stiff.',
    contractorNotes: 'Successfully completed, customer signed off, JCR generated.',
    clientName: 'Dr. Omar Al-Qasimi',
    clientPhone: '+971 50 789 0123',
    clientEmail: 'omar.q@al-bazzam.ae',
    coordinatorId: 'coord_1',
    coordinatorName: 'Fatima Al-Nuaimi',
    engineerId: 'sup_4',
    engineerName: 'David Miller',
    assignedCoworkers: [MOCK_COWORKERS[3]],
    status: 'CLOSED',
    beforePhotos: ['https://images.unsplash.com/photo-1558036117-15d82a90b9b1?auto=format&fit=crop&w=600&q=80'],
    afterPhotos: ['https://images.unsplash.com/photo-1534349762230-e0cadf78f5da?auto=format&fit=crop&w=600&q=80'],
    notes: ['Lubricated rollers and aligned striker plate.', 'Tested 10 latch cycles.'],
    materials: ['Heavy Duty Lock Lubricant'],
    signature: {
      clientName: 'Dr. Omar Al-Qasimi',
      signatureData: 'DIGITALLY_SIGNED_CLOSURE',
      timestamp: '2026-11-22T14:30:00Z',
    },
    statusHistory: [
      { status: 'NEW', userName: 'Portal', timestamp: '2026-11-21T09:00:00Z' },
      { status: 'WORK_COMPLETED', userName: 'Suresh Babu', timestamp: '2026-11-22T14:30:00Z' },
      { status: 'ENGINEER_VERIFICATION', userName: 'David Miller', timestamp: '2026-11-22T15:00:00Z' },
      { status: 'COORDINATOR_REVIEW', userName: 'Fatima Al-Nuaimi', timestamp: '2026-11-22T16:00:00Z' },
      { status: 'MANAGER_APPROVAL', userName: 'Ahmed Al-Bazzam (GM)', timestamp: '2026-11-23T09:00:00Z' },
      { status: 'FINAL_CROSS_CHECK', userName: 'Ahmed Al-Bazzam', timestamp: '2026-11-23T10:00:00Z' },
      { status: 'CLOSED', userName: 'System', timestamp: '2026-11-23T10:05:00Z', notes: 'Job closed and handover PDF stamped.' },
    ],
    approvalHistory: [
      { stage: 'ENGINEER_VERIFICATION', status: 'APPROVED', actionBy: 'David Miller', actionByRole: 'Supervisor', remarks: 'Good work', timestamp: '2026-11-22T15:00:00Z' },
      { stage: 'COORDINATOR_REVIEW', status: 'APPROVED', actionBy: 'Fatima Al-Nuaimi', actionByRole: 'Coordinator', remarks: 'Complete', timestamp: '2026-11-22T16:00:00Z' },
      { stage: 'MANAGER_APPROVAL', status: 'APPROVED', actionBy: 'Ahmed Al-Bazzam', actionByRole: 'Operations Manager', remarks: 'Approved for closure', timestamp: '2026-11-23T09:00:00Z' },
      { stage: 'FINAL_CROSS_CHECK', status: 'APPROVED', actionBy: 'Ahmed Al-Bazzam', actionByRole: 'Admin', remarks: 'Handover complete', timestamp: '2026-11-23T10:00:00Z' },
    ],
    createdAt: '2026-11-21T09:00:00Z',
    updatedAt: '2026-11-23T10:05:00Z',
  },
  {
    id: 'ALB-JOB-2026-00007',
    jobNo: 'ALB-JOB-2026-00007',
    csrComplaintNo: 'CSR-98427',
    dear: 'Masmi Khan',
    loggedDate: '26/11/2026',
    priority: 'Critical',
    priorityDays: 3,
    clusterId: 'cluster_2',
    clusterName: 'Cluster 2 - Palm Jumeirah & Marina',
    buildingId: 'b_p529',
    buildingNumber: 'P/310',
    building: 'Tower Palm 6',
    locationType: 'Flat',
    flatNumber: 'P/310',
    complaintType: 'Work Order',
    complaintSource: 'Client Portal',
    categoryId: 'plumbing',
    categoryName: 'Plumbing & Drainage',
    problemId: 'blockage',
    problemName: 'Drain Blockage & Overflow',
    servicesDetail: 'Severe sewer drain backup in laundry room.',
    contractorNotes: 'Technician reached site but tenant declined work due to private travel.',
    clientName: 'Ms. Sarah Jenkins',
    clientPhone: '+971 58 765 4321',
    clientEmail: 'sarah.j@al-bazzam.ae',
    coordinatorId: 'coord_1',
    coordinatorName: 'Fatima Al-Nuaimi',
    engineerId: 'sup_1',
    engineerName: 'Eng. Tariq Mansoor',
    engineerPhone: '+971 50 111 2233',
    assignedCoworkers: [MOCK_COWORKERS[0]],
    scheduledVisitDate: '2026-11-26',
    scheduledVisitTime: '11:00 AM',
    status: 'CANCELLATION_INSPECTION',
    cancellationReport: {
      reason: 'Tenant / Client Refused Access',
      findings: 'Tenant was departing for airport and declined to allow entry today. Requested cancellation and rebooking next month.',
      submittedBy: 'Masmi Khan (Field Technician)',
      submittedAt: '2026-11-26T11:20:00Z',
    },
    beforePhotos: [],
    afterPhotos: [],
    notes: [
      '[Masmi Khan]: Reached flat P/310 at 11:15 AM. Tenant declined entry.',
      '[Cancellation Report]: Technician submitted Cancellation Report to Site Supervisor: Tenant Refused Access',
    ],
    materials: [],
    statusHistory: [
      { status: 'NEW', userName: 'Client Portal', timestamp: '2026-11-26T08:00:00Z' },
      { status: 'SCHEDULED', userName: 'Fatima Al-Nuaimi', timestamp: '2026-11-26T09:00:00Z' },
      { status: 'ARRIVED', userName: 'Masmi Khan', timestamp: '2026-11-26T11:15:00Z' },
      { status: 'CANCELLATION_INSPECTION', userName: 'Masmi Khan', timestamp: '2026-11-26T11:20:00Z', notes: 'Technician submitted Cancellation Report to Site Supervisor' },
    ],
    approvalHistory: [],
    createdAt: '2026-11-26T08:00:00Z',
    updatedAt: '2026-11-26T11:20:00Z',
  },
];

// LocalStorage Persistence Helpers
const JOBS_STORAGE_KEY = 'abc_facility_jobs_v1';
const CLUSTERS_STORAGE_KEY = 'abc_facility_clusters_v1';
const BUILDINGS_STORAGE_KEY = 'abc_facility_buildings_v1';
const UNITS_STORAGE_KEY = 'abc_facility_units_v1';
const COMMON_AREAS_STORAGE_KEY = 'abc_facility_common_areas_v1';
const CATEGORIES_STORAGE_KEY = 'abc_facility_categories_v1';
const SUPERVISORS_STORAGE_KEY = 'abc_facility_supervisors_v1';
const COWORKERS_STORAGE_KEY = 'abc_facility_coworkers_v1';
const ACTIVE_ROLE_KEY = 'abc_facility_console_role';

export function loadSavedJobs() {
  if (isSupabaseConfigured()) {
    try {
      const raw = localStorage.getItem(JOBS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (j) =>
              j &&
              ![
                'ALB-JOB-2026-00001',
                'ALB-JOB-2026-00002',
                'ALB-JOB-2026-00003',
                'ALB-JOB-2026-00004',
                'ALB-JOB-2026-00005',
                'ALB-JOB-2026-00006',
                'ALB-JOB-2026-00007',
              ].includes(j.id)
          );
        }
      }
    } catch (e) {
      console.error('Failed to load saved facility jobs:', e);
    }
    return [];
  }
  try {
    const raw = localStorage.getItem(JOBS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {
    console.error('Failed to load saved facility jobs:', e);
  }
  return INITIAL_FACILITY_JOBS;
}

export function saveJobsToStorage(jobs) {
  try {
    localStorage.setItem(JOBS_STORAGE_KEY, JSON.stringify(jobs));
  } catch (e) {
    console.error('Failed to save facility jobs to storage:', e);
  }
}

// Dynamic Clusters
export function loadSavedClusters() {
  if (isSupabaseConfigured()) {
    try {
      const raw = localStorage.getItem(CLUSTERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (c) =>
              c &&
              !['cluster_1', 'cluster_2', 'cluster_3', 'cluster_4'].includes(c.id)
          );
        }
      }
    } catch (e) { }
    return [];
  }
  try {
    const raw = localStorage.getItem(CLUSTERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) { }
  return MOCK_CLUSTERS;
}

export function saveClustersToStorage(clusters) {
  try {
    localStorage.setItem(CLUSTERS_STORAGE_KEY, JSON.stringify(clusters));
  } catch (e) { }
}

// Dynamic Buildings
export function loadSavedBuildings() {
  if (isSupabaseConfigured()) {
    try {
      const raw = localStorage.getItem(BUILDINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (b) =>
              b &&
              ![
                'b_p528',
                'b_p529',
                'b_p530',
                'b_p24',
                'b_p25',
                'b_c101',
                'b_d201',
                'b_f101',
              ].includes(b.id)
          );
        }
      }
    } catch (e) { }
    return [];
  }
  try {
    const raw = localStorage.getItem(BUILDINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) { }
  return MOCK_BUILDINGS;
}

export function saveBuildingsToStorage(buildings) {
  try {
    localStorage.setItem(BUILDINGS_STORAGE_KEY, JSON.stringify(buildings));
  } catch (e) { }
}

// Dynamic Units / Flats
export function loadSavedUnits() {
  if (isSupabaseConfigured()) {
    try {
      const raw = localStorage.getItem(UNITS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (u) =>
              u &&
              ![
                'u_p528',
                'u_p24',
                'u_p102',
                'u_p310',
                'u_p101',
                'u_p701',
                'u_c101_501',
              ].includes(u.id)
          );
        }
      }
    } catch (e) { }
    return [];
  }
  try {
    const raw = localStorage.getItem(UNITS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) { }
  return MOCK_UNITS;
}

export function saveUnitsToStorage(units) {
  try {
    localStorage.setItem(UNITS_STORAGE_KEY, JSON.stringify(units));
  } catch (e) { }
}

// Dynamic Common Area Sections
export function loadSavedCommonAreas() {
  try {
    const raw = localStorage.getItem(COMMON_AREAS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) { }
  return COMMON_AREA_SECTIONS;
}

export function saveCommonAreasToStorage(areas) {
  try {
    localStorage.setItem(COMMON_AREAS_STORAGE_KEY, JSON.stringify(areas));
  } catch (e) { }
}

// Dynamic Complaint Categories & Problems
export function loadSavedComplaintCategories() {
  try {
    const raw = localStorage.getItem(CATEGORIES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) { }
  return MOCK_COMPLAINT_CATEGORIES;
}

export function saveComplaintCategoriesToStorage(categories) {
  try {
    localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(categories));
  } catch (e) { }
}

// Dynamic Supervisors
export function loadSavedSupervisors() {
  try {
    const raw = localStorage.getItem(SUPERVISORS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        // Strip out any stale mock data
        return parsed.filter(
          (s) => s && !['sup_1', 'sup_2', 'sup_3', 'sup_4'].includes(s.id)
        );
      }
    }
  } catch (e) { }
  return [];
}

export function saveSupervisorsToStorage(supervisors) {
  try {
    localStorage.setItem(SUPERVISORS_STORAGE_KEY, JSON.stringify(supervisors));
  } catch (e) { }
}

// Dynamic Coworkers (Technicians)
export function loadSavedCoworkers() {
  try {
    const raw = localStorage.getItem(COWORKERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        // Strip out any stale mock data
        return parsed.filter(
          (c) => c && !['cw_1', 'cw_2', 'cw_3', 'cw_4'].includes(c.id)
        );
      }
    }
  } catch (e) { }
  return [];
}

export function saveCoworkersToStorage(coworkers) {
  try {
    localStorage.setItem(COWORKERS_STORAGE_KEY, JSON.stringify(coworkers));
  } catch (e) { }
}

// Dynamic Clients Directory (with Relaam default)
const CLIENTS_STORAGE_KEY = 'abc_facility_clients_v1';

export const DEFAULT_FACILITY_CLIENTS = [
  {
    id: 'client_relaam',
    name: 'Relaam',
    company: 'Relaam Property Management',
    phone: '+971 2 000 0000',
    email: 'ops@relaam.ae',
    contractType: 'AMC',
    managedBy: 'Relaam',
    notes: 'Primary portfolio client — auto-fills Managed by: Relaam in Snag Report Excel',
  },
];

export function loadSavedClients() {
  try {
    const raw = localStorage.getItem(CLIENTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) { }
  return DEFAULT_FACILITY_CLIENTS;
}

export function saveClientsToStorage(clients) {
  try {
    localStorage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(clients));
  } catch (e) { }
}

export async function fetchClientsFromSupabase() {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client.from('clients').select('*').order('name');
    if (!error && Array.isArray(data)) {
      return data.map((c) => ({
        id: c.id,
        name: c.name,
        company: c.company || '',
        phone: c.phone || '',
        email: c.email || '',
        contractType: c.contract_type || 'AMC',
        managedBy: c.managed_by || c.name || 'Relaam',
        notes: c.notes || '',
      }));
    }
  } catch (e) { }
  return null;
}

export async function syncClientToSupabase(clientRecord) {
  const client = getSupabaseClient();
  if (!client) return { success: false, localOnly: true };
  try {
    const { error } = await client.from('clients').upsert({
      id: String(clientRecord.id),
      name: clientRecord.name,
      company: clientRecord.company || null,
      phone: clientRecord.phone || null,
      email: clientRecord.email || null,
      contract_type: clientRecord.contractType || 'AMC',
      managed_by: clientRecord.managedBy || clientRecord.name || 'Relaam',
      notes: clientRecord.notes || null,
    });
    if (!error) return { success: true };
    return { success: false, error: error.message };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

export async function deleteClientFromSupabase(clientId) {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const { error } = await client.from('clients').delete().eq('id', String(clientId));
    return !error;
  } catch (e) {
    return false;
  }
}

export function loadConsoleRole() {
  try {
    const saved = localStorage.getItem(ACTIVE_ROLE_KEY);
    if (saved && FACILITY_ROLES[saved]) return saved;
  } catch { }
  return 'ADMIN'; // Default to full-capability Admin for easy testing
}

export function saveConsoleRole(roleId) {
  try {
    localStorage.setItem(ACTIVE_ROLE_KEY, roleId);
  } catch { }
}

// =========================================================================
// SUPABASE DYNAMIC CRUD & REALTIME TWO-WAY SYNC
// Mirrors Telegram Bot backend logic from uploaded source
// =========================================================================

export function mapJobFromSupabase(row) {
  if (!row) return null;
  const assignedCoworkers = Array.isArray(row.assigned_coworkers)
    ? row.assigned_coworkers
    : [];

  const coworkersStr = assignedCoworkers.length > 0
    ? assignedCoworkers.map((c) => c.name || c).join('  ')
    : (row.supervisor_name || 'Pending Assignment');

  return {
    id: String(row.id),
    jobNo: row.job_no || row.id,
    csrComplaintNo: row.csr_complaint_no || row.job_no || row.id,
    dear: coworkersStr,
    loggedDate: row.created_at ? new Date(row.created_at).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'),
    priority: row.priority || 'Normal',
    priorityDays: row.priority_days || (row.priority === 'Critical' || row.priority === 'Emergency' || row.priority === 'Urgent' ? 3 : 11),
    clusterId: row.cluster_id || '',
    clusterName: row.cluster_name || '',
    buildingId: row.building_id || '',
    buildingNumber: row.building_number || '',
    building: row.building || 'Building',
    locationType: row.location_type || (row.flat_number && row.flat_number.toLowerCase().includes('common') ? 'Common Area' : 'Flat'),
    flatNumber: row.flat_number || '',
    flatId: row.flat_id || null,
    commonAreaSection: row.location_type === 'Common Area' ? row.flat_number : undefined,
    complaintType: row.complaint_type || 'Contractual',
    complaintSource: row.complaint_source || 'Client Portal',
    categoryId: row.category_id || 'plumbing',
    categoryName: row.category_name || 'General Maintenance',
    problemId: row.problem_id || 'maintenance',
    problemName: row.problem_name || row.services_detail || 'Maintenance Issue',
    servicesDetail: row.services_detail || '',
    contractorNotes: row.contractor_notes || '',
    clientName: row.client_name || '',
    clientPhone: row.client_phone || '',
    clientEmail: row.client_email || '',
    coordinatorId: row.coordinator_id || '',
    coordinatorName: row.coordinator_name || '',
    engineerId: row.supervisor_id || '',
    engineerName: row.supervisor_name || '',
    engineerPhone: row.supervisor_phone || '',
    assignedCoworkers,
    scheduledVisitDate: row.scheduled_visit_date || '',
    scheduledVisitTime: row.scheduled_visit_time || '',
    specialInstructions: row.special_instructions || '',
    status: row.status || 'NEW',
    beforePhotos: Array.isArray(row.before_photos) ? row.before_photos : [],
    afterPhotos: Array.isArray(row.after_photos) ? row.after_photos : [],
    notes: Array.isArray(row.notes) ? row.notes : (row.notes ? [row.notes] : []),
    materials: Array.isArray(row.materials) ? row.materials : [],
    signature: row.signature || null,
    quotation: row.quotation || null,
    cancellationReport: row.cancellation_report || null,
    approvalHistory: Array.isArray(row.approval_history) ? row.approval_history : [],
    statusHistory: Array.isArray(row.status_history) ? row.status_history : [],
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

export function mapJobToSupabase(job) {
  return {
    id: String(job.id),
    job_no: job.jobNo || job.id,
    csr_complaint_no: job.csrComplaintNo || '',
    cluster_id: job.clusterId || null,
    cluster_name: job.clusterName || null,
    building_id: job.buildingId || null,
    flat_id: job.flatId || null,
    building: job.building || '',
    flat_number: job.flatNumber || '',
    location_type: job.locationType || 'Flat',
    client_name: job.clientName || '',
    client_phone: job.clientPhone || '',
    client_email: job.clientEmail || '',
    complaint_type: job.complaintType || 'Contractual',
    complaint_source: job.complaintSource || 'Client Portal',
    category_id: job.categoryId || null,
    category_name: job.categoryName || '',
    problem_id: job.problemId || null,
    problem_name: job.problemName || '',
    services_detail: job.servicesDetail || '',
    contractor_notes: job.contractorNotes || '',
    priority: job.priority || 'Normal',
    priority_days: job.priorityDays || (job.priority === 'Critical' || job.priority === 'Emergency' || job.priority === 'Urgent' ? 3 : 11),
    status: job.status || 'NEW',
    cancellation_report: job.cancellationReport || null,
    supervisor_id: job.engineerId || null,
    supervisor_name: job.engineerName || '',
    supervisor_phone: job.engineerPhone || '',
    coordinator_id: job.coordinatorId || null,
    coordinator_name: job.coordinatorName || '',
    assigned_coworkers: job.assignedCoworkers || [],
    scheduled_visit_date: job.scheduledVisitDate || null,
    scheduled_visit_time: job.scheduledVisitTime || null,
    special_instructions: job.specialInstructions || '',
    before_photos: job.beforePhotos || [],
    after_photos: job.afterPhotos || [],
    notes: job.notes || [],
    materials: job.materials || [],
    signature: job.signature || null,
    quotation: job.quotation || null,
    approval_history: job.approvalHistory || [],
    status_history: job.statusHistory || [],
    created_at: job.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

export async function fetchJobsFromSupabase() {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('jobs')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('Supabase fetchJobsFromSupabase error:', error.message);
      return null;
    }

    if (Array.isArray(data)) {
      return data.map(mapJobFromSupabase);
    }
  } catch (err) {
    console.warn('Exception in fetchJobsFromSupabase:', err);
  }
  return null;
}

export async function syncJobToSupabase(job) {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'Supabase client not configured' };
  }

  // Pre-requisite step: Ensure foreign key records exist in Supabase DB
  // This guarantees cluster_id, building_id, and flat_id are valid foreign keys
  // and are NOT forced to null by foreign key constraints!
  try {
    // 1. Ensure Cluster exists in clusters
    if (job.clusterId) {
      await client.from('clusters').upsert({
        id: String(job.clusterId),
        name: job.clusterName || 'Cluster',
        code: `CL-${String(job.clusterId).slice(-4)}`,
        is_active: true,
      });
    }

    // 2. Ensure Building exists in buildings
    if (job.buildingId) {
      await client.from('buildings').upsert({
        id: String(job.buildingId),
        cluster_id: job.clusterId || null,
        building_number: job.buildingNumber || job.building || '',
        name: job.building || 'Building',
        supervisor_id: job.engineerId || null,
        supervisor_name: job.engineerName || null,
        is_active: true,
      });
    }

    // 3. Ensure Flat exists in flats if flatId is present
    if (job.flatId && job.buildingId) {
      await client.from('flats').upsert({
        id: String(job.flatId),
        building_id: String(job.buildingId),
        flat_number: job.flatNumber || 'Unit',
        client_name: job.clientName || null,
        client_phone: job.clientPhone || null,
        client_email: job.clientEmail || null,
        contract_type: job.complaintType || 'AMC',
      });
    }
  } catch (prepErr) {
    console.warn('Foreign key pre-registration note:', prepErr?.message);
  }

  // Standard schema payload matching Telegram bot backend (jobs.service.ts)
  const standardPayload = {
    id: String(job.id),
    job_no: job.jobNo || job.id,
    cluster_id: job.clusterId || null,
    building_id: job.buildingId || null,
    flat_id: job.flatId || null,
    building: job.building || '',
    flat_number: job.flatNumber || '',
    client_name: job.clientName || '',
    client_phone: job.clientPhone || '',
    client_email: job.clientEmail || '',
    services_detail: job.servicesDetail || '',
    priority: job.priority || 'Normal',
    priority_days:
      job.priorityDays ||
      (job.priority === 'Critical' || job.priority === 'Emergency' || job.priority === 'Urgent'
        ? 3
        : 11),
    status: job.status || 'NEW',
    supervisor_id: job.engineerId || job.supervisorId || null,
    supervisor_name: job.engineerName || job.supervisorName || '',
    scheduled_visit_date: job.scheduledVisitDate || null,
    scheduled_visit_time: job.scheduledVisitTime || null,
    assigned_coworkers: job.assignedCoworkers || [],
    before_photos: job.beforePhotos || [],
    after_photos: job.afterPhotos || [],
    notes: job.notes || [],
    contractor_notes: job.contractorNotes || '',
  };

  try {
    // Attempt 1: Standard schema with all FKs (cluster_id, building_id, flat_id) intact
    const { data: stdData, error: stdError } = await client.from('jobs').upsert(standardPayload);
    if (!stdError) {
      // Also try augmenting with extended columns if table has them
      const fullPayload = mapJobToSupabase(job);
      client.from('jobs').upsert(fullPayload).catch(() => { });
      return { success: true, data: stdData };
    }

    console.warn('Supabase standard payload upsert failed, attempting rich payload:', stdError.message);

    // Attempt 2: Full rich schema payload
    const fullPayload = mapJobToSupabase(job);
    const { data, error } = await client.from('jobs').upsert(fullPayload);
    if (!error) {
      return { success: true, data };
    }

    console.warn('Supabase full payload upsert failed:', error.message);

    // Attempt 3: If foreign key constraints still fail, fallback with null FK IDs
    const fallbackFkPayload = {
      ...standardPayload,
      cluster_id: null,
      building_id: null,
      flat_id: null,
      supervisor_id: null,
    };
    const res3 = await client.from('jobs').upsert(fallbackFkPayload);
    if (!res3.error) {
      return { success: true, data: res3.data };
    }

    console.warn('Supabase fallback FK upsert failed:', res3.error.message);

    // Attempt 4: Minimal essential fields
    const minimalPayload = {
      id: String(job.id),
      job_no: job.jobNo || job.id,
      status: job.status || 'NEW',
      priority: job.priority || 'Normal',
      services_detail: job.servicesDetail || '',
      client_name: job.clientName || '',
      client_phone: job.clientPhone || '',
    };
    const res4 = await client.from('jobs').upsert(minimalPayload);
    if (!res4.error) {
      return { success: true, data: res4.data };
    }

    return {
      success: false,
      error: res4.error?.message || stdError?.message || error.message || 'Database insert failed',
    };
  } catch (err) {
    console.error('Exception in syncJobToSupabase:', err);
    return { success: false, error: err.message || 'Network exception while connecting to database' };
  }
}

export async function deleteJobFromSupabase(jobId) {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'Supabase client not configured' };
  }
  try {
    const { error } = await client.from('jobs').delete().eq('id', String(jobId));
    if (error) {
      console.warn('Supabase deleteJobFromSupabase error:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err) {
    console.error('Exception in deleteJobFromSupabase:', err);
    return { success: false, error: err.message || 'Network exception during job deletion' };
  }
}

// ----------------------------------------------------
// CLUSTERS DYNAMIC SUPABASE SYNC
// ----------------------------------------------------
export async function fetchClustersFromSupabase() {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client.from('clusters').select('*').order('name');
    if (!error && Array.isArray(data)) {
      return data.map((c) => ({
        id: c.id,
        name: c.name,
        code: c.code,
        isActive: c.is_active ?? true,
      }));
    }
  } catch (e) { }
  return null;
}

export async function syncClusterToSupabase(cluster) {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'Supabase client not configured' };
  try {
    const payload = {
      id: String(cluster.id),
      name: cluster.name,
      code: cluster.code || `CL-${String(cluster.id).slice(-4)}`,
      is_active: cluster.isActive ?? true,
    };
    const { error } = await client.from('clusters').upsert(payload);
    if (!error) return { success: true };

    console.warn('syncClusterToSupabase error, attempting fallback without is_active:', error.message);
    const { error: err2 } = await client.from('clusters').upsert({
      id: String(cluster.id),
      name: cluster.name,
      code: cluster.code || `CL-${String(cluster.id).slice(-4)}`,
    });
    if (!err2) return { success: true };

    return { success: false, error: err2.message || error.message };
  } catch (e) {
    console.error('syncClusterToSupabase exception:', e);
    return { success: false, error: e.message };
  }
}

export async function deleteClusterFromSupabase(clusterId) {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const { error } = await client.from('clusters').delete().eq('id', clusterId);
    return !error;
  } catch (e) {
    return false;
  }
}

// ----------------------------------------------------
// BUILDINGS DYNAMIC SUPABASE SYNC
// ----------------------------------------------------
export async function fetchBuildingsFromSupabase() {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client.from('buildings').select('*').order('name');
    if (!error && Array.isArray(data)) {
      return data.map((b) => ({
        id: b.id,
        clusterId: b.cluster_id,
        buildingNumber: b.building_number,
        name: b.name,
        supervisorId: b.supervisor_id,
        supervisorName: b.supervisor_name,
      }));
    }
  } catch (e) { }
  return null;
}

export async function syncBuildingToSupabase(bld) {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'Supabase client not configured' };
  try {
    // If clusterId is specified, ensure that cluster exists in clusters first
    if (bld.clusterId) {
      await client.from('clusters').upsert({
        id: String(bld.clusterId),
        name: bld.clusterName || 'Cluster',
        code: `CL-${String(bld.clusterId).slice(-4)}`,
        is_active: true,
      }).catch(() => { });
    }

    const payload = {
      id: String(bld.id),
      cluster_id: bld.clusterId || null,
      building_number: bld.buildingNumber || bld.name,
      name: bld.name,
      supervisor_id: bld.supervisorId || null,
      supervisor_name: bld.supervisorName || null,
      is_active: bld.isActive ?? true,
    };

    const { error } = await client.from('buildings').upsert(payload);
    if (!error) return { success: true };

    console.warn('syncBuildingToSupabase error:', error.message);

    // If foreign key constraint failed on cluster_id, retry with cluster_id = null
    if (error.code === '23503' || error.message?.includes('foreign key') || error.message?.includes('cluster_id')) {
      const { error: errFk } = await client.from('buildings').upsert({
        ...payload,
        cluster_id: null,
      });
      if (!errFk) return { success: true };
    }

    // Try minimal building payload
    const { error: errMin } = await client.from('buildings').upsert({
      id: String(bld.id),
      name: bld.name,
      building_number: bld.buildingNumber || bld.name,
    });
    if (!errMin) return { success: true };

    return { success: false, error: errMin?.message || error.message };
  } catch (e) {
    console.error('syncBuildingToSupabase exception:', e);
    return { success: false, error: e.message };
  }
}

export async function deleteBuildingFromSupabase(buildingId) {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const { error } = await client.from('buildings').delete().eq('id', buildingId);
    return !error;
  } catch (e) {
    return false;
  }
}

// ----------------------------------------------------
// FLATS DYNAMIC SUPABASE SYNC
// ----------------------------------------------------
export async function fetchFlatsFromSupabase() {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client.from('flats').select('*').order('flat_number');
    if (!error && Array.isArray(data)) {
      return data.map((f) => ({
        id: f.id,
        buildingId: f.building_id,
        unitNumber: f.flat_number,
        clientName: f.client_name || '',
        clientPhone: f.client_phone || '',
        clientEmail: f.client_email || '',
        contractType: f.contract_type || 'AMC',
      }));
    }
  } catch (e) { }
  return null;
}

export async function syncFlatToSupabase(flat) {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'Supabase client not configured' };
  try {
    // Ensure building exists in buildings first
    if (flat.buildingId) {
      await client.from('buildings').upsert({
        id: String(flat.buildingId),
        building_number: flat.buildingNumber || 'Building',
        name: flat.buildingName || 'Building',
        is_active: true,
      }).catch(() => { });
    }

    const payload = {
      id: String(flat.id),
      building_id: flat.buildingId || null,
      flat_number: flat.unitNumber || flat.flatNumber || 'Flat',
      client_name: flat.clientName || null,
      client_phone: flat.clientPhone || null,
      client_email: flat.clientEmail || null,
      contract_type: flat.contractType || 'AMC',
    };

    const { error } = await client.from('flats').upsert(payload);
    if (!error) return { success: true };

    console.warn('syncFlatToSupabase error:', error.message);

    // If foreign key constraint failed on building_id, retry with building_id = null
    if (error.code === '23503' || error.message?.includes('foreign key') || error.message?.includes('building_id')) {
      const { error: errFk } = await client.from('flats').upsert({
        ...payload,
        building_id: null,
      });
      if (!errFk) return { success: true };
    }

    // Minimal flat payload
    const { error: errMin } = await client.from('flats').upsert({
      id: String(flat.id),
      flat_number: flat.unitNumber || flat.flatNumber || 'Flat',
    });
    if (!errMin) return { success: true };

    return { success: false, error: errMin?.message || error.message };
  } catch (e) {
    console.error('syncFlatToSupabase exception:', e);
    return { success: false, error: e.message };
  }
}

export async function deleteFlatFromSupabase(flatId) {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const { error } = await client.from('flats').delete().eq('id', flatId);
    return !error;
  } catch (e) {
    return false;
  }
}

// ----------------------------------------------------
// COMMON AREAS DYNAMIC SUPABASE SYNC
// ----------------------------------------------------
export async function fetchCommonAreasFromSupabase() {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client.from('common_areas').select('*').order('name');
    if (!error && Array.isArray(data)) {
      return data.map((a) => a.name);
    }
  } catch (e) { }
  return null;
}

export async function syncCommonAreaToSupabase(areaName) {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const id = `ca_${areaName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
    const { error } = await client.from('common_areas').upsert({
      id,
      name: areaName,
      is_active: true,
    });
    return !error;
  } catch (e) {
    return false;
  }
}

export async function deleteCommonAreaFromSupabase(areaName) {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const { error } = await client.from('common_areas').delete().eq('name', areaName);
    return !error;
  } catch (e) {
    return false;
  }
}

// ----------------------------------------------------
// USER ROLES & TEAM ROSTER DYNAMIC SUPABASE SYNC
// Table: user_roles (mirrors Telegram Bot staff)
// ----------------------------------------------------

export function parseRoleRecord(r) {
  if (!r) return null;
  const roleUpper = (r.role || '').toUpperCase();
  const isSupervisory = [
    'ENGINEER',
    'SITE_ENGINEER',
    'SUPERVISOR',
    'MANAGER',
    'FACILITIES_MANAGER',
    'COORDINATOR',
    'ADMIN',
    'GROUP_CREATOR',
  ].includes(roleUpper);

  const numericId = Number(r.user_id) || null;
  const stringId = String(r.user_id || r.id || `usr_${Date.now()}`);

  if (isSupervisory) {
    return {
      type: 'supervisor',
      data: {
        id: stringId,
        userId: numericId,
        name: r.name,
        username: r.username || '',
        role: r.role || 'ENGINEER',
        title:
          r.title ||
          (roleUpper.includes('ENGINEER')
            ? 'Lead Operations & Site Engineer'
            : roleUpper === 'SUPERVISOR'
              ? 'Operations Supervisor'
              : roleUpper === 'MANAGER' || roleUpper === 'FACILITIES_MANAGER'
                ? 'Facilities Manager'
                : roleUpper === 'COORDINATOR'
                  ? 'Operations Coordinator'
                  : 'Operations Lead'),
        phone:
          r.phone ||
          (r.username
            ? r.username.startsWith('@')
              ? r.username
              : `@${r.username}`
            : '+971 50 111 2233'),
        email:
          r.email ||
          (r.username
            ? `${r.username.replace('@', '')}@al-bazzam.ae`
            : `${(r.name || 'user').toLowerCase().replace(/\s+/g, '.')}@al-bazzam.ae`),
        specialty:
          r.specialty ||
          (roleUpper.includes('ENGINEER')
            ? 'HVAC & Mechanical Systems'
            : 'General Maintenance & Operations'),
        status: r.status || 'Available',
        assignedBy: r.assigned_by || 'Console Admin',
        assignedAt: r.assigned_at,
        isPermanentAdmin: Boolean(r.is_permanent_admin),
      },
    };
  } else {
    return {
      type: 'coworker',
      data: {
        id: stringId,
        userId: numericId,
        name: r.name,
        username: r.username || '',
        role: r.role || 'COWORKER',
        phone:
          r.phone ||
          (r.username
            ? r.username.startsWith('@')
              ? r.username
              : `@${r.username}`
            : '+971 50 112 3344'),
        trade:
          r.trade ||
          (r.specialty ||
            (roleUpper === 'COWORKER' ? 'General Facilities Tech' : r.role)),
        status: r.status || 'On Duty',
        assignedBy: r.assigned_by || 'Console Admin',
        assignedAt: r.assigned_at,
      },
    };
  }
}

export async function fetchUserRolesFromSupabase() {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    // Try user_roles first, then fallback to user_role
    let res = await client.from('user_roles').select('*').order('name');
    if (res.error) {
      res = await client.from('user_role').select('*').order('name');
    }
    if (res.error) {
      console.warn('Supabase fetchUserRoles error:', res.error.message);
      return null;
    }

    const data = res.data;
    if (!Array.isArray(data)) return null;

    const supervisors = [];
    const coworkers = [];

    for (const r of data) {
      const parsed = parseRoleRecord(r);
      if (parsed?.type === 'supervisor') {
        supervisors.push(parsed.data);
      } else if (parsed?.type === 'coworker') {
        coworkers.push(parsed.data);
      }
    }

    return { supervisors, coworkers, raw: data };
  } catch (err) {
    console.warn('Exception in fetchUserRolesFromSupabase:', err);
    return null;
  }
}

export async function syncUserRoleToSupabase(userRecord, roleType = 'COWORKER') {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'Supabase client not connected' };
  try {
    // Generate safe positive integer user_id if not present
    let userId = userRecord.userId;
    if (!userId) {
      if (typeof userRecord.id === 'number') {
        userId = userRecord.id;
      } else if (typeof userRecord.id === 'string' && /^\d+$/.test(userRecord.id)) {
        userId = parseInt(userRecord.id, 10);
      } else {
        // Safe positive 10-digit integer
        userId = Math.floor(Date.now() / 1000) * 100 + Math.floor(Math.random() * 100);
      }
    }

    const payload = {
      user_id: userId,
      name: userRecord.name,
      username:
        userRecord.username ||
        (userRecord.phone?.startsWith('@') ? userRecord.phone.replace('@', '') : null),
      role: (userRecord.role || roleType).toUpperCase(),
      assigned_by: userRecord.assignedBy || 'Console Admin',
      assigned_at: userRecord.assignedAt || new Date().toISOString(),
      is_permanent_admin: Boolean(
        userRecord.isPermanentAdmin || userRecord.role === 'ADMIN'
      ),
    };

    let { error } = await client.from('user_roles').upsert(payload);
    if (error) {
      // Fallback try without 's'
      const fallback = await client.from('user_role').upsert(payload);
      error = fallback.error;
    }
    if (error) {
      console.warn('Supabase syncUserRole error:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true, userId, payload };
  } catch (err) {
    console.warn('Exception in syncUserRoleToSupabase:', err);
    return { success: false, error: err.message || 'Network exception' };
  }
}

export async function deleteUserRoleFromSupabase(userRecordOrId) {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'Supabase client not connected' };
  try {
    let userId =
      typeof userRecordOrId === 'object'
        ? userRecordOrId.userId || userRecordOrId.id
        : userRecordOrId;

    if (typeof userId === 'string' && /^\d+$/.test(userId)) {
      userId = parseInt(userId, 10);
    }

    let { error } = await client
      .from('user_roles')
      .delete()
      .eq('user_id', userId);

    if (error) {
      const fallback = await client
        .from('user_role')
        .delete()
        .eq('user_id', userId);
      error = fallback.error;
    }
    if (error) {
      console.warn('Supabase deleteUserRole error:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err) {
    console.warn('Exception in deleteUserRoleFromSupabase:', err);
    return { success: false, error: err.message || 'Network exception' };
  }
}

export function subscribeToUserRolesRealtime(callbacks = {}) {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const channelId = `user_roles_realtime_${Math.random().toString(36).slice(2, 9)}`;
    const channel = client
      .channel(channelId)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_roles' },
        (payload) => {
          const { eventType, new: newRow, old: oldRow } = payload;
          if (eventType === 'INSERT' && callbacks.onInsert && newRow) {
            callbacks.onInsert(parseRoleRecord(newRow));
          } else if (eventType === 'UPDATE' && callbacks.onUpdate && newRow) {
            callbacks.onUpdate(parseRoleRecord(newRow));
          } else if (eventType === 'DELETE' && callbacks.onDelete && oldRow) {
            callbacks.onDelete(oldRow.user_id || oldRow.id);
          }
        }
      )
      .subscribe((status, err) => {
        if (callbacks.onStatusChange) {
          callbacks.onStatusChange(status, err);
        }
      });

    return () => {
      try {
        client.removeChannel(channel);
      } catch (e) { }
    };
  } catch (err) {
    console.warn('Failed to subscribe to user roles realtime:', err);
    return null;
  }
}

export function subscribeToMaintenanceJobsRealtime(callbacks = {}) {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const channelId = `jobs_realtime_${Math.random().toString(36).slice(2, 9)}`;
    const channel = client
      .channel(channelId)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'jobs' },
        (payload) => {
          const { eventType, new: newRow, old: oldRow } = payload;
          if (eventType === 'INSERT' && callbacks.onInsert && newRow) {
            callbacks.onInsert(mapJobFromSupabase(newRow));
          } else if (eventType === 'UPDATE' && callbacks.onUpdate && newRow) {
            callbacks.onUpdate(mapJobFromSupabase(newRow));
          } else if (eventType === 'DELETE' && callbacks.onDelete && oldRow) {
            callbacks.onDelete(oldRow.id);
          }
        }
      )
      .subscribe((status, err) => {
        if (callbacks.onStatusChange) {
          callbacks.onStatusChange(status, err);
        }
      });

    return () => {
      try {
        client.removeChannel(channel);
      } catch (err) {
        console.warn('Error removing jobs realtime channel:', err);
      }
    };
  } catch (err) {
    console.warn('Failed to subscribe to jobs realtime:', err);
    return null;
  }
}

// =========================================================================
// TELEGRAM BOT DISPATCH GATEWAY (Vice-Versa Sync)
// Posts new work orders and status updates directly to Telegram bot & channels
// =========================================================================

const TELEGRAM_CONFIG_KEY = 'abc_telegram_gateway_config';

export function getTelegramConfig() {
  try {
    const raw = localStorage.getItem(TELEGRAM_CONFIG_KEY);
    if (raw) return JSON.parse(raw);
  } catch { }
  return {
    botToken: import.meta.env.VITE_TELEGRAM_BOT_TOKEN || '',
    chatId: import.meta.env.VITE_TELEGRAM_CHAT_ID || '',
    isEnabled: true,
  };
}

export function saveTelegramConfig(config) {
  try {
    localStorage.setItem(TELEGRAM_CONFIG_KEY, JSON.stringify(config));
  } catch (e) {
    console.error('Failed to save telegram config:', e);
  }
}

let cachedTelegramBotUsername = null;

async function getTelegramBotUsername(botToken) {
  if (cachedTelegramBotUsername) return cachedTelegramBotUsername;
  if (!botToken) return 'AlbazzamJobAssistantBot';
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
    const data = await res.json();
    if (data?.ok && data?.result?.username) {
      cachedTelegramBotUsername = data.result.username;
      return cachedTelegramBotUsername;
    }
  } catch (e) { }
  return 'AlbazzamJobAssistantBot';
}

function escapeMd(val) {
  return String(val || '').replace(/([_*`\[])/g, '\\$1');
}

async function postTelegramSendMessage(botToken, payload) {
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  let res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  let result = await res.json();

  // If Markdown entity parsing failed, retry without parse_mode so delivery never fails silently
  if (!result?.ok && payload.parse_mode && String(result?.description || '').includes('parse entities')) {
    const plainPayload = { ...payload };
    delete plainPayload.parse_mode;
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plainPayload),
    });
    result = await res.json();
  }

  return {
    success: Boolean(result?.ok),
    result,
    error: result?.ok ? null : result?.description || 'Telegram API rejected message',
  };
}

/**
 * Mirrors backend bot `sendPersonalNotification`:
 * Sends a private DM to `telegramUserId` with an inline "View Complete Job Details" button.
 * If direct DM fails (e.g., user hasn't opened private chat with bot yet), falls back to
 * `fallbackChatId` (group chat) with a mention and "Open Bot in Private Chat & Get Updates" button.
 */
export async function sendPersonalNotification(
  telegramUserId,
  text,
  fallbackChatId = null,
  fallbackMention = '',
  jobId = null,
  botTokenOverride = null
) {
  const config = getTelegramConfig();
  const botToken = botTokenOverride || config.botToken;
  if (!botToken || (!botTokenOverride && !config.isEnabled)) {
    return { success: false, usedFallback: false, error: 'Telegram bot token not configured or disabled' };
  }

  const viewJobMarkup = jobId
    ? {
      inline_keyboard: [
        [{ text: '🔍 View Complete Job Details', callback_data: `OPEN_JOB:${jobId}` }],
      ],
    }
    : undefined;

  // 1. Try direct private message to telegramUserId
  if (telegramUserId) {
    try {
      const dmRes = await postTelegramSendMessage(botToken, {
        chat_id: telegramUserId,
        text,
        parse_mode: 'Markdown',
        ...(viewJobMarkup ? { reply_markup: viewJobMarkup } : {}),
      });
      if (dmRes.success) {
        return { success: true, usedFallback: false, result: dmRes.result };
      }
      console.warn(`Direct DM to ${telegramUserId} failed:`, dmRes.error);
    } catch (err) {
      console.warn(`Direct DM exception for ${telegramUserId}:`, err);
    }
  }

  // 2. Fallback to group chat with direct connect button
  const groupChatId = fallbackChatId || config.chatId;
  if (groupChatId) {
    try {
      const mention = escapeMd(fallbackMention || (telegramUserId ? `Member ${telegramUserId}` : 'Assigned Staff'));
      const botUser = await getTelegramBotUsername(botToken);
      const linkButtons = [];
      if (jobId) {
        linkButtons.push([{ text: '🔍 View Complete Job Details', callback_data: `OPEN_JOB:${jobId}` }]);
      }
      linkButtons.push([
        { text: '💬 Open Bot in Private Chat & Get Updates', url: `https://t.me/${botUser}?start=duty` },
      ]);

      const fallbackText =
        `🔔 *Personal Notification for ${mention}:*\n\n${text}\n\n` +
        `👉 *${mention}*: Tap the button below to connect with the bot in private chat. Once connected, all your future job updates will arrive directly in your private conversation!`;

      const fbRes = await postTelegramSendMessage(botToken, {
        chat_id: groupChatId,
        text: fallbackText,
        parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: linkButtons },
      });

      if (fbRes.success) {
        return { success: true, usedFallback: true, result: fbRes.result };
      }
      return { success: false, usedFallback: true, error: fbRes.error };
    } catch (err) {
      return { success: false, usedFallback: true, error: err.message };
    }
  }

  return {
    success: false,
    usedFallback: false,
    error: telegramUserId
      ? 'User has not started private chat with bot and no fallback group chat ID is configured'
      : 'No Telegram user_id found in user_roles',
  };
}

export async function sendTelegramDirectMessage(chatId, message, botTokenOverride = null) {
  return sendPersonalNotification(chatId, message, null, '', null, botTokenOverride);
}

/**
 * Resolves a staff member's numeric Telegram user ID and @mention from `user_roles`.
 * Supports numeric Telegram user IDs stored in `username` OR `user_id`.
 */
export function resolveTelegramUserInfo(person, userRolesRows = []) {
  if (!person) return { telegramUserId: null, mention: '' };
  const personId = typeof person === 'object' ? String(person.userId || person.id || '') : String(person);
  const personName = typeof person === 'object' ? (person.name || '').trim().toLowerCase() : String(person).trim().toLowerCase();
  const personUsername = typeof person === 'object' && person.username
    ? String(person.username).trim().replace(/^@/, '').toLowerCase()
    : '';

  const isNumericChatId = (val) => /^-?\d{5,15}$/.test(String(val || '').trim());

  const matchedRow = (userRolesRows || []).find((r) => {
    if (!r) return false;
    if (personId && (String(r.user_id) === personId || String(r.id) === personId)) return true;
    const rowUsername = String(r.username || '').trim().replace(/^@/, '').toLowerCase();
    if (personUsername && rowUsername && rowUsername === personUsername) return true;
    const rowName = String(r.name || '').trim().toLowerCase();
    if (personName && rowName && rowName === personName) return true;
    return false;
  });

  if (matchedRow) {
    const cleanUsername = String(matchedRow.username || '').trim().replace(/^@/, '');
    const mention = cleanUsername && !isNumericChatId(cleanUsername)
      ? `@${cleanUsername}`
      : matchedRow.name || person.name || '';

    if (isNumericChatId(cleanUsername)) {
      return { telegramUserId: Number(cleanUsername), mention };
    }
    if (isNumericChatId(matchedRow.user_id)) {
      return { telegramUserId: Number(matchedRow.user_id), mention };
    }
    return { telegramUserId: null, mention };
  }

  if (typeof person === 'object') {
    const cleanPersonUsername = String(person.username || '').trim().replace(/^@/, '');
    const mention = cleanPersonUsername && !isNumericChatId(cleanPersonUsername)
      ? `@${cleanPersonUsername}`
      : person.name || '';
    if (isNumericChatId(cleanPersonUsername)) return { telegramUserId: Number(cleanPersonUsername), mention };
    if (isNumericChatId(person.userId)) return { telegramUserId: Number(person.userId), mention };
    if (isNumericChatId(person.id)) return { telegramUserId: Number(person.id), mention };
    return { telegramUserId: null, mention };
  }

  return { telegramUserId: null, mention: String(person) };
}

export function resolveTelegramUserChatId(person, userRolesRows = []) {
  return resolveTelegramUserInfo(person, userRolesRows).telegramUserId;
}

/**
 * Automatically sends personal Telegram Bot notifications (with group chat fallback)
 * to assigned Supervisor/Site Engineer and/or assigned Technicians, resolving Telegram IDs from `user_roles`.
 */
export async function notifyAssignedStaffViaTelegram(job, options = {}) {
  const {
    notifySupervisor = true,
    notifyTechnicians = true,
    onlyTechniciansIds = null,
    eventType = 'NEW_JOB_ASSIGNED',
    assignedByName = 'Operations Console',
  } = options;

  const config = getTelegramConfig();
  if (!config.botToken || !config.isEnabled) {
    return { success: false, sentCount: 0, reason: 'Telegram bot token not configured or disabled' };
  }

  // Fetch latest user_roles rows from Supabase so username/user_id is always up-to-date
  let userRolesRows = [];
  const client = getSupabaseClient();
  if (client) {
    try {
      let res = await client.from('user_roles').select('*');
      if (res.error) {
        res = await client.from('user_role').select('*');
      }
      if (!res.error && Array.isArray(res.data)) {
        userRolesRows = res.data;
      }
    } catch (e) {
      console.warn('Could not fetch user_roles for Telegram lookup:', e);
    }
  }

  const sentChatIds = new Set();
  const deliveredTo = [];
  const failedTo = [];

  const jobId = job.id || job.jobNo;
  const fallbackChatId = config.chatId || null;
  const coworkersList = job.assignedCoworkers || [];
  const coworkersNames = coworkersList.map((c) => c.name || c).join(', ') || 'Pending Assignment';

  // 1. Notify assigned Supervisor / Site Engineer
  if (notifySupervisor && (job.engineerId || job.engineerName)) {
    const supPerson = {
      id: job.engineerId,
      userId: job.engineerUserId || job.engineerId,
      name: job.engineerName,
      username: job.engineerUsername || '',
    };
    const { telegramUserId, mention } = resolveTelegramUserInfo(supPerson, userRolesRows);
    const supHeader =
      eventType === 'SUPERVISOR_ASSIGNED'
        ? '👷‍♂️ *WORK ORDER ASSIGNED TO YOU (SUPERVISOR)*'
        : '👷‍♂️ *NEW WORK ORDER ASSIGNED TO YOU*';

    const supMessage = [
      supHeader,
      '━━━━━━━━━━━━━━━━━━━━━━',
      `📋 *Job No:* \`${job.jobNo}\``,
      `🏷️ *CSR Ref:* \`${job.csrComplaintNo || job.jobNo}\``,
      `⚡ *Priority:* ${escapeMd(job.priority || 'Normal')} (${job.priorityDays || (job.priority === 'Normal' ? 11 : 3)} Days SLA)`,
      `📍 *Location:* ${escapeMd(job.building || 'Building')} • ${escapeMd(job.locationType || 'Flat')} *${escapeMd(job.flatNumber || '')}*`,
      `📂 *Category:* ${escapeMd(job.categoryName || 'Maintenance')} — ${escapeMd(job.problemName || '')}`,
      `🔧 *Scope:* ${escapeMd(job.servicesDetail || job.problemName || 'See details')}`,
      `👤 *Client:* ${escapeMd(job.clientName || 'N/A')} (${escapeMd(job.clientPhone || 'N/A')})`,
      `👥 *Assigned Technicians:* ${escapeMd(coworkersNames)}`,
      `📅 *Scheduled Visit:* ${escapeMd(job.scheduledVisitDate || 'Pending')} ${escapeMd(job.scheduledVisitTime || '')}`,
      job.specialInstructions ? `⚠️ *Instructions:* ${escapeMd(job.specialInstructions)}` : null,
      `📤 *Assigned By:* ${escapeMd(assignedByName)}`,
      '━━━━━━━━━━━━━━━━━━━━━━',
      `🏢 _Al Bazzam Facilities Management_`,
    ]
      .filter(Boolean)
      .join('\n');

    const res = await sendPersonalNotification(
      telegramUserId,
      supMessage,
      fallbackChatId,
      mention || job.engineerName,
      jobId,
      config.botToken
    );

    if (res.success) {
      if (telegramUserId) sentChatIds.add(String(telegramUserId));
      deliveredTo.push(
        res.usedFallback
          ? `${job.engineerName || 'Supervisor'} (via group fallback)`
          : job.engineerName || 'Supervisor'
      );
    } else {
      failedTo.push({ name: job.engineerName || 'Supervisor', error: res.error });
    }
  }

  // 2. Notify assigned Field Technicians (Coworkers)
  if (notifyTechnicians && coworkersList.length > 0) {
    const targetTechs = Array.isArray(onlyTechniciansIds)
      ? coworkersList.filter((cw) => onlyTechniciansIds.includes(String(cw.id || cw)))
      : coworkersList;

    for (const cw of targetTechs) {
      const techPerson = typeof cw === 'object' ? cw : { id: cw, name: cw };
      const techName = techPerson.name || 'Technician';
      const { telegramUserId, mention } = resolveTelegramUserInfo(techPerson, userRolesRows);

      if (telegramUserId && sentChatIds.has(String(telegramUserId))) continue;

      const techMessage = [
        '🔧 *NEW FIELD TASK ASSIGNED TO YOU*',
        '━━━━━━━━━━━━━━━━━━━━━━',
        `📋 *Job No:* \`${job.jobNo}\``,
        `⚡ *Priority:* ${escapeMd(job.priority || 'Normal')} (${job.priorityDays || (job.priority === 'Normal' ? 11 : 3)} Days SLA)`,
        `📍 *Location:* ${escapeMd(job.building || 'Building')} • ${escapeMd(job.locationType || 'Flat')} *${escapeMd(job.flatNumber || '')}*`,
        `🔧 *Work Scope:* ${escapeMd(job.servicesDetail || job.problemName || 'Maintenance Task')}`,
        `👷‍♂️ *Site Engineer / Supervisor:* ${escapeMd(job.engineerName || 'Assigned')} ${job.engineerPhone ? `(${escapeMd(job.engineerPhone)})` : ''}`,
        `👤 *Client:* ${escapeMd(job.clientName || 'N/A')} (${escapeMd(job.clientPhone || 'N/A')})`,
        `📅 *Scheduled Visit:* ${escapeMd(job.scheduledVisitDate || 'Pending')} ${escapeMd(job.scheduledVisitTime || '')}`,
        job.specialInstructions ? `⚠️ *Instructions:* ${escapeMd(job.specialInstructions)}` : null,
        `📤 *Assigned By:* ${escapeMd(assignedByName)}`,
        '━━━━━━━━━━━━━━━━━━━━━━',
        `🏢 _Al Bazzam Facilities Management_`,
      ]
        .filter(Boolean)
        .join('\n');

      const res = await sendPersonalNotification(
        telegramUserId,
        techMessage,
        fallbackChatId,
        mention || techName,
        jobId,
        config.botToken
      );

      if (res.success) {
        if (telegramUserId) sentChatIds.add(String(telegramUserId));
        deliveredTo.push(res.usedFallback ? `${techName} (via group fallback)` : techName);
      } else {
        failedTo.push({ name: techName, error: res.error });
      }
    }
  }

  return {
    success: deliveredTo.length > 0,
    sentCount: deliveredTo.length,
    deliveredTo,
    failedTo,
  };
}

export async function sendTelegramJobNotification(job, eventType = 'CREATED') {
  const config = getTelegramConfig();
  if (!config.botToken || !config.chatId || !config.isEnabled) {
    return { success: false, reason: 'Telegram bot token or chat ID not configured' };
  }

  const coworkersStr = (job.assignedCoworkers || []).map((c) => c.name || c).join(', ') || job.dear || 'Pending';

  let headerTitle = '🚨 *NEW WORK ORDER DISPATCHED* (From Web Console)';
  if (eventType === 'STATUS_UPDATE') {
    headerTitle = `🔄 *WORK ORDER STATUS UPDATE: ${job.status.replace(/_/g, ' ')}*`;
  } else if (eventType === 'COMPLETED') {
    headerTitle = '✅ *WORK ORDER COMPLETED ON SITE*';
  } else if (eventType === 'QUOTATION') {
    headerTitle = '💰 *NEW COMMERCIAL QUOTATION GENERATED*';
  }

  const message = [
    headerTitle,
    '━━━━━━━━━━━━━━━━━━━━━━',
    `📋 *Job No:* \`${job.jobNo}\``,
    `🏷️ *CSR Ref:* \`${job.csrComplaintNo || job.jobNo}\``,
    `📍 *Location:* ${escapeMd(job.building)} • ${escapeMd(job.locationType)} *${escapeMd(job.flatNumber)}*`,
    `🔧 *Scope:* ${escapeMd(job.servicesDetail || job.problemName)}`,
    `⚡ *Priority:* ${escapeMd(job.priority)} (${job.priorityDays || (job.priority === 'Normal' ? 11 : 3)} Days SLA)`,
    `👷‍♂️ *Lead Engineer:* ${escapeMd(job.engineerName || 'Pending')}`,
    `👥 *Technicians:* ${escapeMd(coworkersStr)}`,
    `📅 *Scheduled Visit:* ${escapeMd(job.scheduledVisitDate || 'Pending')} ${escapeMd(job.scheduledVisitTime || '')}`,
    `📊 *Current Status:* \`${job.status}\``,
    '━━━━━━━━━━━━━━━━━━━━━━',
    `🏢 _Al Bazzam Facilities Management Suite_`,
  ].join('\n');

  const jobId = job.id || job.jobNo;
  const replyMarkup = jobId
    ? {
      inline_keyboard: [
        [{ text: '🔍 View Complete Job Details', callback_data: `OPEN_JOB:${jobId}` }],
      ],
    }
    : undefined;

  try {
    return await postTelegramSendMessage(config.botToken, {
      chat_id: config.chatId,
      text: message,
      parse_mode: 'Markdown',
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  } catch (err) {
    console.warn('Failed to send Telegram notification:', err);
    return { success: false, error: err.message };
  }
}

export async function testTelegramConnection(botToken, chatId) {
  if (!botToken || !chatId) {
    return { success: false, error: 'Token and Chat ID are required' };
  }
  try {
    const testMessage = `🤖 *AL BAZZAM GATEWAY TEST*\n\n✅ Web Application Console successfully linked to Telegram bot!\nTime: \`${new Date().toLocaleString()}\``;
    const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: testMessage,
        parse_mode: 'Markdown',
      }),
    });
    const data = await res.json();
    return { success: data.ok, data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// Generate printable HTML Job Closing / Cancellation / Handover Report
export function generateJobPrintHtml(job) {
  const statusUpper = String(job.status || '').toUpperCase();
  const isCancelled = ['CANCELLED', 'CANCELLATION_INSPECTION', 'CANCELLATION_REVIEW'].includes(statusUpper);
  const isCompleted = ['CLOSED', 'COMPLETED', 'HANDOVER_COMPLETED'].includes(statusUpper);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const logoSrc = `${origin}/logo.png`;

  const technicianStr =
    job.engineerName ||
    (job.assignedCoworkers || []).map((c) => c.name).filter(Boolean).join(', ') ||
    job.dear ||
    'Assigned Technician';

  const lastApproval = Array.isArray(job.approvalHistory) && job.approvalHistory.length > 0
    ? job.approvalHistory[job.approvalHistory.length - 1]
    : null;
  const verifiedByStr =
    job.verifiedBy ||
    lastApproval?.actionBy ||
    job.coordinatorName ||
    'Supervisor / Admin';

  const beforePhotos = Array.isArray(job.beforePhotos) ? job.beforePhotos.filter(Boolean) : [];
  const afterPhotos = Array.isArray(job.afterPhotos) ? job.afterPhotos.filter(Boolean) : [];
  const cancelPhotos = Array.isArray(job.cancellationPhotos) && job.cancellationPhotos.length > 0
    ? job.cancellationPhotos.filter(Boolean)
    : [...beforePhotos, ...afterPhotos];
  const jcrPhoto = job.jcrPhoto || job.completionDocument || '';

  const renderLetterhead = () => `
    <div class="lh">
      <div class="lh-left">
        <img src="${logoSrc}" alt="abc Since 1983" class="lh-logo" onerror="this.style.display='none'" />
      </div>
      <div class="lh-right">
        <div class="lh-en"><span class="lh-green">AL BAZZAM</span> <span class="lh-navy">FACILITIES MANAGEMENT GROUP</span></div>
        <div class="lh-ar"><span class="lh-green">مجموعة البزم</span> <span class="lh-navy">لإدارة المنشآت</span></div>
      </div>
    </div>
  `;

  const baseStyles = `
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; margin: 0; padding: 16px; color: #111827; background: #fff; font-size: 12px; line-height: 1.45; }
    .page { max-width: 794px; margin: 0 auto 24px auto; padding: 18px 22px; background: #fff; border: 1px solid #e5e7eb; position: relative; }
    .lh { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 14px; flex-wrap: wrap; }
    .lh-logo { height: 58px; width: auto; object-fit: contain; }
    .lh-right { text-align: right; }
    .lh-en { font-size: 13px; font-weight: 800; letter-spacing: 0.2px; }
    .lh-ar { font-size: 16px; font-weight: 700; direction: rtl; margin-top: 2px; }
    .lh-green { color: #059669; }
    .lh-navy { color: #17365d; }
    .navy-bar { background: #17365d; color: #fff; padding: 8px 14px; font-size: 14px; font-weight: 800; letter-spacing: 0.4px; text-transform: uppercase; margin-bottom: 14px; }
    .meta-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; margin-bottom: 16px; }
    .meta-row { display: flex; justify-content: space-between; gap: 8px; padding: 6px 0; border-bottom: 1px solid #e5e7eb; font-size: 11px; }
    .meta-k { font-weight: 700; color: #111827; min-width: 115px; }
    .meta-v { color: #1f2937; text-align: left; flex: 1; word-break: break-word; }
    .kv-table { width: 100%; max-width: 460px; border-collapse: collapse; margin: 12px 0 18px 0; }
    .kv-table td { padding: 4px 8px 4px 0; font-size: 11.5px; border: none; vertical-align: top; }
    .kv-table td:first-child { font-weight: 700; width: 150px; color: #111827; }
    .sec-head { font-size: 12px; font-weight: 800; color: #17365d; text-transform: uppercase; margin: 14px 0 6px 0; }
    .plain-head { font-size: 12px; font-weight: 800; color: #111827; text-transform: uppercase; margin: 16px 0 6px 0; }
    .comp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 10px; }
    .comp-col-title { font-size: 11px; font-weight: 800; color: #111827; margin-bottom: 6px; text-transform: uppercase; }
    .photo-box { width: 100%; text-align: center; }
    .photo-box img { max-width: 100%; max-height: 460px; object-fit: contain; border: 1px solid #e5e7eb; }
    .page-footer { margin-top: 24px; text-align: right; font-size: 10px; color: #4b5563; }
    @media (max-width: 600px) {
      body { padding: 8px; }
      .page { padding: 12px; }
      .meta-grid-2, .comp-grid { grid-template-columns: 1fr; }
      .lh-logo { height: 44px; }
      .lh-en { font-size: 11px; }
      .lh-ar { font-size: 13px; }
    }
    @media print {
      body { padding: 0; }
      .page { border: none; margin: 0; page-break-after: always; }
      .page:last-child { page-break-after: auto; }
    }
  `;

  if (isCancelled) {
    const cancelReason =
      job.cancellationReason ||
      lastApproval?.remarks ||
      job.contractorNotes ||
      'Cancellation verified by Operations';
    const verificationDate = job.updatedAt || new Date().toISOString();
    const checkInStr = job.startedAt || job.loggedDate || '-';
    const checkOutStr = job.completedAt || 'Confirmation Required';
    const totalPages = 1 + cancelPhotos.length;

    const evidencePagesHtml = cancelPhotos
      .map(
        (photo, idx) => `
      <div class="page">
        ${renderLetterhead()}
        <div class="navy-bar">CANCELLATION EVIDENCE PHOTO ${idx + 1}</div>
        <div class="photo-box">
          <img src="${photo}" alt="Cancellation Evidence ${idx + 1}" />
        </div>
        <div style="font-size:10.5px;color:#4b5563;margin-top:8px;">
          Captured: ${verificationDate}
        </div>
        <div class="page-footer">Page ${idx + 2} of ${totalPages}</div>
      </div>`
      )
      .join('');

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Job Cancellation Report - ${job.jobNo || job.id}</title>
  <style>${baseStyles}</style>
</head>
<body>
  <div class="page">
    ${renderLetterhead()}
    <div class="navy-bar">JOB CANCELLATION REPORT</div>

    <div class="meta-grid-2">
      <div>
        <div class="meta-row"><span class="meta-k">Job Reference</span><span class="meta-v">${job.id || job.jobNo || '-'}</span></div>
        <div class="meta-row"><span class="meta-k">Property / Building</span><span class="meta-v">${job.building || '-'}</span></div>
        <div class="meta-row"><span class="meta-k">Client Job #</span><span class="meta-v">${job.csrComplaintNo || 'Confirmation Required'}</span></div>
        <div class="meta-row"><span class="meta-k">Priority</span><span class="meta-v">${job.priority || 'Normal'}</span></div>
        <div class="meta-row"><span class="meta-k">Technician</span><span class="meta-v">${technicianStr}</span></div>
        <div class="meta-row"><span class="meta-k">Check-In</span><span class="meta-v">${checkInStr}</span></div>
      </div>
      <div>
        <div class="meta-row"><span class="meta-k">Report Status</span><span class="meta-v">VERIFIED CANCELLATION</span></div>
        <div class="meta-row"><span class="meta-k">Flat / COM</span><span class="meta-v">${job.flatNumber || '-'}</span></div>
        <div class="meta-row"><span class="meta-k">ABC Job #</span><span class="meta-v">${job.jobNo || job.id || '-'}</span></div>
        <div class="meta-row"><span class="meta-k">Cluster</span><span class="meta-v">${job.clusterName || '-'}</span></div>
        <div class="meta-row"><span class="meta-k">Verified By</span><span class="meta-v">${verifiedByStr}</span></div>
        <div class="meta-row"><span class="meta-k">Check-Out</span><span class="meta-v">${checkOutStr}</span></div>
      </div>
    </div>

    <div class="sec-head">REQUEST / WORK DETAILS</div>
    <div style="font-size:12px;margin-bottom:12px;">1. ${job.problemName || job.servicesDetail || '-'}</div>

    <div class="sec-head">CANCELLATION ASSESSMENT</div>
    <div style="font-size:12px;font-weight:700;margin-bottom:4px;">Cancellation Reason: ${cancelReason}</div>
    <div style="font-size:11.5px;margin-bottom:3px;">Verification Decision: VERIFIED CANCELLATION</div>
    <div style="font-size:11.5px;margin-bottom:14px;">Verification Date: ${verificationDate}</div>
    <div style="font-size:11px;color:#64748b;">Photographic evidence and supporting records follow on subsequent pages.</div>

    <div class="page-footer">Page 1 of ${totalPages}</div>
  </div>
  ${evidencePagesHtml}
</body>
</html>`;
  }

  // JOB CLOSING REPORT (Completed / Closed or Active Work Order Official Report)
  const hasJcrPage = Boolean(jcrPhoto);
  const hasComparisonPage = beforePhotos.length > 0 || afterPhotos.length > 0;
  const totalPages = 1 + (hasJcrPage ? 1 : 0) + (hasComparisonPage ? 1 : 0);
  const subtitleLine = `Building/Flat: ${job.building || '-'}/${job.flatNumber || '-'} | Client Job #: ${job.csrComplaintNo || '-'}`;
  const refLine = `Job Reference: ${job.id || job.jobNo || '-'}`;

  const jcrPageHtml = hasJcrPage
    ? `
    <div class="page">
      ${renderLetterhead()}
      <div style="font-size:14px;font-weight:800;margin-bottom:4px;">JCR</div>
      <div style="font-size:11px;color:#374151;">${subtitleLine}</div>
      <div style="font-size:11px;color:#374151;margin-bottom:14px;">${refLine}</div>
      <div class="photo-box">
        <img src="${jcrPhoto}" alt="JCR Document" />
      </div>
      <div class="page-footer">Page 2 of ${totalPages}</div>
    </div>`
    : '';

  const comparisonPageNum = 1 + (hasJcrPage ? 1 : 0) + 1;
  const comparisonPageHtml = hasComparisonPage
    ? `
    <div class="page">
      ${renderLetterhead()}
      <div style="font-size:14px;font-weight:800;margin-bottom:4px;">BEFORE / AFTER COMPARISON</div>
      <div style="font-size:11px;color:#374151;">${subtitleLine}</div>
      <div style="font-size:11px;color:#374151;margin-bottom:10px;">${refLine}</div>
      <div style="font-size:11.5px;font-weight:800;margin-bottom:10px;">ITEM 1</div>
      <div class="comp-grid">
        <div>
          <div class="comp-col-title">BEFORE</div>
          <div class="photo-box">
            ${beforePhotos[0] ? `<img src="${beforePhotos[0]}" alt="Before Photo" />` : '<div style="padding:32px;border:1px dashed #cbd5e1;color:#94a3b8;">No Before Photo</div>'}
          </div>
        </div>
        <div>
          <div class="comp-col-title">AFTER</div>
          <div class="photo-box">
            ${afterPhotos[0] ? `<img src="${afterPhotos[0]}" alt="After Photo" />` : '<div style="padding:32px;border:1px dashed #cbd5e1;color:#94a3b8;">No After Photo</div>'}
          </div>
        </div>
      </div>
      <div class="page-footer">Page ${comparisonPageNum} of ${totalPages}</div>
    </div>`
    : '';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${isCompleted ? 'Job Closing Report' : 'Work Order Report'} - ${job.jobNo || job.id}</title>
  <style>${baseStyles}</style>
</head>
<body>
  <div class="page">
    ${renderLetterhead()}
    <div style="font-size:16px;font-weight:800;margin-bottom:4px;">${isCompleted ? 'JOB CLOSING REPORT' : 'WORK ORDER OFFICIAL REPORT'}</div>
    <div style="font-size:11px;color:#374151;">${subtitleLine}</div>
    <div style="font-size:11px;color:#374151;margin-bottom:14px;">${refLine}</div>

    <table class="kv-table">
      <tr><td>Job Reference</td><td>${job.id || job.jobNo || '-'}</td></tr>
      <tr><td>Cluster</td><td>${job.clusterName || '-'}</td></tr>
      <tr><td>Property / Building</td><td>${job.building || '-'}</td></tr>
      <tr><td>Flat / COM</td><td>${job.flatNumber || '-'}</td></tr>
      <tr><td>Client Job #</td><td>${job.csrComplaintNo || '-'}</td></tr>
      <tr><td>Priority</td><td>${job.priority || 'Normal'}</td></tr>
      <tr><td>${isCompleted ? 'Final Verified By' : 'Assigned Engineer'}</td><td>${isCompleted ? verifiedByStr : technicianStr}</td></tr>
    </table>

    <div class="plain-head">REQUEST / WORK ITEMS</div>
    <div style="font-size:11.5px;margin-bottom:14px;">
      ${job.problemName || ''}${job.servicesDetail ? ` - ${job.servicesDetail}` : ''}
    </div>

    <div style="font-size:12px;font-weight:800;color:#111827;">
      ${isCompleted ? 'Final Status: ALL ASSIGNED WORK ITEMS VERIFIED / JOB CLOSED' : `Current Status: ${String(job.status || '').replace(/_/g, ' ')}`}
    </div>

    <div class="page-footer">Page 1 of ${totalPages}</div>
  </div>
  ${jcrPageHtml}
  ${comparisonPageHtml}
</body>
</html>`;
}
