import React, { useState } from 'react';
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
} from '../../services/facilitiesService';

export default function LocationsManager({
  clusters,
  buildings,
  units,
  commonAreas,
  supervisors,
  onUpdateClusters,
  onUpdateBuildings,
  onUpdateUnits,
  onUpdateCommonAreas,
  onShowToast,
}) {
  const [activeSubTab, setActiveSubTab] = useState('buildings'); // 'buildings' | 'units' | 'clusters' | 'common_areas'
  const [searchQuery, setSearchQuery] = useState('');

  // Modal / Form States
  const [showAddCluster, setShowAddCluster] = useState(false);
  const [newCluster, setNewCluster] = useState({ name: '', code: '' });

  const [showAddBuilding, setShowAddBuilding] = useState(false);
  const [editingBuilding, setEditingBuilding] = useState(null);
  const [bldForm, setBldForm] = useState({
    clusterId: clusters[0]?.id || '',
    buildingNumber: '',
    name: '',
    supervisorId: supervisors[0]?.id || '',
  });

  const [showAddUnit, setShowAddUnit] = useState(false);
  const [editingUnit, setEditingUnit] = useState(null);
  const [unitForm, setUnitForm] = useState({
    buildingId: buildings[0]?.id || '',
    unitNumber: '',
    clientName: '',
    clientPhone: '',
    clientEmail: '',
    contractType: 'AMC',
  });

  const [newCommonArea, setNewCommonArea] = useState('');

  // ================= CLUSTER ACTIONS =================
  const handleSaveCluster = (e) => {
    e.preventDefault();
    if (!newCluster.name.trim() || !newCluster.code.trim()) return;

    const id = `cluster_${Date.now()}`;
    const item = {
      id,
      name: newCluster.name.trim(),
      code: newCluster.code.trim().toUpperCase(),
      isActive: true,
    };

    const next = [...clusters, item];
    onUpdateClusters(next);
    syncClusterToSupabase(item);
    onShowToast?.(`Cluster "${item.name}" created`, 'success');

    setNewCluster({ name: '', code: '' });
    setShowAddCluster(false);
  };

  const handleDeleteCluster = (clusterId) => {
    if (clusters.length <= 1) {
      onShowToast?.('At least one cluster must remain.', 'error');
      return;
    }
    const target = clusters.find((c) => c.id === clusterId);
    if (!window.confirm(`Delete cluster "${target?.name}"?`)) return;

    const next = clusters.filter((c) => c.id !== clusterId);
    onUpdateClusters(next);
    deleteClusterFromSupabase(clusterId);
    onShowToast?.(`Cluster deleted`, 'info');
  };

  // ================= BUILDING ACTIONS =================
  const handleOpenAddBuilding = () => {
    setEditingBuilding(null);
    setBldForm({
      clusterId: clusters[0]?.id || 'cluster_2',
      buildingNumber: '',
      name: '',
      supervisorId: supervisors[0]?.id || 'sup_1',
    });
    setShowAddBuilding(true);
  };

  const handleOpenEditBuilding = (bld) => {
    setEditingBuilding(bld);
    setBldForm({
      clusterId: bld.clusterId,
      buildingNumber: bld.buildingNumber,
      name: bld.name,
      supervisorId: bld.supervisorId || supervisors[0]?.id || 'sup_1',
    });
    setShowAddBuilding(true);
  };

  const handleSaveBuilding = (e) => {
    e.preventDefault();
    if (!bldForm.name.trim() || !bldForm.buildingNumber.trim()) return;

    const supervisor = supervisors.find((s) => s.id === bldForm.supervisorId);

    if (editingBuilding) {
      const updated = {
        ...editingBuilding,
        clusterId: bldForm.clusterId,
        buildingNumber: bldForm.buildingNumber.trim(),
        name: bldForm.name.trim(),
        supervisorId: bldForm.supervisorId,
        supervisorName: supervisor?.name || 'Assigned Supervisor',
      };
      const next = buildings.map((b) => (b.id === updated.id ? updated : b));
      onUpdateBuildings(next);
      syncBuildingToSupabase(updated);
      onShowToast?.(`Building "${updated.name}" updated`, 'success');
    } else {
      const newBld = {
        id: `bld_${Date.now()}`,
        clusterId: bldForm.clusterId,
        buildingNumber: bldForm.buildingNumber.trim(),
        name: bldForm.name.trim(),
        supervisorId: bldForm.supervisorId,
        supervisorName: supervisor?.name || 'Assigned Supervisor',
      };
      const next = [...buildings, newBld];
      onUpdateBuildings(next);
      syncBuildingToSupabase(newBld);
      onShowToast?.(`Building "${newBld.name}" registered`, 'success');
    }

    setShowAddBuilding(false);
  };

  const handleDeleteBuilding = (bldId) => {
    if (buildings.length <= 1) {
      onShowToast?.('At least one building must remain in directory.', 'error');
      return;
    }
    const target = buildings.find((b) => b.id === bldId);
    if (!window.confirm(`Delete building "${target?.name}"?`)) return;

    const next = buildings.filter((b) => b.id !== bldId);
    onUpdateBuildings(next);
    deleteBuildingFromSupabase(bldId);
    onShowToast?.(`Building removed`, 'info');
  };

  // ================= UNIT / FLAT ACTIONS =================
  const handleOpenAddUnit = () => {
    setEditingUnit(null);
    setUnitForm({
      buildingId: buildings[0]?.id || 'b_p528',
      unitNumber: '',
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
      clientName: u.clientName || '',
      clientPhone: u.clientPhone || '',
      clientEmail: u.clientEmail || '',
      contractType: u.contractType || 'AMC',
    });
    setShowAddUnit(true);
  };

  const handleSaveUnit = (e) => {
    e.preventDefault();
    if (!unitForm.unitNumber.trim()) return;

    const bld = buildings.find((b) => b.id === unitForm.buildingId);

    if (editingUnit) {
      const updated = {
        ...editingUnit,
        buildingId: unitForm.buildingId,
        buildingName: bld?.name || 'Building',
        unitNumber: unitForm.unitNumber.trim(),
        clientName: unitForm.clientName.trim(),
        clientPhone: unitForm.clientPhone.trim(),
        clientEmail: unitForm.clientEmail.trim(),
        contractType: unitForm.contractType,
      };
      const next = units.map((u) => (u.id === updated.id ? updated : u));
      onUpdateUnits(next);
      syncFlatToSupabase(updated);
      onShowToast?.(`Unit "${updated.unitNumber}" updated`, 'success');
    } else {
      const newUnit = {
        id: `unit_${Date.now()}`,
        buildingId: unitForm.buildingId,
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
      syncFlatToSupabase(newUnit);
      onShowToast?.(`Unit "${newUnit.unitNumber}" created in ${bld?.name}`, 'success');
    }

    setShowAddUnit(false);
  };

  const handleDeleteUnit = (unitId) => {
    const target = units.find((u) => u.id === unitId);
    if (!window.confirm(`Delete unit "${target?.unitNumber}"?`)) return;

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

  const handleDeleteCommonArea = (areaName) => {
    if (commonAreas.length <= 1) {
      onShowToast?.('At least one common area must remain', 'error');
      return;
    }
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
            { id: 'buildings', label: `Towers & Buildings (${buildings.length})` },
            { id: 'units', label: `Residential Units & Flats (${units.length})` },
            { id: 'clusters', label: `Cluster Zones (${clusters.length})` },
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
              onClick={() => setShowAddCluster(true)}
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
                    <span>Lead Supervisor:</span>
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
                  <button
                    onClick={() => handleDeleteCluster(c.id)}
                    className="p-1 text-neutral-400 hover:text-rose-500 transition-colors"
                    title="Delete Cluster"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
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

          <div className="flex flex-wrap gap-2 pt-2">
            {commonAreas.map((area, idx) => (
              <span
                key={idx}
                className="px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-800 dark:text-neutral-200 font-medium flex items-center gap-2 group"
              >
                <span>{area}</span>
                <button
                  type="button"
                  onClick={() => handleDeleteCommonArea(area)}
                  className="text-neutral-400 hover:text-rose-500 transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ================= MODAL: ADD CLUSTER ================= */}
      {showAddCluster && (
        <div className="fixed inset-0 z-50 bg-neutral-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCluster}
            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="font-bold text-sm text-neutral-900 dark:text-white">
                Add New Cluster Zone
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
                Create Cluster
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL: ADD / EDIT BUILDING ================= */}
      {showAddBuilding && (
        <div className="fixed inset-0 z-50 bg-neutral-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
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
              <label className="block text-neutral-500 font-mono mb-1">Cluster Zone:</label>
              <select
                value={bldForm.clusterId}
                onChange={(e) => setBldForm({ ...bldForm, clusterId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
              >
                {clusters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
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
              <label className="block text-neutral-500 font-mono mb-1">Assigned Lead Supervisor:</label>
              <select
                value={bldForm.supervisorId}
                onChange={(e) => setBldForm({ ...bldForm, supervisorId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
              >
                {supervisors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.specialty})
                  </option>
                ))}
              </select>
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
              <label className="block text-neutral-500 font-mono mb-1">Building Location:</label>
              <select
                value={unitForm.buildingId}
                onChange={(e) => setUnitForm({ ...unitForm, buildingId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
              >
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.buildingNumber})
                  </option>
                ))}
              </select>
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
            <div>
              <label className="block text-neutral-500 font-mono mb-1">Resident / Client Full Name:</label>
              <input
                type="text"
                placeholder="e.g. Mr. Ahmed Al-Bazzam"
                value={unitForm.clientName}
                onChange={(e) => setUnitForm({ ...unitForm, clientName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Phone Number:</label>
                <input
                  type="text"
                  placeholder="+971 50..."
                  value={unitForm.clientPhone}
                  onChange={(e) => setUnitForm({ ...unitForm, clientPhone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Contract Type:</label>
                <select
                  value={unitForm.contractType}
                  onChange={(e) => setUnitForm({ ...unitForm, contractType: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
                >
                  <option value="AMC">AMC</option>
                  <option value="Work Order">Work Order</option>
                </select>
              </div>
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
    </div>
  );
}
