import React, { useState } from 'react';
import {
  Users,
  Plus,
  Edit2,
  Trash2,
  Search,
  Phone,
  Mail,
  Building2,
  FileSpreadsheet,
  X,
  Check,
} from 'lucide-react';
import {
  syncClientToSupabase,
  deleteClientFromSupabase,
} from '../../services/facilitiesService';
import { exportSnagReportToExcel } from '../../utils/excelExport';

export default function ClientsManager({
  clients = [],
  jobs = [],
  onUpdateClients,
  onShowToast,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [form, setForm] = useState({
    name: '',
    company: '',
    phone: '',
    email: '',
    contractType: 'AMC',
    managedBy: '',
    notes: '',
  });

  const handleOpenAdd = () => {
    setEditingClient(null);
    setForm({
      name: '',
      company: '',
      phone: '',
      email: '',
      contractType: 'AMC',
      managedBy: '',
      notes: '',
    });
    setShowModal(true);
  };

  const handleOpenEdit = (client) => {
    setEditingClient(client);
    setForm({
      name: client.name || '',
      company: client.company || '',
      phone: client.phone || '',
      email: client.email || '',
      contractType: client.contractType || 'AMC',
      managedBy: client.managedBy || client.name || '',
      notes: client.notes || '',
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;

    const record = {
      id: editingClient ? editingClient.id : `client_${Date.now()}`,
      name: form.name.trim(),
      company: form.company.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      contractType: form.contractType || 'AMC',
      managedBy: form.managedBy.trim() || form.name.trim(),
      notes: form.notes.trim(),
    };

    const next = editingClient
      ? clients.map((c) => (c.id === editingClient.id ? record : c))
      : [record, ...clients];

    onUpdateClients(next);
    setShowModal(false);

    await syncClientToSupabase(record);
    onShowToast?.(
      editingClient
        ? `Client "${record.name}" updated`
        : `Client "${record.name}" added to directory`,
      'success'
    );
  };

  const handleDelete = async (client) => {
    if (!window.confirm(`Delete client "${client.name}"?`)) return;
    const next = clients.filter((c) => c.id !== client.id);
    onUpdateClients(next);
    await deleteClientFromSupabase(client.id);
    onShowToast?.(`Client "${client.name}" deleted`, 'info');
  };

  const handleExportClientSnag = async (client) => {
    const clientNameLower = (client.name || '').trim().toLowerCase();
    const clientJobs = jobs.filter(
      (j) =>
        (j.clientName || '').trim().toLowerCase() === clientNameLower ||
        (j.clientName || '').toLowerCase().includes(clientNameLower)
    );

    const res = await exportSnagReportToExcel(clientJobs, {
      onlyCompleted: true,
      managedBy: client.managedBy || client.name,
      clientName: client.name,
      filenamePrefix: `SnagReport_${client.name.replace(/[^a-zA-Z0-9]/g, '_')}`,
    });

    if (res?.success) {
      onShowToast?.(
        `Exported ${res.jobCount} completed job(s) for "${client.name}" across ${res.categoryCount} category sheet(s)`,
        'success'
      );
    } else {
      onShowToast?.(
        res?.reason || `No completed jobs found for client "${client.name}"`,
        'warning'
      );
    }
  };

  const filtered = clients.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.company && c.company.toLowerCase().includes(q)) ||
      (c.phone && c.phone.toLowerCase().includes(q)) ||
      (c.email && c.email.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="p-4 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-neutral-900 dark:text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Clients & Portfolio Directory ({clients.length})</span>
          </h3>
          <p className="text-xs text-neutral-500">
            Manage client details (e.g., Relaam) for instant auto-fill during New Work Order creation & category-wise Snag Excel export.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search client..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Client</span>
          </button>
        </div>
      </div>

      {/* Clients Grid */}
      {filtered.length === 0 ? (
        <div className="p-12 border-2 border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl text-center space-y-2 bg-white dark:bg-neutral-900/40">
          <Users className="w-8 h-8 text-neutral-400 mx-auto" />
          <p className="text-sm font-bold text-neutral-800 dark:text-neutral-200">
            No Clients Found
          </p>
          <p className="text-xs text-neutral-500">
            Add your first client (e.g. Relaam) to auto-fill New Work Orders and Snag Reports.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((client) => {
            const clientCompletedCount = jobs.filter(
              (j) =>
                (j.clientName || '').trim().toLowerCase() === (client.name || '').trim().toLowerCase() &&
                ['CLOSED', 'COMPLETED', 'HANDOVER_COMPLETED'].includes(String(j.status || '').toUpperCase())
            ).length;

            return (
              <div
                key={client.id}
                className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3 shadow-sm text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-neutral-900 dark:text-white">
                        {client.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                        {client.contractType || 'AMC'}
                      </span>
                    </div>
                    {client.company && (
                      <span className="text-[11px] text-neutral-500 flex items-center gap-1 mt-0.5">
                        <Building2 className="w-3 h-3" /> {client.company}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(client)}
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors"
                      title="Edit Client"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(client)}
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                      title="Delete Client"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1 text-neutral-600 dark:text-neutral-400 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                  {client.phone && (
                    <div className="flex items-center gap-1.5 font-mono">
                      <Phone className="w-3 h-3 text-neutral-400" />
                      <span>{client.phone}</span>
                    </div>
                  )}
                  {client.email && (
                    <div className="flex items-center gap-1.5 truncate">
                      <Mail className="w-3 h-3 text-neutral-400" />
                      <span className="truncate">{client.email}</span>
                    </div>
                  )}
                  <div className="text-[11px] font-mono text-neutral-400 pt-1">
                    Managed by: <strong className="text-neutral-700 dark:text-neutral-300">{client.managedBy || client.name}</strong>
                  </div>
                </div>

                <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-neutral-500">
                    Completed Jobs: <strong className="text-emerald-600 dark:text-emerald-400">{clientCompletedCount}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleExportClientSnag(client)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
                    title="Auto-fill & export Snag Report Excel category-wise for this client"
                  >
                    <FileSpreadsheet className="w-3 h-3" />
                    <span>Snag Excel</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Client Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
              <h4 className="font-bold text-sm text-neutral-900 dark:text-white">
                {editingClient ? `Edit Client: ${editingClient.name}` : 'Add New Client'}
              </h4>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-3">
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Client Name *:</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Relaam"
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Company / Portfolio:</label>
                <input
                  type="text"
                  value={form.company}
                  onChange={(e) => setForm({ ...form, company: e.target.value })}
                  placeholder="e.g. Relaam Property Management"
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-500 font-mono mb-1">Phone:</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+971 50 ..."
                    className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 font-mono mb-1">Contract Type:</label>
                  <select
                    value={form.contractType}
                    onChange={(e) => setForm({ ...form, contractType: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
                  >
                    <option value="AMC">AMC</option>
                    <option value="Work Order">Work Order</option>
                    <option value="Contractual">Contractual</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Email:</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="ops@relaam.ae"
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-neutral-500 font-mono mb-1">Excel "Managed by" Label:</label>
                <input
                  type="text"
                  value={form.managedBy}
                  onChange={(e) => setForm({ ...form, managedBy: e.target.value })}
                  placeholder="e.g. Relaam (defaults to Client Name)"
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{editingClient ? 'Save Changes' : 'Add Client'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
