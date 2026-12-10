import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  Plus,
  Edit2,
  Trash2,
  Search,
  Phone,
  Mail,
  X,
  Check,
} from 'lucide-react';
import ConfirmDialog from '../common/ConfirmDialog';

export default function ClientsManager({
  clients = [],
  jobs = [],
  onUpdateClients,
  onShowToast,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [pendingDeleteClient, setPendingDeleteClient] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const clientFormRef = useRef(null);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    contractType: 'AMC',
    notes: '',
  });

  useEffect(() => {
    const onVoiceCommand = (e) => {
      const intent = e?.detail;
      if (!intent) return;
      if (intent.action === 'open_create_client') {
        handleOpenAdd();
      } else if (intent.action === 'fill_form' && intent.fields && showModal) {
        const f = intent.fields;
        setForm((prev) => ({
          ...prev,
          ...(f.name || f.clientName ? { name: f.name || f.clientName } : {}),
          ...(f.phone || f.clientPhone ? { phone: f.phone || f.clientPhone } : {}),
          ...(f.email || f.clientEmail ? { email: f.email || f.clientEmail } : {}),
          ...(f.description || f.servicesDetail ? { notes: f.description || f.servicesDetail } : {}),
        }));
      } else if (intent.action === 'submit_form' && showModal) {
        clientFormRef.current?.requestSubmit();
      }
    };
    window.addEventListener('abc_voice_command', onVoiceCommand);
    return () => window.removeEventListener('abc_voice_command', onVoiceCommand);
  }, [showModal]);

  const handleOpenAdd = () => {
    setEditingClient(null);
    setForm({
      name: '',
      phone: '',
      email: '',
      contractType: 'AMC',
      notes: '',
    });
    setShowModal(true);
  };

  const handleOpenEdit = (client) => {
    setEditingClient(client);
    setForm({
      name: client.name || '',
      phone: client.phone || '',
      email: client.email || '',
      contractType: client.contractType || 'AMC',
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
      phone: form.phone.trim(),
      email: form.email.trim(),
      contractType: form.contractType || 'AMC',
      notes: form.notes.trim(),
    };

    const next = editingClient
      ? clients.map((c) => (c.id === editingClient.id ? record : c))
      : [record, ...clients];

    setIsSaving(true);
    try {
      const syncResult = await onUpdateClients(next);
      if (syncResult?.success === false) {
        onShowToast?.(
          `Client was not saved: ${syncResult.error || 'Supabase could not sync the change.'}`,
          'error'
        );
        return;
      }

      setShowModal(false);
      const action = editingClient ? 'updated' : 'added to directory';
      onShowToast?.(
        syncResult?.localOnly
          ? `Client "${record.name}" ${action} on this device. Supabase is not configured, so it is not synced across devices.`
          : `Client "${record.name}" ${action}`,
        syncResult?.localOnly ? 'warning' : 'success'
      );
    } catch (error) {
      onShowToast?.(`Client was not saved: ${error.message || 'Supabase sync failed.'}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (client) => setPendingDeleteClient(client);

  const handleConfirmDelete = async () => {
    if (!pendingDeleteClient || isDeleting) return;
    const client = pendingDeleteClient;
    const next = clients.filter((c) => c.id !== client.id);

    setIsDeleting(true);
    try {
      const syncResult = await onUpdateClients(next);
      if (syncResult?.success === false) {
        onShowToast?.(
          `Client was not deleted: ${syncResult.error || 'Supabase could not sync the change.'}`,
          'error'
        );
        return;
      }

      setPendingDeleteClient(null);
      onShowToast?.(
        syncResult?.localOnly
          ? `Client "${client.name}" deleted on this device. Supabase is not configured, so it is not synced across devices.`
          : `Client "${client.name}" deleted`,
        syncResult?.localOnly ? 'warning' : 'info'
      );
    } catch (error) {
      onShowToast?.(`Client was not deleted: ${error.message || 'Supabase sync failed.'}`, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const filtered = clients.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (c.name && c.name.toLowerCase().includes(q)) ||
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
            <span>Client Directory ({clients.length})</span>
          </h3>
          <p className="text-xs text-neutral-500">
            Manage client contact details for New Work Orders and property records.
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
          <p className="text-xs text-neutral-500">Add a client to select it when registering flats or creating work orders.</p>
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
                </div>

                <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-neutral-500">
                    Completed Jobs: <strong className="text-emerald-600 dark:text-emerald-400">{clientCompletedCount}</strong>
                  </span>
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

            <form ref={clientFormRef} onSubmit={handleSave} className="p-5 space-y-3">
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
                  disabled={isSaving}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Saving…' : editingClient ? 'Save Changes' : 'Add Client'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDeleteClient)}
        title="Delete client?"
        message={`Delete "${pendingDeleteClient?.name || ''}" from the client directory?`}
        confirmText={isDeleting ? 'Deleting…' : 'Delete client'}
        cancelText="Keep client"
        variant="danger"
        icon="trash"
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!isDeleting) setPendingDeleteClient(null);
        }}
      />
    </div>
  );
}
