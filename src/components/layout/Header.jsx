import React, { useState, useRef, useEffect } from 'react';
import {
  Bell,
  Plus,
  RefreshCw,
  LogOut,
  ChevronDown,
  Search,
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Clock,
  Activity,
  CheckCheck,
  Trash2,
  ArrowLeft
} from 'lucide-react';
import { playAlertSound } from '../../utils/alertSound';
import { getProfileAvatar, handleProfileAvatarError } from '../../utils/defaultAvatar';
import { getAppAccessRole } from '../../utils/appAccess';

export default function Header({
  activeTab,
  onOpenCreateTicket,
  onOpenCreateArticle,
  onOpenCreateBanner,
  onDeployWebsite,
  isDeploying,
  notificationCount = 0,
  currentUser,
  onLogout,
  onOpenQuickSearch,
  notifications = [],
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onClearNotifications,
  onSelectNotificationTicket,
  onMobileBack,
  showMobileBack = false
}) {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const userMenuRef = useRef(null);
  const notificationsRef = useRef(null);

  // Close dropdowns on outside click or Esc key
  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setShowUserMenu(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowUserMenu(false);
        setShowNotifications(false);
      }
    };

    if (showUserMenu || showNotifications) {
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showUserMenu, showNotifications]);

  const isITDept = (user) => {
    if (!user) return false;
    const d = (user.department || '').toLowerCase().trim();
    const r = (user.role || '').toLowerCase().trim();
    return (
      user.role === 'admin' ||
      d === 'it' ||
      d === 'it department' ||
      d.includes('it department') ||
      d.startsWith('it') ||
      r.includes('it') ||
      r.includes('admin') ||
      r === 'it_support'
    );
  };

  const isAdmin = currentUser && (
    currentUser.role === 'admin' ||
    (currentUser.role && currentUser.role.toLowerCase().includes('administrator')) ||
    (currentUser.email && currentUser.email.toLowerCase().startsWith('admin@'))
  );

  const isStaff = currentUser && (
    currentUser.role === 'admin' ||
    currentUser.role === 'it_support' ||
    isITDept(currentUser)
  );

  const isReadByCurrentUser = (item) => {
    if (item.isRead) return true;
    if (currentUser?.email && Array.isArray(item.readBy) && item.readBy.includes(currentUser.email)) {
      return true;
    }
    return false;
  };

  const userNotifications = (notifications || []).filter((n) => {
    if (!currentUser) return false;
    const myEmail = (currentUser.email || '').toLowerCase().trim();
    const myName = (currentUser.name || '').toLowerCase().trim();

    // Check if current user has deleted/cleared this notification
    if (Array.isArray(n.deletedBy)) {
      if (
        (myEmail && n.deletedBy.includes(myEmail)) ||
        (myName && n.deletedBy.includes(myName)) ||
        n.deletedBy.includes('anonymous')
      ) {
        return false;
      }
    }

    // 1. Super Admin: sees system-wide alerts, staff alerts, and unassigned queue creations
    if (isAdmin) {
      if (n.targetRole === 'staff' || n.targetRole === 'all') return true;
      if (n.targetEmail && n.targetEmail.toLowerCase().trim() === myEmail) return true;
      return false;
    }

    // 2. IT Staff Engineers (non-admin):
    // MUST ONLY see notifications for tickets assigned to them or unassigned triage alerts!
    // Never see notifications meant for other IT engineers.
    if (isStaff) {
      if (n.isInternal) {
        // Internal staff note: if targeted to specific engineer, only they see it
        if (n.targetEmail) return n.targetEmail.toLowerCase().trim() === myEmail;
        return true;
      }

      // If targeted to a specific engineer email or name:
      if (n.targetEmail) {
        return n.targetEmail.toLowerCase().trim() === myEmail;
      }
      if (n.assignedEngineerName) {
        const engName = n.assignedEngineerName.toLowerCase().trim();
        return myName === engName || engName.includes(myName) || myName.includes(engName);
      }

      // Unassigned tickets broadcast to triage pool
      if (n.type === 'create' && (!n.targetEmail || !n.assignedEngineerName)) {
        return true;
      }

      if (n.targetRole === 'all') return true;
      return false;
    }

    // 3. Regular employee users: strictly see alerts for their own requested tickets
    if (n.targetRole === 'employee' || n.targetRole === 'all') {
      if (n.isInternal) return false; // Strict security: Employees NEVER see internal staff notes or alerts
      if (n.targetEmail) {
        return n.targetEmail.toLowerCase().trim() === myEmail;
      }
      if (n.requesterEmail) {
        return n.requesterEmail.toLowerCase().trim() === myEmail;
      }
      return true;
    }

    return false;
  });

  const unreadCount = userNotifications.filter((n) => !isReadByCurrentUser(n)).length;
  const hasUrgentUnread = userNotifications.some((n) => !isReadByCurrentUser(n) && n.priority === 'Urgent');
  const appAccessRole = getAppAccessRole(currentUser);
  const facilityRoleLabels = {
    FACILITIES_MANAGER: 'Facilities Operations Manager',
    COORDINATOR: 'Job Coordinator',
    ENGINEER: /supervisor/i.test([currentUser?.roleTitle, currentUser?.title, currentUser?.role].filter(Boolean).join(' ')) ? 'Site Supervisor' : 'Site Engineer',
    TECHNICIAN: 'Technician',
  };
  const facilitiesWorkspace = activeTab === 'facilities' || Boolean(facilityRoleLabels[appAccessRole]);
  const profileRoleLabel = facilityRoleLabels[appAccessRole] || (currentUser?.role === 'admin'
    ? 'Super Admin'
    : isITDept(currentUser) || currentUser?.role === 'it_support'
      ? 'IT Department (Full Access)'
      : currentUser?.role === 'cms_editor'
        ? 'CMS Editor'
        : 'Employee');

  const formatTimeAgo = (timestamp) => {
    if (!timestamp) return 'Just now';
    try {
      const date = new Date(timestamp);
      const diffMs = Date.now() - date.getTime();
      const diffSec = Math.floor(diffMs / 1000);
      if (diffSec < 60) return 'Just now';
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHrs = Math.floor(diffMin / 60);
      if (diffHrs < 24) return `${diffHrs}h ago`;
      const diffDays = Math.floor(diffHrs / 24);
      return `${diffDays}d ago`;
    } catch {
      return 'Recently';
    }
  };

  const renderNotifIcon = (item) => {
    if (item.type === 'resolved') {
      return (
        <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-4 h-4" />
        </div>
      );
    }
    if (item.priority === 'Urgent') {
      return (
        <div className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-4 h-4" />
        </div>
      );
    }
    if (item.type === 'reply') {
      return (
        <div className="w-7 h-7 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
          <MessageSquare className="w-4 h-4" />
        </div>
      );
    }
    if (item.type === 'reassign') {
      return (
        <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
          <Clock className="w-4 h-4" />
        </div>
      );
    }
    return (
      <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
        <Activity className="w-4 h-4" />
      </div>
    );
  };

  const getHeaderDetails = () => {
    switch (activeTab) {
      case 'portal':
        return {
          title: 'IT Helpdesk',
          subtitle: 'Report software bugs, request email related issues, access request, or hardware setup',
        };
      case 'dashboard':
        return {
          title: 'Dashboard',
          subtitle: facilitiesWorkspace
            ? `${profileRoleLabel} · live work order operations`
            : 'Centralized telemetry across software microservices, SLA metrics & support queue',
        };
      case 'facilities':
        return {
          title: 'Facilities & Field Engineering Operations Console',
          subtitle: 'Work order dispatch, site diagnostics, multi-tier approvals & commercial quotation studio',
        };
      case 'tickets': {
        const isIncidentQueueUser = ['ADMIN', 'IT'].includes(getAppAccessRole(currentUser));
        return {
          title: isIncidentQueueUser ? 'Incident Triage & Diagnostics' : 'My Requests',
          subtitle: isIncidentQueueUser ? 'Manage incident assignments and resolution progress' : 'Track progress on your submitted and assigned incidents',
        };
      }
      case 'cms':
        return {
          title: 'Website CMS Studio',
          subtitle: 'Manage corporate IT services & solutions, career openings, and trusted partners',
        };
      case 'team':
        return {
          title: 'Staff Directory',
          subtitle: 'Software engineers, DevOps architects, IT support specialists, and security analysts',
        };
      case 'settings':
        return {
          title: 'System & Gateway Configuration',
          subtitle: 'REST endpoints, real-time event sync, and organizational rules',
        };
      case 'converter':
        return {
          title: 'Excel ↔ Word Transformation & Quotation Studio',
          subtitle: 'Bidirectional converter with Al Bazzam logo, commercial quotation/invoice templates, and screenshot evidence embedding',
        };
      default:
        return {
          title: 'Al Bazzam Enterprise Suite',
          subtitle: 'Corporate IT & Software Operations',
        };
    }
  };

  const { title, subtitle } = getHeaderDetails();

  return (
    <div className="min-h-[3.5rem] sm:h-16 px-3 sm:px-6 pt-safe bg-white dark:bg-neutral-950 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2 shrink-0 z-30 select-none transition-colors">
      {/* Title & Subtitle */}
      <div className="min-w-0 flex-1 flex items-center gap-2">
        {showMobileBack && (
          <button
            type="button"
            onClick={onMobileBack}
            aria-label="Go Back"
            className="md:hidden p-1.5 -ml-1 rounded-lg text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-95 transition-all shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2 truncate">
            {title}
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 hidden sm:block font-mono mt-0.5 truncate">
            {subtitle}
          </p>
        </div>
      </div>

      {/* Action Buttons & Profile */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {onOpenQuickSearch && (
          <>
            <button
              type="button"
              onClick={onOpenQuickSearch}
              aria-label="Search work orders, incidents, and staff"
              title="Search work orders, incidents, and staff"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-emerald-50 hover:text-emerald-700 dark:text-neutral-400 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300 xl:hidden"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenQuickSearch}
              className="hidden h-9 w-60 items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 text-left text-xs text-neutral-500 transition-colors hover:border-emerald-300 hover:bg-white dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-emerald-800 dark:hover:bg-neutral-900 xl:flex"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 flex-1 truncate">Search work orders, incidents, staff</span>
              <kbd className="shrink-0 rounded border border-neutral-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-neutral-400 dark:border-neutral-700 dark:bg-neutral-800">Ctrl K</kbd>
            </button>
          </>
        )}

        {/* Full-screen invisible backdrop when any dropdown is open to ensure clicking anywhere dismisses it */}
        {(showNotifications || showUserMenu) && (
          <div
            className="fixed inset-0 z-40 bg-transparent cursor-default"
            onClick={() => {
              setShowNotifications(false);
              setShowUserMenu(false);
            }}
          />
        )}

        {/* Dynamic System Alerts / Notifications */}
        <div className="relative" ref={notificationsRef}>
          <button
            onClick={() => {
              const nextOpen = !showNotifications;
              setShowNotifications(nextOpen);
              setShowUserMenu(false);
              if (nextOpen && unreadCount > 0) {
                playAlertSound(hasUrgentUnread ? 'warning' : 'info');
              }
            }}
            className={`p-2 rounded text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors relative ${unreadCount > 0 ? `${facilitiesWorkspace ? 'ring-2 ring-emerald-500/40' : 'ring-2 ring-blue-500/40'} animate-pulse` : ''
              }`}
            title="System Alerts & Incident Feed"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <>
                {hasUrgentUnread && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-rose-400 animate-ping opacity-75" />
                )}
                <span className="absolute -top-0.5 -right-0.5 px-1 py-0.2 min-w-[16px] h-4 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center leading-none shadow-sm">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              </>
            )}
          </button>

          {showNotifications && (
            <div className={`absolute right-0 mt-2 w-[calc(100vw-1.5rem)] max-w-sm sm:w-96 bg-white dark:bg-neutral-900 rounded-xl shadow-2xl border ${unreadCount > 0
              ? facilitiesWorkspace ? 'border-emerald-500 dark:border-emerald-400 animate-alert-blink-emerald' : 'border-blue-500 dark:border-blue-400 animate-alert-blink'
              : 'border-neutral-200 dark:border-neutral-800'
              } p-3.5 z-50 text-xs font-sans space-y-3`}>
              {/* Header */}
              <div className="flex items-center justify-between pb-2.5 border-b border-neutral-200 dark:border-neutral-800">
                <div className="flex items-center gap-2">
                  <div className={`p-1 rounded-md ${facilitiesWorkspace ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'}`}>
                    <Bell className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="font-bold text-neutral-900 dark:text-white text-xs uppercase tracking-wider block font-mono">
                      SYSTEM ALERTS
                    </span>
                    <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-mono">
                      {unreadCount > 0 ? `${unreadCount} unread incident alert${unreadCount > 1 ? 's' : ''}` : 'All alerts caught up'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onMarkAllNotificationsRead?.();
                      }}
                      className={`text-[11px] font-medium transition-colors flex items-center gap-1 ${facilitiesWorkspace ? 'text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200' : 'text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300'}`}
                      title="Mark all as read"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Read all</span>
                    </button>
                  )}
                  {userNotifications.length > 0 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onClearNotifications?.();
                      }}
                      className="text-neutral-400 hover:text-rose-500 transition-colors p-1"
                      title="Clear all alerts"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={() => setShowNotifications(false)}
                    className="text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 font-semibold ml-1"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Feed */}
              {userNotifications.length === 0 ? (
                <div className="py-7 text-center text-neutral-400 dark:text-neutral-500">
                  <div className="w-9 h-9 mx-auto rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-400 mb-2">
                    <Bell className="w-4 h-4 stroke-[1.5]" />
                  </div>
                  <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">No active alerts</p>
                  <p className="text-[11px] text-neutral-400 dark:text-neutral-500 mt-0.5">
                    Live ticket submissions, status updates and resolutions will notify you here.
                  </p>
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto space-y-1.5 pr-0.5">
                  {userNotifications.map((notif) => {
                    const isRead = isReadByCurrentUser(notif);
                    return (
                      <div
                        key={notif.id}
                        onClick={() => {
                          if (!isRead) onMarkNotificationRead?.(notif.id);
                          setShowNotifications(false);
                          if (notif.ticketId && onSelectNotificationTicket) {
                            onSelectNotificationTicket(notif.ticketId);
                          }
                        }}
                        className={`p-2.5 rounded-lg border transition-all cursor-pointer flex gap-2.5 items-start ${isRead
                          ? 'bg-neutral-50/60 dark:bg-neutral-950/40 border-neutral-200/60 dark:border-neutral-800/60 opacity-80 hover:opacity-100'
                          : facilitiesWorkspace
                            ? 'bg-white dark:bg-neutral-900 border-emerald-200/80 dark:border-emerald-900/40 shadow-sm hover:border-emerald-300 dark:hover:border-emerald-700'
                            : 'bg-white dark:bg-neutral-900 border-blue-200/80 dark:border-blue-900/40 shadow-sm hover:border-blue-300 dark:hover:border-blue-700'
                          }`}
                      >
                        {renderNotifIcon(notif)}

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1.5 mb-0.5">
                            <span className="font-semibold text-neutral-900 dark:text-white text-xs truncate">
                              {notif.title}
                            </span>
                            {!isRead && (
                              <span className={`w-2 h-2 rounded-full shrink-0 ${facilitiesWorkspace ? 'bg-emerald-500' : 'bg-blue-500'}`} title="Unread" />
                            )}
                          </div>

                          <p className="text-[11px] text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                            {notif.message}
                          </p>

                          <div className="flex items-center justify-between gap-2 mt-1.5 pt-1 border-t border-neutral-100 dark:border-neutral-800/80 text-[10px] font-mono text-neutral-400">
                            {notif.ticketId ? (
                              <span className="px-1.5 py-0.2 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-bold">
                                {notif.ticketId}
                              </span>
                            ) : (
                              <span>SYSTEM</span>
                            )}
                            <span className="flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              {formatTimeAgo(notif.timestamp)}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="flex items-center gap-1">
                                <Clock className="w-2.5 h-2.5" />
                                {formatTimeAgo(notif.timestamp)}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onClearNotifications?.(notif.id);
                                }}
                                className="text-neutral-400 hover:text-rose-500 p-0.5 rounded transition-colors"
                                title="Dismiss notification"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* User Profile Pill */}
        {currentUser && (
          <div className="relative pl-2.5 border-l border-neutral-200 dark:border-neutral-800" ref={userMenuRef}>
            <button
              onClick={() => {
                setShowUserMenu(!showUserMenu);
                setShowNotifications(false);
              }}
              className="flex items-center gap-2.5 p-1 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            >
              <img
                src={getProfileAvatar(currentUser.avatar)}
                alt=""
                className="w-7 h-7 rounded-full object-cover ring-1 ring-neutral-300 dark:ring-neutral-700"
                onError={handleProfileAvatarError}
              />
              <div className="hidden md:block text-left text-xs leading-none">
                <span className="font-bold text-neutral-900 dark:text-white block truncate max-w-[130px]">
                  {currentUser.name}
                </span>
                <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 uppercase font-semibold block mt-1">
                  {profileRoleLabel}
                </span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-neutral-400" />
            </button>

            {showUserMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-neutral-900 rounded-lg shadow-xl border border-neutral-200 dark:border-neutral-800 p-3 z-50 text-xs font-mono space-y-2.5">
                <div className="p-2.5 bg-neutral-50 dark:bg-neutral-950 rounded border border-neutral-200 dark:border-neutral-800">
                  <span className="font-bold text-neutral-900 dark:text-white block truncate">{currentUser.name}</span>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 block truncate mt-0.5">{currentUser.email}</span>
                </div>
                <button
                  onClick={() => {
                    setShowUserMenu(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded transition-colors font-semibold"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out / Switch Account</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
