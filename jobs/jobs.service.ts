import { Injectable, BadRequestException, UnauthorizedException, Optional, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import {
  ApprovalStepRecord,
  Job,
  JobDraft,
  JobQuotation,
  JobSignature,
  JobStatus,
  JobStatusUpdate,
  QuotationItem,
} from './job.types';
import { CoworkerItem, MOCK_COWORKERS } from '../mock-data/mock-data';
import { PermissionsService } from '../roles/permissions.service';
import { Permission, UserRole } from '../roles/roles.types';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private jobs: Map<string, Job> = new Map();
  private jobCounter = 1;
  private readonly pendingLocalJobUpdates = new Map<string, number>();
  private supabaseSyncTimer?: ReturnType<typeof setInterval>;
  private readonly storageDir = path.join(process.cwd(), 'data');
  private readonly storageFile = path.join(this.storageDir, 'jobs.json');

  constructor(
    private readonly permissionsService: PermissionsService,
    @Optional() private readonly supabaseService?: SupabaseService,
  ) {
    if (process.env.NODE_ENV !== 'test') {
      this.loadFromFile();
    } else {
      this.initMockJobs();
    }
  }

  async onModuleInit() {
    if (!this.supabaseService?.hasConnection) return;
    await this.syncFromSupabase();
    // The console publishes Supabase Realtime updates. Poll the same shared table
    // so an already-running Telegram process also sees console edits promptly.
    this.supabaseSyncTimer = setInterval(() => { void this.syncFromSupabase(); }, 5000);
    (this.supabaseSyncTimer as any).unref?.();
  }

  onModuleDestroy() {
    if (this.supabaseSyncTimer) clearInterval(this.supabaseSyncTimer);
  }

  async syncFromSupabase(): Promise<void> {
    if (!this.supabaseService?.hasConnection) return;
    try {
      const supaJobs = await this.supabaseService.getJobs();
      if (supaJobs !== null) {
        const nextJobs = new Map<string, Job>();
        const remoteIds = new Set<string>();
        const addJob = (job: Job) => {
          nextJobs.set(job.id, job);
          if (job.jobNo) nextJobs.set(job.jobNo, job);
          if (job.csrComplaintNo) nextJobs.set(job.csrComplaintNo, job);
        };
        for (const row of supaJobs) {
          const remoteJob = this.mapFromSupabase(row);
          const id = String(remoteJob.id);
          remoteIds.add(id);
          const localJob = this.getJob(id);
          const pendingAt = this.pendingLocalJobUpdates.get(id);
          const localUpdatedAt = localJob?.updatedAt instanceof Date
            ? localJob.updatedAt.getTime()
            : localJob ? new Date(localJob.updatedAt as any).getTime() : 0;
          const remoteUpdatedAt = remoteJob.updatedAt instanceof Date
            ? remoteJob.updatedAt.getTime()
            : new Date(remoteJob.updatedAt as any).getTime();
          if (localJob && pendingAt && localUpdatedAt > remoteUpdatedAt) {
            addJob(localJob);
            this.pushJobToSupabase(localJob);
          } else {
            addJob(remoteJob);
            if (pendingAt && remoteUpdatedAt >= pendingAt) this.pendingLocalJobUpdates.delete(id);
          }
        }
        // A local create may not have reached Supabase yet. Keep and retry it;
        // remote deletions are otherwise reflected in the next map.
        for (const localJob of new Set(this.jobs.values())) {
          const id = String(localJob.id);
          if (remoteIds.has(id)) continue;
          if (this.pendingLocalJobUpdates.has(id)) {
            addJob(localJob);
            this.pushJobToSupabase(localJob);
          }
        }
        this.jobs = nextJobs;
        this.jobCounter = Math.max(1, this.jobs.size + 1);

        if (process.env.NODE_ENV !== 'test') {
          try {
            if (!fs.existsSync(this.storageDir)) {
              fs.mkdirSync(this.storageDir, { recursive: true });
            }
            const uniqueJobs = Array.from(new Set(this.jobs.values()));
            fs.writeFileSync(this.storageFile, JSON.stringify(uniqueJobs, null, 2), 'utf8');
          } catch { }
        }
      }
    } catch (e) { }
  }

  private mapFromSupabase(row: any): Job {
    const coworkers = Array.isArray(row.assigned_coworkers) ? row.assigned_coworkers : [];
    const status = (row.status as JobStatus) || 'NEW';
    return {
      id: row.id,
      jobNo: row.job_no || row.id,
      csrComplaintNo: row.csr_complaint_no || row.job_no || row.id,
      dear: coworkers.length > 0
        ? coworkers.map((c: any) => c.name || c).join('  ')
        : (row.supervisor_name || 'Pending Assignment'),
      loggedDate: row.created_at ? new Date(row.created_at).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'),
      priority: row.priority || 'Normal',
      priorityDays: row.priority_days || 11,
      clusterId: row.cluster_id || undefined,
      clusterName: row.cluster_name || '',
      buildingId: row.building_id || undefined,
      buildingNumber: row.building_number || row.building || '',
      building: row.building || '',
      locationType: row.location_type || (row.flat_number?.toLowerCase().includes('common') ? 'Common Area' : 'Flat'),
      flatNumber: row.flat_number || '',
      floor: row.floor || '',
      flatId: row.flat_id || undefined,
      commonAreaSection: row.location_type === 'Common Area' ? row.flat_number : undefined,
      complaintType: row.complaint_type || 'Contractual',
      complaintSource: row.complaint_source || 'Client Portal',
      categoryId: row.category_id || undefined,
      categoryName: row.category_name || '',
      problemId: row.problem_id || undefined,
      problemName: row.problem_name || row.services_detail || '',
      servicesDetail: row.services_detail || '',
      contractorNotes: row.contractor_notes || '',
      clientName: row.client_name || '',
      clientPhone: row.client_phone || '',
      clientEmail: row.client_email || '',
      coordinatorId: row.coordinator_id || undefined,
      coordinatorName: row.coordinator_name || '',
      engineerId: row.supervisor_id,
      engineerName: row.supervisor_name,
      engineerPhone: row.supervisor_phone || '',
      supervisorId: row.supervisor_id,
      supervisorName: row.supervisor_name,
      supervisorPhone: row.supervisor_phone || '',
      scheduledVisitDate: row.scheduled_visit_date,
      scheduledVisitTime: row.scheduled_visit_time,
      specialInstructions: row.special_instructions || '',
      assignedCoworkers: coworkers,
      status,
      beforePhotos: Array.isArray(row.before_photos) ? row.before_photos : [],
      afterPhotos: Array.isArray(row.after_photos) ? row.after_photos : [],
      notes: Array.isArray(row.notes) ? row.notes : (row.notes ? [row.notes] : []),
      materials: Array.isArray(row.materials) ? row.materials : [],
      cancellationReport: row.cancellation_report || undefined,
      signature: row.signature || undefined,
      quotation: row.quotation || undefined,
      statusHistory: Array.isArray(row.status_history) && row.status_history.length
        ? row.status_history
        : [{ status, userId: 0, userName: 'Supabase', timestamp: row.updated_at || row.created_at || new Date().toISOString() }],
      approvalHistory: Array.isArray(row.approval_history) ? row.approval_history : [],
      createdAt: row.created_at ? new Date(row.created_at) : new Date(),
      updatedAt: row.updated_at ? new Date(row.updated_at) : new Date(),
    };
  }

  async deleteJob(id: string): Promise<boolean> {
    const job = this.getJob(id);
    if (!job) return false;
    this.jobs.delete(job.id);
    this.jobs.delete(job.jobNo);
    if (job.csrComplaintNo) this.jobs.delete(job.csrComplaintNo);
    this.pendingLocalJobUpdates.delete(String(job.id));
    if (this.supabaseService?.hasConnection) {
      await this.supabaseService.deleteJob(job.id);
    }
    this.saveToFile();
    return true;
  }

  private loadFromFile() {
    try {
      if (fs.existsSync(this.storageFile)) {
        const raw = fs.readFileSync(this.storageFile, 'utf8');
        const parsed: Job[] = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          for (const j of parsed) {
            j.createdAt = new Date(j.createdAt || Date.now());
            j.updatedAt = new Date(j.updatedAt || Date.now());
            this.ensureJobCollections(j);
            this.jobs.set(j.id, j);
            if (j.jobNo) this.jobs.set(j.jobNo, j);
            if (j.csrComplaintNo) this.jobs.set(j.csrComplaintNo, j);
          }
          this.jobCounter = this.jobs.size + 1;
          return;
        }
      }
    } catch (e) { }
    if (process.env.NODE_ENV === 'test') {
      this.initMockJobs();
      this.saveToFile();
    }
  }

  public saveToFile(changedJob?: Job) {
    if (process.env.NODE_ENV === 'test') return;
    try {
      if (!fs.existsSync(this.storageDir)) {
        fs.mkdirSync(this.storageDir, { recursive: true });
      }
      const uniqueJobs = Array.from(new Set(this.jobs.values()));
      fs.writeFileSync(this.storageFile, JSON.stringify(uniqueJobs, null, 2), 'utf8');

      if (changedJob && this.supabaseService?.hasConnection) {
        this.pushJobToSupabase(changedJob);
      }
    } catch (e) { }
  }

  private pushJobToSupabase(job: Job) {
    if (!this.supabaseService?.hasConnection) return;
    const jobUpdatedAt = job.updatedAt instanceof Date
      ? job.updatedAt.getTime()
      : new Date(job.updatedAt as any || Date.now()).getTime();
    this.pendingLocalJobUpdates.set(String(job.id), jobUpdatedAt);
    try {
      const upsert = this.supabaseService.upsertJob({
        id: job.id,
        job_no: job.jobNo,
        csr_complaint_no: job.csrComplaintNo,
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
        priority_days: job.priorityDays || 11,
        status: job.status || 'NEW',
        cancellation_report: job.cancellationReport || null,
        supervisor_id: job.engineerId || job.supervisorId || null,
        supervisor_name: job.engineerName || job.supervisorName || '',
        supervisor_phone: job.engineerPhone || job.supervisorPhone || '',
        coordinator_id: job.coordinatorId || null,
        coordinator_name: job.coordinatorName || '',
        scheduled_visit_date: job.scheduledVisitDate || null,
        scheduled_visit_time: job.scheduledVisitTime || null,
        special_instructions: job.specialInstructions || '',
        assigned_coworkers: job.assignedCoworkers || [],
        before_photos: job.beforePhotos || [],
        after_photos: job.afterPhotos || [],
        notes: job.notes || [],
        materials: job.materials || [],
        signature: job.signature || null,
        quotation: job.quotation || null,
        approval_history: job.approvalHistory || [],
        status_history: job.statusHistory || [],
        created_at: job.createdAt,
        updated_at: job.updatedAt,
      });
      Promise.resolve(upsert).catch(() => { /* The next shared-state poll retries newer local rows. */ });
    } catch (e) { }
  }

  private initMockJobs() {
    if (process.env.NODE_ENV !== 'test') return;
    // 1. Initial realistic sample job matching the user's operational specification
    const sampleOfficialJob: Job = {
      id: 'ALB-JOB-2026-00001',
      jobNo: 'ALB-JOB-2026-00001',
      csrComplaintNo: '4397466',
      dear: 'Masmi Khan  Inus Khan',
      loggedDate: '25-11-2026',
      priority: 'Normal',
      priorityDays: 11,
      clusterId: 'cluster_a',
      clusterName: 'Cluster A',
      buildingId: 'b_p528',
      buildingNumber: 'P/528',
      building: 'Tower Palm 5',
      locationType: 'Flat',
      flatNumber: 'Flat-1003',
      complaintType: 'Contractual',
      complaintSource: 'Client Portal',
      categoryId: 'plumbing',
      categoryName: 'Plumbing',
      problemId: 'leakage',
      problemName: 'Wash Basin Tap Leakage',
      servicesDetail: 'BATHROOM ACCESSORIES',
      contractorNotes:
        'The wash basin tap started leaking after maintenance team repair. please ask the maintenance team to replace or repair. Guest Bathroom.',
      clientName: 'Resident Tenant',
      clientPhone: '+971 50 888 9900',
      clientEmail: 'tenant@albazzam.ae',
      engineerId: 'eng_1',
      engineerName: 'Eng. Tariq Mansoor',
      engineerPhone: '+971 50 111 2233',
      supervisorId: 'eng_1',
      supervisorName: 'Eng. Tariq Mansoor',
      supervisorPhone: '+971 50 111 2233',
      assignedCoworkers: [MOCK_COWORKERS[0], MOCK_COWORKERS[1]], // Masmi Khan & Inus Khan
      status: 'WORK_IN_PROGRESS',
      beforePhotos: ['evidence_before_washbasin_leak.jpg'],
      afterPhotos: [],
      notes: [
        'Technician Masmi Khan inspected guest bathroom wash basin.',
        'Valve seating ring replaced; pressure test in progress.',
      ],
      materials: ['High Pressure Mixer Connector x1', 'PTFE Tape x2'],
      statusHistory: [
        { status: 'NEW', userId: 101, userName: 'Manager Ahmed', timestamp: '2026-11-25T08:00:00Z' },
        { status: 'ASSIGNED_TO_ENGINEER', userId: 101, userName: 'Manager Ahmed', timestamp: '2026-11-25T08:30:00Z' },
        { status: 'ENGINEER_ACCEPTED', userId: 201, userName: 'Eng. Tariq Mansoor', timestamp: '2026-11-25T09:00:00Z' },
        { status: 'COWORKER_ASSIGNED', userId: 201, userName: 'Eng. Tariq Mansoor', timestamp: '2026-11-25T09:15:00Z' },
        { status: 'WORK_IN_PROGRESS', userId: 301, userName: 'Masmi Khan', timestamp: '2026-11-25T10:00:00Z', notes: 'Arrived at site and started inspection' },
      ],
      approvalHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // 2. Sample job for Cluster B P/24
    const sampleJob2: Job = {
      id: 'ALB-JOB-2026-00002',
      jobNo: 'ALB-JOB-2026-00002',
      csrComplaintNo: '4392110',
      dear: 'Ramesh Kumar',
      loggedDate: '26-11-2026',
      priority: 'High',
      priorityDays: 5,
      clusterId: 'cluster_b',
      clusterName: 'Cluster B',
      buildingId: 'b_p24',
      buildingNumber: 'P/24',
      building: 'Tower Marina 2',
      locationType: 'Common Area',
      flatNumber: 'Common Area',
      commonAreaSection: 'Corridor',
      complaintType: 'AMC',
      complaintSource: 'Call Portal',
      categoryId: 'plumbing',
      categoryName: 'Plumbing',
      problemId: 'leakage',
      problemName: 'Pipe Leakage',
      servicesDetail: 'CORRIDOR WATER SUPPLY SHAFT',
      contractorNotes: 'Main isolation valve dripping into duct.',
      clientName: 'Building Management',
      clientPhone: '+971 50 123 4567',
      engineerId: 'eng_2',
      engineerName: 'Eng. Rajesh Kumar',
      engineerPhone: '+971 52 444 5566',
      supervisorId: 'eng_2',
      supervisorName: 'Eng. Rajesh Kumar',
      supervisorPhone: '+971 52 444 5566',
      assignedCoworkers: [MOCK_COWORKERS[2]],
      status: 'WORK_IN_PROGRESS',
      beforePhotos: ['evidence_before_shaft_leak.jpg'],
      afterPhotos: [],
      notes: ['Shaft accessed. High pressure PPR couplings clamped.'],
      materials: ['High-Pressure PPR Couplings x2', 'Brass Seal Valve x1'],
      statusHistory: [
        { status: 'NEW', userId: 101, userName: 'Manager Ahmed', timestamp: '2026-11-26T09:00:00Z' },
        { status: 'WORK_IN_PROGRESS', userId: 302, userName: 'Ramesh Kumar', timestamp: '2026-11-26T10:00:00Z' },
      ],
      approvalHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.jobs.set(sampleOfficialJob.id, sampleOfficialJob);
    this.jobs.set(sampleJob2.id, sampleJob2);

    // Keep legacy IDs mapped as aliases
    this.jobs.set('JRF/ABC/201487', sampleOfficialJob);
    this.jobs.set('JOB-1378', sampleJob2);
    this.jobCounter = 3;
  }

  generateJobId(): string {
    const year = new Date().getFullYear();
    const formatted = `ALB-JOB-${year}-${String(this.jobCounter).padStart(5, '0')}`;
    this.jobCounter++;
    return formatted;
  }

  createFromDraft(draft: JobDraft, creatorRole: UserRole = 'MANAGER', creatorId?: number, creatorName?: string): Job {
    this.permissionsService.assertPermission(creatorRole, Permission.JOB_CREATE, 'create new maintenance job');

    let jobId: string;
    if (draft.customJobId && draft.customJobId.trim().length > 0) {
      jobId = draft.customJobId.trim().toUpperCase();
    } else if (draft.jobNo && draft.jobNo.trim().length > 0) {
      jobId = draft.jobNo.trim().toUpperCase();
    } else {
      jobId = this.generateJobId();
    }

    const dateFormatted = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

    const flatNumber = draft.flatNumber || draft.unitNumber || (draft.locationType === 'Common Area' ? (draft.commonAreaSection || 'Common Area') : 'Flat-101');
    const building = draft.building || draft.buildingName || 'Building P/528';
    const csr = draft.csrComplaintNo || `${Math.floor(1000000 + Math.random() * 9000000)}`;
    const dear =
      draft.dear ||
      (draft.assignedCoworkers && draft.assignedCoworkers.length > 0
        ? draft.assignedCoworkers.map((c) => c.name).join('  ')
        : 'Pending Technician Assignment');

    const initialStatus: JobStatus = draft.assignedCoworkers && draft.assignedCoworkers.length > 0
      ? 'COWORKER_ASSIGNED'
      : (draft.engineerId || draft.supervisorId ? 'ASSIGNED_TO_ENGINEER' : 'NEW');

    const newJob: Job = {
      id: jobId,
      jobNo: jobId,
      csrComplaintNo: csr,
      dear: dear,
      loggedDate: draft.loggedDate || dateFormatted,
      priority: (draft.priority as any) || 'Normal',
      priorityDays: draft.priorityDays ?? 11,
      clusterId: draft.clusterId || 'cluster_a',
      clusterName: draft.clusterName || 'Cluster A',
      buildingId: draft.buildingId || 'b_p528',
      buildingNumber: draft.buildingNumber || 'P/528',
      building: building,
      locationType: draft.locationType || 'Flat',
      flatNumber: flatNumber,
      commonAreaSection: draft.commonAreaSection,
      complaintType: draft.complaintType || draft.contractType || 'Contractual',
      complaintSource: draft.complaintSource || draft.portal || 'Client Portal',
      categoryId: draft.categoryId || 'plumbing',
      categoryName: draft.categoryName || 'Plumbing',
      problemId: draft.problemId || 'leakage',
      problemName: draft.problemName || 'Maintenance Issue',
      servicesDetail: draft.servicesDetail || draft.categoryName || 'General Maintenance',
      contractorNotes: draft.contractorNotes || 'Work order logged. Awaiting technical inspection.',
      clientName: draft.clientName || 'Valued Client',
      clientPhone: draft.clientPhone || '+971 50 000 0000',
      clientEmail: draft.clientEmail || '',
      creatorId,
      creatorName: creatorName || 'Manager',
      coordinatorId: draft.coordinatorId,
      coordinatorName: draft.coordinatorName,
      engineerId: draft.engineerId || draft.supervisorId,
      engineerName: draft.engineerName || draft.supervisorName,
      engineerPhone: draft.engineerPhone || draft.supervisorPhone,
      supervisorId: draft.engineerId || draft.supervisorId,
      supervisorName: draft.engineerName || draft.supervisorName,
      supervisorPhone: draft.engineerPhone || draft.supervisorPhone,
      assignedCoworkers: draft.assignedCoworkers || [],
      status: initialStatus,
      beforePhotos: [],
      afterPhotos: [],
      notes: [`Job logged with status [${initialStatus}].`],
      materials: [],
      statusHistory: [
        {
          status: initialStatus,
          userId: creatorId || 0,
          userName: creatorName || 'System',
          timestamp: new Date().toISOString(),
          notes: 'Job created via wizard or pasted work order',
        },
      ],
      approvalHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.jobs.set(newJob.id, newJob);
    this.saveToFile(newJob);
    return newJob;
  }

  getJob(id: string): Job | undefined {
    const clean = id.trim().toUpperCase();
    for (const [key, job] of this.jobs.entries()) {
      if (
        key.toUpperCase() === clean ||
        job.jobNo.toUpperCase() === clean ||
        job.csrComplaintNo === clean
      ) {
        this.ensureJobCollections(job);
        return job;
      }
    }
    return undefined;
  }

  private ensureJobCollections(job: Job) {
    if (!Array.isArray(job.assignedCoworkers)) job.assignedCoworkers = [];
    if (!Array.isArray(job.beforePhotos)) job.beforePhotos = [];
    if (!Array.isArray(job.afterPhotos)) job.afterPhotos = [];
    if (!Array.isArray(job.notes)) job.notes = [];
    if (!Array.isArray(job.materials)) job.materials = [];
    if (!Array.isArray(job.statusHistory)) job.statusHistory = [];
    if (!Array.isArray(job.approvalHistory)) job.approvalHistory = [];
  }

  getAllJobs(): Job[] {
    return Array.from(new Set(this.jobs.values())).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
  }

  getJobsByRole(userId: number, role: UserRole, userPhoneOrName?: string): Job[] {
    const all = this.getAllJobs();
    const norm = this.permissionsService.normalizeRole(role);

    // Group Creator, Admin, Manager, Coordinator can view all jobs
    if (norm === 'GROUP_CREATOR' || norm === 'ADMIN' || norm === 'MANAGER' || norm === 'COORDINATOR') {
      return all;
    }

    const cleanMatch = (userPhoneOrName || String(userId)).toLowerCase();

    // Engineer: view jobs assigned to this engineer
    if (norm === 'ENGINEER') {
      return all.filter(
        (j) =>
          j.engineerId === String(userId) ||
          j.supervisorId === String(userId) ||
          j.supervisorId === `sup_${userId}` ||
          (j.engineerName && j.engineerName.toLowerCase().includes(cleanMatch)) ||
          (j.supervisorName && j.supervisorName.toLowerCase().includes(cleanMatch)),
      );
    }

    // Coworker: view jobs assigned to this coworker
    return all.filter((job) => {
      if (job.dear && job.dear.toLowerCase().includes(cleanMatch)) return true;
      return job.assignedCoworkers.some(
        (c) =>
          c.id === String(userId) ||
          c.id === `tg_cw_${userId}` ||
          c.telegramUserId === userId ||
          c.name.toLowerCase().includes(cleanMatch) ||
          c.phone.includes(cleanMatch),
      );
    });
  }

  // ----------------------------------------------------
  // ASSIGNMENTS
  // ----------------------------------------------------
  assignEngineer(
    jobId: string,
    engineer: { id: string; name: string; phone: string },
    actorRole: UserRole = 'MANAGER',
    actorName = 'Admin',
  ): Job {
    this.permissionsService.assertPermission(actorRole, Permission.ASSIGN_ENGINEER, 'assign engineer to job');

    const job = this.getJob(jobId);
    if (!job) throw new BadRequestException(`Job [${jobId}] not found.`);

    job.engineerId = engineer.id;
    job.engineerName = engineer.name;
    job.engineerPhone = engineer.phone;
    // Legacy alias
    job.supervisorId = engineer.id;
    job.supervisorName = engineer.name;
    job.supervisorPhone = engineer.phone;

    job.status = 'ASSIGNED_TO_ENGINEER';
    job.updatedAt = new Date();
    job.statusHistory.push({
      status: 'ASSIGNED_TO_ENGINEER',
      userId: 0,
      userName: actorName,
      timestamp: new Date().toISOString(),
      notes: `Assigned Engineer: ${engineer.name} (${engineer.phone})`,
    });
    this.saveToFile(job);
    return job;
  }

  assignCoworker(
    jobId: string,
    coworker: CoworkerItem,
    actorRole: UserRole = 'ENGINEER',
    actorName = 'Engineer',
    schedule?: { date?: string; time?: string; instructions?: string },
  ): Job {
    this.permissionsService.assertPermission(actorRole, Permission.ASSIGN_COWORKER, 'assign coworker to job');

    const job = this.getJob(jobId);
    if (!job) throw new BadRequestException(`Job [${jobId}] not found.`);

    const exists = job.assignedCoworkers.some((c) => c.id === coworker.id);
    if (!exists) {
      job.assignedCoworkers.push(coworker);
      job.dear = job.assignedCoworkers.map((c) => c.name).join('  ');
    }

    if (schedule?.date) job.scheduledVisitDate = schedule.date;
    if (schedule?.time) job.scheduledVisitTime = schedule.time;
    if (schedule?.instructions) job.specialInstructions = schedule.instructions;

    job.status = 'COWORKER_ASSIGNED';
    job.updatedAt = new Date();
    job.statusHistory.push({
      status: 'COWORKER_ASSIGNED',
      userId: 0,
      userName: actorName,
      timestamp: new Date().toISOString(),
      notes: `Assigned Coworker: ${coworker.name} (${coworker.trade})`,
    });
    this.saveToFile(job);
    return job;
  }

  setScheduledDate(jobId: string, date: string, time?: string): Job {
    const job = this.getJob(jobId);
    if (!job) throw new BadRequestException(`Job [${jobId}] not found.`);
    job.scheduledVisitDate = date;
    if (time) job.scheduledVisitTime = time;
    job.updatedAt = new Date();
    this.saveToFile(job);
    return job;
  }

  removeCoworker(jobId: string, coworkerId: string): Job | undefined {
    const job = this.getJob(jobId);
    if (!job) return undefined;

    job.assignedCoworkers = job.assignedCoworkers.filter((c) => c.id !== coworkerId);
    job.dear = job.assignedCoworkers.map((c) => c.name).join('  ') || 'Pending Technician Assignment';
    job.updatedAt = new Date();
    this.saveToFile(job);
    return job;
  }

  // ----------------------------------------------------
  // SITE EXECUTION & STATUS TRANSITIONS
  // ----------------------------------------------------
  recordSiteUpdate(
    jobId: string,
    newStatus: JobStatus,
    userId: number,
    userName: string,
    notes?: string,
    attachments?: string[],
  ): Job {
    const job = this.getJob(jobId);
    if (!job) throw new BadRequestException(`Job [${jobId}] not found.`);

    job.status = newStatus;
    if (notes) job.notes.push(notes);
    job.updatedAt = new Date();

    job.statusHistory.push({
      status: newStatus,
      userId,
      userName,
      timestamp: new Date().toISOString(),
      notes,
      attachments,
    });
    this.saveToFile(job);
    return job;
  }

  getJobsByCoworker(coworkerName: string): Job[] {
    const clean = coworkerName.trim().toLowerCase();
    return this.getAllJobs().filter((j) =>
      j.assignedCoworkers?.some((c) => c.name.toLowerCase().includes(clean)) ||
      j.dear?.toLowerCase().includes(clean),
    );
  }

  addBeforePhoto(
    jobId: string,
    photoRef: string,
    bufferOrUploadedBy?: Buffer | string,
    capturedAt?: string,
  ): Job | undefined {
    const job = this.getJob(jobId);
    if (!job) return undefined;
    job.beforePhotos.push(photoRef);
    if (!job.photosData) job.photosData = [];
    const uploadedBy = typeof bufferOrUploadedBy === 'string' ? bufferOrUploadedBy : undefined;
    job.photosData.push({
      ref: photoRef,
      type: 'Before',
      capturedAt: capturedAt || new Date().toISOString(),
      uploadedBy,
    });
    job.updatedAt = new Date();
    this.saveToFile(job);
    return job;
  }

  addAfterPhoto(
    jobId: string,
    photoRef: string,
    bufferOrUploadedBy?: Buffer | string,
    capturedAt?: string,
  ): Job | undefined {
    const job = this.getJob(jobId);
    if (!job) return undefined;
    job.afterPhotos.push(photoRef);
    if (!job.photosData) job.photosData = [];
    const uploadedBy = typeof bufferOrUploadedBy === 'string' ? bufferOrUploadedBy : undefined;
    job.photosData.push({
      ref: photoRef,
      type: 'After',
      capturedAt: capturedAt || new Date().toISOString(),
      uploadedBy,
    });
    job.updatedAt = new Date();
    this.saveToFile(job);
    return job;
  }

  recordSignature(jobId: string, signature: Partial<JobSignature>): Job {
    const job = this.getJob(jobId);
    if (!job) throw new BadRequestException(`Job [${jobId}] not found.`);
    const fullSig: JobSignature = {
      clientName: signature.clientName,
      signatureData: signature.signatureData,
      unavailableReason: signature.unavailableReason,
      timestamp: signature.timestamp || new Date().toISOString(),
    };
    job.signature = fullSig;
    job.updatedAt = new Date();
    this.saveToFile(job);
    return job;
  }

  addNote(jobId: string, note: string): Job | undefined {
    const job = this.getJob(jobId);
    if (!job) return undefined;
    job.notes.push(note);
    job.updatedAt = new Date();
    this.saveToFile(job);
    return job;
  }

  updateClientDetails(
    jobId: string,
    details: { clientName?: string; clientPhone?: string; clientEmail?: string },
  ): Job | undefined {
    const job = this.getJob(jobId);
    if (!job) return undefined;
    if (details.clientName) job.clientName = details.clientName;
    if (details.clientPhone) job.clientPhone = details.clientPhone;
    if (details.clientEmail) job.clientEmail = details.clientEmail;
    job.updatedAt = new Date();
    this.saveToFile(job);
    return job;
  }

  updateSupervisor(jobId: string, supervisor: { id: string; name: string; phone: string }): Job | undefined {
    return this.assignEngineer(jobId, supervisor, 'MANAGER', 'System');
  }

  // ----------------------------------------------------
  // COMPLETION & APPROVAL WORKFLOW
  // ----------------------------------------------------
  submitWorkCompletion(
    jobId: string,
    coworkerId: number,
    coworkerName: string,
    notes?: string,
    signature?: JobSignature,
  ): Job {
    const job = this.getJob(jobId);
    if (!job) throw new BadRequestException(`Job [${jobId}] not found.`);

    if (signature) {
      job.signature = signature;
    }

    if (!(job.beforePhotos || []).length || !(job.afterPhotos || []).length) {
      throw new BadRequestException('Add at least one before photo and one after photo before submitting this job for supervisor verification.');
    }

    job.status = 'UNDER_REVIEW';
    if (notes) job.notes.push(`[Completion Note]: ${notes}`);
    job.updatedAt = new Date();

    job.statusHistory.push({
      status: 'UNDER_REVIEW',
      userId: coworkerId,
      userName: coworkerName,
      timestamp: new Date().toISOString(),
      notes: notes || 'Technician submitted before and after photos for site engineer verification',
    });

    this.saveToFile(job);
    return job;
  }

  verifyJobByEngineer(
    jobId: string,
    engineerId: number,
    engineerName: string,
    engineerRole: UserRole,
    verified: boolean,
    remarks: string,
  ): Job {
    this.permissionsService.assertPermission(engineerRole, Permission.VERIFY_JOB, 'verify completed work');

    const job = this.getJob(jobId);
    if (!job) throw new BadRequestException(`Job [${jobId}] not found.`);

    if (job.status !== 'UNDER_REVIEW' && job.status !== 'ENGINEER_VERIFICATION') {
      throw new BadRequestException('Only jobs awaiting site engineer verification can be verified.');
    }

    const nextStatus: JobStatus = verified ? 'COORDINATOR_REVIEW' : 'WORK_IN_PROGRESS';
    if (verified) {
      job.status = nextStatus;
      job.approvalHistory.push({
        stage: 'ENGINEER_VERIFICATION',
        status: 'APPROVED',
        actionBy: engineerName,
        actionByRole: 'Engineer',
        remarks: remarks || 'Engineer verified technical work and photos.',
        timestamp: new Date().toISOString(),
      });
    } else {
      job.status = nextStatus; // Reopened for technician rework
      job.approvalHistory.push({
        stage: 'ENGINEER_VERIFICATION',
        status: 'REJECTED',
        actionBy: engineerName,
        actionByRole: 'Engineer',
        remarks: remarks || 'Rework requested by engineer.',
        timestamp: new Date().toISOString(),
      });
    }

    job.updatedAt = new Date();
    job.statusHistory.push({
      status: nextStatus,
      userId: engineerId,
      userName: engineerName,
      timestamp: job.updatedAt.toISOString(),
      notes: remarks || (verified ? 'Engineer verified the work and forwarded it for coordinator review.' : 'Engineer returned the work for technician rework.'),
    });
    this.saveToFile(job);
    return job;
  }

  reviewJobByCoordinator(
    jobId: string,
    coordinatorId: number,
    coordinatorName: string,
    coordinatorRole: UserRole,
    approved: boolean,
    remarks: string,
  ): Job {
    this.permissionsService.assertPermission(coordinatorRole, Permission.REVIEW_JOB, 'review job and forward for approval');

    const job = this.getJob(jobId);
    if (!job) throw new BadRequestException(`Job [${jobId}] not found.`);

    if (!['COORDINATOR_REVIEW', 'MANAGER_APPROVAL', 'FINAL_CROSS_CHECK'].includes(job.status)) {
      throw new BadRequestException('Only jobs awaiting manager or job coordinator review can be closed.');
    }

    const nextStatus: JobStatus = approved ? 'CLOSED' : 'WORK_IN_PROGRESS';
    if (approved) {
      job.status = nextStatus;
      job.approvalHistory.push({
        stage: 'COORDINATOR_REVIEW',
        status: 'APPROVED',
        actionBy: coordinatorName,
        actionByRole: 'Coordinator',
        remarks: remarks || 'Coordinator verified evidence and completed the job.',
        timestamp: new Date().toISOString(),
      });
    } else {
      job.status = nextStatus;
      job.approvalHistory.push({
        stage: 'COORDINATOR_REVIEW',
        status: 'REJECTED',
        actionBy: coordinatorName,
        actionByRole: 'Coordinator',
        remarks: remarks || 'Returned for technician rework by coordinator.',
        timestamp: new Date().toISOString(),
      });
    }

    job.updatedAt = new Date();
    job.statusHistory.push({
      status: nextStatus,
      userId: coordinatorId,
      userName: coordinatorName,
      timestamp: job.updatedAt.toISOString(),
      notes: remarks || (approved ? 'Coordinator completed the verified job.' : 'Coordinator returned the job for technician rework.'),
    });
    this.saveToFile(job);
    return job;
  }

  approveJobByManager(
    jobId: string,
    managerId: number,
    managerName: string,
    managerRole: UserRole,
    approved: boolean,
    remarks: string,
  ): Job {
    this.permissionsService.assertPermission(managerRole, Permission.APPROVE_JOB, 'approve job completion');

    const job = this.getJob(jobId);
    if (!job) throw new BadRequestException(`Job [${jobId}] not found.`);

    if (!['COORDINATOR_REVIEW', 'MANAGER_APPROVAL', 'FINAL_CROSS_CHECK'].includes(job.status)) {
      throw new BadRequestException('Only jobs awaiting manager or job coordinator review can be approved.');
    }

    const nextStatus: JobStatus = approved ? 'CLOSED' : 'WORK_IN_PROGRESS';
    if (approved) {
      job.status = nextStatus;
      job.approvalHistory.push({
        stage: 'COORDINATOR_REVIEW',
        status: 'APPROVED',
        actionBy: managerName,
        actionByRole: 'Manager',
        remarks: remarks || 'Manager officially approved the completion report.',
        timestamp: new Date().toISOString(),
      });
    } else {
      job.status = nextStatus;
      job.approvalHistory.push({
        stage: 'COORDINATOR_REVIEW',
        status: 'REJECTED',
        actionBy: managerName,
        actionByRole: 'Manager',
        remarks: remarks || 'Rejected by manager with revision remarks.',
        timestamp: new Date().toISOString(),
      });
    }

    job.updatedAt = new Date();
    job.statusHistory.push({
      status: nextStatus,
      userId: managerId,
      userName: managerName,
      timestamp: job.updatedAt.toISOString(),
      notes: remarks || (approved ? 'Manager approved the verified work.' : 'Manager returned the job for technician rework.'),
    });
    this.saveToFile(job);
    return job;
  }

  finalCrossCheckAndClose(
    jobId: string,
    actorId: number,
    actorName: string,
    actorRole: UserRole,
    remarks?: string,
  ): Job {
    this.permissionsService.assertPermission(actorRole, Permission.JOB_CLOSE, 'perform final cross-check and close job');

    const job = this.getJob(jobId);
    if (!job) throw new BadRequestException(`Job [${jobId}] not found.`);

    if (!['COORDINATOR_REVIEW', 'MANAGER_APPROVAL', 'FINAL_CROSS_CHECK'].includes(job.status)) {
      throw new BadRequestException('Only jobs awaiting manager or job coordinator review can be closed.');
    }

    job.status = 'CLOSED';
    job.approvalHistory.push({
      stage: 'COORDINATOR_REVIEW',
      status: 'APPROVED',
      actionBy: actorName,
      actionByRole: actorRole,
      remarks: remarks || 'Manager / Job Coordinator completed the final review and closed the job.',
      timestamp: new Date().toISOString(),
    });

    job.updatedAt = new Date();
    job.statusHistory.push({
      status: 'CLOSED',
      userId: actorId,
      userName: actorName,
      timestamp: job.updatedAt.toISOString(),
      notes: remarks || 'Manager / Job Coordinator completed the final review and closed the job.',
    });
    this.saveToFile(job);
    return job;
  }

  // ----------------------------------------------------
  // QUOTATIONS WORKFLOW
  // ----------------------------------------------------
  createQuotation(
    jobId: string,
    requestedBy: string,
    description: string,
    items: QuotationItem[],
  ): JobQuotation {
    const job = this.getJob(jobId);
    if (!job) throw new BadRequestException(`Job [${jobId}] not found.`);

    let subtotal = 0;
    let labourTotal = 0;
    let vatAmount = 0;

    items.forEach((item) => {
      const itemSub = item.quantity * item.unitPrice;
      const itemVat = (itemSub + item.labourCharges) * (item.vatRate || 0.05);
      subtotal += itemSub;
      labourTotal += item.labourCharges;
      vatAmount += itemVat;
      item.total = itemSub + item.labourCharges + itemVat;
    });

    const totalAmount = subtotal + labourTotal + vatAmount;

    const quotation: JobQuotation = {
      id: `QUOT-${Date.now()}`,
      jobId,
      description,
      items,
      subtotal,
      labourTotal,
      vatAmount,
      totalAmount,
      status: 'PENDING_APPROVAL',
      requestedBy,
      requestedAt: new Date().toISOString(),
    };

    job.quotation = quotation;
    job.status = 'NEED_QUOTATION';
    job.updatedAt = new Date();
    job.statusHistory.push({
      status: 'NEED_QUOTATION',
      userId: 0,
      userName: requestedBy,
      timestamp: job.updatedAt.toISOString(),
      notes: description,
    });
    this.saveToFile(job);
    return quotation;
  }

  approveQuotation(
    jobId: string,
    managerId: number,
    managerName: string,
    managerRole: UserRole,
    approved: boolean,
    remarks?: string,
  ): JobQuotation {
    this.permissionsService.assertPermission(managerRole, Permission.APPROVE_QUOTATION, 'approve quotation');

    const job = this.getJob(jobId);
    if (!job || !job.quotation) throw new BadRequestException(`No quotation found for job [${jobId}].`);

    job.quotation.status = approved ? 'APPROVED' : 'REJECTED';
    job.quotation.approvedBy = managerName;
    job.quotation.approvedAt = new Date().toISOString();
    job.quotation.approvalRemarks = remarks;

    if (approved) {
      job.status = 'WORK_IN_PROGRESS';
    } else {
      job.status = 'ON_HOLD';
    }

    job.updatedAt = new Date();
    job.statusHistory.push({
      status: job.status,
      userId: managerId,
      userName: managerName,
      timestamp: job.updatedAt.toISOString(),
      notes: remarks || (approved ? 'Quotation approved; work resumed.' : 'Quotation rejected; job placed on hold.'),
    });
    this.saveToFile(job);
    return job.quotation;
  }

  updateStatus(id: string, newStatus: JobStatus): Job | undefined {
    const job = this.getJob(id);
    if (!job) return undefined;
    job.status = newStatus;
    job.updatedAt = new Date();
    this.saveToFile(job);
    return job;
  }
}
