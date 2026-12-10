import React, { useEffect } from 'react';
import { AlertTriangle, Trash2, LogOut, X, ShieldAlert } from 'lucide-react';
import { useWindowsModalAlert } from '../../utils/useWindowsModalAlert';
import { playAlertSound } from '../../utils/alertSound';

export default function ConfirmDialog({
  isOpen,
  title = 'Confirmation Required',
  message = 'Are you sure you want to proceed?',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger', // 'danger' | 'warning' | 'primary'
  icon = 'trash', // 'trash' | 'logout' | 'alert'
  onConfirm,
  onCancel,
}) {
  const { isAlerting, handleBackdropClick } = useWindowsModalAlert();

  useEffect(() => {
    if (isOpen) {
      playAlertSound(variant === 'danger' || icon === 'trash' ? 'delete' : 'warning');
    }
  }, [isOpen, variant, icon]);

  if (!isOpen) return null;

  const renderIcon = () => {
    if (icon === 'logout') {
      return (
        <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center shrink-0">
          <LogOut className="w-5 h-5" />
        </div>
      );
    }
    if (variant === 'danger' || icon === 'trash') {
      return (
        <div className="w-11 h-11 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center justify-center shrink-0">
          <Trash2 className="w-5 h-5" />
        </div>
      );
    }
    return (
      <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center shrink-0">
        <AlertTriangle className="w-5 h-5" />
      </div>
    );
  };

  const getConfirmButtonClasses = () => {
    if (variant === 'danger' || icon === 'trash') {
      return 'bg-rose-600 hover:bg-rose-500 text-white shadow-xs';
    }
    if (icon === 'logout' || variant === 'warning') {
      return 'bg-amber-600 hover:bg-amber-500 text-white shadow-xs';
    }
    return 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs';
  };

  const getToastAccent = () => {
    if (icon === 'logout' || variant === 'warning') return 'border-l-4 border-l-amber-500';
    if (variant === 'danger' || icon === 'trash') return 'border-l-4 border-l-rose-500';
    return 'border-l-4 border-l-emerald-500';
  };

  const getAlertRing = () => {
    if (icon === 'logout' || variant === 'warning') return 'ring-amber-500/40';
    if (variant === 'danger' || icon === 'trash') return 'ring-rose-500/40';
    return 'ring-emerald-500/40';
  };

  return (
    <div
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md bg-neutral-900/95 text-white border border-neutral-700/80 ${getToastAccent()} rounded-xl shadow-2xl backdrop-blur-md overflow-hidden transition-transform duration-100 animate-alert-blink ${
          isAlerting ? `animate-windows-shake ring-4 ${getAlertRing()}` : ''
        }`}
      >
        {/* Toast-Style Confirmation Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-neutral-950/70 border-b border-neutral-800">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-200">
              System Confirmation
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toast-Style Body */}
        <div className="p-5 flex items-start gap-3.5">
          {renderIcon()}
          <div className="flex-1 min-w-0">
            <h4 className="text-sm font-bold text-white mb-1">
              {title}
            </h4>
            <p className="text-xs text-neutral-300 leading-relaxed">
              {message}
            </p>
          </div>
        </div>

        {/* Dialog Actions */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-3.5 bg-neutral-950/70 border-t border-neutral-800">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded text-xs font-mono font-semibold bg-neutral-800 text-neutral-200 hover:bg-neutral-700 transition-colors"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded text-xs font-mono font-bold transition-colors ${getConfirmButtonClasses()}`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
