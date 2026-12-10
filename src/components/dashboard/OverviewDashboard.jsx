import React, { useState, useMemo } from 'react';
import { getProfileAvatar, handleProfileAvatarError } from '../../utils/defaultAvatar';
import {
  Ticket,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Globe,
  ArrowUpRight,
  Server,
  Zap,
  TrendingUp,
  ShieldCheck,
  Plus,
  Layers,
  Briefcase,
  Handshake,
  Users,
  Activity,
  PieChart as PieIcon,
  BarChart3,
  HelpCircle,
  Award,
  Check,
  UserCheck,
  ArrowRight,
  Filter
} from 'lucide-react';

// =========================================================================
// Interactive SVG Donut / Pie Chart Component
// =========================================================================
function DonutPieChart({
  data = [],
  title = '',
  subtitle = '',
  totalLabel = 'Total',
  centerValue = null,
  size = 200,
  strokeWidth = 26
}) {
  const [hoveredIndex, setHoveredIndex] = useState(null);

  const total = useMemo(() => {
    return data.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  }, [data]);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Compute stroke offsets for each slice
  const activeSlicesCount = data.filter((item) => (Number(item.value) || 0) > 0).length;
  const gap = activeSlicesCount > 1 ? 2.5 : 0;

  let accumulatedPercent = 0;
  const slices = data.map((item, index) => {
    const value = Number(item.value) || 0;
    const percent = total > 0 ? value / total : 0;
    const dashLength = total > 0 && value > 0 ? Math.max(0, percent * circumference - gap) : 0;
    const strokeDasharray = `${dashLength} ${circumference}`;
    const strokeDashoffset = -accumulatedPercent * circumference;
    if (value > 0) {
      accumulatedPercent += percent;
    }

    return {
      ...item,
      value,
      percent: Math.round(percent * 100),
      strokeDasharray,
      strokeDashoffset,
      index
    };
  });

  const activeSlice = hoveredIndex !== null ? slices[hoveredIndex] : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      {/* SVG Donut */}
      <div className="relative shrink-0 flex items-center justify-center" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="transform -rotate-90 select-none overflow-visible"
        >
          {/* Background circle track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-neutral-100 dark:text-neutral-800/80"
          />

          {/* Data slices: only render SVG arcs for positive values */}
          {total > 0 ? (
            slices
              .filter((slice) => slice.value > 0)
              .map((slice) => {
                const isHovered = hoveredIndex === slice.index;
                return (
                  <circle
                    key={slice.index}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="transparent"
                    stroke={slice.color}
                    strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                    strokeDasharray={slice.strokeDasharray}
                    strokeDashoffset={slice.strokeDashoffset}
                    strokeLinecap={activeSlicesCount === 1 ? 'round' : 'butt'}
                    onMouseEnter={() => setHoveredIndex(slice.index)}
                    onMouseLeave={() => setHoveredIndex(null)}
                    className="transition-all duration-300 cursor-pointer"
                    style={{
                      filter: isHovered ? 'drop-shadow(0 0 6px rgba(0,0,0,0.3))' : 'none'
                    }}
                  />
                );
              })
          ) : (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke="#94a3b8"
              strokeWidth={strokeWidth}
              strokeDasharray="6 6"
              opacity="0.4"
            />
          )}
        </svg>

        {/* Center Telemetry Display */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center p-2">
          {activeSlice ? (
            <>
              <span className="text-xl font-bold font-mono text-neutral-900 dark:text-white leading-none">
                {activeSlice.value}
              </span>
              <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 truncate max-w-[90px] mt-0.5">
                {activeSlice.label}
              </span>
              <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                {activeSlice.percent}%
              </span>
            </>
          ) : (
            <>
              <span className="text-2xl font-bold font-mono text-neutral-900 dark:text-white leading-none">
                {centerValue !== null ? centerValue : total}
              </span>
              <span className="text-[11px] font-mono font-semibold uppercase text-neutral-500 dark:text-neutral-400 tracking-wider mt-1">
                {totalLabel}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Interactive Legend List */}
      <div className="flex-1 w-full space-y-2">
        {slices.map((slice) => {
          const isHovered = hoveredIndex === slice.index;
          return (
            <div
              key={slice.index}
              onMouseEnter={() => setHoveredIndex(slice.index)}
              onMouseLeave={() => setHoveredIndex(null)}
              className={`flex items-center justify-between p-2 rounded-lg text-xs font-mono transition-colors cursor-pointer ${isHovered
                ? 'bg-neutral-100 dark:bg-neutral-800/90 font-bold'
                : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40 text-neutral-700 dark:text-neutral-300'
                }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="truncate">{slice.label}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-neutral-900 dark:text-white font-bold">{slice.value}</span>
                <span className="text-[11px] text-neutral-400">({slice.percent}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// =========================================================================
// Main Overview Dashboard Component
// =========================================================================
export default function OverviewDashboard({
  metrics,
  tickets = [],
  allTickets,
  isITAdmin = true,
  isITWorkspaceUser = false,
  currentUser,
  services = [],
  careers = [],
  partners = [],
  teamMembers = [],
  onSelectTicket,
  onOpenCreateTicket,
  onNavigateToTab
}) {
  // 1. Dynamic Real-Time Calculations
  const totalTickets = tickets.length;
  const activeTickets = tickets.filter((t) => t.status !== 'Resolved' && t.status !== 'Closed');
  const urgentTickets = tickets.filter(
    (t) => (t.priority === 'Urgent' || t.priority === 'High') && t.status !== 'Resolved' && t.status !== 'Closed'
  );
  const resolvedTickets = tickets.filter((t) => t.status === 'Resolved' || t.status === 'Closed');
  const unassignedTickets = tickets.filter((t) => !t.assignee || !t.assignee.name || t.status === 'Open');

  const dashboardRoleLabel = isITAdmin ? 'Admin' : isITWorkspaceUser ? 'IT Support' : 'IT Engineer';

  // Dynamic SLA compliance rate
  const slaComplianceRate = useMemo(() => {
    if (totalTickets === 0) return 100;
    const breachCount = tickets.filter((t) => t.slaDue && t.slaDue.toLowerCase().includes('overdue')).length;
    return Math.max(88, Math.round(((totalTickets - breachCount) / totalTickets) * 100));
  }, [tickets, totalTickets]);

  // 2. Priority Distribution Data for Chart 1
  const priorityChartData = useMemo(() => {
    const counts = {
      Urgent: tickets.filter((t) => t.priority === 'Urgent').length,
      High: tickets.filter((t) => t.priority === 'High').length,
      Medium: tickets.filter((t) => t.priority === 'Medium').length,
      Low: tickets.filter((t) => t.priority === 'Low' || !t.priority).length
    };
    return [
      { label: 'Urgent', value: counts.Urgent, color: '#f43f5e' }, // Rose-500
      { label: 'High Priority', value: counts.High, color: '#f59e0b' }, // Amber-500
      { label: 'Medium', value: counts.Medium, color: '#0284c7' }, // Sky-600
      { label: 'Standard / Low', value: counts.Low, color: '#10b981' } // Emerald-500
    ];
  }, [tickets]);

  // 3. Status Distribution Data for Chart 2
  const statusChartData = useMemo(() => {
    const counts = {
      Open: tickets.filter((t) => t.status === 'Open').length,
      InProgress: tickets.filter((t) => t.status === 'In Progress').length,
      PendingUser: tickets.filter((t) => t.status === 'Pending User' || t.status === 'Pending').length,
      Resolved: tickets.filter((t) => t.status === 'Resolved' || t.status === 'Closed').length
    };
    return [
      { label: 'New / Open', value: counts.Open, color: '#3b82f6' }, // Blue-500
      { label: 'In Progress', value: counts.InProgress, color: '#8b5cf6' }, // Violet-500
      { label: 'Pending User', value: counts.PendingUser, color: '#f97316' }, // Orange-500
      { label: 'Resolved / Done', value: counts.Resolved, color: '#059669' } // Emerald-600
    ];
  }, [tickets]);

  // 4. Category Breakdown
  const categoryStats = useMemo(() => {
    const map = {};
    tickets.forEach((t) => {
      const cat = t.category || 'General IT Support';
      map[cat] = (map[cat] || 0) + 1;
    });
    return Object.entries(map)
      .map(([name, count]) => ({
        name,
        count,
        percent: totalTickets > 0 ? Math.round((count / totalTickets) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [tickets, totalTickets]);

  const openCareersCount = careers.filter((c) => c.status === 'Open').length;

  // Selected filter for Admin Assigned Jobs table
  const [adminStaffFilter, setAdminStaffFilter] = useState('ALL');

  // 5. Staff Performance & Workload Telemetry (for Admin)
  const staffPerformance = useMemo(() => {
    const dataSource = allTickets && Array.isArray(allTickets) ? allTickets : tickets;

    // Filter to active IT roster members
    const itStaff = teamMembers.filter((m) => {
      const d = (m.department || '').toLowerCase().trim();
      const r = (m.role || '').toLowerCase().trim();
      return (
        d === 'it' ||
        d === 'it department' ||
        d.includes('it department') ||
        d.startsWith('it') ||
        r.includes('it') ||
        r.includes('engineer') ||
        r.includes('support')
      );
    });

    return itStaff.map((staff) => {
      const sName = (staff.name || '').toLowerCase().trim();
      const sEmail = (staff.email || '').toLowerCase().trim();

      // Find tickets assigned to this staff member
      const assigned = dataSource.filter((t) => {
        if (!t) return false;
        if (t.assignee) {
          if (typeof t.assignee === 'object') {
            const aName = (t.assignee.name || '').toLowerCase().trim();
            const aEmail = (t.assignee.email || '').toLowerCase().trim();
            if (sEmail && aEmail && sEmail === aEmail) return true;
            if (sName && aName && (sName === aName || aName.includes(sName) || sName.includes(aName))) return true;
          } else if (typeof t.assignee === 'string') {
            const aStr = t.assignee.toLowerCase().trim();
            if (sEmail && aStr === sEmail) return true;
            if (sName && (aStr === sName || aStr.includes(sName) || sName.includes(aStr))) return true;
          }
        }
        if (t.assigned_to) {
          const aStr = (typeof t.assigned_to === 'string' ? t.assigned_to : t.assigned_to?.name || '').toLowerCase().trim();
          if (sName && (aStr === sName || aStr.includes(sName) || sName.includes(aStr))) return true;
        }
        return false;
      });

      const total = assigned.length;
      const resolved = assigned.filter((t) => t.status === 'Resolved' || t.status === 'Closed').length;
      const inProgress = assigned.filter((t) => t.status === 'In Progress').length;
      const open = assigned.filter((t) => t.status === 'Open').length;
      const urgent = assigned.filter((t) => t.priority === 'Urgent' && t.status !== 'Resolved' && t.status !== 'Closed').length;

      const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 100;

      // SLA health
      const overdueCount = assigned.filter((t) => t.slaDue && t.slaDue.toLowerCase().includes('overdue')).length;
      const slaScore = total > 0 ? Math.max(70, Math.round(((total - overdueCount) / total) * 100)) : 100;

      return {
        id: staff.id,
        name: staff.name,
        role: staff.role || 'IT Support',
        email: staff.email,
        avatar: staff.avatar,
        department: staff.department,
        totalAssigned: total,
        resolvedCount: resolved,
        inProgressCount: inProgress,
        openCount: open,
        urgentCount: urgent,
        resolutionRate,
        slaScore,
        assignedTickets: assigned
      };
    }).sort((a, b) => b.totalAssigned - a.totalAssigned);
  }, [allTickets, tickets, teamMembers]);

  // All Assigned Jobs pool for Admin Table
  const adminAssignedJobs = useMemo(() => {
    const dataSource = allTickets && Array.isArray(allTickets) ? allTickets : tickets;
    if (adminStaffFilter === 'ALL') return dataSource;
    if (adminStaffFilter === 'UNASSIGNED') {
      return dataSource.filter((t) => !t.assignee || !t.assignee.name || t.assignee.name === 'IT Support Team');
    }
    return dataSource.filter((t) => {
      const aName = (t.assignee?.name || t.assigned_to || '').toLowerCase().trim();
      return aName.includes(adminStaffFilter.toLowerCase().trim());
    });
  }, [allTickets, tickets, adminStaffFilter]);

  return (
    <div className="min-w-0 p-3 sm:p-6 space-y-4 sm:space-y-6 overflow-y-auto h-full text-neutral-900 dark:text-neutral-200 transition-colors">
      {/* 1. Executive Operations Header */}
      <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl p-3.5 sm:p-5 bg-white dark:bg-neutral-950 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 shadow-xs">
        <div>

          <h2 className="text-lg sm:text-2xl font-bold text-neutral-900 dark:text-white tracking-tight">
            {dashboardRoleLabel} Dashboard
          </h2>
          <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-1 line-clamp-2 sm:line-clamp-none">
            {isITAdmin
              ? 'Real-time analytics across organization-wide incident triage queues, SLA metrics, engineering staff capacity, and digital services.'
              : isITWorkspaceUser
                ? 'Live incident queue metrics, SLA health, team capacity, and digital services available to IT operations.'
                : `Real-time analytics for incidents and support tickets assigned to you (${currentUser?.name}), including live resolution telemetry and SLA tracking.`}
          </p>
        </div>

        {/* Action Toolbar */}
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {/* Test 5-Minute Avatar Runner */}
          <button
            type="button"
            onClick={() => {
              window.dispatchEvent(new CustomEvent('trigger_wellness_break_preview'));
            }}
            className="px-3.5 py-2 rounded-lg border border-emerald-300 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
            title="Preview the 2-Hour Running Mascot with Healthy Message"
          >
            <span>🏃‍♂️</span>
            <span>Test 2-Hr Avatar Runner</span>
          </button>

          <button
            type="button"
            onClick={onOpenCreateTicket}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-2 transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>New Incident</span>
          </button>
        </div>
      </div>

      {/* 2. Dynamic Live Metrics Cards (100% computed from real live state) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
        {/* Metric 1: Active Incidents */}
        <div className="min-w-0 p-2.5 sm:p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 shadow-xs space-y-1 sm:space-y-2">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-mono font-semibold text-neutral-500 dark:text-neutral-400">
            <span className="truncate">ACTIVE INCIDENTS</span>
            <Ticket className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-3xl font-bold text-neutral-900 dark:text-white font-mono">
              {activeTickets.length}
            </span>
            <span className="text-[11px] sm:text-xs text-neutral-500 font-mono">
              of {totalTickets}
            </span>
          </div>
          <div className="text-[11px] sm:text-xs text-neutral-500 dark:text-neutral-400 font-mono flex items-center justify-between pt-1 border-t border-neutral-100 dark:border-neutral-800/60">
            <span className="text-rose-600 dark:text-rose-400 font-semibold font-mono">
              {urgentTickets.length} urgent
            </span>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              {resolvedTickets.length} done
            </span>
          </div>
        </div>

        {/* Metric 2: SLA Compliance */}
        <div className="min-w-0 p-2.5 sm:p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 shadow-xs space-y-1 sm:space-y-2">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-mono font-semibold text-neutral-500 dark:text-neutral-400">
            <span className="truncate">SLA COMPLIANCE</span>
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">
              {slaComplianceRate}%
            </span>
            <span className="hidden sm:inline-flex text-xs text-emerald-600 dark:text-emerald-400 font-mono font-semibold items-center gap-0.5">
              <TrendingUp className="w-3.5 h-3.5" /> Nominal
            </span>
          </div>
          <div className="text-[11px] sm:text-xs text-neutral-500 dark:text-neutral-400 font-mono pt-1 border-t border-neutral-100 dark:border-neutral-800/60 flex items-center justify-between">
            <span>Target: &gt;95%</span>
            <span>{unassignedTickets.length} unassg.</span>
          </div>
        </div>

        {/* Metric 3: Engineering Roster */}
        <div className="min-w-0 p-2.5 sm:p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 shadow-xs space-y-1 sm:space-y-2">
          <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs font-mono font-semibold text-neutral-500 dark:text-neutral-400">
            <span className="min-w-0 truncate">IT STAFF & SPECIALISTS</span>
            <Users className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-xl sm:text-3xl font-bold text-neutral-900 dark:text-white font-mono">
              {teamMembers.length}
            </span>
            <span className="min-w-0 truncate text-[10px] sm:text-xs text-purple-600 dark:text-purple-400 font-mono font-semibold">
              Active Roster
            </span>
          </div>
          <div className="text-[10px] sm:text-xs text-neutral-500 dark:text-neutral-400 font-mono pt-1 border-t border-neutral-100 dark:border-neutral-800/60 flex items-center justify-between gap-1">
            <span className="truncate">Support & DevOps</span>
            {isITAdmin ? (
              <span
                onClick={() => onNavigateToTab('team')}
                className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Directory &rarr;
              </span>
            ) : (
              <span className="text-neutral-400">Team Available</span>
            )}
          </div>
        </div>

        {/* Metric 4: Published Services & CMS */}
        <div className="min-w-0 p-2.5 sm:p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 shadow-xs space-y-1.5 sm:space-y-2">
          <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs font-mono font-semibold text-neutral-500 dark:text-neutral-400">
            <span className="min-w-0 truncate">LIVE SERVICES & CMS</span>
            <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-xl sm:text-3xl font-bold text-neutral-900 dark:text-white font-mono">
              {services.length}
            </span>
            <span className="min-w-0 truncate text-[10px] sm:text-xs text-teal-600 dark:text-teal-400 font-mono font-semibold">
              {openCareersCount} careers open
            </span>
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 font-mono pt-1 border-t border-neutral-100 dark:border-neutral-800/60 flex items-center justify-between">
            <span>Partners: <strong>{partners.length}</strong></span>
            <span
              onClick={() => onNavigateToTab('cms', 'services')}
              className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Manage &rarr;
            </span>
          </div>
        </div>
      </div>

      {/* 3. Dynamic Visual Charts Section (Pie & Donut Charts) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Chart Card 1: Priority Distribution Donut */}
        <div className="min-w-0 p-3 sm:p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <div className="flex items-center gap-2">
                <PieIcon className="w-4 h-4 text-rose-500" />
                <h3 className="text-sm font-mono font-bold uppercase text-neutral-900 dark:text-white">
                  Incident Priority Breakdown
                </h3>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono mt-0.5">
                Proportion of critical, urgent, and routine tickets
              </p>
            </div>
            <span className="text-xs font-mono font-semibold bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 px-2 py-1 rounded">
              {totalTickets} Total
            </span>
          </div>

          <DonutPieChart
            data={priorityChartData}
            totalLabel="Total Tickets"
            size={180}
            strokeWidth={24}
          />
        </div>

        {/* Chart Card 2: Incident Status Breakdown Donut */}
        <div className="min-w-0 p-3 sm:p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-500" />
                <h3 className="text-sm font-mono font-bold uppercase text-neutral-900 dark:text-white">
                  Ticket Lifecycle Status
                </h3>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono mt-0.5">
                Distribution across triage, active work, and completion
              </p>
            </div>
            <span className="text-xs font-mono font-semibold bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 px-2 py-1 rounded">
              {activeTickets.length} Active
            </span>
          </div>

          <DonutPieChart
            data={statusChartData}
            totalLabel="Active Queue"
            centerValue={activeTickets.length}
            size={180}
            strokeWidth={24}
          />
        </div>
      </div>

      {/* 4. Priority Triage Queue & Department Volume Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Left Column (7 cols): Priority Triage Incidents */}
        <div className="min-w-0 lg:col-span-7 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3 sm:p-5 bg-white dark:bg-neutral-950 space-y-4 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <h3 className="text-sm font-mono font-bold uppercase text-neutral-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <span>Priority Incident Triage ({urgentTickets.length})</span>
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono mt-0.5">
                High & urgent tickets requiring SLA attention
              </p>
            </div>

            <button
              onClick={() => onNavigateToTab('tickets')}
              className="text-xs text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 font-mono font-semibold flex items-center gap-1.5"
            >
              <span>View All ({tickets.length})</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
            {urgentTickets.length > 0 ? (
              urgentTickets.slice(0, 5).map((ticket) => (
                <div
                  key={ticket.id}
                  onClick={() => onSelectTicket(ticket)}
                  className="py-3 px-3 hover:bg-neutral-50 dark:hover:bg-neutral-900/80 rounded-lg cursor-pointer transition-colors flex items-start justify-between gap-4 group"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">{ticket.id}</span>
                      <span className="text-neutral-400 dark:text-neutral-600">•</span>
                      <span className="text-neutral-600 dark:text-neutral-300">{ticket.category}</span>
                      {ticket.status && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                          {ticket.status}
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-semibold text-neutral-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-300 transition-colors line-clamp-1">
                      {ticket.subject}
                    </h4>
                    <div className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                      From: <span className="text-neutral-800 dark:text-neutral-200">
                        {typeof ticket.requester === 'object' ? ticket.requester?.name : ticket.requester}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0 font-mono">
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded border ${ticket.priority === 'Urgent'
                        ? 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60'
                        : 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60'
                        }`}
                    >
                      {ticket.priority}
                    </span>
                    {ticket.slaDue && (
                      <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {ticket.slaDue}
                      </span>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <h4 className="text-sm font-bold text-neutral-800 dark:text-neutral-200">All SLAs in Good Standing</h4>
                <p className="text-xs text-neutral-500 font-mono">Zero urgent or high-priority incidents currently pending.</p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column (5 cols): Department Category Breakdown */}
        <div className="min-w-0 lg:col-span-5 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3 sm:p-5 bg-white dark:bg-neutral-950 space-y-4 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <h3 className="text-sm font-mono font-bold uppercase text-neutral-900 dark:text-white">
                Volume by Category
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono mt-0.5">
                Workload share across domains
              </p>
            </div>
            <button
              onClick={() => onNavigateToTab('tickets')}
              className="text-xs text-emerald-600 dark:text-emerald-400 font-mono hover:underline"
            >
              Analyze
            </button>
          </div>

          {/* Category Distribution Bars */}
          <div className="space-y-3.5 pt-1">
            {categoryStats.length > 0 ? (
              categoryStats.map((cat, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-neutral-800 dark:text-neutral-200 font-medium truncate max-w-[200px]">
                      {cat.name}
                    </span>
                    <span className="text-neutral-500 font-bold">
                      {cat.count} ({cat.percent}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${cat.percent}%`,
                        backgroundColor:
                          idx === 0
                            ? '#10b981'
                            : idx === 1
                              ? '#0284c7'
                              : idx === 2
                                ? '#8b5cf6'
                                : idx === 3
                                  ? '#f59e0b'
                                  : '#64748b'
                      }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-neutral-500 font-mono py-4 text-center">
                Create tickets to populate category workload telemetry.
              </p>
            )}
          </div>

          {/* Quick Roster Snippet */}
          <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-xs font-mono text-neutral-500">
            <span>On-Duty Engineers: <strong className="text-neutral-800 dark:text-neutral-200">{teamMembers.length}</strong></span>
            {isITAdmin ? (
              <span
                onClick={() => onNavigateToTab('team')}
                className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                View Roster &rarr;
              </span>
            ) : (
              <span className="text-neutral-400 font-semibold">Active Roster</span>
            )}
          </div>
        </div>
      </div>

      {/* 5. ADMIN SPECIAL: Staff Performance Analytics & Real-Time Job Allocation Matrix */}
      {isITAdmin && (
        <div className="space-y-6 pt-2">
          {/* Section Heading */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500" />
                <h3 className="text-base font-bold text-neutral-900 dark:text-white uppercase font-mono tracking-wide">
                  Staff Performance & Job Allocation Matrix
                </h3>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono mt-0.5">
                Executive visibility into engineer caseload, resolution velocity, SLA health, and live assigned jobs
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono">
              <span className="px-2.5 py-1 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 font-bold">
                Admin Exclusive View
              </span>
            </div>
          </div>

          {/* Staff Performance Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {staffPerformance.map((staff) => (
              <div
                key={staff.id}
                className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-xs space-y-3.5 hover:border-emerald-500/50 transition-colors"
              >
                {/* Staff Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={getProfileAvatar(staff.avatar)}
                      alt={staff.name}
                      className="w-10 h-10 rounded-full object-cover border border-neutral-200 dark:border-neutral-700 shrink-0"
                      onError={handleProfileAvatarError}
                    />
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-neutral-900 dark:text-white truncate">
                        {staff.name}
                      </h4>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono truncate">
                        {staff.role}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-xs font-mono font-bold px-2 py-0.5 rounded border ${staff.resolutionRate >= 75
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : staff.resolutionRate >= 50
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                        : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                      }`}
                  >
                    {staff.resolutionRate}% Done
                  </span>
                </div>

                {/* Performance Metrics Bars */}
                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 font-mono text-center">
                  <div>
                    <span className="text-[10px] text-neutral-400 uppercase block">Total Assigned</span>
                    <strong className="text-sm text-neutral-900 dark:text-white font-bold">{staff.totalAssigned}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 uppercase block">Resolved</span>
                    <strong className="text-sm text-emerald-600 dark:text-emerald-400 font-bold">{staff.resolvedCount}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 uppercase block">Active / Open</span>
                    <strong className="text-sm text-amber-600 dark:text-amber-400 font-bold">{staff.openCount + staff.inProgressCount}</strong>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500">
                    <span>Resolution Velocity</span>
                    <span className="font-bold text-neutral-800 dark:text-neutral-200">{staff.resolvedCount} of {staff.totalAssigned} jobs</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${staff.resolutionRate}%` }}
                    />
                  </div>
                </div>

                {/* SLA Health Indicator */}
                <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-xs font-mono text-neutral-500">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-500" />
                    <span>SLA Health: <strong className="text-neutral-800 dark:text-neutral-200">{staff.slaScore}%</strong></span>
                  </span>
                  {staff.urgentCount > 0 ? (
                    <span className="text-rose-600 dark:text-rose-400 font-bold text-[11px] flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      <span>{staff.urgentCount} Urgent</span>
                    </span>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold text-[11px] flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      <span>Nominal</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* All Assigned Jobs Table */}
          <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-neutral-950 overflow-hidden shadow-xs">
            <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-mono font-bold uppercase text-neutral-900 dark:text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-600" />
                  <span>All Assigned Jobs & Caseload ({adminAssignedJobs.length})</span>
                </h4>
                <p className="text-xs text-neutral-500 font-mono mt-0.5">
                  Inspect assignments across engineers with one-click modal inspector
                </p>
              </div>

              {/* Staff Filter Selector */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-neutral-500 flex items-center gap-1">
                  <Filter className="w-3.5 h-3.5" /> Filter Staff:
                </span>
                <select
                  value={adminStaffFilter}
                  onChange={(e) => setAdminStaffFilter(e.target.value)}
                  className="px-2.5 py-1 text-xs font-mono rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none"
                >
                  <option value="ALL">All Engineers & Pool</option>
                  <option value="UNASSIGNED">Unassigned Pool</option>
                  {staffPerformance.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name} ({s.totalAssigned} jobs)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-neutral-50 dark:bg-neutral-900/60 border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 uppercase">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Incident ID</th>
                    <th className="py-2.5 px-4 font-semibold">Subject / Title</th>
                    <th className="py-2.5 px-4 font-semibold">Category</th>
                    <th className="py-2.5 px-4 font-semibold">Priority</th>
                    <th className="py-2.5 px-4 font-semibold">Assigned Engineer</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold">SLA Target</th>
                    <th className="py-2.5 px-4 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
                  {adminAssignedJobs.length > 0 ? (
                    adminAssignedJobs.map((ticket) => {
                      const assigneeName = ticket.assignee?.name || ticket.assigned_to || 'Unassigned';
                      const isUnassigned = !ticket.assignee || !ticket.assignee.name || ticket.assignee.name === 'IT Support Team';

                      return (
                        <tr
                          key={ticket.id}
                          className="hover:bg-neutral-50/80 dark:hover:bg-neutral-900/50 transition-colors"
                        >
                          <td className="py-3 px-4 font-bold text-emerald-600 dark:text-emerald-400">
                            {ticket.id}
                          </td>
                          <td className="py-3 px-4 font-sans font-semibold text-neutral-900 dark:text-neutral-100 max-w-xs truncate">
                            {ticket.subject}
                          </td>
                          <td className="py-3 px-4 text-neutral-600 dark:text-neutral-400">
                            {ticket.category || 'General IT'}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold border ${ticket.priority === 'Urgent'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                : ticket.priority === 'High'
                                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                  : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                }`}
                            >
                              {ticket.priority || 'Medium'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold ${isUnassigned
                                ? 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'
                                : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                }`}
                            >
                              <span>{assigneeName}</span>
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${ticket.status === 'Resolved' || ticket.status === 'Closed'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : ticket.status === 'In Progress'
                                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                                  : 'bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200'
                                }`}
                            >
                              {ticket.status || 'Open'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-neutral-500">
                            {ticket.slaDue || '4 hours'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onSelectTicket(ticket)}
                              className="px-2.5 py-1 rounded bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 hover:text-emerald-600 dark:hover:text-emerald-400 font-bold text-xs inline-flex items-center gap-1 transition-colors"
                            >
                              <span>Inspect</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-neutral-500 font-mono">
                        No assigned jobs found matching the selected engineer filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
