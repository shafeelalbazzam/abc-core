import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  HardHat,
  Loader2,
  Users,
  Wrench,
} from 'lucide-react';
import {
  facilityRoleForUser,
  fetchJobsFromSupabase,
  isJobAssignedToUser,
  loadSavedJobs,
  subscribeToMaintenanceJobsRealtime,
} from '../../services/facilitiesService';

const CLOSED_STATUSES = ['CLOSED', 'COMPLETED', 'HANDOVER_COMPLETED'];
const TERMINAL_STATUSES = [...CLOSED_STATUSES, 'CANCELLED'];
const IN_PROGRESS_STATUSES = ['TRAVEL_STARTED', 'ARRIVED', 'WORK_IN_PROGRESS'];
const OPEN_STATUSES = [
  'NEW',
  'ASSIGNED_TO_ENGINEER',
  'ENGINEER_ACCEPTED',
  'COWORKER_ASSIGNED',
  'COWORKER_ACCEPTED',
  'SCHEDULED',
  'RESCHEDULED',
];
const ON_HOLD_STATUSES = ['ON_HOLD', 'NEED_QUOTATION', 'NEED_MATERIALS'];
const REVIEW_STATUSES = [
  'UNDER_REVIEW',
  'WORK_COMPLETED',
  'VERIFIED',
  'ENGINEER_VERIFICATION',
  'COORDINATOR_REVIEW',
  'MANAGER_APPROVAL',
  'FINAL_CROSS_CHECK',
  'CANCELLATION_INSPECTION',
  'CANCELLATION_REVIEW',
];

const STATUS_COLORS = {
  Open: '#0ea5e9',
  'In progress': '#f59e0b',
  'Under review': '#8b5cf6',
  'On hold': '#f97316',
  Closed: '#10b981',
  Cancelled: '#f43f5e',
};

const statusOf = (job) => String(job?.status || 'NEW').toUpperCase();
const statusBadgeClass = (status) => {
  const value = String(status || '').toUpperCase();
  if (CLOSED_STATUSES.includes(value)) return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  if (value === 'CANCELLED') return 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300';
  if (REVIEW_STATUSES.includes(value)) return 'bg-violet-500/10 text-violet-700 dark:text-violet-300';
  if (ON_HOLD_STATUSES.includes(value)) return 'bg-rose-500/10 text-rose-700 dark:text-rose-300';
  if (IN_PROGRESS_STATUSES.includes(value)) return 'bg-amber-500/10 text-amber-700 dark:text-amber-300';
  return 'bg-sky-500/10 text-sky-700 dark:text-sky-300';
};

function dateKey(value) {
  if (!value) return '';
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const dmy = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dubai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsed);
  const valueByType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${valueByType.year}-${valueByType.month}-${valueByType.day}`;
}

function todayDateKey() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dubai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const valueByType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${valueByType.year}-${valueByType.month}-${valueByType.day}`;
}

function getCloseDate(job) {
  const history = Array.isArray(job?.statusHistory) ? [...job.statusHistory].reverse() : [];
  const closedEvent = history.find((event) => CLOSED_STATUSES.includes(String(event?.status || '').toUpperCase()));
  return dateKey(closedEvent?.timestamp || closedEvent?.createdAt || job?.updatedAt);
}

function technicianAssignments(job) {
  if (!Array.isArray(job?.assignedCoworkers)) return [];
  return job.assignedCoworkers.map((person) => {
    if (typeof person === 'string') return { name: person.trim(), id: '' };
    return {
      name: String(person?.name || person?.fullName || person?.username || '').trim(),
      id: String(person?.id || person?.userId || person?.user_id || '').trim(),
    };
  }).filter((person) => person.name || person.id);
}

function makeLeaderboard(jobs, getPerson, includeClosed = false) {
  const people = new Map();
  jobs.forEach((job) => {
    const person = getPerson(job);
    if (!person?.key || !person?.label) return;
    const current = people.get(person.key) || { key: person.key, label: person.label, assigned: 0, closed: 0 };
    current.assigned += 1;
    if (CLOSED_STATUSES.includes(statusOf(job))) current.closed += 1;
    people.set(person.key, current);
  });

  return [...people.values()]
    .sort((a, b) => includeClosed
      ? b.closed - a.closed || b.assigned - a.assigned || a.label.localeCompare(b.label)
      : b.assigned - a.assigned || b.closed - a.closed || a.label.localeCompare(b.label))
    .filter((person) => includeClosed ? person.closed > 0 : person.assigned > 0)
    .slice(0, 5);
}

function StatusDonut({ segments, total }) {
  const radius = 39;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const visibleSegments = segments.filter((segment) => segment.value > 0);

  return (
    <div className="flex flex-row items-center gap-3 sm:gap-5">
      <div className="relative h-28 w-28 shrink-0 sm:h-36 sm:w-36">
        <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" role="img" aria-label={`Work order status chart with ${total} jobs`}>
          <circle cx="50" cy="50" r={radius} fill="none" stroke="currentColor" strokeWidth="12" className="text-neutral-100 dark:text-neutral-800" />
          {total > 0 && visibleSegments.map((segment) => {
            const length = (segment.value / total) * circumference;
            const circle = (
              <circle
                key={segment.label}
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={segment.color}
                strokeWidth="12"
                strokeDasharray={`${length} ${circumference - length}`}
                strokeDashoffset={-offset}
              />
            );
            offset += length;
            return circle;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold text-neutral-900 dark:text-white">{total}</span>
          <span className="text-[10px] uppercase tracking-wide text-neutral-500">work orders</span>
        </div>
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-y-1.5 sm:grid-cols-2 sm:gap-x-5 sm:gap-y-2">
        {segments.map((segment) => (
          <div key={segment.label} className="flex min-w-0 items-center gap-1.5 text-[11px] sm:gap-2 sm:text-xs">
            <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: segment.color }} />
            <span className="min-w-0 truncate text-neutral-600 dark:text-neutral-300">{segment.label}</span>
            <strong className="ml-auto text-neutral-900 dark:text-white">{segment.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function OperationsSummary({ counts, total, closed }) {
  const completionRate = total > 0 ? Math.round((closed / total) * 100) : 0;
  const metrics = [
    { label: 'Open backlog', value: counts.open, color: 'text-sky-700 dark:text-sky-300' },
    { label: 'In progress', value: counts.active, color: 'text-amber-700 dark:text-amber-300' },
    { label: 'Under review', value: counts.review, color: 'text-violet-700 dark:text-violet-300' },
    { label: 'Closed', value: closed, color: 'text-emerald-700 dark:text-emerald-300' },
  ];

  return (
    <section className="min-w-0 rounded-xl border border-neutral-200 bg-white p-3 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 sm:p-5">
      <div className="mb-3 flex items-start justify-between gap-3 sm:mb-4">
        <div>
          <h2 className="text-sm font-bold text-neutral-950 dark:text-white">Operations summary</h2>
          <p className="mt-0.5 text-xs text-neutral-500">Current workload across visible work orders</p>
        </div>
        <span className="shrink-0 rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">{total} total</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {metrics.map((metric) => (
          <div key={metric.label} className="rounded-lg border border-neutral-100 bg-neutral-50/80 p-2.5 dark:border-neutral-800 dark:bg-neutral-950/50 sm:p-3">
            <p className="text-[10px] font-medium text-neutral-500 sm:text-xs">{metric.label}</p>
            <p className={`mt-1 text-lg font-bold leading-none sm:text-xl ${metric.color}`}>{metric.value}</p>
          </div>
        ))}
      </div>
      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-neutral-600 dark:text-neutral-300">Closed work orders</span>
          <span className="font-bold text-neutral-900 dark:text-white">{completionRate}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800" role="progressbar" aria-label="Share of visible work orders closed" aria-valuenow={completionRate} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${completionRate}%` }} />
        </div>
      </div>
    </section>
  );
}

function RankingList({ title, description, people, mode }) {
  return (
    <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden min-w-0">
      <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800">
        <h2 className="text-sm font-bold text-neutral-900 dark:text-white">{title}</h2>
        <p className="mt-0.5 text-xs text-neutral-500">{description}</p>
      </div>
      {people.length === 0 ? (
        <p className="p-5 text-xs text-neutral-500">No assignment or closure data yet.</p>
      ) : (
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {people.map((person, index) => (
            <div key={person.key} className="flex items-center gap-3 px-4 py-3 min-w-0">
              <span className="w-7 h-7 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-[11px] font-bold text-neutral-500 shrink-0">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate text-xs font-semibold text-neutral-800 dark:text-neutral-100">{person.label}</span>
              {mode === 'technician' ? (
                <span className="shrink-0 text-[10px] text-neutral-500">{person.assigned} assigned · {person.closed} closed</span>
              ) : (
                <span className="shrink-0 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">{person.closed} closed</span>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function MobileTeamPerformance({ canSeeAllJobs, engineerClosed, technicianWorkload, technicianClosed }) {
  const tabs = canSeeAllJobs
    ? [
      { id: 'engineers', label: 'Engineers', title: 'Engineers · Most Closed', people: engineerClosed, mode: 'engineer' },
      { id: 'assigned', label: 'Assigned', title: 'Technicians · Most Assigned', people: technicianWorkload, mode: 'technician' },
      { id: 'closed', label: 'Closed', title: 'Technicians · Most Closed', people: technicianClosed, mode: 'engineer' },
    ]
    : [
      { id: 'assigned', label: 'Assigned', title: 'Technicians on My Jobs', people: technicianWorkload, mode: 'technician' },
      { id: 'closed', label: 'Closed', title: 'Technicians · Most Closed', people: technicianClosed, mode: 'engineer' },
    ];
  const [expandedTabId, setExpandedTabId] = useState(null);

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900 md:hidden">
      <div className="border-b border-neutral-200 px-3 py-2.5 dark:border-neutral-800">
        <h2 className="text-sm font-bold text-neutral-900 dark:text-white">Team performance</h2>
        <p className="mt-0.5 text-xs text-neutral-500">Ranked across {canSeeAllJobs ? 'all work orders' : 'your assigned work'}.</p>
      </div>
      <div className="divide-y divide-neutral-100 dark:divide-neutral-800" aria-label="Team performance rankings">
        {tabs.map((tab) => {
          const Icon = tab.id === 'engineers' ? HardHat : tab.id === 'assigned' ? Users : CheckCircle2;
          const first = tab.people[0];
          const isExpanded = expandedTabId === tab.id;
          const summary = !first
            ? 'No ranking data yet'
            : tab.mode === 'technician'
              ? `${first.label} · ${first.assigned} assigned`
              : `${first.label} · ${first.closed} closed`;

          return (
            <div key={tab.id}>
              <button
                type="button"
                aria-expanded={isExpanded}
                aria-controls={`mobile-team-ranking-${tab.id}`}
                onClick={() => setExpandedTabId(isExpanded ? null : tab.id)}
                className="flex min-h-[68px] w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/50"
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tab.id === 'engineers' ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400' : tab.id === 'assigned' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-violet-500/10 text-violet-600 dark:text-violet-400'}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold text-neutral-900 dark:text-white">{tab.title}</span>
                  <span className="mt-0.5 block truncate text-[10px] text-neutral-500">{summary}</span>
                </span>
                {isExpanded ? <ChevronDown className="h-4 w-4 shrink-0 text-neutral-400" /> : <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" />}
              </button>
              {isExpanded && (
                <div id={`mobile-team-ranking-${tab.id}`} className="border-t border-neutral-100 bg-neutral-50/70 dark:border-neutral-800 dark:bg-neutral-950/40" aria-live="polite">
                  {tab.people.length === 0 ? (
                    <p className="px-4 py-4 text-xs text-neutral-500">No assignment or closure data yet.</p>
                  ) : tab.people.map((person, index) => (
                    <div key={person.key} className="flex min-w-0 items-center gap-2 border-b border-neutral-100 px-3 py-2 last:border-b-0 dark:border-neutral-800">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-bold text-neutral-500 dark:bg-neutral-800">{index + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-neutral-800 dark:text-neutral-100">{person.label}</span>
                      {tab.mode === 'technician' ? (
                        <span className="shrink-0 text-right text-[10px] text-neutral-500">{person.assigned} assigned · {person.closed} closed</span>
                      ) : (
                        <span className="shrink-0 text-right text-[10px] font-bold text-emerald-700 dark:text-emerald-400">{person.closed} closed</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function FacilitiesRoleDashboard({ currentUser, onOpenFacilities }) {
  const [jobs, setJobs] = useState(() => loadSavedJobs() || []);
  const [isLoading, setIsLoading] = useState(true);
  const facilityRole = facilityRoleForUser(currentUser);
  const canSeeAllJobs = ['GROUP_CREATOR', 'ADMIN', 'MANAGER', 'COORDINATOR'].includes(facilityRole);
  const isTechnician = facilityRole === 'COWORKER';
  const today = todayDateKey();

  useEffect(() => {
    let isActive = true;
    const hydrateJobs = async () => {
      const result = await fetchJobsFromSupabase();
      if (isActive && Array.isArray(result)) setJobs(result);
      if (isActive) setIsLoading(false);
    };

    hydrateJobs();
    const unsubscribe = subscribeToMaintenanceJobsRealtime({
      onInsert: (job) => setJobs((current) => [job, ...current.filter((item) => item.id !== job.id)]),
      onUpdate: (job) => setJobs((current) => current.map((item) => item.id === job.id ? job : item)),
      onDelete: (id) => setJobs((current) => current.filter((item) => String(item.id) !== String(id))),
    });

    return () => {
      isActive = false;
      unsubscribe?.();
    };
  }, []);

  const visibleJobs = useMemo(() => (
    canSeeAllJobs ? jobs : jobs.filter((job) => isJobAssignedToUser(job, currentUser))
  ), [jobs, canSeeAllJobs, currentUser]);

  const counts = useMemo(() => {
    const todaysAssigned = visibleJobs.filter((job) => {
      const visitDay = dateKey(job.scheduledVisitDate);
      return visitDay === today || (!visitDay && dateKey(job.createdAt) === today);
    });
    const notAttended = todaysAssigned.filter((job) => OPEN_STATUSES.includes(statusOf(job)));
    const overdueNotAttended = visibleJobs.filter((job) => {
      const visitDay = dateKey(job.scheduledVisitDate);
      return visitDay && visitDay < today && OPEN_STATUSES.includes(statusOf(job));
    });
    return {
      total: visibleJobs.length,
      openedToday: visibleJobs.filter((job) => dateKey(job.createdAt) === today).length,
      closedToday: visibleJobs.filter((job) => CLOSED_STATUSES.includes(statusOf(job)) && getCloseDate(job) === today).length,
      open: visibleJobs.filter((job) => OPEN_STATUSES.includes(statusOf(job))).length,
      active: visibleJobs.filter((job) => IN_PROGRESS_STATUSES.includes(statusOf(job))).length,
      review: visibleJobs.filter((job) => REVIEW_STATUSES.includes(statusOf(job))).length,
      onHold: visibleJobs.filter((job) => ON_HOLD_STATUSES.includes(statusOf(job))).length,
      cancelled: visibleJobs.filter((job) => statusOf(job) === 'CANCELLED').length,
      todaysAssigned,
      notAttended,
      overdueNotAttended,
    };
  }, [visibleJobs, today]);

  const statusSegments = [
    { label: 'Open', value: visibleJobs.filter((job) => OPEN_STATUSES.includes(statusOf(job))).length, color: STATUS_COLORS.Open },
    { label: 'In progress', value: visibleJobs.filter((job) => IN_PROGRESS_STATUSES.includes(statusOf(job))).length, color: STATUS_COLORS['In progress'] },
    { label: 'Under review', value: visibleJobs.filter((job) => REVIEW_STATUSES.includes(statusOf(job))).length, color: STATUS_COLORS['Under review'] },
    { label: 'On hold', value: visibleJobs.filter((job) => ON_HOLD_STATUSES.includes(statusOf(job))).length, color: STATUS_COLORS['On hold'] },
    { label: 'Closed', value: visibleJobs.filter((job) => CLOSED_STATUSES.includes(statusOf(job))).length, color: STATUS_COLORS.Closed },
    { label: 'Cancelled', value: visibleJobs.filter((job) => statusOf(job) === 'CANCELLED').length, color: STATUS_COLORS.Cancelled },
  ];

  const engineerClosed = useMemo(() => makeLeaderboard(
    visibleJobs,
    (job) => ({
      key: String(job.engineerId || job.engineerName || '').toLowerCase(),
      label: job.engineerName || '',
    }),
    true
  ), [visibleJobs]);

  const technicianWorkload = useMemo(() => {
    const people = new Map();
    visibleJobs.forEach((job) => {
      technicianAssignments(job).forEach((person) => {
        const key = person.id || person.name.toLowerCase();
        if (!key) return;
        const current = people.get(key) || { key, label: person.name || 'Technician', assigned: 0, closed: 0 };
        current.assigned += 1;
        if (CLOSED_STATUSES.includes(statusOf(job))) current.closed += 1;
        people.set(key, current);
      });
    });
    return [...people.values()].sort((a, b) => b.assigned - a.assigned || b.closed - a.closed || a.label.localeCompare(b.label)).slice(0, 5);
  }, [visibleJobs]);

  const technicianClosed = useMemo(() => {
    const people = new Map();
    visibleJobs.filter((job) => CLOSED_STATUSES.includes(statusOf(job))).forEach((job) => {
      technicianAssignments(job).forEach((person) => {
        const key = person.id || person.name.toLowerCase();
        if (!key) return;
        const current = people.get(key) || { key, label: person.name || 'Technician', assigned: 0, closed: 0 };
        current.closed += 1;
        people.set(key, current);
      });
    });
    return [...people.values()].sort((a, b) => b.closed - a.closed || a.label.localeCompare(b.label)).slice(0, 5);
  }, [visibleJobs]);

  const roleLabel = {
    GROUP_CREATOR: 'Group Owner',
    ADMIN: 'Admin',
    MANAGER: 'Facilities Operations Manager',
    COORDINATOR: 'Coordinator',
    ENGINEER: /supervisor/i.test([currentUser?.roleTitle, currentUser?.title, currentUser?.role].filter(Boolean).join(' '))
      ? 'Site Supervisor'
      : 'Site Engineer',
    COWORKER: 'Technician',
  }[facilityRole] || 'Facilities Team';
  const cards = canSeeAllJobs
    ? [
      { label: 'Opened Today', value: counts.openedToday, icon: Calendar, color: 'text-blue-600 bg-blue-500/10' },
      { label: 'Closed Today', value: counts.closedToday, icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-500/10' },
      { label: 'Open Backlog', value: counts.open, icon: ClipboardList, color: 'text-sky-600 bg-sky-500/10' },
      { label: 'In Progress', value: counts.active, icon: Wrench, color: 'text-amber-600 bg-amber-500/10' },
      { label: 'Under Review', value: counts.review, icon: Clock, color: 'text-purple-600 bg-purple-500/10' },
      { label: 'On Hold', value: counts.onHold, icon: AlertTriangle, color: 'text-rose-600 bg-rose-500/10' },
    ]
    : isTechnician
      ? [
        { label: 'Today’s Assigned Jobs', value: counts.todaysAssigned.length, icon: Calendar, color: 'text-blue-600 bg-blue-500/10' },
        { label: 'Not Attended Today', value: counts.notAttended.length, icon: AlertTriangle, color: 'text-amber-600 bg-amber-500/10' },
        { label: 'Overdue, Not Attended', value: counts.overdueNotAttended.length, icon: Clock, color: 'text-rose-600 bg-rose-500/10' },
        { label: 'In Progress', value: counts.active, icon: Wrench, color: 'text-sky-600 bg-sky-500/10' },
        { label: 'Closed Today', value: counts.closedToday, icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-500/10' },
      ]
      : [
        { label: 'My Assigned Jobs', value: counts.total, icon: ClipboardList, color: 'text-blue-600 bg-blue-500/10' },
        { label: 'Opened Today', value: counts.openedToday, icon: Calendar, color: 'text-sky-600 bg-sky-500/10' },
        { label: 'In Progress', value: counts.active, icon: Wrench, color: 'text-amber-600 bg-amber-500/10' },
        { label: 'Under Review', value: counts.review, icon: Clock, color: 'text-purple-600 bg-purple-500/10' },
        { label: 'Closed Today', value: counts.closedToday, icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-500/10' },
      ];

  const technicianLeaders = canSeeAllJobs || facilityRole === 'ENGINEER';

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-neutral-950 p-3 sm:p-6">
      <div className="mx-auto max-w-[1440px] space-y-3 sm:space-y-5">
      <section className="relative isolate overflow-hidden rounded-2xl border border-emerald-100 bg-gradient-to-r from-white via-emerald-50/80 to-sky-50 p-4 shadow-sm dark:border-emerald-900/60 dark:from-neutral-900 dark:via-emerald-950/30 dark:to-neutral-900 sm:flex sm:items-center sm:justify-between sm:gap-5 sm:p-6">
        <div className="pointer-events-none absolute -right-3 -top-6 -z-10 hidden text-emerald-700/10 dark:text-emerald-300/10 sm:block">
          <Building2 className="h-48 w-48" strokeWidth={1.1} />
        </div>
        <div className="relative min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-400 sm:text-[11px]">Facilities operations · Today</p>
          <h1 className="mt-1 text-lg font-bold leading-tight text-neutral-950 dark:text-white sm:text-2xl">{roleLabel} Dashboard</h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-neutral-600 dark:text-neutral-300 sm:text-sm">
            {canSeeAllJobs
              ? 'Daily operations, completion performance, and technician workload across all work orders.'
              : isTechnician
                ? 'Your assigned visits, attendance reminders, and today’s work.'
                : 'Your assigned jobs, review progress, and the technicians working on them.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenFacilities}
          className="mt-3 inline-flex min-h-10 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-900 sm:mt-0 sm:w-auto"
        >
          Open Facilities <ArrowRight className="h-4 w-4" />
        </button>
      </section>

      <section className={`grid ${canSeeAllJobs ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'} gap-2 sm:gap-3 ${canSeeAllJobs ? '' : 'min-[520px]:grid-cols-3 xl:grid-cols-5'}`}>
        {cards.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className={`min-w-0 rounded-xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-900 ${canSeeAllJobs ? 'p-2 sm:p-3.5' : 'p-2.5 sm:p-3.5'}`}>
            <div className={canSeeAllJobs ? 'min-w-0' : 'flex min-w-0 items-center gap-2 sm:block'}>
              <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9 ${color}`}><Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" /></div>
              <div className={canSeeAllJobs ? 'mt-1 min-w-0 sm:mt-2' : 'min-w-0 sm:mt-2'}>
                <p className="text-lg font-bold leading-none text-neutral-950 dark:text-white sm:text-2xl">{isLoading ? <Loader2 className="h-4 w-4 animate-spin sm:h-5 sm:w-5" /> : value}</p>
                <p className="mt-1 line-clamp-2 text-[10px] font-medium leading-tight text-neutral-500 dark:text-neutral-400 sm:text-xs">{label}</p>
              </div>
            </div>
          </div>
        ))}
      </section>

      {isTechnician && (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {counts.overdueNotAttended.length > 0 && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3 sm:p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-rose-800 dark:text-rose-300">Overdue jobs need attendance</h2>
                <p className="mt-1 text-xs text-rose-700 dark:text-rose-400">{counts.overdueNotAttended.length} assigned job(s) have a past visit date and have not been started.</p>
              </div>
            </div>
          )}
          {counts.notAttended.length > 0 ? (
            <div className="rounded-xl border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-3 sm:p-4 flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-amber-800 dark:text-amber-300">Today’s assigned jobs not attended</h2>
                <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{counts.notAttended.length} job(s) are still new, assigned, or scheduled.</p>
              </div>
            </div>
          ) : counts.todaysAssigned.length > 0 ? (
            <div className="rounded-xl border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-3 sm:p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-emerald-800 dark:text-emerald-300">Today’s work has been attended</h2>
                <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">All {counts.todaysAssigned.length} job(s) scheduled for today have a progress update.</p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3 sm:p-4 flex items-start gap-3">
              <Calendar className="w-5 h-5 text-neutral-500 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-neutral-800 dark:text-neutral-200">No jobs scheduled for today</h2>
                <p className="mt-1 text-xs text-neutral-500">New assignments will appear here as they are synced.</p>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="grid min-w-0 grid-cols-1 gap-3 sm:gap-4 xl:grid-cols-2">
        <div className="min-w-0 overflow-hidden rounded-xl border border-neutral-200 bg-white p-3 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 sm:p-5">
          <div className="mb-3 sm:mb-4">
            <h2 className="text-sm font-bold text-neutral-950 dark:text-white">Work Order Status Mix</h2>
            <p className="text-xs text-neutral-500 mt-0.5">{canSeeAllJobs ? 'All operations' : 'Your assigned work'}</p>
          </div>
          <StatusDonut segments={statusSegments} total={visibleJobs.length} />
        </div>

        <OperationsSummary
          counts={counts}
          total={visibleJobs.length}
          closed={visibleJobs.filter((job) => CLOSED_STATUSES.includes(statusOf(job))).length}
        />
      </section>

      {technicianLeaders && (
        <section className="grid min-w-0 grid-cols-1 gap-3 sm:gap-4 md:grid-cols-3">
          <MobileTeamPerformance
            canSeeAllJobs={canSeeAllJobs}
            engineerClosed={engineerClosed}
            technicianWorkload={technicianWorkload}
            technicianClosed={technicianClosed}
          />
          <div className="hidden min-w-0 grid-cols-1 gap-3 md:col-span-3 md:grid md:grid-cols-3">
            {canSeeAllJobs && (
              <RankingList
                title="Engineers · Most Closed"
                description="Closed work orders attributed to the assigned engineer."
                people={engineerClosed}
                mode="engineer"
              />
            )}
            <RankingList
              title={canSeeAllJobs ? 'Technicians · Most Assigned' : 'Technicians on My Jobs'}
              description={canSeeAllJobs ? 'Assigned workload and closures across the team.' : 'Assigned workload and closures for your work orders.'}
              people={technicianWorkload}
              mode="technician"
            />
            <RankingList
              title="Technicians · Most Closed"
              description="Completed work orders by technician."
              people={technicianClosed}
              mode="engineer"
            />
          </div>
        </section>
      )}

      {!technicianLeaders && isTechnician && (
        <section className="grid min-w-0 grid-cols-1 gap-3 sm:gap-4 xl:grid-cols-2">
          <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden min-w-0">
            <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800">
              <h2 className="text-sm font-bold text-neutral-900 dark:text-white">Today’s Attendance Queue</h2>
              <p className="mt-0.5 text-xs text-neutral-500">Assigned visits and work not yet started.</p>
            </div>
            {counts.todaysAssigned.length === 0 ? (
              <p className="p-5 text-xs text-neutral-500">No assigned jobs are scheduled for today.</p>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {counts.todaysAssigned.slice(0, 6).map((job) => (
                  <button key={job.id} type="button" onClick={onOpenFacilities} className="w-full p-3.5 sm:p-4 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/50 flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-neutral-900 dark:text-white truncate">{job.jobNo || 'Work order'} · {job.problemName || job.servicesDetail || 'Maintenance work'}</span>
                      <span className="block mt-1 text-[11px] text-neutral-500 truncate">{[job.building, job.flatNumber].filter(Boolean).join(' · ') || 'Location pending'}</span>
                    </span>
                    <span className={`shrink-0 text-[10px] uppercase font-bold px-2 py-1 rounded-full ${statusBadgeClass(statusOf(job))}`}>{statusOf(job).replaceAll('_', ' ')}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </section>
      )}

      <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-3 py-2.5 dark:border-neutral-800 sm:px-4 sm:py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-neutral-900 dark:text-white">{isTechnician ? 'My Assigned Work' : canSeeAllJobs ? 'Recent Work Orders' : 'My Assigned Jobs'}</h2>
            <p className="text-xs text-neutral-500 mt-0.5">{visibleJobs.length} work order{visibleJobs.length === 1 ? '' : 's'}</p>
          </div>
          <button type="button" onClick={onOpenFacilities} className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0">View all</button>
        </div>
        {visibleJobs.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
            {isLoading ? 'Loading work orders…' : canSeeAllJobs ? 'No work orders are available.' : 'No work orders are assigned to your account yet.'}
          </div>
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {visibleJobs.slice(0, 8).map((job, index) => (
              <button key={job.id} type="button" onClick={onOpenFacilities} className={`flex w-full items-center justify-between gap-3 p-3 text-left transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/50 sm:p-4 ${index > 3 ? 'hidden md:flex' : ''}`}>
                <span className="min-w-0">
                  <span className="block text-xs sm:text-sm font-semibold text-neutral-900 dark:text-white truncate">{job.jobNo || 'Work order'} · {job.problemName || job.servicesDetail || 'Maintenance work'}</span>
                  <span className="block mt-1 text-[11px] text-neutral-500 truncate">{[job.clusterName, job.building, job.flatNumber].filter(Boolean).join(' · ') || 'Location pending'}</span>
                </span>
                <span className={`max-w-[110px] shrink-0 truncate rounded-full px-2 py-1 text-[9px] font-bold uppercase sm:max-w-none sm:text-[10px] ${statusBadgeClass(statusOf(job))}`}>{statusOf(job).replaceAll('_', ' ')}</span>
              </button>
            ))}
          </div>
        )}
      </section>
      </div>
    </div>
  );
}
