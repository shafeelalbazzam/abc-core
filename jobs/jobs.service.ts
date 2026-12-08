import { Injectable, BadRequestException, UnauthorizedException, Optional, OnModuleInit } from '@nestjs/common';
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
export class JobsService implements OnModuleInit {
  private jobs: Map<string, Job> = new Map();
  private jobCounter = 1;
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
    if (this.supabaseService?.hasConnection) {
      await this.syncFromSupabase();
    }
  }

  async syncFromSupabase(): Promise<void> {
    if (!this.supabaseService?.hasConnection) return;
    try {
      const supaJobs = await this.supabaseService.getJobs();
      if (supaJobs !== null) {
        this.jobs.clear();
        for (const row of supaJobs) {
          const job = this.mapFromSupabase(row);
          this.jobs.set(job.id, job);
          if (job.jobNo) this.jobs.set(job.jobNo, job);
          if (job.csrComplaintNo) this.jobs.set(job.csrComplaintNo, job);
        }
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
    return {
      id: row.id,
      jobNo: row.job_no || row.id,
      csrComplaintNo: row.csr_complaint_no || row.job_no || row.id,
      dear: (Array.isArray(row.assigned_coworkers) && row.assigned_coworkers.length > 0)
        ? row.assigned_coworkers.map((c: any) => c.name || c).join('  ')
        : (row.supervisor_name || 'Pending Assignment'),
      loggedDate: row.created_at ? new Date(row.created_at).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'),
      priority: row.priority || 'Normal',
      priorityDays: row.priority === 'High' ? 5 : 11,
      clusterId: row.cluster_id || 'cluster_a',
      clusterName: row.cluster_id || 'Cluster A',
      buildingId: row.building_id || 'b_p528',
      buildingNumber: row.building || '',
      building: row.building || 'Building',
      locationType: (row.flat_number && row.flat_number.toLowerCase().includes('common')) ? 'Common Area' : 'Flat',
      flatNumber: row.flat_number || 'Flat-101',
      commonAreaSection: (row.flat_number && row.flat_number.toLowerCase().includes('common')) ? row.flat_number : undefined,
      complaintType: 'Contractual',
      complaintSource: 'Client Portal',
      categoryId: 'general',
      categoryName: 'General Maintenance',
      problemId: 'maintenance',
      problemName: row.services_detail || 'Maintenance Issue',
      servicesDetail: row.services_detail || 'General Maintenance',
      contractorNotes: row.contractor_notes || '',
      clientName: row.client_name || 'Valued Client',
      clientPhone: row.client_phone || '+971 50 000 0000',
      clientEmail: row.client_email || '',
      engineerId: row.supervisor_id,
      engineerName: row.supervisor_name,
      engineerPhone: '',
      supervisorId: row.supervisor_id,
      supervisorName: row.supervisor_name,
      supervisorPhone: '',
      scheduledVisitDate: row.scheduled_visit_date,
      scheduledVisitTime: row.scheduled_visit_time,
      assignedCoworkers: Array.isArray(row.assigned_coworkers) ? row.assigned_coworkers : [],
      status: (row.status as JobStatus) || 'NEW',
      beforePhotos: Array.isArray(row.before_photos) ? row.before_photos : [],
      afterPhotos: Array.isArray(row.after_photos) ? row.after_photos : [],
      notes: Array.isArray(row.notes) ? row.notes : (row.notes ? [row.notes] : []),
      materials: [],
      statusHistory: [
        {
          status: (row.status as JobStatus) || 'NEW',
          userId: 0,
          userName: 'Supabase',
          timestamp: row.updated_at || row.created_at || new Date().toISOString(),
        },
      ],
      approvalHistory: [],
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

  public saveToFile() {
    if (process.env.NODE_ENV === 'test') return;
    try {
      if (!fs.existsSync(this.storageDir)) {
        fs.mkdirSync(this.storageDir, { recursive: true });
      }
      const uniqueJobs = Array.from(new Set(this.jobs.values()));
      fs.writeFileSync(this.storageFile, JSON.stringify(uniqueJobs, null, 2), 'utf8');

      if (this.supabaseService?.hasConnection) {
        for (const j of uniqueJobs) {
          this.supabaseService.upsertJob({
            id: j.id,
            job_no: j.jobNo,
            cluster_id: j.clusterId,
            building_id: j.buildingId,
            flat_id: j.flatId,
            building: j.building,
            flat_number: j.flatNumber,
            client_name: j.clientName,
            client_phone: j.clientPhone,
            client_email: j.clientEmail,
            services_detail: j.servicesDetail,
            priority: j.priority,
            status: j.status,
            supervisor_id: j.supervisorId,
            supervisor_name: j.supervisorName,
            scheduled_visit_date: j.scheduledVisitDate,
            scheduled_visit_time: j.scheduledVisitTime,
            assigned_coworkers: j.assignedCoworkers || [],
            before_photos: j.beforePhotos || [],
            after_photos: j.afterPhotos || [],
            notes: j.notes || [],
            contractor_notes: j.contractorNotes,
          });
        }
      }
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
    this.saveToFile();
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
        return job;
      }
    }
    return undefined;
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
    this.saveToFile();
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
    this.saveToFile();
    return job;
  }

  setScheduledDate(jobId: string, date: string, time?: string): Job {
    const job = this.getJob(jobId);
    if (!job) throw new BadRequestException(`Job [${jobId}] not found.`);
    job.scheduledVisitDate = date;
    if (time) job.scheduledVisitTime = time;
    job.updatedAt = new Date();
    this.saveToFile();
    return job;
  }

  removeCoworker(jobId: string, coworkerId: string): Job | undefined {
    const job = this.getJob(jobId);
    if (!job) return undefined;

    job.assignedCoworkers = job.assignedCoworkers.filter((c) => c.id !== coworkerId);
    job.dear = job.assignedCoworkers.map((c) => c.name).join('  ') || 'Pending Technician Assignment';
    job.updatedAt = new Date();
    this.saveToFile();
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
    this.saveToFile();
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
    this.saveToFile();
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
    this.saveToFile();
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
    this.saveToFile();
    return job;
  }

  addNote(jobId: string, note: string): Job | undefined {
    const job = this.getJob(jobId);
    if (!job) return undefined;
    job.notes.push(note);
    job.updatedAt = new Date();
    this.saveToFile();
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
    this.saveToFile();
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

    job.status = 'WORK_COMPLETED';
    if (notes) job.notes.push(`[Completion Note]: ${notes}`);
    job.updatedAt = new Date();

    job.statusHistory.push({
      status: 'WORK_COMPLETED',
      userId: coworkerId,
      userName: coworkerName,
      timestamp: new Date().toISOString(),
      notes: notes || 'Technician submitted work completion',
    });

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

    if (verified) {
      job.status = 'COORDINATOR_REVIEW';
      job.approvalHistory.push({
        stage: 'ENGINEER_VERIFICATION',
        status: 'APPROVED',
        actionBy: engineerName,
        actionByRole: 'Engineer',
        remarks: remarks || 'Engineer verified technical work and photos.',
        timestamp: new Date().toISOString(),
      });
    } else {
      job.status = 'WORK_IN_PROGRESS'; // Reopened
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

    if (approved) {
      job.status = 'MANAGER_APPROVAL';
      job.approvalHistory.push({
        stage: 'COORDINATOR_REVIEW',
        status: 'FORWARDED',
        actionBy: coordinatorName,
        actionByRole: 'Coordinator',
        remarks: remarks || 'Coordinator verified evidence and forwarded for manager approval.',
        timestamp: new Date().toISOString(),
      });
    } else {
      job.status = 'WORK_IN_PROGRESS';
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

    if (approved) {
      job.status = 'FINAL_CROSS_CHECK';
      job.approvalHistory.push({
        stage: 'MANAGER_APPROVAL',
        status: 'APPROVED',
        actionBy: managerName,
        actionByRole: 'Manager',
        remarks: remarks || 'Manager officially approved the completion report.',
        timestamp: new Date().toISOString(),
      });
    } else {
      job.status = 'WORK_IN_PROGRESS';
      job.approvalHistory.push({
        stage: 'MANAGER_APPROVAL',
        status: 'REJECTED',
        actionBy: managerName,
        actionByRole: 'Manager',
        remarks: remarks || 'Rejected by manager with revision remarks.',
        timestamp: new Date().toISOString(),
      });
    }

    job.updatedAt = new Date();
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

    job.status = 'CLOSED';
    job.approvalHistory.push({
      stage: 'FINAL_CROSS_CHECK',
      status: 'APPROVED',
      actionBy: actorName,
      actionByRole: actorRole,
      remarks: remarks || 'Job officially cross-checked, verified, and closed.',
      timestamp: new Date().toISOString(),
    });

    job.updatedAt = new Date();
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
    return job.quotation;
  }

  updateStatus(id: string, newStatus: JobStatus): Job | undefined {
    const job = this.getJob(id);
    if (!job) return undefined;
    job.status = newStatus;
    job.updatedAt = new Date();
    this.saveToFile();
    return job;
  }
}
