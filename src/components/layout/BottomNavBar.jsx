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
  ChevronRight,
  Info,
} from 'lucide-react';
import { canAccessAppTab, getAllowedAppTabs, getAppAccessRole } from '../../utils/appAccess';
import { getProfileAvatar, handleProfileAvatarError } from '../../utils/defaultAvatar';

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
  const [showAbout, setShowAbout] = useState(false);

  const role = getAppAccessRole(currentUser);
  const allowedTabs = getAllowedAppTabs(currentUser);

  const getPrimaryTabs = () => {
    if (role === 'EMPLOYEE') {
      return [
        { id: 'portal', label: 'Helpdesk', icon: LifeBuoy },
        { id: 'tickets', label: 'Requests', icon: Ticket, badge: ticketCount },
      ];
    }
    if (role === 'CMS_EDITOR') {
      return [
        { id: 'cms', label: 'CMS', icon: Globe },
      ];
    }
    return [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'facilities', label: 'Facilities', icon: Building2 },
      { id: 'tickets', label: 'Tickets', icon: Ticket, badge: ticketCount },
    ].filter((tab) => allowedTabs.includes(tab.id));
  };

  const primaryTabs = getPrimaryTabs();
  const isMoreActive =
    showMore ||
    ['portal', 'cms', 'team', 'settings'].includes(activeTab) &&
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
          <div className="relative max-h-[82dvh] space-y-4 overflow-y-auto rounded-t-2xl border-t border-neutral-200 bg-white p-4 pb-safe shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
            <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto" />

            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={getProfileAvatar(currentUser?.avatar)}
                  alt=""
                  onError={handleProfileAvatarError}
                  className="h-12 w-12 shrink-0 rounded-full border border-neutral-200 object-cover dark:border-neutral-700"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-neutral-900 dark:text-white">{currentUser?.name || 'Workspace Menu'}</p>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-emerald-700 dark:text-emerald-400">{currentUser?.roleTitle || currentUser?.role || 'Team member'}</p>
                  <p className="truncate text-[10px] text-neutral-500">{currentUser?.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMore(false)}
                aria-label="Close menu"
                className="shrink-0 rounded-full bg-neutral-100 p-2 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {canAccessAppTab(currentUser, 'portal') && (
                <button
                  onClick={() => handleSelectTab('portal')}
                  className={`p-3 rounded-xl border text-left flex items-center gap-2.5 ${
                    activeTab === 'portal'
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                      : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50'
                  }`}
                >
                  <LifeBuoy className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold">Helpdesk &amp; Mail</span>
                </button>
              )}

              {canAccessAppTab(currentUser, 'cms') && (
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

              {canAccessAppTab(currentUser, 'team') && (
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

              {canAccessAppTab(currentUser, 'settings') && (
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

            </div>

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="flex w-full items-center justify-between rounded-xl border border-neutral-200 bg-white px-3.5 py-3 text-left transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800"
            >
              <span className="flex min-w-0 items-center gap-3">
                {theme === 'dark' ? <Sun className="h-5 w-5 shrink-0 text-amber-500" /> : <Moon className="h-5 w-5 shrink-0 text-indigo-500" />}
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-neutral-900 dark:text-white">{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                  <span className="mt-0.5 block text-[10px] text-neutral-500">Change display appearance</span>
                </span>
              </span>
              <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${theme === 'dark' ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-700'}`} aria-hidden="true">
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${theme === 'dark' ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
              </span>
            </button>

            {(canAccessAppTab(currentUser, 'portal') || canAccessAppTab(currentUser, 'tickets')) && (
              <button
                type="button"
                onClick={() => handleSelectTab(canAccessAppTab(currentUser, 'portal') ? 'portal' : 'tickets')}
                className="flex w-full items-center justify-between rounded-xl border border-neutral-200 bg-white px-3.5 py-3 text-left transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800"
              >
                <span className="flex items-center gap-3 text-xs font-semibold text-neutral-900 dark:text-white">
                  <LifeBuoy className="h-5 w-5 text-neutral-500" />
                  Help &amp; Support
                </span>
                <ChevronRight className="h-4 w-4 text-neutral-400" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAbout((value) => !value)}
              aria-expanded={showAbout}
              className="flex w-full items-center justify-between rounded-xl border border-neutral-200 bg-white px-3.5 py-3 text-left transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800"
            >
              <span className="flex items-center gap-3 text-xs font-semibold text-neutral-900 dark:text-white">
                <Info className="h-5 w-5 text-neutral-500" />
                About
              </span>
              <ChevronRight className={`h-4 w-4 text-neutral-400 transition-transform ${showAbout ? 'rotate-90' : ''}`} />
            </button>
            {showAbout && (
              <div className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-950">
                <img src="/logo.png" alt="Al Bazzam" className="h-10 w-16 shrink-0 object-contain" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-neutral-900 dark:text-white">Al Bazzam Facilities Management Group</p>
                  <p className="mt-0.5 text-[10px] text-neutral-500">Facilities operations and incident management console.</p>
                </div>
              </div>
            )}

            <button
              type="button"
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
