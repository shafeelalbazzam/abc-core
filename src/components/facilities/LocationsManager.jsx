import React, { useState, useEffect, useRef } from 'react';
import {
  Building2,
  MapPin,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Search,
  Filter,
  Users,
  ShieldCheck,
  Layers,
  Phone,
  Mail,
  Home,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  syncClusterToSupabase,
  deleteClusterFromSupabase,
  syncBuildingToSupabase,
  deleteBuildingFromSupabase,
  syncFlatToSupabase,
  deleteFlatFromSupabase,
  syncCommonAreaToSupabase,
  deleteCommonAreaFromSupabase,
  COMMON_AREA_SECTIONS as COMMON_AREA_SUGGESTIONS,
} from '../../services/facilitiesService';
import { useConfirmDialog } from '../../utils/useConfirmDialog';
import { SearchableCombobox } from './CreateJobModal';

export default function LocationsManager({
  clusters,
  buildings,
  units,
  clients = [],
  commonAreas,
  supervisors,
  onUpdateClusters,
  onUpdateBuildings,
  onUpdateUnits,
  onUpdateCommonAreas,
  onShowToast,
}) {
  const { confirm, dialog } = useConfirmDialog();
  const [activeSubTab, setActiveSubTab] = useState('clusters'); // clusters -> buildings -> units -> common areas
  const [searchQuery, setSearchQuery] = useState('');
  const siteLeads = supervisors.filter((staff) => {
    const role = String(staff.role || '').toUpperCase().replace(/[\s_-]+/g, '');
    const title = String(staff.title || staff.roleTitle || '').toUpperCase().replace(/[\s_-]+/g, '');
    return (
      role.includes('ENGINEER') ||
      role.includes('SUPERVISOR') ||
      title.includes('ENGINEER') ||
      title.includes('SUPERVISOR')
    );
  });

  // Modal / Form States
  const [showAddCluster, setShowAddCluster] = useState(false);
  const [editingCluster, setEditingCluster] = useState(null);
  const [newCluster, setNewCluster] = useState({ name: '', code: '' });

  const [showAddBuilding, setShowAddBuilding] = useState(false);
  const [editingBuilding, setEditingBuilding] = useState(null);
  const [bldForm, setBldForm] = useState({
    clusterId: clusters[0]?.id || '',
    buildingNumber: '',
    name: '',
    supervisorId: siteLeads[0]?.id || '',
  });

  const [showAddUnit, setShowAddUnit] = useState(false);
  const [editingUnit, setEditingUnit] = useState(null);
  const [unitForm, setUnitForm] = useState({
    buildingId: buildings[0]?.id || '',
    unitNumber: '',
    clientId: '',
    clientName: '',
    clientPhone: '',
    clientEmail: '',
    contractType: 'AMC',
  });

  const [newCommonArea, setNewCommonArea] = useState('');
  const [editingArea, setEditingArea] = useState(null);
  const [editingAreaValue, setEditingAreaValue] = useState('');
  const clusterFormRef = useRef(null);
  const buildingFormRef = useRef(null);
  const unitFormRef = useRef(null);

  useEffect(() => {
    const onVoiceCommand = (e) => {
      const intent = e?.detail;
      if (!intent) return;
      if (intent.action === 'open_create_cluster') {
        handleOpenAddCluster();
      } else if (intent.action === 'open_create_building') {
        handleOpenAddBuilding();
      } else if (intent.action === 'open_create_unit') {
        handleOpenAddUnit();
      } else if (intent.action === 'fill_form' && intent.fields) {
        const f = intent.fields;
        if (showAddCluster) {
          setNewCluster((prev) => ({
            ...prev,
            ...(f.name ? { name: f.name } : {}),
            ...(f.code ? { code: f.code.toUpperCase() } : {}),
          }));
        } else if (showAddBuilding) {
          setBldForm((prev) => ({
            ...prev,
            ...(f.name ? { name: f.name } : {}),
            ...(f.code || f.flatNumber ? { buildingNumber: f.code || f.flatNumber } : {}),
          }));
        } else if (showAddUnit) {
          setUnitForm((prev) => ({
            ...prev,
            ...(f.flatNumber || f.code ? { unitNumber: f.flatNumber || f.code } : {}),
            ...(f.clientName || f.name ? { clientId: '', clientName: f.clientName || f.name } : {}),
            ...(f.phone || f.clientPhone ? { clientPhone: f.phone || f.clientPhone } : {}),
            ...(f.email || f.clientEmail ? { clientEmail: f.email || f.clientEmail } : {}),
          }));
        }
      } else if (intent.action === 'submit_form') {
        if (showAddCluster) clusterFormRef.current?.requestSubmit();
        else if (showAddBuilding) buildingFormRef.current?.requestSubmit();
        else if (showAddUnit) unitFormRef.current?.requestSubmit();
      }
    };
    window.addEventListener('abc_voice_command', onVoiceCommand);
    return () => window.removeEventListener('abc_voice_command', onVoiceCommand);
  }, [showAddCluster, showAddBuilding, showAddUnit]);

  // ================= CLUSTER ACTIONS =================
  const handleOpenAddCluster = () => {
    setEditingCluster(null);
    setNewCluster({ name: '', code: '' });
    setShowAddCluster(true);
  };

  const handleOpenEditCluster = (cluster) => {
    setEditingCluster(cluster);
    setNewCluster({ name: cluster.name || '', code: cluster.code || '' });
    setShowAddCluster(true);
  };

  const handleSaveCluster = async (e) => {
    e.preventDefault();
    if (!newCluster.name.trim() || !newCluster.code.trim()) return;

    const item = editingCluster
      ? {
          ...editingCluster,
          name: newCluster.name.trim(),
          code: newCluster.code.trim().toUpperCase(),
        }
      : {
          id: `cluster_${Date.now()}`,
          name: newCluster.name.trim(),
          code: newCluster.code.trim().toUpperCase(),
          isActive: true,
        };

    const sync = await syncClusterToSupabase(item);
    if (!sync.success && !sync.localOnly) {
      onShowToast?.(`Cluster was not saved: ${sync.error || 'Supabase rejected the request.'}`, 'error');
      return;
    }

    const next = editingCluster
      ? clusters.map((c) => (c.id === item.id ? item : c))
      : [...clusters, item];
    onUpdateClusters(next);
    onShowToast?.(
      sync.success
        ? `Cluster "${item.name}" ${editingCluster ? 'updated' : 'created'}`
        : `Cluster "${item.name}" saved on this device only.`,
      sync.success ? 'success' : 'warning'
    );

    setNewCluster({ name: '', code: '' });
    setEditingCluster(null);
    setShowAddCluster(false);
  };

  const handleDeleteCluster = async (clusterId) => {
    if (clusters.length <= 1) {
      onShowToast?.('At least one cluster must remain.', 'error');
      return;
    }
    const target = clusters.find((c) => c.id === clusterId);
    const confirmed = await confirm({
      title: 'Delete cluster?',
      message: `Delete cluster "${target?.name}"?`,
      confirmText: 'Delete cluster',
      variant: 'danger',
      icon: 'trash',
    });
    if (!confirmed) return;

    const next = clusters.filter((c) => c.id !== clusterId);
    onUpdateClusters(next);
    deleteClusterFromSupabase(clusterId);
    onShowToast?.(`Cluster deleted`, 'info');
  };

  // ================= BUILDING ACTIONS =================
  const handleOpenAddBuilding = () => {
    if (clusters.length === 0) {
      onShowToast?.('Create a cluster before adding a building.', 'warning');
      setActiveSubTab('clusters');
      return;
    }
    setEditingBuilding(null);
    setBldForm({
      clusterId: clusters[0]?.id || '',
      buildingNumber: '',
      name: '',
      supervisorId: siteLeads[0]?.id || '',
    });
    setShowAddBuilding(true);
  };

  const handleOpenEditBuilding = (bld) => {
    setEditingBuilding(bld);
    setBldForm({
      clusterId: bld.clusterId,
      buildingNumber: bld.buildingNumber,
      name: bld.name,
      supervisorId: bld.supervisorId || siteLeads[0]?.id || '',
    });
    setShowAddBuilding(true);
  };

  const handleSaveBuilding = async (e) => {
    e.preventDefault();
    if (!bldForm.clusterId || !bldForm.name.trim() || !bldForm.buildingNumber.trim()) {
      onShowToast?.('Select a cluster and enter the building name and code.', 'warning');
      return;
    }

    const supervisor = siteLeads.find((s) => String(s.id) === String(bldForm.supervisorId));
    const cluster = clusters.find((c) => String(c.id) === String(bldForm.clusterId));

    if (editingBuilding) {
      const updated = {
        ...editingBuilding,
        clusterId: bldForm.clusterId,
        clusterName: cluster?.name || '',
        clusterCode: cluster?.code || '',
        buildingNumber: bldForm.buildingNumber.trim(),
        name: bldForm.name.trim(),
        supervisorId: bldForm.supervisorId,
        supervisorName: supervisor?.name || 'Not assigned',
      };
      const next = buildings.map((b) => (b.id === updated.id ? updated : b));
      const sync = await syncBuildingToSupabase(updated);
      if (!sync.success && !sync.localOnly) {
        onShowToast?.(`Building was not saved: ${sync.error || 'Supabase rejected the request.'}`, 'error');
        return;
      }
      onUpdateBuildings(next);
      onShowToast?.(
        sync.success ? `Building "${updated.name}" updated` : `Building "${updated.name}" updated on this device only.`,
        sync.success ? 'success' : 'warning'
      );
    } else {
      const newBld = {
        id: `bld_${Date.now()}`,
        clusterId: bldForm.clusterId,
        clusterName: cluster?.name || '',
        clusterCode: cluster?.code || '',
        buildingNumber: bldForm.buildingNumber.trim(),
        name: bldForm.name.trim(),
        supervisorId: bldForm.supervisorId,
        supervisorName: supervisor?.name || 'Not assigned',
      };
      const next = [...buildings, newBld];
      const sync = await syncBuildingToSupabase(newBld);
      if (!sync.success && !sync.localOnly) {
        onShowToast?.(`Building was not added: ${sync.error || 'Supabase rejected the request.'}`, 'error');
        return;
      }
      onUpdateBuildings(next);
      onShowToast?.(
        sync.success ? `Building "${newBld.name}" registered` : `Building "${newBld.name}" saved on this device only.`,
        sync.success ? 'success' : 'warning'
      );
    }

    setShowAddBuilding(false);
  };

  const handleDeleteBuilding = async (bldId) => {
    if (buildings.length <= 1) {
      onShowToast?.('At least one building must remain in directory.', 'error');
      return;
    }
    const target = buildings.find((b) => b.id === bldId);
    const confirmed = await confirm({
      title: 'Delete building?',
      message: `Delete building "${target?.name}"?`,
      confirmText: 'Delete building',
      variant: 'danger',
      icon: 'trash',
    });
    if (!confirmed) return;

    const next = buildings.filter((b) => b.id !== bldId);
    onUpdateBuildings(next);
    deleteBuildingFromSupabase(bldId);
    onShowToast?.(`Building removed`, 'info');
  };

  // ================= UNIT / FLAT ACTIONS =================
  const handleOpenAddUnit = () => {
    if (buildings.length === 0) {
      onShowToast?.('Add a building before registering a flat.', 'warning');
      setActiveSubTab('buildings');
      return;
    }
    setEditingUnit(null);
    setUnitForm({
      buildingId: buildings[0]?.id || '',
      unitNumber: '',
      clientId: '',
      clientName: '',
      clientPhone: '',
      clientEmail: '',
      contractType: 'AMC',
    });
    setShowAddUnit(true);
  };

  const handleOpenEditUnit = (u) => {
    setEditingUnit(u);
    setUnitForm({
      buildingId: u.buildingId,
      unitNumber: u.unitNumber,
      clientId: u.clientId || clients.find((client) => client.name === u.clientName)?.id || '',
      clientName: u.clientName || '',
      clientPhone: u.clientPhone || '',
      clientEmail: u.clientEmail || '',
      contractType: u.contractType || 'AMC',
    });
    setShowAddUnit(true);
  };

  const handleSaveUnit = async (e) => {
    e.preventDefault();
    if (!unitForm.buildingId || !unitForm.unitNumber.trim()) {
      onShowToast?.('Select a building and enter the flat number.', 'warning');
      return;
    }

    const bld = buildings.find((b) => b.id === unitForm.buildingId);

    if (editingUnit) {
      const updated = {
        ...editingUnit,
        buildingId: unitForm.buildingId,
        clientId: unitForm.clientId || null,
        buildingName: bld?.name || 'Building',
        unitNumber: unitForm.unitNumber.trim(),
        clientName: unitForm.clientName.trim(),
        clientPhone: unitForm.clientPhone.trim(),
        clientEmail: unitForm.clientEmail.trim(),
        contractType: unitForm.contractType,
      };
      const next = units.map((u) => (u.id === updated.id ? updated : u));
      onUpdateUnits(next);
      const sync = await syncFlatToSupabase(updated);
      onShowToast?.(
        sync.success ? `Unit "${updated.unitNumber}" updated` : `Unit saved locally; Supabase sync failed: ${sync.error || 'check connection/schema.'}`,
        sync.success ? 'success' : 'warning'
      );
    } else {
      const newUnit = {
        id: `unit_${Date.now()}`,
        buildingId: unitForm.buildingId,
        clientId: unitForm.clientId || null,
        buildingName: bld?.name || 'Building',
        unitNumber: unitForm.unitNumber.trim(),
        clientName: unitForm.clientName.trim(),
        clientPhone: unitForm.clientPhone.trim(),
        clientEmail: unitForm.clientEmail.trim(),
        contractType: unitForm.contractType,
        preferredPortal: 'Client Portal',
      };
      const next = [...units, newUnit];
      onUpdateUnits(next);
      const sync = await syncFlatToSupabase(newUnit);
      onShowToast?.(
        sync.success ? `Unit "${newUnit.unitNumber}" created in ${bld?.name}` : `Unit saved locally; Supabase sync failed: ${sync.error || 'check connection/schema.'}`,
        sync.success ? 'success' : 'warning'
      );
    }

    setShowAddUnit(false);
  };

  const handleDeleteUnit = async (unitId) => {
    const target = units.find((u) => u.id === unitId);
    const confirmed = await confirm({
      title: 'Delete unit?',
      message: `Delete unit "${target?.unitNumber}"?`,
      confirmText: 'Delete unit',
      variant: 'danger',
      icon: 'trash',
    });
    if (!confirmed) return;

    const next = units.filter((u) => u.id !== unitId);
    onUpdateUnits(next);
    deleteFlatFromSupabase(unitId);
    onShowToast?.(`Unit removed`, 'info');
  };

  // ================= COMMON AREAS ACTIONS =================
  const handleAddCommonArea = (e) => {
    e.preventDefault();
    if (!newCommonArea.trim()) return;

    const trimmed = newCommonArea.trim();
    if (commonAreas.includes(trimmed)) {
      onShowToast?.('Common area already exists', 'error');
      return;
    }

    const next = [...commonAreas, trimmed];
    onUpdateCommonAreas(next);
    syncCommonAreaToSupabase(trimmed);
    onShowToast?.(`Section "${trimmed}" added`, 'success');
    setNewCommonArea('');
  };

  const handleSaveEditCommonArea = async (oldName) => {
    const trimmed = editingAreaValue.trim();
    if (!trimmed) return;
    if (trimmed !== oldName && commonAreas.includes(trimmed)) {
      onShowToast?.('Common area already exists', 'error');
      return;
    }
    const next = commonAreas.map((a) => (a === oldName ? trimmed : a));
    onUpdateCommonAreas(next);
    if (trimmed !== oldName) {
      await deleteCommonAreaFromSupabase(oldName);
      await syncCommonAreaToSupabase(trimmed);
    }
    setEditingArea(null);
    setEditingAreaValue('');
    onShowToast?.(`Section updated to "${trimmed}"`, 'success');
  };

  const handleDeleteCommonArea = (areaName) => {
    const next = commonAreas.filter((a) => a !== areaName);
    onUpdateCommonAreas(next);
    deleteCommonAreaFromSupabase(areaName);
    onShowToast?.(`Section removed`, 'info');
  };

  return (
    <div className="space-y-4">
      {/* Top Controls & Sub-Tabs */}
      <div className="p-4 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'clusters', label: `Cluster Zones (${clusters.length})` },
            { id: 'buildings', label: `Towers & Buildings (${buildings.length})` },
            { id: 'units', label: `Residential Units & Flats (${units.length})` },
            { id: 'common_areas', label: `Common Area Sections (${commonAreas.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id)}
              className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-colors whitespace-nowrap ${activeSubTab === tab.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Action button corresponding to sub-tab */}
        <div>
          {activeSubTab === 'buildings' && (
            <button
              onClick={handleOpenAddBuilding}
              disabled={clusters.length === 0}
              title={clusters.length === 0 ? 'Add a cluster first' : 'Add a building'}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Building</span>
            </button>
          )}
          {activeSubTab === 'units' && (
            <button
              onClick={handleOpenAddUnit}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Unit / Flat</span>
            </button>
          )}
          {activeSubTab === 'clusters' && (
            <button
              onClick={handleOpenAddCluster}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Cluster</span>
            </button>
          )}
        </div>
      </div>

      {/* ================= 1. BUILDINGS VIEW ================= */}
      {activeSubTab === 'buildings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {buildings.map((b) => {
            const cluster = clusters.find((c) => c.id === b.clusterId);
            const bldUnits = units.filter((u) => u.buildingId === b.id);
            return (
              <div
                key={b.id}
                className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3 shadow-sm text-xs relative group"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400">
                    {b.buildingNumber}
                  </span>
                  <div className="flex items-center gap-1">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-neutral-100 dark:bg-neutral-800 font-bold">
                      {cluster?.code || 'CL'}
                    </span>
                    <button
                      onClick={() => handleOpenEditBuilding(b)}
                      className="p-1 rounded text-neutral-400 hover:text-blue-600 transition-colors"
                      title="Edit Building"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteBuilding(b.id)}
                      className="p-1 rounded text-neutral-400 hover:text-rose-500 transition-colors"
                      title="Delete Building"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-neutral-900 dark:text-white text-sm">
                    {b.name}
                  </h4>
                  <p className="text-neutral-500 text-[11px] mt-0.5">
                    Zone: <strong>{cluster?.name}</strong>
                  </p>
                </div>

                <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-1">
                  <div className="flex items-center justify-between text-neutral-500 text-[11px]">
                    <span>Managed by:</span>
                    <strong className="text-neutral-800 dark:text-neutral-200">{b.supervisorName || 'Pending'}</strong>
                  </div>
                  <div className="flex items-center justify-between text-neutral-500 text-[11px]">
                    <span>Flats Configured:</span>
                    <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                      {bldUnits.length} units
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================= 2. UNITS & FLATS VIEW ================= */}
      {activeSubTab === 'units' && (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden shadow-sm text-xs">
          <table className="w-full text-left">
            <thead className="bg-neutral-50 dark:bg-neutral-950/60 border-b border-neutral-200 dark:border-neutral-800 font-mono text-neutral-500">
              <tr>
                <th className="p-3">Unit / Flat #</th>
                <th className="p-3">Building Location</th>
                <th className="p-3">Resident / Client Name</th>
                <th className="p-3">Phone & Contact</th>
                <th className="p-3">Contract Type</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {units.map((u) => {
                const bld = buildings.find((b) => b.id === u.buildingId);
                return (
                  <tr key={u.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors">
                    <td className="p-3 font-mono font-bold text-blue-600 dark:text-blue-400">
                      {u.unitNumber}
                    </td>
                    <td className="p-3 font-medium text-neutral-800 dark:text-neutral-200">
                      {bld?.name || u.buildingName}
                    </td>
                    <td className="p-3 font-semibold text-neutral-900 dark:text-white">
                      {u.clientName || 'Unassigned'}
                    </td>
                    <td className="p-3 text-neutral-500 font-mono text-[11px]">
                      {u.clientPhone || '-'}
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${u.contractType === 'AMC'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                        }`}>
                        {u.contractType}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEditUnit(u)}
                          className="p-1 rounded text-neutral-400 hover:text-blue-600 transition-colors"
                          title="Edit Unit"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteUnit(u.id)}
                          className="p-1 rounded text-neutral-400 hover:text-rose-500 transition-colors"
                          title="Delete Unit"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ================= 3. CLUSTERS VIEW ================= */}
      {activeSubTab === 'clusters' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {clusters.map((c) => {
            const clusterBlds = buildings.filter((b) => b.clusterId === c.id);
            return (
              <div
                key={c.id}
                className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3 shadow-sm text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900">
                    {c.code}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEditCluster(c)}
                      className="p-1 text-neutral-400 hover:text-blue-500 transition-colors"
                      title="Edit Cluster"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteCluster(c.id)}
                      className="p-1 text-neutral-400 hover:text-rose-500 transition-colors"
                      title="Delete Cluster"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div>
                  <h4 className="font-bold text-neutral-900 dark:text-white text-sm">
                    {c.name}
                  </h4>
                  <span className="text-[11px] text-neutral-500 font-mono mt-0.5 block">
                    {clusterBlds.length} towers attached
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================= 4. COMMON AREA SECTIONS VIEW ================= */}
      {activeSubTab === 'common_areas' && (
        <div className="p-5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl space-y-4 text-xs">
          <div>
            <h4 className="font-bold text-neutral-900 dark:text-white text-sm">
              Standard Common Area Sections
            </h4>
            <p className="text-neutral-500 text-xs">
              Configured sections for common area work orders (Lobby, Corridors, Rooftop HVAC, etc.).
            </p>
          </div>

          <form onSubmit={handleAddCommonArea} className="flex gap-2 max-w-md">
            <input
              type="text"
              placeholder="e.g. Squash Court, Waste Recycling Bay..."
              value={newCommonArea}
              onChange={(e) => setNewCommonArea(e.target.value)}
              className="flex-1 px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white focus:outline-none"
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold transition-colors"
            >
              Add Section
            </button>
          </form>

          {/* Quick Suggestions at Add Time */}
          <div className="space-y-1.5 pt-1">
            <span className="text-[11px] font-mono text-neutral-500 block">
              Quick Suggestions (click to fill &amp; add):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_AREA_SUGGESTIONS.filter((s) => !commonAreas.includes(s)).map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => setNewCommonArea(sug)}
                  className="px-2.5 py-1 rounded-lg border border-dashed border-blue-300 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/30 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-[11px] font-medium transition-colors"
                >
                  + {sug}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            {commonAreas.length === 0 ? (
              <p className="text-xs text-neutral-400 italic py-2">
                No common areas saved in database yet. Type a name above or click a suggestion to add.
              </p>
            ) : (
              commonAreas.map((area, idx) =>
                editingArea === area ? (
                  <span
                    key={idx}
                    className="px-2 py-1 rounded-xl border border-blue-400 bg-blue-50/70 dark:bg-blue-950/40 flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={editingAreaValue}
                      onChange={(e) => setEditingAreaValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveEditCommonArea(area);
                        } else if (e.key === 'Escape') {
                          setEditingArea(null);
                          setEditingAreaValue('');
                        }
                      }}
                      autoFocus
                      className="px-2 py-0.5 rounded bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs text-neutral-900 dark:text-white w-44 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveEditCommonArea(area)}
                      className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingArea(null);
                        setEditingAreaValue('');
                      }}
                      className="text-neutral-400 hover:text-neutral-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ) : (
                  <span
                    key={idx}
                    className="px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-800 dark:text-neutral-200 font-medium flex items-center gap-2 group"
                  >
                    <span>{area}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingArea(area);
                        setEditingAreaValue(area);
                      }}
                      title="Edit Common Area"
                      className="text-neutral-400 hover:text-blue-500 transition-colors"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCommonArea(area)}
                      title="Delete Common Area"
                      className="text-neutral-400 hover:text-rose-500 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )
              )
            )}
          </div>
        </div>
      )}

      {/* ================= MODAL: ADD CLUSTER ================= */}
      {showAddCluster && (
        <div className="fixed inset-0 z-50 bg-neutral-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            ref={clusterFormRef}
            onSubmit={handleSaveCluster}
            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="font-bold text-sm text-neutral-900 dark:text-white">
                {editingCluster ? 'Edit Cluster Zone' : 'Add New Cluster Zone'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddCluster(false)}
                className="text-neutral-400 hover:text-neutral-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Cluster Name:</label>
              <input
                type="text"
                placeholder="e.g. Cluster 5 - Jumeirah Village Circle"
                value={newCluster.name}
                onChange={(e) => setNewCluster({ ...newCluster, name: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Cluster Code:</label>
              <input
                type="text"
                placeholder="e.g. CL-05"
                value={newCluster.code}
                onChange={(e) => setNewCluster({ ...newCluster, code: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono uppercase"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddCluster(false)}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 text-neutral-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold"
              >
                {editingCluster ? 'Update Cluster' : 'Create Cluster'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL: ADD / EDIT BUILDING ================= */}
      {showAddBuilding && (
        <div className="fixed inset-0 z-50 bg-neutral-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            ref={buildingFormRef}
            onSubmit={handleSaveBuilding}
            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="font-bold text-sm text-neutral-900 dark:text-white">
                {editingBuilding ? 'Edit Building' : 'Add New Tower / Building'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddBuilding(false)}
                className="text-neutral-400 hover:text-neutral-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <SearchableCombobox
                label="Cluster Zone:"
                value={bldForm.clusterId}
                onChange={(clusterId) => setBldForm({ ...bldForm, clusterId })}
                options={clusters.map((cluster) => ({
                  value: cluster.id,
                  label: `${cluster.name} (${cluster.code})`,
                  sublabel: cluster.code,
                }))}
                placeholder="Search a cluster..."
                searchPlaceholder="Filter clusters..."
                allowCreate={false}
                required
              />
            </div>
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Building Number / Code:</label>
              <input
                type="text"
                placeholder="e.g. P/534, Tower 11, B-4"
                value={bldForm.buildingNumber}
                onChange={(e) => setBldForm({ ...bldForm, buildingNumber: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Building Name:</label>
              <input
                type="text"
                placeholder="e.g. Tower Palm 11"
                value={bldForm.name}
                onChange={(e) => setBldForm({ ...bldForm, name: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
              />
            </div>
            <div>
              <SearchableCombobox
                label="Managed by site engineer / supervisor:"
                value={bldForm.supervisorId}
                onChange={(supervisorId) => setBldForm({ ...bldForm, supervisorId })}
                options={siteLeads.map((staff) => ({
                  value: staff.id,
                  label: staff.name,
                  sublabel: `${staff.role || staff.title || 'Site Supervisor'}${staff.specialty ? ` • ${staff.specialty}` : ''}`,
                }))}
                placeholder={siteLeads.length ? 'Search staff directory...' : 'No site engineers or supervisors in staff directory'}
                searchPlaceholder="Filter site engineers and supervisors..."
                allowCreate={false}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddBuilding(false)}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 text-neutral-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold"
              >
                {editingBuilding ? 'Update Building' : 'Save Building'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL: ADD / EDIT UNIT ================= */}
      {showAddUnit && (
        <div className="fixed inset-0 z-50 bg-neutral-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            ref={unitFormRef}
            onSubmit={handleSaveUnit}
            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="font-bold text-sm text-neutral-900 dark:text-white">
                {editingUnit ? 'Edit Unit / Flat' : 'Add Residential Unit / Flat'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddUnit(false)}
                className="text-neutral-400 hover:text-neutral-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <SearchableCombobox
                label="Building Location:"
                value={unitForm.buildingId}
                onChange={(buildingId) => setUnitForm({ ...unitForm, buildingId })}
                options={buildings.map((building) => ({
                  value: building.id,
                  label: `${building.name} (${building.buildingNumber})`,
                  sublabel: clusters.find((cluster) => cluster.id === building.clusterId)?.name || '',
                }))}
                placeholder="Search a building..."
                searchPlaceholder="Filter buildings..."
                allowCreate={false}
                required
              />
            </div>
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Unit / Flat Number:</label>
              <input
                type="text"
                placeholder="e.g. Flat 402, P/601, Villa 12"
                value={unitForm.unitNumber}
                onChange={(e) => setUnitForm({ ...unitForm, unitNumber: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono text-neutral-500">Client Assignment:</span>
                {unitForm.clientId && (
                  <button
                    type="button"
                    onClick={() =>
                      setUnitForm((current) => ({
                        ...current,
                        clientId: '',
                        clientName: '',
                        clientPhone: '',
                        clientEmail: '',
                        contractType: 'AMC',
                      }))
                    }
                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Clear &amp; Enter Manually
                  </button>
                )}
              </div>
              <SearchableCombobox
                label="Select Client from Directory (optional):"
                value={unitForm.clientId}
                onChange={(clientId) => {
                  const client = clients.find((entry) => String(entry.id) === String(clientId));
                  setUnitForm((current) => ({
                    ...current,
                    clientId,
                    clientName: client?.name || '',
                    clientPhone: client?.phone || '',
                    clientEmail: client?.email || '',
                    contractType: client?.contractType || current.contractType || 'AMC',
                  }));
                }}
                options={clients.map((client) => ({
                  value: client.id,
                  label: client.name,
                  sublabel: [client.phone, client.email].filter(Boolean).join(' • '),
                }))}
                placeholder={clients.length ? 'Search saved clients (or leave empty to type manually)...' : 'No saved clients — enter details below'}
                searchPlaceholder="Filter clients..."
                allowCreate={false}
              />
              {unitForm.clientId && (
                <p className="text-[10px] text-amber-600 dark:text-amber-400 font-mono">
                  Locked to selected client from Directory. Click &quot;Clear &amp; Enter Manually&quot; to edit manually.
                </p>
              )}
            </div>
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Resident / Client Full Name:</label>
              <input
                type="text"
                placeholder="e.g. Mr. Ahmed Al-Bazzam"
                value={unitForm.clientName}
                readOnly={Boolean(unitForm.clientId)}
                disabled={Boolean(unitForm.clientId)}
                onChange={(e) => setUnitForm({ ...unitForm, clientName: e.target.value })}
                className={`w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white ${unitForm.clientId ? 'opacity-70 cursor-not-allowed' : ''}`}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Phone Number:</label>
                <input
                  type="text"
                  placeholder="+971 50..."
                  value={unitForm.clientPhone}
                  readOnly={Boolean(unitForm.clientId)}
                  disabled={Boolean(unitForm.clientId)}
                  onChange={(e) => setUnitForm({ ...unitForm, clientPhone: e.target.value })}
                  className={`w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono ${unitForm.clientId ? 'opacity-70 cursor-not-allowed' : ''}`}
                />
              </div>
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Email Address:</label>
                <input
                  type="email"
                  value={unitForm.clientEmail}
                  readOnly={Boolean(unitForm.clientId)}
                  disabled={Boolean(unitForm.clientId)}
                  onChange={(e) => setUnitForm({ ...unitForm, clientEmail: e.target.value })}
                  placeholder="name@example.com"
                  className={`w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white ${unitForm.clientId ? 'opacity-70 cursor-not-allowed' : ''}`}
                />
              </div>
            </div>
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Contract Type:</label>
              <select
                value={unitForm.contractType}
                disabled={Boolean(unitForm.clientId)}
                onChange={(e) => setUnitForm({ ...unitForm, contractType: e.target.value })}
                className={`w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white ${unitForm.clientId ? 'opacity-70 cursor-not-allowed' : ''}`}
              >
                <option value="AMC">AMC</option>
                <option value="Work Order">Work Order</option>
                <option value="Contractual">Contractual</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddUnit(false)}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 text-neutral-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold"
              >
                {editingUnit ? 'Update Unit' : 'Save Unit'}
              </button>
            </div>
          </form>
        </div>
      )}
      {dialog}
    </div>
  );
}
