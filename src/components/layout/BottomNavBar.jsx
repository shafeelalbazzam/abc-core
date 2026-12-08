import React, { useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  Ticket,
  MoreHorizontal,
  Globe,
  Users,
  Settings,
  Sun,
  Moon,
  LogOut,
  LifeBuoy,
  X,
  Briefcase,
  Handshake,
  Wrench,
} from 'lucide-react';

export default function BottomNavBar({
  activeTab,
  setActiveTab,
  cmsSubTab,
  setCmsSubTab,
  ticketCount = 0,
  theme,
  setTheme,
  currentUser,
  onLogout,
}) {
  const [showMore, setShowMore] = useState(false);

  const role = currentUser?.role || 'employee';
  const userDept = (currentUser?.department || '').toLowerCase().trim();
  const userRole = (currentUser?.role || '').toLowerCase().trim();
  const userEmail = (currentUser?.email || '').toLowerCase().trim();

  const isAdmin =
    role === 'admin' ||
    userRole === 'admin' ||
    userRole.includes('admin') ||
    userEmail.startsWith('admin@');

  const isITDepartment =
    userDept === 'it' ||
    userDept === 'it department' ||
    userDept.includes('it department') ||
    userDept.startsWith('it') ||
    userRole.includes('site engineer') ||
    userRole.includes('it') ||
    userRole.includes('admin') ||
    userRole === 'it_support';

  const getPrimaryTabs = () => {
    if (role === 'employee' && !isITDepartment) {
      return [
        { id: 'portal', label: 'Helpdesk', icon: LifeBuoy },
        { id: 'tickets', label: 'Requests', icon: Ticket, badge: ticketCount },
        { id: 'facilities', label: 'Facilities', icon: Building2 },
      ];
    }
    if (role === 'cms_editor' && !isITDepartment) {
      return [
        { id: 'cms', label: 'CMS', icon: Globe },
        { id: 'facilities', label: 'Facilities', icon: Building2 },
      ];
    }
    return [
      { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
      { id: 'facilities', label: 'Facilities', icon: Building2 },
      { id: 'tickets', label: 'Tickets', icon: Ticket, badge: ticketCount },
    ];
  };

  const primaryTabs = getPrimaryTabs();
  const isMoreActive =
    showMore ||
    ['cms', 'team', 'settings'].includes(activeTab) &&
      !primaryTabs.some((t) => t.id === activeTab);

  const handleSelectTab = (id) => {
    setActiveTab(id);
    setShowMore(false);
  };

  return (
    <>
      {/* Mobile "More" Bottom Sheet */}
      {showMore && (
        <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setShowMore(false)}
          />
          <div className="relative bg-white dark:bg-neutral-900 rounded-t-2xl border-t border-neutral-200 dark:border-neutral-800 p-4 pb-safe shadow-2xl space-y-4 max-h-[82dvh] overflow-y-auto">
            <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto" />

            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-neutral-900 dark:text-white">
                  {currentUser?.name || 'Workspace Menu'}
                </p>
                <p className="text-[11px] text-neutral-500">
                  {currentUser?.email || currentUser?.role}
                </p>
              </div>
              <button
                onClick={() => setShowMore(false)}
                className="p-2 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {(isITDepartment || role === 'cms_editor') && (
                <>
                  <button
                    onClick={() => {
                      setActiveTab('cms');
                      setCmsSubTab?.('services');
                      setShowMore(false);
                    }}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2.5 ${
                      activeTab === 'cms' && cmsSubTab === 'services'
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50'
                    }`}
                  >
                    <Wrench className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold">CMS Services</span>
                  </button>

                  <button
                    onClick={() => {
                      setActiveTab('cms');
                      setCmsSubTab?.('careers');
                      setShowMore(false);
                    }}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2.5 ${
                      activeTab === 'cms' && cmsSubTab === 'careers'
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50'
                    }`}
                  >
                    <Briefcase className="w-4 h-4 text-blue-600 shrink-0" />
                    <span className="font-semibold">CMS Careers</span>
                  </button>

                  <button
                    onClick={() => {
                      setActiveTab('cms');
                      setCmsSubTab?.('partners');
                      setShowMore(false);
                    }}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2.5 ${
                      activeTab === 'cms' && cmsSubTab === 'partners'
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50'
                    }`}
                  >
                    <Handshake className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="font-semibold">CMS Partners</span>
                  </button>
                </>
              )}

              {isITDepartment && (
                <button
                  onClick={() => handleSelectTab('team')}
                  className={`p-3 rounded-xl border text-left flex items-center gap-2.5 ${
                    activeTab === 'team'
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                      : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50'
                  }`}
                >
                  <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="font-semibold">Team Directory</span>
                </button>
              )}

              {isAdmin && (
                <button
                  onClick={() => handleSelectTab('settings')}
                  className={`p-3 rounded-xl border text-left flex items-center gap-2.5 ${
                    activeTab === 'settings'
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                      : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50'
                  }`}
                >
                  <Settings className="w-4 h-4 text-purple-600 shrink-0" />
                  <span className="font-semibold">Settings &amp; AI</span>
                </button>
              )}

              <button
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50 text-left flex items-center gap-2.5"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                ) : (
                  <Moon className="w-4 h-4 text-indigo-500 shrink-0" />
                )}
                <span className="font-semibold">
                  {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                </span>
              </button>
            </div>

            <button
              onClick={() => {
                setShowMore(false);
                onLogout?.();
              }}
              className="w-full py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {/* Fixed Bottom Navigation Bar (iOS & Android Mobile View) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden shrink-0 w-full bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md border-t border-neutral-200 dark:border-neutral-800 pb-safe z-40"
      >
        <div className="flex items-center justify-around h-16 px-2">
          {primaryTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id && !showMore;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`relative flex-1 flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors ${
                  isActive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-neutral-500 dark:text-neutral-400 active:scale-95'
                }`}
              >
                <div
                  className={`px-3.5 py-1 rounded-full transition-colors ${
                    isActive ? 'bg-emerald-500/15 dark:bg-emerald-500/20' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-semibold leading-none">
                  {tab.label}
                </span>
                {tab.badge > 0 && (
                  <span className="absolute top-1 right-1/4 translate-x-2 px-1.5 min-w-[16px] h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            className={`relative flex-1 flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors ${
              isMoreActive
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-neutral-500 dark:text-neutral-400 active:scale-95'
            }`}
          >
            <div
              className={`px-3.5 py-1 rounded-full transition-colors ${
                isMoreActive ? 'bg-emerald-500/15 dark:bg-emerald-500/20' : ''
              }`}
            >
              <MoreHorizontal className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-semibold leading-none">More</span>
          </button>
        </div>
      </nav>
    </>
  );
}
