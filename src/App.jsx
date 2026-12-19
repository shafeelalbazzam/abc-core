import React, { useState, useEffect } from 'react';
import TitleBar from './components/layout/TitleBar';
import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';
import BottomNavBar from './components/layout/BottomNavBar';
import OverviewDashboard from './components/dashboard/OverviewDashboard';
import TicketManagement from './components/tickets/TicketManagement';
import TicketDetailModal from './components/tickets/TicketDetailModal';
import CreateTicketModal from './components/tickets/CreateTicketModal';
import CmsManagement from './components/cms/CmsManagement';
import TeamManagement from './components/team/TeamManagement';
import SettingsView from './components/settings/SettingsView';
import EmployeePortal from './components/employee/EmployeePortal';
import KbArticleModal from './components/kb/KbArticleModal';
import QuickSearchModal from './components/common/QuickSearchModal';
import NotificationToast from './components/common/NotificationToast';
import ConfirmDialog from './components/common/ConfirmDialog';
import LoginScreen from './components/auth/LoginScreen';
import WellnessBreakReminder from './components/common/WellnessBreakReminder';
import FacilitiesConsole from './components/facilities/FacilitiesConsole';
import GlobalVoiceAssistant from './components/common/GlobalVoiceAssistant';
import FacilitiesRoleDashboard from './components/dashboard/FacilitiesRoleDashboard';
import { canAccessAppTab, getAppAccessRole, getDefaultAppTab } from './utils/appAccess';
import { getProfileAvatar } from './utils/defaultAvatar';

const DEFAULT_METRICS = {
  activeTickets: 0,
  unassignedTickets: 0,
  resolvedToday: 0,
  avgResponseTime: '0 min',
  slaCompliance: '100%',
  publishedServices: 0,
  openCareers: 0,
  trustedPartners: 0,
  systemStatus: 'All Systems Operational',
  lastWebsiteDeploy: 'Never',
};

const withoutLegacyPassword = (member) => {
  if (!member || typeof member !== 'object') return member;
  const sanitized = { ...member };
  delete sanitized.password;
  delete sanitized.confirmPassword;
  return sanitized;
};





import { isSupabaseConfigured } from './lib/supabaseClient';
import { broadcastIncidentEvent, subscribeToIncidentBus } from './utils/realtimeBus';
import {
  fetchTicketsFromSupabase,
  syncTicketToSupabase,
  deleteTicketFromSupabase,
  updateTicketUnreadStatusInSupabase,
  subscribeToTicketsRealtime,
  fetchServicesFromSupabase,
  syncServiceToSupabase,
  deleteServiceFromSupabase,
  fetchCareersFromSupabase,
  syncCareerToSupabase,
  deleteCareerFromSupabase,
  fetchPartnersFromSupabase,
  syncPartnerToSupabase,
  deletePartnerFromSupabase,
  fetchTeamMembersFromSupabase,
  syncTeamMemberToSupabase,
  deleteTeamMemberFromSupabase,
  fetchAllAppSettingsFromSupabase,
  subscribeToTeamAndSettingsRealtime,
} from './services/supabaseService';

export default function App() {
  // Authentication State (Direct Staff Directory session — no Supabase Auth)
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('abc_current_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [authMessage, setAuthMessage] = useState('');

  const appAccessRole = getAppAccessRole(currentUser);
  const isITDept = (user) => ['ADMIN', 'IT'].includes(getAppAccessRole(user));
  const isITAdmin = appAccessRole === 'ADMIN';

  const [activeTab, setActiveTab] = useState(() => {
    return getDefaultAppTab(currentUser);
  });

  const [cmsSubTab, setCmsSubTab] = useState('services');
  const [facilitiesSubTab, setFacilitiesSubTab] = useState('jobs');
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('abc_theme');
      return saved || 'dark';
    } catch {
      return 'dark';
    }
  });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  // Core Data States
  const [metrics, setMetrics] = useState(DEFAULT_METRICS);
  const [tickets, setTickets] = useState([]);
  const [services, setServices] = useState([]);
  const [careers, setCareers] = useState([]);
  const [trustedPartners, setTrustedPartners] = useState(() => {
    try {
      const saved = localStorage.getItem('abc_trusted_partners');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [cmsPages, setCmsPages] = useState([]);
  const [banners, setBanners] = useState([]);
  const [articles, setArticles] = useState([]);
  const [media, setMedia] = useState([]);
  const [teamMembers, setTeamMembers] = useState(() => {
    try {
      const saved = localStorage.getItem('abc_team_members');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(withoutLegacyPassword);
      }
      return [
        {
          id: 'usr-1',
          name: 'Al Bazzam Admin',
          email: 'admin@albazzam.com',
          role: 'Admin',
          department: 'Admin',
          status: 'Active',
          phone: '+971 4 123 4567',
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces',
          ticketsAssigned: 3,
          lastActive: 'Just now'
        },
        {
          id: 'usr-2',
          name: 'Alex Rivera',
          email: 'alex.rivera@albazzam.com',
          role: 'IT Support Lead',
          department: 'IT Department',
          status: 'Active',
          phone: '+971 4 234 5678',
          avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=100&h=100&fit=crop&crop=faces',
          ticketsAssigned: 5,
          lastActive: '5m ago'
        },
        {
          id: 'usr-3',
          name: 'Sara Khan',
          email: 'sara.khan@albazzam.com',
          role: 'Software Engineer',
          department: 'IT Department',
          status: 'Active',
          phone: '+971 4 345 6789',
          avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop&crop=faces',
          ticketsAssigned: 2,
          lastActive: '20m ago'
        },
        {
          id: 'usr-4',
          name: 'Tariq Mansoor',
          email: 'tariq.m@albazzam.com',
          role: 'Senior Accountant',
          department: 'Finance & Accounts',
          status: 'Active',
          phone: '+971 4 456 7890',
          avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=faces',
          ticketsAssigned: 1,
          lastActive: '1h ago'
        },
        {
          id: 'usr-5',
          name: 'Layla Al-Hashimi',
          email: 'layla.h@albazzam.com',
          role: 'HR Director',
          department: 'HR',
          status: 'Active',
          phone: '+971 4 567 8901',
          avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100&h=100&fit=crop&crop=faces',
          ticketsAssigned: 0,
          lastActive: '2h ago'
        }
      ];
    } catch {
      return [];
    }
  });

  // Persist team members to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('abc_team_members', JSON.stringify(teamMembers.map(withoutLegacyPassword)));
    } catch { }
  }, [teamMembers]);

  // Sync team members across browser tabs via storage event
  useEffect(() => {
    const handleStorageTeam = (e) => {
      if (e.key === 'abc_team_members' && e.newValue) {
        try {
          const storedMembers = JSON.parse(e.newValue);
          setTeamMembers(Array.isArray(storedMembers) ? storedMembers.map(withoutLegacyPassword) : []);
        } catch { }
      }
    };
    window.addEventListener('storage', handleStorageTeam);
    return () => window.removeEventListener('storage', handleStorageTeam);
  }, []);

  const [kbArticles, setKbArticles] = useState([]);
  const [navigationLinks, setNavigationLinks] = useState([]);



  // Modals & Popovers
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [selectedKbArticle, setSelectedKbArticle] = useState(null);
  const [isCreateTicketOpen, setIsCreateTicketOpen] = useState(false);
  const [createTicketPrefill, setCreateTicketPrefill] = useState(null);
  const [isQuickSearchOpen, setIsQuickSearchOpen] = useState(false);
  const [isDeploying, setIsDeploying] = useState(false);
  const [toast, setToast] = useState(null);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  // Dynamic Real-time System Notifications
  const [notifications, setNotifications] = useState(() => {
    try {
      const saved = localStorage.getItem('abc_system_notifications');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Sync notifications with localStorage
  useEffect(() => {
    try {
      localStorage.setItem('abc_system_notifications', JSON.stringify(notifications));
    } catch { }
  }, [notifications]);

  // Sync notifications across tabs via storage event
  useEffect(() => {
    const handleStorageNotif = (e) => {
      if (e.key === 'abc_system_notifications' && e.newValue) {
        try {
          setNotifications(JSON.parse(e.newValue));
        } catch { }
      }
    };
    window.addEventListener('storage', handleStorageNotif);
    return () => window.removeEventListener('storage', handleStorageNotif);
  }, []);

  const addNotification = (notif) => {
    const newNotif = {
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      isRead: false,
      readBy: [],
      deletedBy: [],
      ...notif
    };
    setNotifications((prev) => [newNotif, ...(prev || []).slice(0, 99)]);
    broadcastIncidentEvent('NOTIFICATION_ADD', newNotif);
  };

  const handleMarkNotificationRead = (id) => {
    setNotifications((prev) => {
      const updated = prev.map((n) => {
        if (n.id === id) {
          const readBy = Array.isArray(n.readBy) ? [...n.readBy] : [];
          if (currentUser?.email && !readBy.includes(currentUser.email)) {
            readBy.push(currentUser.email);
          }
          return { ...n, isRead: true, readBy };
        }
        return n;
      });
      broadcastIncidentEvent('NOTIFICATIONS_UPDATE', updated);
      return updated;
    });
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => {
      const updated = prev.map((n) => {
        const readBy = Array.isArray(n.readBy) ? [...n.readBy] : [];
        if (currentUser?.email && !readBy.includes(currentUser.email)) {
          readBy.push(currentUser.email);
        }
        return { ...n, isRead: true, readBy };
      });
      broadcastIncidentEvent('NOTIFICATIONS_UPDATE', updated);
      return updated;
    });
  };


  const handleClearNotifications = (notificationId) => {
    const userEmail = (currentUser?.email || '').toLowerCase().trim();
    const userName = (currentUser?.name || '').toLowerCase().trim();

    setNotifications((prev) => {
      const updated = prev.map((n) => {
        // If a specific ID is provided, delete only that notification for this user
        if (notificationId && n.id !== notificationId) return n;

        const deletedBy = Array.isArray(n.deletedBy) ? [...n.deletedBy] : [];
        if (userEmail && !deletedBy.includes(userEmail)) {
          deletedBy.push(userEmail);
        }
        if (userName && !deletedBy.includes(userName)) {
          deletedBy.push(userName);
        }
        if (!userEmail && !userName && !deletedBy.includes('anonymous')) {
          deletedBy.push('anonymous');
        }
        return { ...n, deletedBy };
      });

      broadcastIncidentEvent('NOTIFICATIONS_UPDATE', updated);
      return updated;
    });
  };

  // Sync theme with HTML class & localStorage
  useEffect(() => {
    try {
      localStorage.setItem('abc_theme', theme);
    } catch { }
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // Persist trusted partners locally for immediate resilience on reload
  useEffect(() => {
    try {
      localStorage.setItem('abc_trusted_partners', JSON.stringify(trustedPartners));
    } catch { }
  }, [trustedPartners]);

  // Keep the active route inside the signed-in user's allowed sections.
  useEffect(() => {
    if (currentUser && !canAccessAppTab(currentUser, activeTab)) {
      setActiveTab(getDefaultAppTab(currentUser));
    }
  }, [currentUser, activeTab]);

  // Track Supabase configuration version
  const [supabaseVersion, setSupabaseVersion] = useState(0);
  const [isRefreshingTickets, setIsRefreshingTickets] = useState(false);

  useEffect(() => {
    const handleConfigChange = () => setSupabaseVersion((v) => v + 1);
    window.addEventListener('abc_supabase_config_changed', handleConfigChange);
    window.addEventListener('storage', handleConfigChange);
    return () => {
      window.removeEventListener('abc_supabase_config_changed', handleConfigChange);
      window.removeEventListener('storage', handleConfigChange);
    };
  }, []);

  // Cross-tab / cross-window instant Realtime bus listener
  useEffect(() => {
    const unsubscribeBus = subscribeToIncidentBus((event) => {
      if (!event || !event.type) return;
      if (event.type === 'TICKET_INSERT' && event.data) {
        setTickets((prev) => {
          if (prev.some((t) => t.id === event.data.id)) return prev;
          return [event.data, ...prev];
        });
      } else if (event.type === 'TICKET_UPDATE' && event.data) {
        setTickets((prev) =>
          prev.map((t) => (t.id === event.data.id ? { ...t, ...event.data } : t))
        );
        setSelectedTicket((current) =>
          current && current.id === event.data.id ? { ...current, ...event.data } : current
        );
      } else if (event.type === 'TICKET_DELETE' && event.data) {
        setTickets((prev) => prev.filter((t) => t.id !== event.data));
        setSelectedTicket((current) => (current && current.id === event.data ? null : current));
      } else if (event.type === 'NOTIFICATION_ADD' && event.data) {
        setNotifications((prev) => {
          if ((prev || []).some((n) => n.id === event.data.id)) return prev;
          return [event.data, ...(prev || []).slice(0, 99)];
        });
      } else if (event.type === 'NOTIFICATIONS_UPDATE' && event.data) {
        setNotifications(event.data);
      } else if (event.type === 'TEAM_UPDATE' && event.data) {
        setTeamMembers(event.data);
      }
    });

    return () => {
      if (unsubscribeBus) unsubscribeBus();
    };
  }, []);

  // Main load from Supabase and Realtime subscription
  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    const loadSupabaseData = async () => {
      try {
        const [remoteTickets, remoteServices, remoteCareers, remotePartners, remoteTeam] = await Promise.all([
          fetchTicketsFromSupabase(),
          fetchServicesFromSupabase(),
          fetchCareersFromSupabase(),
          fetchPartnersFromSupabase(),
          fetchTeamMembersFromSupabase(),
          fetchAllAppSettingsFromSupabase(),
        ]);

        if (remoteTickets && remoteTickets.length > 0) setTickets(remoteTickets);
        if (remoteServices && remoteServices.length > 0) setServices(remoteServices);
        if (remoteCareers && remoteCareers.length > 0) setCareers(remoteCareers);
        if (remotePartners && remotePartners.length > 0) setTrustedPartners(remotePartners);
        if (remoteTeam && remoteTeam.length > 0) setTeamMembers(remoteTeam);

        showToast({
          type: 'success',
          title: 'Supabase Cloud Synchronized',
          message: 'Connected to live Supabase PostgreSQL database.'
        });
      } catch (err) {
        console.warn('Could not load data from Supabase:', err);
      }
    };

    loadSupabaseData();

    // Subscribe to live Realtime updates from Supabase
    const unsubscribe = subscribeToTicketsRealtime({
      onInsert: (newTicket) => {
        setTickets((prev) => {
          if (prev.some((t) => t.id === newTicket.id)) return prev;
          return [newTicket, ...prev];
        });
      },
      onUpdate: (updatedTicket) => {
        setTickets((prev) =>
          prev.map((t) => (t.id === updatedTicket.id ? { ...t, ...updatedTicket } : t))
        );
        setSelectedTicket((current) =>
          current && current.id === updatedTicket.id ? { ...current, ...updatedTicket } : current
        );
      },
      onDelete: (deletedId) => {
        setTickets((prev) => prev.filter((t) => t.id !== deletedId));
        setSelectedTicket((current) => (current && current.id === deletedId ? null : current));
      }
    });

    // Background interval sync every 8 seconds as resilient fallback
    const interval = setInterval(async () => {
      try {
        const remote = await fetchTicketsFromSupabase();
        if (remote && Array.isArray(remote) && remote.length > 0) {
          setTickets((prev) => {
            const remoteMap = new Map(remote.map((r) => [r.id, r]));
            let changed = false;
            const updated = prev.map((local) => {
              const r = remoteMap.get(local.id);
              if (r) {
                remoteMap.delete(local.id);
                const localLen = (local.timeline || local.replies || []).length;
                const remoteLen = (r.timeline || r.replies || []).length;
                if (localLen !== remoteLen || local.status !== r.status || local.updated_at !== r.updated_at || local.isUnread !== r.isUnread) {
                  changed = true;
                  return { ...local, ...r };
                }
                return local;
              }
              return local;
            });
            if (remoteMap.size > 0) {
              changed = true;
              return [...remoteMap.values(), ...updated];
            }
            return changed ? updated : prev;
          });
        }
      } catch { }
    }, 8000);

    const unsubscribeTeamAndSettings = subscribeToTeamAndSettingsRealtime({
      onTeamChange: async () => {
        const remoteTeam = await fetchTeamMembersFromSupabase();
        if (remoteTeam && Array.isArray(remoteTeam)) {
          setTeamMembers(remoteTeam);
        }
      },
      onSettingsChange: async () => {
        await fetchAllAppSettingsFromSupabase();
      },
    });

    return () => {
      if (unsubscribe) unsubscribe();
      if (unsubscribeTeamAndSettings) unsubscribeTeamAndSettings();
      clearInterval(interval);
    };
  }, [supabaseVersion]);

  const handleRefreshTickets = async () => {
    setIsRefreshingTickets(true);
    try {
      if (isSupabaseConfigured()) {
        const remote = await fetchTicketsFromSupabase();
        if (remote && remote.length > 0) {
          setTickets(remote);
          showToast({ type: 'success', message: 'Incidents synchronized with Supabase.' });
        } else {
          showToast({ type: 'info', message: 'Incidents up to date.' });
        }
      } else {
        showToast({ type: 'info', message: 'Operating in local realtime mode.' });
      }
    } catch (e) {
      showToast({ type: 'error', message: 'Sync failed: ' + e.message });
    } finally {
      setIsRefreshingTickets(false);
    }
  };

  const showToast = (toastData) => {
    const payload = typeof toastData === 'object' ? toastData : { message: toastData };
    setToast(payload);
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  useEffect(() => {
    const handleAppToast = (event) => showToast(event.detail || {});
    window.addEventListener('abc:app-toast', handleAppToast);
    return () => window.removeEventListener('abc:app-toast', handleAppToast);
  }, []);

  // Enable native browser red-underline spellcheck across all forms
  useEffect(() => {
    const enableSpellcheck = (e) => {
      const el = e?.target;
      if (!el || (el.tagName !== 'TEXTAREA' && el.tagName !== 'INPUT')) return;
      if (el.tagName === 'INPUT' && !['text', 'search', 'email', ''].includes(el.type)) return;
      if (el.getAttribute('spellcheck') !== 'false') {
        el.spellcheck = true;
        el.setAttribute('spellcheck', 'true');
      }
    };
    document.addEventListener('focusin', enableSpellcheck);
    return () => document.removeEventListener('focusin', enableSpellcheck);
  }, []);

  // Auth Handlers
  const handleLogin = (user) => {
    setCurrentUser(user);
    setAuthMessage('');
    try {
      localStorage.setItem('abc_current_user', JSON.stringify(user));
    } catch { }

    // Auto-navigate to appropriate home tab based on role
    setActiveTab(getDefaultAppTab(user));

    showToast({
      type: 'success',
      icon: 'login',
      title: 'Sign In Successful',
      message: `Welcome back, ${user.name}! Connected to Al Bazzam Group IT Systems as ${user.roleTitle || user.role}.`
    });
  };

  const handleLogout = () => {
    setIsLogoutConfirmOpen(false);
    try {
      localStorage.removeItem('abc_current_user');
    } catch { }
    setCurrentUser(null);
    showToast({
      type: 'warning',
      icon: 'logout',
      title: 'Signed Out Successfully',
      message: 'You have been safely signed out of the corporate IT workspace.'
    });
  };

  // Ticket Handlers
  const handleToggleReadTicket = (ticketId, forcedStatus) => {
    let targetNextStatus = false;
    setTickets((prev) => {
      const updated = prev.map((t) => {
        if (t.id === ticketId) {
          targetNextStatus = forcedStatus !== undefined ? Boolean(forcedStatus) : !t.isUnread;
          return { ...t, isUnread: targetNextStatus, unread: targetNextStatus };
        }
        return t;
      });

      // 1. Immediately cache to localStorage so it survives page reloads
      try {
        const cached = JSON.parse(localStorage.getItem('abc_unread_tickets') || '{}');
        cached[ticketId] = targetNextStatus;
        localStorage.setItem('abc_unread_tickets', JSON.stringify(cached));
      } catch (e) {
        console.warn('Could not cache unread state:', e);
      }

      // 2. Persist to Supabase database
      updateTicketUnreadStatusInSupabase(ticketId, targetNextStatus);

      const targetTicket = updated.find((t) => t.id === ticketId);
      if (targetTicket) {
        broadcastIncidentEvent('TICKET_UPDATE', targetTicket);
      }

      return updated;
    });
  };

  const handleSelectTicket = (ticket) => {
    const latest = tickets.find((t) => t.id === ticket.id) || ticket;
    setSelectedTicket(latest);
    if (latest.isUnread) {
      handleToggleReadTicket(latest.id, false);
    }
  };

  const handleCreateTicket = (formData) => {
    const newId = `TICK-${1040 + tickets.length + 1}`;
    const matchedAssignee = teamMembers.find((m) => m.name === formData.assigneeName);
    const newTicket = {
      id: newId,
      subject: formData.subject,
      requester: {
        name: formData.requesterName,
        email: formData.requesterEmail,
        department: formData.department,
        avatar: getProfileAvatar(currentUser?.avatar),
      },
      category: formData.category,
      priority: formData.priority,
      status: 'Open',
      assigned_to: formData.assigneeName || '',
      assignee: formData.assigneeName
        ? {
          name: formData.assigneeName,
          email: matchedAssignee?.email || 'support@albazzam.com',
          avatar: getProfileAvatar(matchedAssignee?.avatar),
        }
        : {
          name: 'IT Support Team',
          email: 'support@albazzam.com',
          avatar: getProfileAvatar(''),
        },
      createdAt: new Date().toLocaleDateString(),
      updatedAt: 'Just now',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      slaDue: formData.priority === 'Urgent' ? 'in 58 mins' : 'in 4 hours',
      tags: formData.tags || [],
      description: formData.description,
      attachments: formData.attachments || [],
      timeline: [
        {
          id: Date.now(),
          author: formData.requesterName,
          role: 'Requester',
          type: 'message',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          timestamp: new Date().toISOString(),
          content: formData.description,
        }
      ]
    };

    setTickets([newTicket, ...tickets]);
    syncTicketToSupabase(newTicket);
    broadcastIncidentEvent('TICKET_INSERT', newTicket);
    setMetrics((prev) => ({
      ...prev,
      activeTickets: prev.activeTickets + 1,
      unassignedTickets: prev.unassignedTickets + 1,
    }));
    showToast(`Ticket ${newId} submitted to IT Helpdesk! An agent will review shortly.`);

    // 1. Alert assigned engineer (if assigned) or admin triage pool
    addNotification({
      type: 'create',
      ticketId: newId,
      title: `New Incident Logged: ${newId}`,
      message: `${formData.requesterName} reported: "${formData.subject}" (${formData.priority})`,
      priority: formData.priority,
      targetRole: 'staff',
      targetEmail: matchedAssignee?.email || '',
      assignedEngineerName: formData.assigneeName || '',
      requesterEmail: formData.requesterEmail,
      department: formData.department,
    });

    // 2. Confirmation notification for the requesting employee user
    addNotification({
      type: 'create',
      ticketId: newId,
      title: `Incident Queued: ${newId}`,
      message: `Your ticket "${formData.subject}" has been queued for IT triage. Priority: ${formData.priority}.`,
      priority: formData.priority,
      targetRole: 'employee',
      targetEmail: formData.requesterEmail,
      requesterEmail: formData.requesterEmail,
    });
  };

  const handleAddReply = (ticketId, reply) => {
    const isAlexStatic = !reply.author || reply.author.includes('Alex Rivera') || reply.author.includes('Alex Rivers');
    const dynamicAuthor = isAlexStatic
      ? (currentUser?.name
        ? (currentUser.role === 'admin' || currentUser.role === 'it_support' || isITDept(currentUser)
          ? `${currentUser.name} (${currentUser.department || 'IT Support'})`
          : currentUser.name)
        : 'IT Support Specialist')
      : reply.author;

    const dynamicRole = isAlexStatic
      ? (currentUser?.role === 'employee' && !isITDept(currentUser) ? 'Requester' : (currentUser?.role || 'Support Engineer'))
      : (reply.role || 'Support Engineer');

    const updated = tickets.map((t) => {
      if (t.id === ticketId) {
        const newMsg = {
          ...reply,
          author: dynamicAuthor,
          role: dynamicRole,
          id: reply.id || Date.now(),
          timestamp: reply.timestamp || new Date().toISOString(),
          time: reply.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        const nextTimeline = [...(t.timeline || t.replies || []), newMsg];
        return {
          ...t,
          updatedAt: 'Just now',
          updated_at: new Date().toISOString(),
          timeline: nextTimeline,
          replies: nextTimeline,
          conversation: nextTimeline
        };
      }
      return t;
    });

    setTickets(updated);
    const updatedTicket = updated.find((t) => t.id === ticketId);
    if (updatedTicket) {
      syncTicketToSupabase(updatedTicket);
      broadcastIncidentEvent('TICKET_UPDATE', updatedTicket);

      // Emit dynamic notification on reply
      if (dynamicRole === 'Requester' || (currentUser?.role === 'employee' && !isITDept(currentUser))) {
        // Employee replied -> Alert assigned engineer or IT admin staff
        addNotification({
          type: 'reply',
          ticketId,
          title: `Requester Reply: ${ticketId}`,
          message: `${dynamicAuthor} replied on "${updatedTicket.subject}": ${reply.content?.substring(0, 80) || ''}`,
          priority: updatedTicket.priority || 'Medium',
          targetRole: 'staff',
          targetEmail: updatedTicket.assignee?.email || '',
          assignedEngineerName: updatedTicket.assignee?.name || '',
          requesterEmail: updatedTicket.requester?.email,
        });
      } else {
        // Staff engineer replied -> Notify the requesting employee
        addNotification({
          type: 'reply',
          ticketId,
          title: `IT Support Response: ${ticketId}`,
          message: `${dynamicAuthor}: ${reply.content?.substring(0, 80) || 'Replied to your ticket'}`,
          priority: updatedTicket.priority || 'Medium',
          targetRole: 'employee',
          targetEmail: updatedTicket.requester?.email,
          requesterEmail: updatedTicket.requester?.email,
        });
      }
    }
    if (selectedTicket && selectedTicket.id === ticketId) {
      setSelectedTicket(updatedTicket);
    }
    showToast(reply.isInternal ? 'Internal staff note saved.' : 'Message sent successfully.');
  };

  const handleEditReply = (ticketId, replyId, updatedContent) => {
    const updated = tickets.map((t) => {
      if (t.id === ticketId) {
        const updateReplies = (list) =>
          (list || []).map((msg) =>
            msg.id === replyId
              ? { ...msg, content: updatedContent, edited: true, editedAt: new Date().toISOString() }
              : msg
          );
        const nextTimeline = updateReplies(t.timeline || t.replies || t.conversation);
        return {
          ...t,
          updated_at: new Date().toISOString(),
          updatedAt: 'Just now',
          timeline: nextTimeline,
          replies: nextTimeline,
          conversation: nextTimeline,
        };
      }
      return t;
    });

    setTickets(updated);
    const updatedTicket = updated.find((t) => t.id === ticketId);
    if (updatedTicket) {
      syncTicketToSupabase(updatedTicket);
      broadcastIncidentEvent('TICKET_UPDATE', updatedTicket);
    }
    if (selectedTicket && selectedTicket.id === ticketId) {
      setSelectedTicket(updatedTicket);
    }
    showToast('Note / response updated.');
  };

  const handleDeleteReply = (ticketId, replyId) => {
    const updated = tickets.map((t) => {
      if (t.id === ticketId) {
        const filterReplies = (list) =>
          (list || []).filter((msg) => msg.id !== replyId);
        const nextTimeline = filterReplies(t.timeline || t.replies || t.conversation);
        return {
          ...t,
          updated_at: new Date().toISOString(),
          updatedAt: 'Just now',
          timeline: nextTimeline,
          replies: nextTimeline,
          conversation: nextTimeline,
        };
      }
      return t;
    });

    setTickets(updated);
    const updatedTicket = updated.find((t) => t.id === ticketId);
    if (updatedTicket) {
      syncTicketToSupabase(updatedTicket);
      broadcastIncidentEvent('TICKET_UPDATE', updatedTicket);
    }
    if (selectedTicket && selectedTicket.id === ticketId) {
      setSelectedTicket(updatedTicket);
    }
    showToast('Note / response deleted.');
  };

  const handleUpdateTicketStatus = (ticketId, newStatus) => {
    const target = tickets.find((t) => t.id === ticketId);
    const updated = tickets.map((t) => {
      if (t.id === ticketId) {
        return { ...t, status: newStatus, updatedAt: 'Just now' };
      }
      return t;
    });
    setTickets(updated);
    const updatedTicket = updated.find((t) => t.id === ticketId);
    if (updatedTicket) {
      syncTicketToSupabase(updatedTicket);
      broadcastIncidentEvent('TICKET_UPDATE', updatedTicket);
    }
    if (selectedTicket && selectedTicket.id === ticketId) {
      setSelectedTicket({ ...selectedTicket, status: newStatus });
    }
    showToast(`Ticket ${ticketId} status updated to "${newStatus}"`);

    const isResolvedOrClosed = newStatus === 'Resolved' || newStatus === 'Closed';
    if (isResolvedOrClosed) {
      // Direct notification for employee user who requested the ticket
      addNotification({
        type: 'resolved',
        ticketId,
        title: `Incident ${newStatus}: ${ticketId}`,
        message: `Your incident "${target?.subject || ticketId}" was marked as ${newStatus} by IT Engineering.`,
        priority: target?.priority || 'Medium',
        targetRole: 'employee',
        targetEmail: target?.requester?.email,
        requesterEmail: target?.requester?.email,
      });

      // Operational notification for assigned engineer or Admin
      addNotification({
        type: 'resolved',
        ticketId,
        title: `Incident ${newStatus}: ${ticketId}`,
        message: `${currentUser?.name || 'Staff'} set status to "${newStatus}" for "${target?.subject || ticketId}".`,
        priority: target?.priority || 'Medium',
        targetRole: 'staff',
        targetEmail: target?.assignee?.email || '',
        assignedEngineerName: target?.assignee?.name || '',
        requesterEmail: target?.requester?.email,
      });
    } else {
      // General status progression notification for employee
      addNotification({
        type: 'status_change',
        ticketId,
        title: `Status Updated: ${ticketId}`,
        message: `Your incident "${target?.subject || ticketId}" is now marked "${newStatus}".`,
        priority: target?.priority || 'Medium',
        targetRole: 'employee',
        targetEmail: target?.requester?.email,
        requesterEmail: target?.requester?.email,
      });

      // Status change for assigned engineer or Admin
      addNotification({
        type: 'status_change',
        ticketId,
        title: `Status Updated: ${ticketId}`,
        message: `"${target?.subject || ticketId}" updated to "${newStatus}" by ${currentUser?.name || 'Staff'}.`,
        priority: target?.priority || 'Medium',
        targetRole: 'staff',
        targetEmail: target?.assignee?.email || '',
        assignedEngineerName: target?.assignee?.name || '',
        requesterEmail: target?.requester?.email,
      });
    }
  };

  const handleUpdateTicketPriority = (ticketId, newPriority) => {
    const target = tickets.find((t) => t.id === ticketId);
    const updated = tickets.map((t) => {
      if (t.id === ticketId) {
        return { ...t, priority: newPriority, updatedAt: 'Just now' };
      }
      return t;
    });
    setTickets(updated);
    const updatedTicket = updated.find((t) => t.id === ticketId);
    if (updatedTicket) {
      syncTicketToSupabase(updatedTicket);
      broadcastIncidentEvent('TICKET_UPDATE', updatedTicket);
    }
    if (selectedTicket && selectedTicket.id === ticketId) {
      setSelectedTicket({ ...selectedTicket, priority: newPriority });
    }
    showToast(`Ticket ${ticketId} priority set to "${newPriority}"`);

    // Priority notification for employee
    addNotification({
      type: 'priority_change',
      ticketId,
      title: `Priority Updated: ${ticketId}`,
      message: `Priority was updated to "${newPriority}" for "${target?.subject || ticketId}".`,
      priority: newPriority,
      targetRole: 'employee',
      targetEmail: target?.requester?.email,
      requesterEmail: target?.requester?.email,
    });

    // Priority escalation alert for assigned engineer or Admin
    addNotification({
      type: 'priority_change',
      ticketId,
      title: `Priority Escalation: ${ticketId}`,
      message: `"${target?.subject || ticketId}" priority changed to "${newPriority}" by ${currentUser?.name || 'Staff'}.`,
      priority: newPriority,
      targetRole: 'staff',
      targetEmail: target?.assignee?.email || '',
      assignedEngineerName: target?.assignee?.name || '',
      requesterEmail: target?.requester?.email,
    });
  };

  const handleUpdateTicketAssignee = (ticketId, memberName) => {
    const member = teamMembers.find((m) => m.name === memberName);
    if (!member) return;
    const target = tickets.find((t) => t.id === ticketId);

    const updated = tickets.map((t) => {
      if (t.id === ticketId) {
        return {
          ...t,
          assignee: {
            name: member.name,
            email: member.email,
            avatar: member.avatar,
          },
          updatedAt: 'Just now',
        };
      }
      return t;
    });
    setTickets(updated);
    const updatedTicket = updated.find((t) => t.id === ticketId);
    if (updatedTicket) {
      syncTicketToSupabase(updatedTicket);
      broadcastIncidentEvent('TICKET_UPDATE', updatedTicket);
    }
    if (selectedTicket && selectedTicket.id === ticketId) {
      setSelectedTicket(updatedTicket);
    }
    showToast(`Ticket reassigned to ${memberName}`);

    // Reassignment notification for employee
    addNotification({
      type: 'reassign',
      ticketId,
      title: `Engineer Assigned: ${ticketId}`,
      message: `Your ticket has been assigned to ${memberName} for technical resolution.`,
      priority: target?.priority || 'Medium',
      targetRole: 'employee',
      targetEmail: target?.requester?.email,
      requesterEmail: target?.requester?.email,
    });

    // Reassignment notification for assigned staff engineer
    addNotification({
      type: 'reassign',
      ticketId,
      title: `Reassigned: ${ticketId}`,
      message: `Ticket "${target?.subject || ticketId}" assigned to ${memberName}.`,
      priority: target?.priority || 'Medium',
      targetRole: 'staff',
      targetEmail: member?.email || '',
      assignedEngineerName: memberName,
      requesterEmail: target?.requester?.email,
    });
  };

  const handleAddAttachment = (ticketId, attachment) => {
    const updated = tickets.map((t) => {
      if (t.id === ticketId) {
        const existing = t.attachments || [];
        return {
          ...t,
          attachments: [...existing, attachment],
          updatedAt: 'Just now'
        };
      }
      return t;
    });
    setTickets(updated);
    const updatedTicket = updated.find((t) => t.id === ticketId);
    if (updatedTicket) {
      syncTicketToSupabase(updatedTicket);
      broadcastIncidentEvent('TICKET_UPDATE', updatedTicket);
    }
    showToast(`Attached file "${attachment.name}" to ticket ${ticketId}`);
  };

  const handleEditTicket = (updatedTicket) => {
    const updated = tickets.map((t) => (t.id === updatedTicket.id ? { ...t, ...updatedTicket, updatedAt: 'Just now' } : t));
    setTickets(updated);
    syncTicketToSupabase({ ...updatedTicket, updatedAt: new Date().toISOString() });
    broadcastIncidentEvent('TICKET_UPDATE', updatedTicket);
    if (selectedTicket && selectedTicket.id === updatedTicket.id) {
      setSelectedTicket({ ...selectedTicket, ...updatedTicket });
    }
    showToast(`Incident ${updatedTicket.id} updated successfully.`);
  };

  const handleDeleteTicket = (ticketId) => {
    setTickets((prev) => prev.filter((t) => t.id !== ticketId));
    deleteTicketFromSupabase(ticketId);
    broadcastIncidentEvent('TICKET_DELETE', ticketId);
    try {
      const cached = JSON.parse(localStorage.getItem('abc_unread_tickets') || '{}');
      if (ticketId in cached) {
        delete cached[ticketId];
        localStorage.setItem('abc_unread_tickets', JSON.stringify(cached));
      }
    } catch { }
    if (selectedTicket && selectedTicket.id === ticketId) {
      setSelectedTicket(null);
    }
    setMetrics((prev) => ({
      ...prev,
      activeTickets: Math.max(0, prev.activeTickets - 1)
    }));
    showToast({
      type: 'info',
      title: 'Incident Deleted',
      message: `Incident ${ticketId} has been permanently deleted.`
    });
  };

  // CMS Services Handlers
  const handleAddService = (newService) => {
    setServices([newService, ...services]);
    syncServiceToSupabase(newService);
    showToast(`Service "${newService.title}" created successfully.`);
  };

  const handleUpdateService = (updatedService) => {
    setServices(services.map((s) => (s.id === updatedService.id ? updatedService : s)));
    syncServiceToSupabase(updatedService);
    showToast(`Service "${updatedService.title}" updated.`);
  };

  const handleDeleteService = (serviceId) => {
    setServices(services.filter((s) => s.id !== serviceId));
    deleteServiceFromSupabase(serviceId);
    showToast('Service removed.');
  };

  // CMS Careers Handlers
  const handleAddCareer = (newJob) => {
    setCareers([newJob, ...careers]);
    syncCareerToSupabase(newJob);
    showToast(`Career opening "${newJob.title}" posted.`);
  };

  const handleUpdateCareer = (updatedJob) => {
    setCareers(careers.map((c) => (c.id === updatedJob.id ? updatedJob : c)));
    syncCareerToSupabase(updatedJob);
    showToast(`Career opening "${updatedJob.title}" updated.`);
  };

  const handleDeleteCareer = (jobId) => {
    setCareers(careers.filter((c) => c.id !== jobId));
    deleteCareerFromSupabase(jobId);
    showToast('Career opening deleted.');
  };

  // CMS Trusted Partners Handlers
  const handleAddPartner = async (newPartner) => {
    setTrustedPartners((prev) => [newPartner, ...prev]);
    showToast(`Partner "${newPartner.name}" added.`);
    const res = await syncPartnerToSupabase(newPartner);
    if (res?.error) {
      showToast({
        type: 'error',
        title: 'Database Sync Issue',
        message: res.error.message || 'Could not store partner in database'
      });
    }
  };

  const handleUpdatePartner = async (updatedPartner) => {
    setTrustedPartners((prev) => prev.map((p) => (p.id === updatedPartner.id ? updatedPartner : p)));
    showToast(`Partner "${updatedPartner.name}" updated.`);
    const res = await syncPartnerToSupabase(updatedPartner);
    if (res?.error) {
      showToast({
        type: 'error',
        title: 'Database Sync Issue',
        message: res.error.message || 'Could not update partner in database'
      });
    }
  };

  const handleDeletePartner = async (partnerId) => {
    setTrustedPartners((prev) => prev.filter((p) => p.id !== partnerId));
    showToast('Partner removed.');
    const res = await deletePartnerFromSupabase(partnerId);
    if (res?.error) {
      showToast({
        type: 'error',
        title: 'Database Sync Issue',
        message: res.error.message || 'Could not delete partner from database'
      });
    }
  };

  // Legacy CMS Handlers
  const handleTogglePublishPage = (pageId) => {
    const updated = cmsPages.map((p) => {
      if (p.id === pageId) {
        const nextStatus = p.status === 'Published' ? 'Draft' : 'Published';
        return { ...p, status: nextStatus, lastModified: 'Just now' };
      }
      return p;
    });
    setCmsPages(updated);
    showToast('Page status updated.');
  };

  const handleAddPage = (newPage) => {
    const pageWithId = { ...newPage, id: `page-${Date.now()}` };
    setCmsPages([...cmsPages, pageWithId]);
    showToast(`Created page "${newPage.title}"`);
  };

  const handleSaveArticle = (artData) => {
    if (artData.id) {
      const updated = articles.map((a) => (a.id === artData.id ? artData : a));
      setArticles(updated);
      showToast(`Saved changes to "${artData.title}"`);
    } else {
      const newArticle = { ...artData, id: `art-${Date.now()}` };
      setArticles([newArticle, ...articles]);
      showToast(`Published article "${newArticle.title}"`);
    }
  };

  const handleDeleteArticle = (id) => {
    setArticles(articles.filter((a) => a.id !== id));
    showToast('Article deleted.');
  };

  const handleToggleStatusBanner = (id) => {
    const updated = banners.map((b) => {
      if (b.id === id) {
        return { ...b, status: b.status === 'Active' ? 'Draft' : 'Active' };
      }
      return b;
    });
    setBanners(updated);
    showToast('Banner status updated.');
  };

  const handleAddBanner = (newBan) => {
    setBanners([{ ...newBan, id: `ban-${Date.now()}` }, ...banners]);
    showToast(`Created banner "${newBan.headline}"`);
  };

  const handleDeleteBanner = (id) => {
    setBanners(banners.filter((b) => b.id !== id));
    showToast('Banner deleted.');
  };

  const handleUploadMedia = (newAsset) => {
    setMedia([newAsset, ...media]);
    showToast(`Asset "${newAsset.name}" uploaded to CDN.`);
  };

  const handleDeleteMedia = (id) => {
    setMedia(media.filter((m) => m.id !== id));
    showToast('Media asset removed.');
  };

  const handleCopyMediaUrl = (url) => {
    navigator.clipboard?.writeText(url);
    showToast('CDN Asset URL copied to clipboard.');
  };

  const handleAddTeamMember = (member) => {
    setTeamMembers((prev) => {
      const updated = [member, ...(prev || [])];
      broadcastIncidentEvent('TEAM_UPDATE', updated);
      return updated;
    });
    syncTeamMemberToSupabase(member);
    showToast(`Staff member "${member.name}" added to directory.`);
  };

  const handleUpdateTeamMember = (updatedMember) => {
    setTeamMembers((prev) => {
      const updated = (prev || []).map((m) => (m.id === updatedMember.id ? updatedMember : m));
      broadcastIncidentEvent('TEAM_UPDATE', updated);
      return updated;
    });
    syncTeamMemberToSupabase(updatedMember);
    showToast(`Updated details for "${updatedMember.name}".`);
  };

  const handleDeleteTeamMember = (memberId) => {
    const member = teamMembers.find((m) => m.id === memberId);
    setTeamMembers((prev) => {
      const updated = (prev || []).filter((m) => m.id !== memberId);
      broadcastIncidentEvent('TEAM_UPDATE', updated);
      return updated;
    });
    deleteTeamMemberFromSupabase(memberId);
    showToast(`Removed "${member ? member.name : 'staff member'}" from directory.`);
  };

  const handleDeployWebsite = () => {
    setIsDeploying(true);
    setTimeout(() => {
      setIsDeploying(false);
      showToast('Website production deployment complete! CloudFront CDN purged.');
      setMetrics((prev) => ({
        ...prev,
        lastWebsiteDeploy: 'Just now (v3.8.3)',
      }));
    }, 2500);
  };

  if (!currentUser) {
    return (
      <>
        <LoginScreen
          onLogin={handleLogin}
          sessionError={authMessage}
        />
        <WellnessBreakReminder />
        <NotificationToast toast={toast} onClose={() => setToast(null)} />
      </>
    );
  }

  // Filter tickets:
  // 1. Super Admin: Views all tickets across the entire organization.
  // 2. IT Role Users (Support Engineers, IT Specialists): Views only incidents specifically assigned to them (or unassigned/pool tickets waiting for triage).
  // 3. Regular Employees: Views only incidents they personally requested.
  const isQueueStaff = ['ADMIN', 'IT'].includes(appAccessRole);

  const isTicketAssignedToUser = (t, user) => {
    if (!t || !user) return false;
    const uEmail = (user.email || '').toLowerCase().trim();
    const uName = (user.name || '').toLowerCase().trim();

    // Check t.assignee
    if (t.assignee) {
      if (typeof t.assignee === 'object') {
        const aEmail = (t.assignee.email || '').toLowerCase().trim();
        const aName = (t.assignee.name || '').toLowerCase().trim();
        if (uEmail && aEmail && uEmail === aEmail) return true;
        if (uName && aName && (uName === aName || aName.includes(uName) || uName.includes(aName))) return true;
      } else if (typeof t.assignee === 'string') {
        const aStr = t.assignee.toLowerCase().trim();
        if (uEmail && aStr === uEmail) return true;
        if (uName && (aStr === uName || aStr.includes(uName) || uName.includes(aStr))) return true;
      }
    }

    // Check t.assigned_to
    if (t.assigned_to) {
      if (typeof t.assigned_to === 'object') {
        const aEmail = (t.assigned_to.email || '').toLowerCase().trim();
        const aName = (t.assigned_to.name || '').toLowerCase().trim();
        if (uEmail && aEmail && uEmail === aEmail) return true;
        if (uName && aName && (uName === aName || aName.includes(uName) || uName.includes(aName))) return true;
      } else if (typeof t.assigned_to === 'string') {
        const aStr = t.assigned_to.toLowerCase().trim();
        if (uEmail && aStr === uEmail) return true;
        if (uName && (aStr === uName || aStr.includes(uName) || uName.includes(aStr))) return true;
      }
    }

    return false;
  };

  const canSeeAssignedIncidents = ['ENGINEER', 'TECHNICIAN'].includes(appAccessRole);
  const userTickets = isITAdmin
    ? tickets
    : isQueueStaff
      ? tickets.filter((t) => {
        if (!t) return false;
        // IT role staff see only their assigned tickets
        return isTicketAssignedToUser(t, currentUser);
      })
      : tickets.filter((t) => {
        if (!t) return false;
        const userEmail = (currentUser?.email || '').trim().toLowerCase();
        const userName = (currentUser?.name || '').trim().toLowerCase();

        let reqEmail = '';
        let reqName = '';

        if (typeof t.requester === 'object' && t.requester !== null) {
          reqEmail = (t.requester.email || '').trim().toLowerCase();
          reqName = (t.requester.name || '').trim().toLowerCase();
        } else if (typeof t.requester === 'string') {
          if (t.requester.includes('@')) {
            reqEmail = t.requester.trim().toLowerCase();
          } else {
            reqName = t.requester.trim().toLowerCase();
          }
        }

        const emailMatches = Boolean(userEmail && reqEmail && userEmail === reqEmail);
        const nameMatches = Boolean(userName && reqName && userName === reqName);

        return emailMatches || nameMatches || (canSeeAssignedIncidents && isTicketAssignedToUser(t, currentUser));
      });

  const urgentTicketCount = userTickets.filter(
    (t) => t.priority === 'Urgent' && t.status !== 'Resolved'
  ).length;

  return (
    <div className="h-[100dvh] w-full min-w-0 flex flex-row bg-slate-100 dark:bg-neutral-950 text-slate-900 dark:text-neutral-100 overflow-hidden font-sans select-none">
      {/* 1. Complete Height Sidebar (Standard Professional Format) */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        cmsSubTab={cmsSubTab}
        setCmsSubTab={setCmsSubTab}
        facilitiesSubTab={facilitiesSubTab}
        setFacilitiesSubTab={setFacilitiesSubTab}
        ticketCount={userTickets.filter((t) => t.status !== 'Resolved').length}
        urgentTicketCount={urgentTicketCount}
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={setIsSidebarCollapsed}
        theme={theme}
        setTheme={setTheme}
        currentUser={currentUser}
        onLogout={() => setIsLogoutConfirmOpen(true)}
      />

      {/* 2. Main Workstation Area */}
      <div className="flex-1 flex flex-col h-[100dvh] overflow-hidden min-w-0 bg-slate-50 dark:bg-neutral-950">
        {/* Desktop TitleBar (Only shown if running in desktop Electron app, returns null in browser) */}
        <TitleBar />

        {/* Header */}
        <Header
          activeTab={activeTab}
          onOpenCreateTicket={() => setIsCreateTicketOpen(true)}
          onOpenCreateArticle={() => {
            setActiveTab('cms');
            setCmsSubTab('articles');
          }}
          onDeployWebsite={handleDeployWebsite}
          isDeploying={isDeploying}
          currentUser={currentUser}
          onLogout={() => setIsLogoutConfirmOpen(true)}
          onOpenQuickSearch={() => setIsQuickSearchOpen(true)}
          notifications={notifications}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          onClearNotifications={handleClearNotifications}
          onSelectNotificationTicket={(ticketId) => {
            const t = tickets.find((x) => x.id === ticketId);
            if (t) {
              handleSelectTicket(t);
            }
          }}
          showMobileBack={activeTab !== 'dashboard' && activeTab !== 'portal'}
          onMobileBack={() => {
            const ev = new CustomEvent('abc_mobile_back', { cancelable: true });
            const notCancelled = window.dispatchEvent(ev);
            if (notCancelled) {
              setActiveTab(getDefaultAppTab(currentUser));
            }
          }}
        />

        {/* View Container */}
        <main className="flex-1 min-h-0 min-w-0 overflow-hidden relative">
          {/* Employee Self-Service Portal View (Accessible by non-IT Employee only) */}
          {activeTab === 'portal' && canAccessAppTab(currentUser, 'portal') && (
            <EmployeePortal
              currentUser={currentUser}
              myTickets={userTickets}
              kbArticles={kbArticles}
              onOpenCreateTicket={(prefill) => {
                setCreateTicketPrefill(prefill || null);
                setIsCreateTicketOpen(true);
              }}
              onSelectTicket={handleSelectTicket}
              onOpenArticle={(art) => setSelectedKbArticle(art)}
              onNavigateToTab={(tab) => setActiveTab(tab)}
            />
          )}

          {/* IT Support Tickets View (Accessible by Admin, IT Support, and Employee for their tickets) */}
          {activeTab === 'tickets' && canAccessAppTab(currentUser, 'tickets') && (
            <TicketManagement
              tickets={userTickets}
              currentUser={currentUser}
              onSelectTicket={handleSelectTicket}
              onOpenCreateTicket={() => setIsCreateTicketOpen(true)}
              onUpdateTicketStatus={handleUpdateTicketStatus}
              onEditTicket={handleEditTicket}
              onDeleteTicket={handleDeleteTicket}
              teamMembers={teamMembers}
              currentUserRole={isQueueStaff ? 'support' : 'employee'}
              onAddReply={handleAddReply}
              onEditReply={handleEditReply}
              onDeleteReply={handleDeleteReply}
              onAddAttachment={handleAddAttachment}
              onToggleReadTicket={handleToggleReadTicket}
              onRefreshTickets={handleRefreshTickets}
              isRefreshingTickets={isRefreshingTickets}
            />
          )}

          {/* Overview Dashboard (Accessible by Admin, IT Support, CMS Editor, IT Department) */}
          {activeTab === 'dashboard' && canAccessAppTab(currentUser, 'dashboard') && (
            ['ADMIN', 'IT'].includes(appAccessRole) ? (
              <OverviewDashboard
                metrics={metrics}
                tickets={userTickets}
                allTickets={tickets}
                isITAdmin={isITAdmin}
                isITWorkspaceUser={appAccessRole === 'IT'}
                currentUser={currentUser}
                services={services}
                careers={careers}
                partners={trustedPartners}
                teamMembers={teamMembers}
                onSelectTicket={handleSelectTicket}
                onOpenCreateTicket={() => setIsCreateTicketOpen(true)}
                onNavigateToTab={(tab, subTab) => {
                  if (canAccessAppTab(currentUser, tab)) setActiveTab(tab);
                  if (subTab) setCmsSubTab(subTab);
                }}
              />
            ) : (
              <FacilitiesRoleDashboard
                currentUser={currentUser}
                onOpenFacilities={() => setActiveTab('facilities')}
              />
            )
          )}

          {/* Facilities & Work Orders Operations Console (Enterprise Console for Field Ops, Dispatch & Approvals) */}
          {activeTab === 'facilities' && canAccessAppTab(currentUser, 'facilities') && (
            <FacilitiesConsole
              currentUser={currentUser}
              isAdmin={isITAdmin}
              activeSubTab={facilitiesSubTab}
              setActiveSubTab={setFacilitiesSubTab}
              onShowToast={showToast}
            />
          )}

          {/* CMS Management (Accessible by Admin, IT Support, CMS Editor, and IT Department) */}
          {activeTab === 'cms' && canAccessAppTab(currentUser, 'cms') && (
            <CmsManagement
              activeSubTab={cmsSubTab}
              setActiveSubTab={setCmsSubTab}
              services={services}
              onAddService={handleAddService}
              onUpdateService={handleUpdateService}
              onDeleteService={handleDeleteService}
              careers={careers}
              onAddCareer={handleAddCareer}
              onUpdateCareer={handleUpdateCareer}
              onDeleteCareer={handleDeleteCareer}
              partners={trustedPartners}
              onAddPartner={handleAddPartner}
              onUpdatePartner={handleUpdatePartner}
              onDeletePartner={handleDeletePartner}
            />
          )}

          {/* Team Management (Accessible only by Admin role) */}
          {activeTab === 'team' && canAccessAppTab(currentUser, 'team') && (
            <TeamManagement
              teamMembers={teamMembers}
              currentUser={currentUser}
              isAdmin={isITAdmin}
              onAddMember={handleAddTeamMember}
              onUpdateMember={handleUpdateTeamMember}
              onDeleteMember={handleDeleteTeamMember}
            />
          )}

          {/* Settings View (Accessible exclusively by Admin role) */}
          {activeTab === 'settings' && canAccessAppTab(currentUser, 'settings') && (
            <SettingsView
              theme={theme}
              setTheme={setTheme}
              currentUser={currentUser}
              isAdmin={isITAdmin}
              onShowToast={showToast}
            />
          )}




        </main>

        {/* Mobile Bottom Navigation Bar (iOS & Android) */}
        <BottomNavBar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          cmsSubTab={cmsSubTab}
          setCmsSubTab={setCmsSubTab}
          facilitiesSubTab={facilitiesSubTab}
          setFacilitiesSubTab={setFacilitiesSubTab}
          ticketCount={userTickets.filter((t) => t.status !== 'Resolved').length}
          theme={theme}
          setTheme={setTheme}
          currentUser={currentUser}
          onLogout={() => setIsLogoutConfirmOpen(true)}
        />
      </div>

      {/* 3. Global Overlays & Modals */}
      {selectedTicket && (
        <TicketDetailModal
          ticket={selectedTicket}
          currentUser={currentUser}
          onClose={() => setSelectedTicket(null)}
          onAddReply={handleAddReply}
          onEditReply={handleEditReply}
          onDeleteReply={handleDeleteReply}
          onUpdateStatus={handleUpdateTicketStatus}
          onUpdatePriority={handleUpdateTicketPriority}
          onUpdateAssignee={handleUpdateTicketAssignee}
          onEditTicket={handleEditTicket}
          onDeleteTicket={handleDeleteTicket}
          teamMembers={teamMembers}
          currentUserRole={isQueueStaff ? 'support' : 'employee'}
          onAddAttachment={handleAddAttachment}
        />
      )}

      {selectedKbArticle && (
        <KbArticleModal
          article={selectedKbArticle}
          onClose={() => setSelectedKbArticle(null)}
          onNeedTicket={() => {
            setIsCreateTicketOpen(true);
          }}
        />
      )}

      <CreateTicketModal
        isOpen={isCreateTicketOpen}
        onClose={() => {
          setIsCreateTicketOpen(false);
          setCreateTicketPrefill(null);
        }}
        onCreateTicket={handleCreateTicket}
        currentUser={currentUser}
        teamMembers={teamMembers}
        initialData={createTicketPrefill}
      />

      <QuickSearchModal
        isOpen={isQuickSearchOpen}
        onClose={() => setIsQuickSearchOpen(false)}
        tickets={userTickets}
        cmsPages={cmsPages}
        articles={articles}
        banners={banners}
        onSelectTicket={handleSelectTicket}
        onNavigateToTab={(tab, subTab) => {
          setActiveTab(tab);
          if (subTab) setCmsSubTab(subTab);
        }}
      />

      {/* Logout Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isLogoutConfirmOpen}
        title="Sign Out Confirmation"
        message={`Are you sure you want to end your active session for ${currentUser?.name} (${currentUser?.roleTitle || currentUser?.role}) and sign out of the IT workstation?`}
        confirmText="Sign Out"
        cancelText="Stay Signed In"
        icon="logout"
        variant="warning"
        onConfirm={handleLogout}
        onCancel={() => setIsLogoutConfirmOpen(false)}
      />

      <WellnessBreakReminder />
      <GlobalVoiceAssistant
        onExecuteCommand={(intent) => {
          if (!intent) return;
          if (intent.action === 'set_theme' && intent.theme) {
            setTheme(intent.theme);
            showToast({ type: 'info', message: intent.reply || `Switched to ${intent.theme} mode` });
            return;
          }
          if (intent.action === 'open_create_ticket') {
            setIsCreateTicketOpen(true);
            return;
          }
          if (['open_create_job', 'create_work_order', 'facilities_export_snag', 'open_job', 'query_work_order', 'query_work_orders', 'prepare_quotation', 'edit_job', 'delete_job', 'open_create_client', 'open_create_cluster', 'open_create_building', 'open_create_unit', 'open_create_category'].includes(intent.action)) {
            setActiveTab('facilities');
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent('abc_voice_command', { detail: intent }));
            }, 80);
            return;
          }
          if (intent.action === 'open_create_staff') {
            setActiveTab('team');
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent('abc_voice_command', { detail: intent }));
            }, 80);
            return;
          }
          if (intent.action === 'navigate' && intent.tab) {
            setActiveTab(intent.tab);
            if (intent.subTab) {
              setTimeout(() => {
                window.dispatchEvent(new CustomEvent('abc_voice_command', { detail: intent }));
              }, 80);
            }
            return;
          }
          if (intent.action === 'close') {
            setSelectedTicket(null);
            setIsCreateTicketOpen(false);
            setIsQuickSearchOpen(false);
          }
        }}
      />
      <NotificationToast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
