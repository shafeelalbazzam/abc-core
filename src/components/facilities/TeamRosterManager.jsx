import React, { useState } from 'react';
import {
  Users,
  UserCheck,
  UserPlus,
  Phone,
  Mail,
  Wrench,
  ShieldCheck,
  Edit2,
  Trash2,
  Plus,
  X,
  Check,
  Activity,
  RefreshCw,
  Database,
} from 'lucide-react';
import {
  syncUserRoleToSupabase,
  deleteUserRoleFromSupabase,
} from '../../services/facilitiesService';
import { useConfirmDialog } from '../../utils/useConfirmDialog';

export default function TeamRosterManager({
  supervisors = [],
  coworkers = [],
  onUpdateSupervisors,
  onUpdateCoworkers,
  onRefreshFromSupabase,
  onShowToast,
}) {
  const { confirm, dialog } = useConfirmDialog();
  const [activeTab, setActiveTab] = useState('supervisors'); // 'supervisors' | 'coworkers'
  const [isSyncing, setIsSyncing] = useState(false);

  // Modal / Form States
  const [showAddSupervisor, setShowAddSupervisor] = useState(false);
  const [editingSupervisor, setEditingSupervisor] = useState(null);
  const [supForm, setSupForm] = useState({
    name: '',
    username: '',
    role: 'ENGINEER',
    title: 'Lead Operations & Site Engineer',
    phone: '',
    email: '',
    specialty: 'HVAC & Mechanical Systems',
    status: 'Available',
  });

  const [showAddCoworker, setShowAddCoworker] = useState(false);
  const [editingCoworker, setEditingCoworker] = useState(null);
  const [cwForm, setCwForm] = useState({
    name: '',
    username: '',
    role: 'COWORKER',
    phone: '',
    trade: 'General Facilities Tech',
    status: 'On Duty',
  });

  // ================= SUPERVISOR ACTIONS (DIRECT DATABASE) =================
  const handleOpenAddSupervisor = () => {
    setEditingSupervisor(null);
    setSupForm({
      name: '',
      username: '',
      role: 'ENGINEER',
      title: 'Lead Operations & Site Engineer',
      phone: '',
      email: '',
      specialty: 'HVAC & Mechanical Systems',
      status: 'Available',
    });
    setShowAddSupervisor(true);
  };

  const handleOpenEditSupervisor = (s) => {
    setEditingSupervisor(s);
    setSupForm({
      name: s.name,
      username: s.username || '',
      role: s.role || 'ENGINEER',
      title: s.title || 'Lead Operations & Site Engineer',
      phone: s.phone || '',
      email: s.email || '',
      specialty: s.specialty || 'HVAC & Mechanical Systems',
      status: s.status || 'Available',
    });
    setShowAddSupervisor(true);
  };

  const handleSaveSupervisor = async (e) => {
    e.preventDefault();
    if (!supForm.name.trim()) return;

    setIsSyncing(true);
    if (editingSupervisor) {
      const updated = {
        ...editingSupervisor,
        name: supForm.name.trim(),
        username: supForm.username.trim().replace(/^@/, ''),
        role: supForm.role || 'ENGINEER',
        title: supForm.title.trim(),
        phone: supForm.phone.trim(),
        email: supForm.email.trim(),
        specialty: supForm.specialty,
        status: supForm.status,
      };

      const res = await syncUserRoleToSupabase(updated, updated.role);
      if (res.success) {
        const next = supervisors.map((s) => (s.id === updated.id ? updated : s));
        onUpdateSupervisors(next);
        onShowToast?.(`Supervisor "${updated.name}" updated in database`, 'success');
        setShowAddSupervisor(false);
      } else {
        onShowToast?.(`Database update failed: ${res.error || 'Check Supabase table'}`, 'error');
      }
    } else {
      const newSup = {
        name: supForm.name.trim(),
        username: supForm.username.trim().replace(/^@/, ''),
        role: supForm.role || 'ENGINEER',
        title: supForm.title.trim(),
        phone: supForm.phone.trim(),
        email: supForm.email.trim(),
        specialty: supForm.specialty,
        status: supForm.status,
      };

      const res = await syncUserRoleToSupabase(newSup, newSup.role);
      if (res.success) {
        newSup.id = String(res.userId);
        newSup.userId = res.userId;
        const next = [...supervisors, newSup];
        onUpdateSupervisors(next);
        onShowToast?.(`Lead Engineer "${newSup.name}" saved directly to database`, 'success');
        setShowAddSupervisor(false);
      } else {
        onShowToast?.(`Database save failed: ${res.error || 'Check Supabase table'}`, 'error');
      }
    }
    setIsSyncing(false);
  };

  const handleToggleSupervisorStatus = async (supId) => {
    const statusCycle = {
      Available: 'On Site',
      'On Site': 'Busy',
      Busy: 'Available',
    };
    const s = supervisors.find((x) => x.id === supId);
    if (!s) return;

    const nextStatus = statusCycle[s.status] || 'Available';
    const updated = { ...s, status: nextStatus };
    const next = supervisors.map((item) => (item.id === supId ? updated : item));
    onUpdateSupervisors(next);
    onShowToast?.(`${s.name} is now ${nextStatus}`, 'info');

    await syncUserRoleToSupabase(updated, updated.role || 'ENGINEER');
  };

  const handleDeleteSupervisor = async (supId) => {
    const target = supervisors.find((s) => s.id === supId);
    const confirmed = await confirm({
      title: 'Delete supervisor?',
      message: `Delete supervisor "${target?.name}" from the Supabase database?`,
      confirmText: 'Delete supervisor',
      variant: 'danger',
      icon: 'trash',
    });
    if (!confirmed) return;

    setIsSyncing(true);
    const res = await deleteUserRoleFromSupabase(target || supId);
    if (res.success) {
      const next = supervisors.filter((s) => s.id !== supId);
      onUpdateSupervisors(next);
      onShowToast?.(`Supervisor "${target?.name}" deleted from database`, 'info');
    } else {
      onShowToast?.(`Failed to delete from database: ${res.error || 'Check connection'}`, 'error');
    }
    setIsSyncing(false);
  };

  // ================= COWORKER ACTIONS (DIRECT DATABASE) =================
  const handleOpenAddCoworker = () => {
    setEditingCoworker(null);
    setCwForm({
      name: '',
      username: '',
      role: 'COWORKER',
      phone: '',
      trade: 'General Facilities Tech',
      status: 'On Duty',
    });
    setShowAddCoworker(true);
  };

  const handleOpenEditCoworker = (cw) => {
    setEditingCoworker(cw);
    setCwForm({
      name: cw.name,
      username: cw.username || '',
      role: cw.role || 'COWORKER',
      phone: cw.phone || '',
      trade: cw.trade || 'General Facilities Tech',
      status: cw.status || 'On Duty',
    });
    setShowAddCoworker(true);
  };

  const handleSaveCoworker = async (e) => {
    e.preventDefault();
    if (!cwForm.name.trim()) return;

    setIsSyncing(true);
    if (editingCoworker) {
      const updated = {
        ...editingCoworker,
        name: cwForm.name.trim(),
        username: cwForm.username.trim().replace(/^@/, ''),
        role: cwForm.role || 'COWORKER',
        phone: cwForm.phone.trim(),
        trade: cwForm.trade.trim(),
        status: cwForm.status,
      };

      const res = await syncUserRoleToSupabase(updated, updated.role);
      if (res.success) {
        const next = coworkers.map((c) => (c.id === updated.id ? updated : c));
        onUpdateCoworkers(next);
        onShowToast?.(`Technician "${updated.name}" updated in database`, 'success');
        setShowAddCoworker(false);
      } else {
        onShowToast?.(`Database update failed: ${res.error || 'Check Supabase table'}`, 'error');
      }
    } else {
      const newCw = {
        name: cwForm.name.trim(),
        username: cwForm.username.trim().replace(/^@/, ''),
        role: cwForm.role || 'COWORKER',
        phone: cwForm.phone.trim(),
        trade: cwForm.trade.trim(),
        status: cwForm.status,
      };

      const res = await syncUserRoleToSupabase(newCw, newCw.role);
      if (res.success) {
        newCw.id = String(res.userId);
        newCw.userId = res.userId;
        const next = [...coworkers, newCw];
        onUpdateCoworkers(next);
        onShowToast?.(`Field Technician "${newCw.name}" saved directly to database`, 'success');
        setShowAddCoworker(false);
      } else {
        onShowToast?.(`Database save failed: ${res.error || 'Check Supabase table'}`, 'error');
      }
    }
    setIsSyncing(false);
  };

  const handleToggleCoworkerStatus = async (cwId) => {
    const statusCycle = {
      'On Duty': 'Available',
      Available: 'On Leave',
      'On Leave': 'On Duty',
    };
    const c = coworkers.find((x) => x.id === cwId);
    if (!c) return;

    const nextStatus = statusCycle[c.status] || 'On Duty';
    const updated = { ...c, status: nextStatus };
    const next = coworkers.map((item) => (item.id === cwId ? updated : item));
    onUpdateCoworkers(next);
    onShowToast?.(`${c.name} is now ${nextStatus}`, 'info');

    await syncUserRoleToSupabase(updated, updated.role || 'COWORKER');
  };

  const handleDeleteCoworker = async (cwId) => {
    const target = coworkers.find((c) => c.id === cwId);
    const confirmed = await confirm({
      title: 'Delete technician?',
      message: `Delete technician "${target?.name}" from the Supabase database?`,
      confirmText: 'Delete technician',
      variant: 'danger',
      icon: 'trash',
    });
    if (!confirmed) return;

    setIsSyncing(true);
    const res = await deleteUserRoleFromSupabase(target || cwId);
    if (res.success) {
      const next = coworkers.filter((c) => c.id !== cwId);
      onUpdateCoworkers(next);
      onShowToast?.(`Technician "${target?.name}" deleted from database`, 'info');
    } else {
      onShowToast?.(`Failed to delete from database: ${res.error || 'Check connection'}`, 'error');
    }
    setIsSyncing(false);
  };

  return (
    <div className="space-y-4">
      {/* Top Header & Sub-Tabs */}
      <div className="p-4 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab('supervisors')}
            className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-colors flex items-center gap-2 ${activeTab === 'supervisors'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
              }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Lead Site Engineers & Supervisors ({supervisors.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('coworkers')}
            className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-colors flex items-center gap-2 ${activeTab === 'coworkers'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
              }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Field Technicians & Coworkers ({coworkers.length})</span>
          </button>

          {/* Database indicator */}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono text-[11px] border border-emerald-500/20">
            <Database className="w-3 h-3" />
            <span>Direct Database Mode: user_roles</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          {onRefreshFromSupabase && (
            <button
              onClick={onRefreshFromSupabase}
              disabled={isSyncing}
              className="px-3 py-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-bold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
              title="Refresh personnel directly from Supabase user_roles"
            >
              <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Refresh from DB</span>
            </button>
          )}

          {activeTab === 'supervisors' ? (
            <button
              onClick={handleOpenAddSupervisor}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Lead Engineer</span>
            </button>
          ) : (
            <button
              onClick={handleOpenAddCoworker}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Technician</span>
            </button>
          )}
        </div>
      </div>

      {/* ================= 1. SUPERVISORS VIEW ================= */}
      {activeTab === 'supervisors' && (
        <>
          {supervisors.length === 0 ? (
            <div className="p-12 border-2 border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl text-center space-y-3 bg-white dark:bg-neutral-900/50">
              <ShieldCheck className="w-10 h-10 text-neutral-400 mx-auto" />
              <h4 className="font-bold text-neutral-800 dark:text-neutral-200 text-sm">
                No Supervisors Found in Database
              </h4>
              <p className="text-xs text-neutral-500 max-w-md mx-auto">
                No supervisory personnel currently exist in the <code className="font-mono text-blue-600">user_roles</code> table. Register an engineer or supervisor to add them directly to the database.
              </p>
              <button
                onClick={handleOpenAddSupervisor}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add First Lead Engineer</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {supervisors.map((s) => (
                <div
                  key={s.id}
                  className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3 shadow-sm text-xs relative"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-neutral-900 dark:text-white text-sm block">
                        {s.name}
                      </span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400">
                          {s.role || 'ENGINEER'}
                        </span>
                        {s.username && (
                          <span className="text-[10px] font-mono text-neutral-400">
                            @{s.username}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleOpenEditSupervisor(s)}
                        className="p-1 rounded text-neutral-400 hover:text-blue-600 transition-colors"
                        title="Edit in DB"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => handleDeleteSupervisor(s.id)}
                        className="p-1 rounded text-neutral-400 hover:text-rose-500 transition-colors"
                        title="Delete from DB"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold block">
                      {s.title}
                    </span>
                    <span className="text-neutral-500 font-mono text-[11px] block mt-0.5">
                      Specialty: {s.specialty}
                    </span>
                  </div>

                  {/* Status Toggle Button */}
                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
                    <span className="text-neutral-400 font-mono text-[10px]">Duty Status:</span>
                    <button
                      type="button"
                      onClick={() => handleToggleSupervisorStatus(s.id)}
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer ${s.status === 'Available'
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                        : s.status === 'On Site'
                          ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                        }`}
                      title="Click to toggle status (Available ➔ On Site ➔ Busy)"
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${s.status === 'Available'
                          ? 'bg-emerald-500'
                          : s.status === 'On Site'
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                          }`}
                      />
                      <span>{s.status}</span>
                    </button>
                  </div>

                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-1 text-neutral-600 dark:text-neutral-400 text-[11px]">
                    {s.phone && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3 h-3 text-neutral-400" />
                        <span className="font-mono">{s.phone}</span>
                      </div>
                    )}
                    {s.email && (
                      <div className="flex items-center gap-1.5 truncate">
                        <Mail className="w-3 h-3 text-neutral-400" />
                        <span className="truncate">{s.email}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ================= 2. COWORKERS VIEW ================= */}
      {activeTab === 'coworkers' && (
        <>
          {coworkers.length === 0 ? (
            <div className="p-12 border-2 border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl text-center space-y-3 bg-white dark:bg-neutral-900/50">
              <Wrench className="w-10 h-10 text-neutral-400 mx-auto" />
              <h4 className="font-bold text-neutral-800 dark:text-neutral-200 text-sm">
                No Technicians Found in Database
              </h4>
              <p className="text-xs text-neutral-500 max-w-md mx-auto">
                No field technicians currently exist in the <code className="font-mono text-blue-600">user_roles</code> table. Register a technician to add them directly to the database.
              </p>
              <button
                onClick={handleOpenAddCoworker}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add First Technician</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {coworkers.map((cw) => (
                <div
                  key={cw.id}
                  className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3 shadow-sm text-xs relative"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-neutral-900 dark:text-white text-sm block">
                        {cw.name}
                      </span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                          {cw.role || 'COWORKER'}
                        </span>
                        {cw.username && (
                          <span className="text-[10px] font-mono text-neutral-400">
                            @{cw.username}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleOpenEditCoworker(cw)}
                        className="p-1 rounded text-neutral-400 hover:text-blue-600 transition-colors"
                        title="Edit in DB"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => handleDeleteCoworker(cw.id)}
                        className="p-1 rounded text-neutral-400 hover:text-rose-500 transition-colors"
                        title="Delete from DB"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="text-[11px] text-neutral-500 font-mono block">
                      Trade: <strong className="text-neutral-800 dark:text-neutral-200">{cw.trade}</strong>
                    </span>
                  </div>

                  {/* Status Toggle Button */}
                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
                    <span className="text-neutral-400 font-mono text-[10px]">Duty Status:</span>
                    <button
                      type="button"
                      onClick={() => handleToggleCoworkerStatus(cw.id)}
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer ${cw.status === 'On Duty'
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                        : cw.status === 'Available'
                          ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                          : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                        }`}
                      title="Click to toggle status (On Duty ➔ Available ➔ On Leave)"
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${cw.status === 'On Duty'
                          ? 'bg-emerald-500'
                          : cw.status === 'Available'
                            ? 'bg-blue-500'
                            : 'bg-neutral-400'
                          }`}
                      />
                      <span>{cw.status}</span>
                    </button>
                  </div>

                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400 text-[11px]">
                    <Phone className="w-3 h-3 text-neutral-400" />
                    <span className="font-mono">{cw.phone || '-'}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ================= MODAL: ADD / EDIT SUPERVISOR ================= */}
      {showAddSupervisor && (
        <div className="fixed inset-0 z-50 bg-neutral-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSupervisor}
            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="font-bold text-sm text-neutral-900 dark:text-white">
                {editingSupervisor ? 'Edit Lead Engineer (Direct DB)' : 'Add Lead Engineer Directly to Database'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddSupervisor(false)}
                className="text-neutral-400 hover:text-neutral-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Full Name:</label>
              <input
                type="text"
                placeholder="e.g. Eng. Tariq Mansoor"
                value={supForm.name}
                onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Telegram Username:</label>
                <input
                  type="text"
                  placeholder="e.g. tariq_eng"
                  value={supForm.username}
                  onChange={(e) => setSupForm({ ...supForm, username: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-neutral-500 font-mono mb-1">System Role:</label>
                <select
                  value={supForm.role}
                  onChange={(e) => setSupForm({ ...supForm, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono"
                >
                  <option value="ENGINEER">ENGINEER</option>
                  <option value="SUPERVISOR">SUPERVISOR</option>
                  <option value="MANAGER">MANAGER</option>
                  <option value="COORDINATOR">COORDINATOR</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Position / Title:</label>
              <input
                type="text"
                value={supForm.title}
                onChange={(e) => setSupForm({ ...supForm, title: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Phone Number:</label>
                <input
                  type="text"
                  placeholder="+971 50..."
                  value={supForm.phone}
                  onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Status:</label>
                <select
                  value={supForm.status}
                  onChange={(e) => setSupForm({ ...supForm, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
                >
                  <option value="Available">Available</option>
                  <option value="On Site">On Site</option>
                  <option value="Busy">Busy</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Specialty & Domain:</label>
              <select
                value={supForm.specialty}
                onChange={(e) => setSupForm({ ...supForm, specialty: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
              >
                <option value="HVAC & Mechanical Systems">HVAC & Mechanical Systems</option>
                <option value="Plumbing & Drainage">Plumbing & Drainage</option>
                <option value="Electrical & Power Infrastructure">
                  Electrical & Power Infrastructure
                </option>
                <option value="Civil & General Maintenance">Civil & General Maintenance</option>
                <option value="Fire Alarm & Life Safety">Fire Alarm & Life Safety</option>
              </select>
            </div>
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Corporate Email:</label>
              <input
                type="email"
                placeholder="engineer@al-bazzam.ae"
                value={supForm.email}
                onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddSupervisor(false)}
                disabled={isSyncing}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSyncing}
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50"
              >
                {isSyncing ? 'Writing to DB...' : editingSupervisor ? 'Update in DB' : 'Save Directly to DB'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL: ADD / EDIT COWORKER ================= */}
      {showAddCoworker && (
        <div className="fixed inset-0 z-50 bg-neutral-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCoworker}
            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="font-bold text-sm text-neutral-900 dark:text-white">
                {editingCoworker ? 'Edit Field Technician (Direct DB)' : 'Add Field Technician Directly to Database'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddCoworker(false)}
                className="text-neutral-400 hover:text-neutral-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Technician Name:</label>
              <input
                type="text"
                placeholder="e.g. Masmi Khan"
                value={cwForm.name}
                onChange={(e) => setCwForm({ ...cwForm, name: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Telegram Username:</label>
                <input
                  type="text"
                  placeholder="e.g. masmi_tech"
                  value={cwForm.username}
                  onChange={(e) => setCwForm({ ...cwForm, username: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Role:</label>
                <select
                  value={cwForm.role}
                  onChange={(e) => setCwForm({ ...cwForm, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono"
                >
                  <option value="COWORKER">COWORKER</option>
                  <option value="TECHNICIAN">TECHNICIAN</option>
                  <option value="STAFF">STAFF</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Trade Specialization:</label>
              <input
                type="text"
                placeholder="e.g. Senior Plumbing Tech, AC Technician..."
                value={cwForm.trade}
                onChange={(e) => setCwForm({ ...cwForm, trade: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Phone Number:</label>
                <input
                  type="text"
                  placeholder="+971 50..."
                  value={cwForm.phone}
                  onChange={(e) => setCwForm({ ...cwForm, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Status:</label>
                <select
                  value={cwForm.status}
                  onChange={(e) => setCwForm({ ...cwForm, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
                >
                  <option value="On Duty">On Duty</option>
                  <option value="Available">Available</option>
                  <option value="On Leave">On Leave</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddCoworker(false)}
                disabled={isSyncing}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSyncing}
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50"
              >
                {isSyncing ? 'Writing to DB...' : editingCoworker ? 'Update in DB' : 'Save Directly to DB'}
              </button>
            </div>
          </form>
        </div>
      )}
      {dialog}
    </div>
  );
}
