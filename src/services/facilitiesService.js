// Al Bazzam Facilities & Field Operations Data Service
// Built for Web Application Enterprise Console (Converted from NestJS/Telegram backend)
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabaseClient';
import { saveAppSettingToSupabase } from './supabaseService';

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
    description: 'Handles job intake, site/settings administration, engineer assignment, verified work review, completion and cancellation',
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

export function facilityRoleForUser(user, isAdmin = false) {
  if (isAdmin) return 'ADMIN';

  const roleText = [user?.roleTitle, user?.title, user?.role]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ')
    .trim();

  if (/group creator|owner/.test(roleText)) return 'GROUP_CREATOR';
  if (/\b(admin|administrator|staff director|super admin|system administrator)\b/.test(roleText)) return 'ADMIN';
  if (/facilities?.*manager|operations manager|\bmanager\b/.test(roleText)) return 'MANAGER';
  if (/co.?ordinator|client relations|client support/.test(roleText)) return 'COORDINATOR';
  if (/site engineer|supervisor/.test(roleText)) return 'ENGINEER';
  if (/technician|coworker|field tech/.test(roleText)) return 'COWORKER';
  if (/^it$|it support|it admin/.test(roleText)) return 'ADMIN';

  // Unrecognized staff roles receive the least privileged facilities persona.
  return 'COWORKER';
}

const normalizeAssignedValue = (value) => String(value || '').toLowerCase().trim();

export function isJobAssignedToUser(job, user) {
  if (!job || !user) return false;

  const userIds = new Set([
    user.id,
    user.userId,
    user.user_id,
    user.authUserId,
    user.auth_user_id,
  ].map(normalizeAssignedValue).filter(Boolean));
  const userEmails = new Set([user.email].map(normalizeAssignedValue).filter(Boolean));
  const userNames = new Set([user.name, user.fullName, user.username]
    .map(normalizeAssignedValue)
    .filter(Boolean));

  const matchesAssignment = (assignment) => {
    if (assignment === null || assignment === undefined) return false;
    const entry = typeof assignment === 'object'
      ? assignment
      : { name: String(assignment) };

    const assignedIds = [entry.id, entry.userId, entry.user_id, entry.authUserId, entry.auth_user_id]
      .map(normalizeAssignedValue)
      .filter(Boolean);
    if (assignedIds.some((id) => userIds.has(id))) return true;

    const assignedEmails = [entry.email, entry.userEmail, entry.user_email]
      .map(normalizeAssignedValue)
      .filter(Boolean);
    if (assignedEmails.some((email) => userEmails.has(email))) return true;

    const assignedNames = [entry.name, entry.fullName, entry.username]
      .map(normalizeAssignedValue)
      .filter(Boolean);
    if (assignedNames.some((name) => userNames.has(name))) return true;

    return false;
  };

  if (matchesAssignment({
    id: job.engineerId || job.supervisorId || job.supervisor_id,
    userId: job.engineerUserId || job.supervisorUserId,
    email: job.engineerEmail || job.supervisorEmail,
    name: job.engineerName || job.supervisorName,
  })) return true;

  const assignedCoworkers = Array.isArray(job.assignedCoworkers) ? job.assignedCoworkers : [];
  if (assignedCoworkers.some(matchesAssignment)) return true;

  // Older records sometimes store technician names in the display-only `dear` field.
  const legacyNames = String(job.dear || '')
    .split(/\s{2,}|[,;|]/)
    .map(normalizeAssignedValue)
    .filter(Boolean);
  return legacyNames.some((name) => userNames.has(name));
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
  ASSIGN_COWORKER: ['GROUP_CREATOR', 'ADMIN', 'ENGINEER'],
  UPDATE_STATUS: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR', 'ENGINEER', 'COWORKER'],
  UPLOAD_PHOTOS: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR', 'ENGINEER', 'COWORKER'],
  ADD_NOTES: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR', 'ENGINEER', 'COWORKER'],
  CAPTURE_SIGNATURE: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR', 'ENGINEER', 'COWORKER'],
  SUBMIT_COMPLETION: ['GROUP_CREATOR', 'ADMIN', 'COWORKER'],
  VERIFY_WORK: ['GROUP_CREATOR', 'ADMIN', 'ENGINEER'],
  COORDINATOR_REVIEW: ['GROUP_CREATOR', 'ADMIN', 'COORDINATOR'],
  APPROVE_CLOSE_JOB: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'],
  CANCEL_JOB: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'],
  REQUEST_QUOTATION: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'],
  PREPARE_QUOTATION: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'],
  APPROVE_QUOTATION: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'],
  MANAGE_QUOTATIONS: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'],
  MANAGE_SITES: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'],
  REVIEW_EMAIL: ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'],
  MANAGE_ROLES: ['GROUP_CREATOR', 'ADMIN'],
};

export const ROLE_PERMISSIONS_STORAGE_KEY = 'abc_facility_role_permissions';

export function getFacilityPermissionsMatrix() {
  const base = {};
  for (const [cap, roles] of Object.entries(FACILITY_PERMISSIONS)) {
    base[cap] = [...roles];
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(ROLE_PERMISSIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const cap of Object.keys(FACILITY_PERMISSIONS)) {
            if (Array.isArray(parsed[cap])) {
              base[cap] = Array.from(new Set(['GROUP_CREATOR', 'ADMIN', ...parsed[cap]]));
            }
          }
        }
      }
    }
  } catch { }
  return base;
}

export function saveFacilityPermissionsMatrixToLocal(matrix) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ROLE_PERMISSIONS_STORAGE_KEY, JSON.stringify(matrix));
    }
  } catch { }
}

export function hasFacilityPermission(role, capability) {
  const norm = normalizeFacilityRole(role);
  const matrix = getFacilityPermissionsMatrix();
  const allowed = matrix[capability] || FACILITY_PERMISSIONS[capability];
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
  { id: 'UNDER_REVIEW', label: '1. Technician Sent â€” Awaiting Review', color: 'indigo', stage: 'review' },
  { id: 'NEED_QUOTATION', label: 'Quotation Required', color: 'purple', stage: 'hold' },
  { id: 'NEED_MATERIALS', label: 'Parts / Materials Needed', color: 'rose', stage: 'hold' },
  { id: 'RESCHEDULED', label: 'Rescheduled', color: 'yellow', stage: 'scheduling' },
  // Quality Assurance & Multi-Tier Approvals (Completion Lifecycle)
  { id: 'WORK_COMPLETED', label: 'Work Finished by Tech', color: 'teal', stage: 'approval' },
  { id: 'VERIFIED', label: 'Engineer Verified', color: 'violet', stage: 'approval' },
  { id: 'ENGINEER_VERIFICATION', label: '2. Site Engineer / Supervisor Review', color: 'violet', stage: 'approval' },
  { id: 'COORDINATOR_REVIEW', label: '3. Manager / Job Coordinator Review & Close', color: 'sky', stage: 'approval' },
  { id: 'MANAGER_APPROVAL', label: '3. Manager / Job Coordinator Review & Close', color: 'blue', stage: 'approval' },
  { id: 'FINAL_CROSS_CHECK', label: '3. Manager / Job Coordinator Review & Close', color: 'emerald', stage: 'approval' },
  // Multi-Tier Review Pipeline (Cancellation Lifecycle)
  { id: 'CANCELLATION_INSPECTION', label: 'Cancellation - Supervisor Inspection', color: 'amber', stage: 'cancellation' },
  { id: 'CANCELLATION_REVIEW', label: 'Cancellation - Coordinator / Manager Review', color: 'rose', stage: 'cancellation' },
  // Terminal States
  { id: 'COMPLETED', label: 'Completed', color: 'emerald', stage: 'closed' },
  { id: 'CLOSED', label: 'Completed / Closed', color: 'emerald', stage: 'closed' },
  { id: 'CANCELLED', label: 'Cancelled', color: 'neutral', stage: 'closed' },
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


// LocalStorage Persistence Helpers
const JOBS_STORAGE_KEY = 'abc_facility_jobs_v1';
const CLUSTERS_STORAGE_KEY = 'abc_facility_clusters_v1';
const BUILDINGS_STORAGE_KEY = 'abc_facility_buildings_v1';
const UNITS_STORAGE_KEY = 'abc_facility_units_v1';
const COMMON_AREAS_STORAGE_KEY = 'abc_facility_common_areas_v1';
const CATEGORIES_STORAGE_KEY = 'abc_facility_categories_v1';
const SUPERVISORS_STORAGE_KEY = 'abc_facility_supervisors_v1';
const COWORKERS_STORAGE_KEY = 'abc_facility_coworkers_v1';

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
  return [];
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
  return [];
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
  return [];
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
  return [];
}

export function saveUnitsToStorage(units) {
  try {
    localStorage.setItem(UNITS_STORAGE_KEY, JSON.stringify(units));
  } catch (e) { }
}

// Dynamic Common Area Sections (100% DB/storage driven â€” no static defaults)
export function loadSavedCommonAreas() {
  try {
    const raw = localStorage.getItem(COMMON_AREAS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) { }
  return [];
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
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) { }
  return [];
}

export function saveComplaintCategoriesToStorage(categories) {
  try {
    localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(categories));
  } catch (e) { }
}

// Dynamic Supervisors
export function loadSavedSupervisors() {
  let list = [];
  try {
    const raw = localStorage.getItem(SUPERVISORS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed.filter(
          (s) => s && !['sup_1', 'sup_2', 'sup_3', 'sup_4'].includes(s.id)
        );
      }
    }
  } catch (e) { }

  // Also merge any SiteEngineer / Supervisor users stored in Staff Directory (abc_team_members)
  try {
    const rawTeam = localStorage.getItem('abc_team_members');
    if (rawTeam) {
      const team = JSON.parse(rawTeam);
      if (Array.isArray(team)) {
        const seen = new Set(list.map((s) => (s.email || s.name || '').toLowerCase().trim()).filter(Boolean));
        for (const m of team) {
          const rStr = String(m.role || '').toUpperCase().replace(/[\s_-]+/g, '');
          const tStr = String(m.roleTitle || m.title || '').toUpperCase().replace(/[\s_-]+/g, '');
          if (!rStr.includes('ENGINEER') && !rStr.includes('SUPERVISOR') && !tStr.includes('ENGINEER') && !tStr.includes('SUPERVISOR')) continue;
          const key = (m.email || m.name || '').toLowerCase().trim();
          if (key && seen.has(key)) continue;
          if (key) seen.add(key);
          list.push({
            id: String(m.id || `tm_${list.length + 1}`),
            name: m.name || 'Site Engineer',
            role: rStr.includes('SUPERVISOR') ? 'SUPERVISOR' : 'SITE_ENGINEER',
            title: m.roleTitle || m.role || 'Site Engineer',
            phone: m.phone || '',
            email: m.email || '',
            specialty: m.department || 'Facilities Operations',
          });
        }
      }
    }
  } catch (e) { }
  return list;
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

// Dynamic Clients Directory
const CLIENTS_STORAGE_KEY = 'abc_facility_clients_v1';

export function loadSavedClients() {
  if (isSupabaseConfigured()) {
    try {
      const raw = localStorage.getItem(CLIENTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) { }
    return [];
  }
  try {
    const raw = localStorage.getItem(CLIENTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) { }
  return [];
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
    if (error) {
      console.warn('Error fetching clients from Supabase:', error.message);
      return null;
    }
    if (!Array.isArray(data)) return null;
    return data.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone || '',
      email: c.email || '',
      contractType: c.contract_type || 'AMC',
      notes: c.notes || '',
    }));
  } catch (e) {
    console.warn('Error fetching clients from Supabase:', e.message);
  }
  return null;
}

export async function syncClientToSupabase(clientRecord) {
  const client = getSupabaseClient();
  if (!client) return { success: false, localOnly: true };
  try {
    const { error } = await client.from('clients').upsert({
      id: String(clientRecord.id),
      name: clientRecord.name,
      phone: clientRecord.phone || null,
      email: clientRecord.email || null,
      contract_type: clientRecord.contractType || 'AMC',
      notes: clientRecord.notes || null,
      updated_at: new Date().toISOString(),
    });
    if (!error) return { success: true };
    return { success: false, error: error.message };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

export async function fetchComplaintCatalogFromSupabase() {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const [categoryResult, problemResult] = await Promise.all([
      client.from('complaint_categories').select('*').order('name'),
      client.from('complaint_problems').select('*').order('name'),
    ]);
    if (categoryResult.error || problemResult.error) {
      console.warn('Supabase complaint catalog fetch failed:', categoryResult.error?.message || problemResult.error?.message);
      return null;
    }
    const problems = Array.isArray(problemResult.data) ? problemResult.data : [];
    return (Array.isArray(categoryResult.data) ? categoryResult.data : [])
      .filter((category) => category.is_active !== false)
      .map((category) => ({
        id: String(category.id),
        name: category.name,
        problems: problems
          .filter((problem) => String(problem.category_id) === String(category.id) && problem.is_active !== false)
          .map((problem) => ({
            id: String(problem.id),
            name: problem.name,
          })),
      }));
  } catch (error) {
    console.warn('Supabase complaint catalog fetch exception:', error?.message || error);
    return null;
  }
}

export async function syncComplaintCategoryToSupabase(category, removedProblemIds = []) {
  const client = getSupabaseClient();
  if (!client) return { success: false, localOnly: true };
  try {
    const { error } = await client.from('complaint_categories').upsert({
      id: String(category.id),
      name: category.name,
      is_active: true,
    });
    if (error) return { success: false, error: error.message };
    if (Array.isArray(removedProblemIds) && removedProblemIds.length > 0) {
      const { error: delError } = await client
        .from('complaint_problems')
        .delete()
        .in('id', removedProblemIds.map(String));
      if (delError) return { success: false, error: delError.message };
    }
    const problems = (category.problems || []).map((problem) => ({
      id: String(problem.id),
      category_id: String(category.id),
      name: problem.name,
      is_active: true,
    }));
    if (!problems.length) return { success: true };
    const { error: problemError } = await client.from('complaint_problems').upsert(problems);
    return problemError ? { success: false, error: problemError.message } : { success: true };
  } catch (error) {
    return { success: false, error: error?.message || 'Supabase request failed.' };
  }
}

export async function syncComplaintProblemToSupabase(problem, categoryId) {
  const client = getSupabaseClient();
  if (!client) return { success: false, localOnly: true };
  try {
    const { error } = await client.from('complaint_problems').upsert({
      id: String(problem.id),
      category_id: String(categoryId),
      name: problem.name,
      is_active: true,
    });
    return error ? { success: false, error: error.message } : { success: true };
  } catch (error) {
    return { success: false, error: error?.message || 'Supabase request failed.' };
  }
}

export async function deleteComplaintCategoryFromSupabase(categoryId) {
  const client = getSupabaseClient();
  if (!client) return { success: false, localOnly: true };
  try {
    const { error: probError } = await client
      .from('complaint_problems')
      .delete()
      .eq('category_id', String(categoryId));
    if (probError) return { success: false, error: probError.message };
    const { error } = await client
      .from('complaint_categories')
      .delete()
      .eq('id', String(categoryId));
    return error ? { success: false, error: error.message } : { success: true };
  } catch (error) {
    return { success: false, error: error?.message || 'Supabase request failed.' };
  }
}

export async function deleteComplaintProblemFromSupabase(problemId) {
  const client = getSupabaseClient();
  if (!client) return { success: false, localOnly: true };
  try {
    const { error } = await client
      .from('complaint_problems')
      .delete()
      .eq('id', String(problemId));
    return error ? { success: false, error: error.message } : { success: true };
  } catch (error) {
    return { success: false, error: error?.message || 'Supabase request failed.' };
  }
}

export async function deleteClientFromSupabase(clientId) {
  const client = getSupabaseClient();
  if (!client) return { success: false, localOnly: true };
  try {
    const { error } = await client.from('clients').delete().eq('id', String(clientId));
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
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
    floor: row.floor || '',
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
    building_number: job.buildingNumber || '',
    flat_id: job.flatId || null,
    building: job.building || '',
    flat_number: job.flatNumber || '',
    location_type: job.locationType || 'Flat',
    floor: job.floor || null,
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
    priority_days: Number(job.priorityDays) || (job.priority === 'Critical' || job.priority === 'Emergency' || job.priority === 'Urgent' ? 3 : 11),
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
    updated_at: job.updatedAt || new Date().toISOString(),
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

  // Use the shared full row shape so Telegram and Console preserve the same workflow data.
  let payload = mapJobToSupabase(job);

  const extractMissingColumn = (msg = '') => {
    const postgrestMatch = msg.match(/Could not find the '([^']+)' column/i);
    if (postgrestMatch) return postgrestMatch[1];
    const pgMatch = msg.match(/column "([^"]+)" of relation "jobs" does not exist/i);
    if (pgMatch) return pgMatch[1];
    return null;
  };

  try {
    let lastError = null;
    let useInsertOnly = false;
    const maxAttempts = Object.keys(payload).length + 10;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const { data, error } = useInsertOnly
        ? await client.from('jobs').insert(payload)
        : await client.from('jobs').upsert(payload);
      if (!error) {
        return { success: true, data };
      }
      lastError = error;
      const errMsg = error.message || '';
      const errCode = error.code || '';

      // 1. Missing column in Supabase table / schema cache
      const missingCol = extractMissingColumn(errMsg);
      if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
        console.warn(`Supabase jobs table missing column "${missingCol}", retrying without it.`);
        const nextPayload = { ...payload };
        delete nextPayload[missingCol];
        payload = nextPayload;
        continue;
      }

      // 2. Foreign key constraint (23503) or type mismatch on optional relation IDs (22P02 e.g. UUID/INT)
      const isFkOrTypeError =
        errCode === '23503' ||
        errCode === '22P02' ||
        /foreign key constraint|invalid input syntax/i.test(errMsg);
      if (isFkOrTypeError) {
        const hadIds =
          payload.cluster_id !== null ||
          payload.building_id !== null ||
          payload.flat_id !== null ||
          payload.supervisor_id !== null ||
          payload.coordinator_id !== null ||
          payload.category_id !== null ||
          payload.problem_id !== null;
        if (hadIds) {
          console.warn('Supabase job relation ID constraint/type mismatch, retrying with null relation IDs:', errMsg);
          payload = {
            ...payload,
            cluster_id: null,
            building_id: null,
            flat_id: null,
            supervisor_id: null,
            coordinator_id: null,
            category_id: null,
            problem_id: null,
          };
          continue;
        }
        if (errCode === '22P02' && Object.prototype.hasOwnProperty.call(payload, 'id')) {
          console.warn('Supabase jobs.id type mismatch (e.g. UUID/bigint), retrying without id:', errMsg);
          const nextPayload = { ...payload };
          delete nextPayload.id;
          payload = nextPayload;
          useInsertOnly = true;
          continue;
        }
      }

      // 3. NOT NULL constraint violation (23502)
      const notNullMatch = errMsg.match(/null value in column "([^"]+)"/i);
      if ((errCode === '23502' || notNullMatch) && notNullMatch?.[1]) {
        const col = notNullMatch[1];
        if (payload[col] === null || payload[col] === undefined) {
          payload = { ...payload, [col]: '' };
          continue;
        }
      }

      // 4. Missing unique constraint for ON CONFLICT (42P10) -> fallback to plain insert
      if (!useInsertOnly && (errCode === '42P10' || /ON CONFLICT/i.test(errMsg))) {
        useInsertOnly = true;
        continue;
      }

      break;
    }

    console.error('Supabase job upsert failed:', lastError);
    return {
      success: false,
      error: lastError?.message || 'Database insert failed',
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
    if (error) console.warn('fetchClustersFromSupabase failed:', error.message);
  } catch (e) {
    console.warn('fetchClustersFromSupabase exception:', e);
  }
  return null;
}

export async function syncClusterToSupabase(cluster) {
  const client = getSupabaseClient();
  if (!client) return { success: false, localOnly: true, error: 'Supabase client not configured' };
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
    if (error) console.warn('fetchBuildingsFromSupabase failed:', error.message);
  } catch (e) {
    console.warn('fetchBuildingsFromSupabase exception:', e);
  }
  return null;
}

export async function syncBuildingToSupabase(bld) {
  const client = getSupabaseClient();
  if (!client) return { success: false, localOnly: true, error: 'Supabase client not configured' };
  try {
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
    return { success: false, error: error.message || 'Database insert failed.' };
  } catch (e) {
    console.error('syncBuildingToSupabase exception:', e);
    return { success: false, error: e.message || 'Database insert failed.' };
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
        clientId: f.client_id || '',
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
  if (!client) return { success: false, localOnly: true, error: 'Supabase client not configured' };
  try {
    // Ensure building exists in buildings first (avoid .catch() on PostgrestBuilder)
    if (flat.buildingId) {
      try {
        await client.from('buildings').upsert({
          id: String(flat.buildingId),
          building_number: flat.buildingNumber || flat.buildingName || 'Building',
          name: flat.buildingName || 'Building',
          is_active: true,
        });
      } catch { /* ignore building pre-upsert errors */ }
    }

    const basePayload = {
      id: String(flat.id),
      building_id: flat.buildingId || null,
      flat_number: flat.unitNumber || flat.flatNumber || 'Flat',
      client_name: flat.clientName || null,
      client_phone: flat.clientPhone || null,
      client_email: flat.clientEmail || null,
      contract_type: flat.contractType || 'AMC',
    };

    const fullPayload = flat.clientId
      ? { ...basePayload, client_id: String(flat.clientId) }
      : basePayload;

    let { error } = await client.from('flats').upsert(fullPayload);
    if (!error) return { success: true };

    console.warn('syncFlatToSupabase error:', error.message);

    // Retry without client_id if schema lacks client_id or client_id FK fails
    if (error.message?.includes('client_id') || error.code === 'PGRST204' || error.code === '23503') {
      const retry1 = await client.from('flats').upsert(basePayload);
      if (!retry1.error) return { success: true };
      error = retry1.error;
    }

    // If foreign key constraint failed on building_id, retry with building_id = null
    if (error.code === '23503' || error.message?.includes('foreign key') || error.message?.includes('building_id')) {
      const retry2 = await client.from('flats').upsert({
        ...basePayload,
        building_id: null,
      });
      if (!retry2.error) return { success: true };
      error = retry2.error;
    }

    return { success: false, error: error.message };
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

    const supervisors = [];
    const coworkers = [];
    const raw = !res.error && Array.isArray(res.data) ? res.data : [];

    for (const r of raw) {
      const parsed = parseRoleRecord(r);
      if (parsed?.type === 'supervisor') {
        supervisors.push(parsed.data);
      } else if (parsed?.type === 'coworker') {
        coworkers.push(parsed.data);
      }
    }

    // Also include SiteEngineer / Supervisor users from Staff Directory (team_members table or localStorage)
    let staffRows = [];
    try {
      const tmRes = await client.from('team_members').select('*').order('name');
      if (!tmRes.error && Array.isArray(tmRes.data)) {
        staffRows = tmRes.data;
      }
    } catch { }
    if (staffRows.length === 0) {
      try {
        const cachedTeam = localStorage.getItem('abc_team_members');
        if (cachedTeam) {
          const parsedTeam = JSON.parse(cachedTeam);
          if (Array.isArray(parsedTeam)) staffRows = parsedTeam;
        }
      } catch { }
    }

    const seenKeys = new Set(
      supervisors.map((s) => (s.email || s.name || '').toLowerCase().trim()).filter(Boolean)
    );
    for (const member of staffRows) {
      const roleStr = String(member.role || '').toUpperCase().replace(/[\s_-]+/g, '');
      const titleStr = String(member.roleTitle || member.title || '').toUpperCase().replace(/[\s_-]+/g, '');
      const isEngOrSup =
        roleStr.includes('ENGINEER') ||
        roleStr.includes('SUPERVISOR') ||
        titleStr.includes('ENGINEER') ||
        titleStr.includes('SUPERVISOR');
      if (!isEngOrSup) continue;

      const key = (member.email || member.name || '').toLowerCase().trim();
      if (key && seenKeys.has(key)) continue;
      if (key) seenKeys.add(key);

      supervisors.push({
        id: String(member.id || `tm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
        name: member.name || 'Site Engineer',
        role: roleStr.includes('SUPERVISOR') ? 'SUPERVISOR' : 'SITE_ENGINEER',
        title: member.roleTitle || member.role || 'Site Engineer',
        phone: member.phone || '',
        email: member.email || '',
        specialty: member.department || 'Facilities Operations',
        status: member.status || 'Available',
      });
    }

    if (res.error && staffRows.length === 0) {
      console.warn('Supabase fetchUserRoles error:', res.error.message);
      return null;
    }

    return { supervisors, coworkers, raw };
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

export async function saveTelegramConfigToSupabase(config) {
  saveTelegramConfig(config);
  return saveAppSettingToSupabase('telegram', config);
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
        [{ text: 'ðŸ” View Complete Job Details', callback_data: `OPEN_JOB:${jobId}` }],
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
        linkButtons.push([{ text: 'ðŸ” View Complete Job Details', callback_data: `OPEN_JOB:${jobId}` }]);
      }
      linkButtons.push([
        { text: 'ðŸ’¬ Open Bot in Private Chat & Get Updates', url: `https://t.me/${botUser}?start=duty` },
      ]);

      const fallbackText =
        `ðŸ”” *Personal Notification for ${mention}:*\n\n${text}\n\n` +
        `ðŸ‘‰ *${mention}*: Tap the button below to connect with the bot in private chat. Once connected, all your future job updates will arrive directly in your private conversation!`;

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
        ? 'ðŸ‘·â€â™‚ï¸ *WORK ORDER ASSIGNED TO YOU (SUPERVISOR)*'
        : 'ðŸ‘·â€â™‚ï¸ *NEW WORK ORDER ASSIGNED TO YOU*';

    const supMessage = [
      supHeader,
      'â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”',
      `ðŸ“‹ *Job No:* \`${job.jobNo}\``,
      `ðŸ·ï¸ *CSR Ref:* \`${job.csrComplaintNo || job.jobNo}\``,
      `âš¡ *Priority:* ${escapeMd(job.priority || 'Normal')} (${job.priorityDays || (job.priority === 'Normal' ? 11 : 3)} Days SLA)`,
      `ðŸ“ *Location:* ${escapeMd(job.building || 'Building')} â€¢ ${escapeMd(job.locationType || 'Flat')} *${escapeMd(job.flatNumber || '')}*`,
      `ðŸ“‚ *Category:* ${escapeMd(job.categoryName || 'Maintenance')} â€” ${escapeMd(job.problemName || '')}`,
      `ðŸ”§ *Scope:* ${escapeMd(job.servicesDetail || job.problemName || 'See details')}`,
      `ðŸ‘¤ *Client:* ${escapeMd(job.clientName || 'N/A')} (${escapeMd(job.clientPhone || 'N/A')})`,
      `ðŸ‘¥ *Assigned Technicians:* ${escapeMd(coworkersNames)}`,
      `ðŸ“… *Scheduled Visit:* ${escapeMd(job.scheduledVisitDate || 'Pending')} ${escapeMd(job.scheduledVisitTime || '')}`,
      job.specialInstructions ? `âš ï¸ *Instructions:* ${escapeMd(job.specialInstructions)}` : null,
      `ðŸ“¤ *Assigned By:* ${escapeMd(assignedByName)}`,
      'â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”',
      `ðŸ¢ _Al Bazzam Facilities Management_`,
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
        'ðŸ”§ *NEW FIELD TASK ASSIGNED TO YOU*',
        'â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”',
        `ðŸ“‹ *Job No:* \`${job.jobNo}\``,
        `âš¡ *Priority:* ${escapeMd(job.priority || 'Normal')} (${job.priorityDays || (job.priority === 'Normal' ? 11 : 3)} Days SLA)`,
        `ðŸ“ *Location:* ${escapeMd(job.building || 'Building')} â€¢ ${escapeMd(job.locationType || 'Flat')} *${escapeMd(job.flatNumber || '')}*`,
        `ðŸ”§ *Work Scope:* ${escapeMd(job.servicesDetail || job.problemName || 'Maintenance Task')}`,
        `ðŸ‘·â€â™‚ï¸ *Site Engineer / Supervisor:* ${escapeMd(job.engineerName || 'Assigned')} ${job.engineerPhone ? `(${escapeMd(job.engineerPhone)})` : ''}`,
        `ðŸ‘¤ *Client:* ${escapeMd(job.clientName || 'N/A')} (${escapeMd(job.clientPhone || 'N/A')})`,
        `ðŸ“… *Scheduled Visit:* ${escapeMd(job.scheduledVisitDate || 'Pending')} ${escapeMd(job.scheduledVisitTime || '')}`,
        job.specialInstructions ? `âš ï¸ *Instructions:* ${escapeMd(job.specialInstructions)}` : null,
        `ðŸ“¤ *Assigned By:* ${escapeMd(assignedByName)}`,
        'â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”',
        `ðŸ¢ _Al Bazzam Facilities Management_`,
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

  let headerTitle = 'ðŸš¨ *NEW WORK ORDER DISPATCHED* (From Web Console)';
  if (eventType === 'STATUS_UPDATE') {
    headerTitle = `ðŸ”„ *WORK ORDER STATUS UPDATE: ${job.status.replace(/_/g, ' ')}*`;
  } else if (eventType === 'COMPLETED') {
    headerTitle = 'âœ… *WORK ORDER COMPLETED ON SITE*';
  } else if (eventType === 'QUOTATION') {
    headerTitle = 'ðŸ’° *NEW COMMERCIAL QUOTATION GENERATED*';
  }

  const message = [
    headerTitle,
    'â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”',
    `ðŸ“‹ *Job No:* \`${job.jobNo}\``,
    `ðŸ·ï¸ *CSR Ref:* \`${job.csrComplaintNo || job.jobNo}\``,
    `ðŸ“ *Location:* ${escapeMd(job.building)} â€¢ ${escapeMd(job.locationType)} *${escapeMd(job.flatNumber)}*`,
    `ðŸ”§ *Scope:* ${escapeMd(job.servicesDetail || job.problemName)}`,
    `âš¡ *Priority:* ${escapeMd(job.priority)} (${job.priorityDays || (job.priority === 'Normal' ? 11 : 3)} Days SLA)`,
    `ðŸ‘·â€â™‚ï¸ *Lead Engineer:* ${escapeMd(job.engineerName || 'Pending')}`,
    `ðŸ‘¥ *Technicians:* ${escapeMd(coworkersStr)}`,
    `ðŸ“… *Scheduled Visit:* ${escapeMd(job.scheduledVisitDate || 'Pending')} ${escapeMd(job.scheduledVisitTime || '')}`,
    `ðŸ“Š *Current Status:* \`${job.status}\``,
    'â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”',
    `ðŸ¢ _Al Bazzam Facilities Management Suite_`,
  ].join('\n');

  const jobId = job.id || job.jobNo;
  const replyMarkup = jobId
    ? {
      inline_keyboard: [
        [{ text: 'ðŸ” View Complete Job Details', callback_data: `OPEN_JOB:${jobId}` }],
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
    const testMessage = `ðŸ¤– *AL BAZZAM GATEWAY TEST*\n\nâœ… Web Application Console successfully linked to Telegram bot!\nTime: \`${new Date().toLocaleString()}\``;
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
        <div class="lh-ar" dir="rtl"><span class="lh-green">&#1605;&#1580;&#1605;&#1608;&#1593;&#1577; &#1575;&#1604;&#1576;&#1586;&#1575;&#1605;</span> <span class="lh-navy">&#1604;&#1573;&#1583;&#1575;&#1585;&#1577; &#1575;&#1604;&#1605;&#1606;&#1588;&#1570;&#1578;</span></div>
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

    ${job.signature?.signatureData && String(job.signature.signatureData).startsWith('data:image/') ? `
    <div style="margin-top:18px;padding-top:12px;border-top:1px solid #e5e7eb;">
      <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#374151;margin-bottom:6px;">Client E-Signature (${job.signature.clientName || 'Client'})</div>
      <img src="${job.signature.signatureData}" alt="Client Signature" style="max-height:64px;border:1px solid #e5e7eb;padding:4px;background:#fff;" />
    </div>` : ''}

    <div class="page-footer">Page 1 of ${totalPages}</div>
  </div>
  ${jcrPageHtml}
  ${comparisonPageHtml}
</body>
</html>`;
}

// ==========================================
// SNAG BATCHES (HANDOVER & TAKEOVER) SUPABASE SYNC
// ==========================================

export async function fetchSnagBatchesFromSupabase() {
  const client = getSupabaseClient();
  if (!client) return { success: false, localOnly: true, data: [] };
  try {
    const { data, error } = await client
      .from('facility_snag_batches')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(100);
    if (error) {
      return { success: false, error: error.message, data: [] };
    }
    const mapped = (data || []).map((row) => ({
      id: row.id,
      mode: row.mode || 'handover',
      title: row.title || 'Snag Batch',
      clusterId: row.cluster_id || '',
      locationName: row.location_name || '',
      buildingId: row.building_id || '',
      buildingName: row.building_name || '',
      clientName: row.client_name || '',
      managedBy: row.managed_by || '',
      inspectionDate: row.inspection_date || '',
      meta: row.meta || {},
      rows: Array.isArray(row.rows) ? row.rows : [],
      savedBy: row.saved_by || 'User',
      savedById: row.meta?.savedById || '',
      savedAt: row.updated_at || row.created_at || new Date().toISOString(),
    }));
    return { success: true, data: mapped };
  } catch (e) {
    return { success: false, error: e?.message || 'Failed to fetch snag batches', data: [] };
  }
}

export async function syncSnagBatchToSupabase(batch) {
  const client = getSupabaseClient();
  if (!client) return { success: false, localOnly: true };
  try {
    const payload = {
      id: String(batch.id),
      mode: batch.mode === 'takeover' ? 'takeover' : 'handover',
      title: String(batch.title || 'Snag Batch'),
      cluster_id: batch.meta?.clusterId || batch.clusterId || null,
      location_name: batch.locationName || batch.meta?.locationName || '',
      building_id: batch.meta?.buildingId || batch.buildingId || null,
      building_name: batch.buildingName || batch.meta?.buildingName || '',
      client_name: batch.clientName || batch.meta?.clientName || '',
      managed_by: batch.meta?.managedBy || '',
      inspection_date: batch.meta?.inspectionDate || '',
      meta: {
        ...(batch.meta || {}),
        ...(batch.savedById ? { savedById: String(batch.savedById) } : {}),
      },
      rows: Array.isArray(batch.rows) ? batch.rows : [],
      saved_by: batch.savedBy || 'User',
      updated_at: new Date().toISOString(),
    };
    const { error } = await client.from('facility_snag_batches').upsert(payload);
    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (e) {
    return { success: false, error: e?.message || 'Failed to save snag batch' };
  }
}

export async function deleteSnagBatchFromSupabase(batchId) {
  const client = getSupabaseClient();
  if (!client) return { success: false, localOnly: true };
  try {
    const { error } = await client
      .from('facility_snag_batches')
      .delete()
      .eq('id', String(batchId));
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (e) {
    return { success: false, error: e?.message || 'Failed to delete snag batch' };
  }
}

export function subscribeToFacilitiesTablesRealtime(onTableChange) {
  const client = getSupabaseClient();
  if (!client || typeof onTableChange !== 'function') return null;

  try {
    let timer = null;
    const trigger = (table) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        onTableChange(table);
      }, 300);
    };

    const channelId = `facilities_tables_realtime_${Math.random().toString(36).slice(2, 9)}`;
    const channel = client.channel(channelId);
    const tables = [
      'clusters',
      'buildings',
      'flats',
      'common_areas',
      'clients',
      'complaint_categories',
      'complaint_problems',
    ];
    tables.forEach((table) => {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        () => trigger(table)
      );
    });
    channel.subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      try {
        client.removeChannel(channel);
      } catch { }
    };
  } catch (err) {
    console.warn('Failed to subscribe to facilities tables realtime:', err);
    return null;
  }
}

export function subscribeToSnagBatchesRealtime(onBatchChange) {
  const client = getSupabaseClient();
  if (!client || typeof onBatchChange !== 'function') return null;

  try {
    const channelId = `snag_batches_realtime_${Math.random().toString(36).slice(2, 9)}`;
    const channel = client
      .channel(channelId)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'facility_snag_batches' },
        (payload) => onBatchChange(payload)
      )
      .subscribe();

    return () => {
      try {
        client.removeChannel(channel);
      } catch { }
    };
  } catch (err) {
    console.warn('Failed to subscribe to snag batches realtime:', err);
    return null;
  }
}
