import React, { useState } from 'react';
import {
  X,
  FileText,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Calculator,
} from 'lucide-react';
import { FACILITY_ROLES } from '../../services/facilitiesService';

export default function QuotationModal({
  job,
  activeRole,
  initialDraft = null,
  onClose,
  onSaveQuotation,
}) {
  const existingQuot = job.quotation || {};

  const [description, setDescription] = useState(
    initialDraft?.description || existingQuot.description || `Quotation scope for ${job.problemName || job.servicesDetail || 'maintenance work'} at ${job.building || 'property'}`
  );
  const [items, setItems] = useState(
    initialDraft?.items?.length
      ? initialDraft.items
      : existingQuot.items && existingQuot.items.length > 0
      ? existingQuot.items
      : [
          {
            description: `${job.problemName || job.servicesDetail || 'Inspection and rectification'} materials`,
            quantity: 1,
            unitPrice: 0,
            labourCharges: 0,
            vatRate: 0.05,
            total: 0,
          },
        ]
  );

  const [remarks, setRemarks] = useState(initialDraft?.approvalRemarks || existingQuot.approvalRemarks || '');

  const handleItemChange = (index, field, value) => {
    const updated = [...items];
    updated[index] = { ...updated[index], [field]: value };

    const qty = Number(updated[index].quantity) || 0;
    const price = Number(updated[index].unitPrice) || 0;
    const labour = Number(updated[index].labourCharges) || 0;
    const base = qty * price + labour;
    updated[index].total = Number((base * 1.05).toFixed(2));

    setItems(updated);
  };

  const handleAddItem = () => {
    setItems([
      ...items,
      {
        description: '',
        quantity: 1,
        unitPrice: 0,
        labourCharges: 0,
        vatRate: 0.05,
        total: 0,
      },
    ]);
  };

  const handleRemoveItem = (index) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  // Compute totals
  const subtotal = items.reduce(
    (acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0),
    0
  );
  const labourTotal = items.reduce(
    (acc, it) => acc + (Number(it.labourCharges) || 0),
    0
  );
  const vatAmount = Number(((subtotal + labourTotal) * 0.05).toFixed(2));
  const totalAmount = Number((subtotal + labourTotal + vatAmount).toFixed(2));

  const handleSave = (status = 'PENDING_APPROVAL') => {
    const quotId = existingQuot.id || `QUOT-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const quotation = {
      id: quotId,
      jobId: job.id,
      description: description.trim(),
      items,
      subtotal,
      labourTotal,
      vatAmount,
      totalAmount,
      status,
      requestedBy: existingQuot.requestedBy || `${FACILITY_ROLES[activeRole]?.name || activeRole}`,
      requestedAt: existingQuot.requestedAt || new Date().toISOString(),
      ...(status === 'APPROVED'
        ? {
            approvedBy: FACILITY_ROLES[activeRole]?.name,
            approvedAt: new Date().toISOString(),
            approvalRemarks: remarks,
          }
        : {}),
    };

    onSaveQuotation(job.id, quotation);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-neutral-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-3xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-600/10 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-neutral-900 dark:text-white">
                Official Commercial Quotation Studio
              </h2>
              <p className="text-xs text-neutral-500 font-mono">
                {job.jobNo} ({job.csrComplaintNo}) • {job.building} ({job.flatNumber})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          <div>
            <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">
              Quotation Title & Scope Description:
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Wash basin replacement mixer and pressure testing"
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-medium"
            />
          </div>

          {/* Line items table */}
          <div>
            <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              AI can suggest the scope, but it does not set prices. Enter verified material and labour rates before submitting this quotation.
            </div>
            <div className="flex items-center justify-between mb-2">
              <label className="font-mono text-neutral-500 dark:text-neutral-400 font-bold">
                Bill of Quantities & Labour Breakdown:
              </label>
              <button
                type="button"
                onClick={handleAddItem}
                className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>Add Item</span>
              </button>
            </div>

            <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
              <table className="w-full text-left">
                <thead className="bg-neutral-100 dark:bg-neutral-800/60 text-neutral-500 font-mono text-[11px]">
                  <tr>
                    <th className="p-2.5">Item Description</th>
                    <th className="p-2.5 w-16 text-center">Qty</th>
                    <th className="p-2.5 w-24 text-right">Unit (AED)</th>
                    <th className="p-2.5 w-24 text-right">Labour (AED)</th>
                    <th className="p-2.5 w-28 text-right">Total (Incl VAT)</th>
                    <th className="p-2.5 w-10 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {items.map((it, idx) => (
                    <tr key={idx} className="bg-white dark:bg-neutral-900">
                      <td className="p-2">
                        <input
                          type="text"
                          value={it.description}
                          onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                          placeholder="Part name / labour description"
                          className="w-full px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min="1"
                          value={it.quantity}
                          onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                          className="w-full px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-center text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min="0"
                          value={it.unitPrice}
                          onChange={(e) => handleItemChange(idx, 'unitPrice', e.target.value)}
                          className="w-full px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-right text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min="0"
                          value={it.labourCharges}
                          onChange={(e) => handleItemChange(idx, 'labourCharges', e.target.value)}
                          className="w-full px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-right text-xs"
                        />
                      </td>
                      <td className="p-2 text-right font-bold text-neutral-900 dark:text-white">
                        AED {it.total || 0}
                      </td>
                      <td className="p-2 text-center">
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            className="p-1 text-neutral-400 hover:text-rose-500 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Totals Summary */}
          <div className="flex justify-end pt-2">
            <div className="w-72 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2">
              <div className="flex justify-between text-neutral-500">
                <span>Materials Subtotal:</span>
                <span className="font-mono">AED {subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-neutral-500">
                <span>Technical Labour Charges:</span>
                <span className="font-mono">AED {labourTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-neutral-500">
                <span>UAE VAT (5%):</span>
                <span className="font-mono">AED {vatAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-neutral-900 dark:text-white pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <span>Grand Total:</span>
                <span className="text-blue-600 dark:text-blue-400 font-mono">
                  AED {totalAmount.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Remarks */}
          <div>
            <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">
              Remarks & Special Conditions:
            </label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. 6 months warranty included on replacement compressor and parts."
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-medium"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleSave('PENDING_APPROVAL')}
              className="px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-bold transition-colors"
            >
              Save as Pending Approval
            </button>
            {(activeRole === 'MANAGER' || activeRole === 'ADMIN') && (
              <button
                onClick={() => handleSave('APPROVED')}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors"
              >
                Approve & Seal Quotation
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
