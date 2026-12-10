import React, { useState } from 'react';
import {
  X,
  Send,
  CheckCircle2,
  AlertTriangle,
  Database,
  Radio,
  Settings,
  ShieldCheck,
  Check,
} from 'lucide-react';
import { isSupabaseConfigured, getSupabaseConfig } from '../../lib/supabaseClient';
import {
  getTelegramConfig,
  saveTelegramConfigToSupabase,
  testTelegramConnection,
} from '../../services/facilitiesService';

export default function TelegramSettingsModal({ onClose, onShowToast }) {
  const [config, setConfig] = useState(getTelegramConfig);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const supabaseInfo = getSupabaseConfig();
  const isSupaActive = isSupabaseConfigured();

  const handleSave = async () => {
    const res = await saveTelegramConfigToSupabase(config);
    if (res?.success) {
      onShowToast?.('Telegram gateway settings saved to Supabase & local storage', 'success');
    } else if (res?.localOnly) {
      onShowToast?.('Telegram gateway settings saved locally', 'success');
    } else {
      onShowToast?.(`Saved locally. Supabase sync note: ${res?.error || 'Check app_settings table'}`, 'warning');
    }
    onClose();
  };

  const handleTest = async () => {
    setIsTesting(true);
    setTestResult(null);
    const res = await testTelegramConnection(config.botToken, config.chatId);
    setIsTesting(false);
    setTestResult(res);
    if (res.success) {
      onShowToast?.('Telegram test notification sent successfully!', 'success');
    } else {
      onShowToast?.(res.error || 'Failed to send Telegram test message', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-neutral-900/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 text-xs">

        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-neutral-900 dark:text-white">
                Supabase & Telegram Synchronization Gateway
              </h2>
              <p className="text-[11px] text-neutral-500 font-mono">
                Realtime two-way bridge between Web Console & Telegram Bot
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

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto">

          {/* Supabase Status Card */}
          <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                <Database className="w-4 h-4 text-emerald-500" />
                <span>Supabase Shared Database Connection</span>
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${isSupaActive
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                }`}>
                {isSupaActive ? 'CONNECTED & REALTIME ACTIVE' : 'LOCAL CACHE MODE'}
              </span>
            </div>
            <p className="text-[11px] text-neutral-500 leading-relaxed">
              Shared tables: <code className="text-blue-600 dark:text-blue-400">jobs</code>, <code className="text-blue-600 dark:text-blue-400">clusters</code>, <code className="text-blue-600 dark:text-blue-400">buildings</code>. Any ticket created or updated in Telegram instantly updates the Web Console in real-time.
            </p>
            {supabaseInfo.url && (
              <div className="font-mono text-[10px] text-neutral-400 truncate">
                Endpoint: {supabaseInfo.url}
              </div>
            )}
          </div>

          {/* Telegram Settings */}
          <div className="space-y-3">
            <h3 className="font-bold text-neutral-900 dark:text-white uppercase font-mono text-[11px] flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5 text-blue-500" />
              <span>Telegram Bot Notification Gateway</span>
            </h3>

            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">
                Telegram Bot Token:
              </label>
              <input
                type="text"
                value={config.botToken}
                onChange={(e) => setConfig({ ...config, botToken: e.target.value })}
                placeholder="e.g. 7839210452:AAH9f1..."
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono text-xs focus:outline-none"
              />
              <span className="text-[10px] text-neutral-400 mt-0.5 block">
                Obtained from @BotFather on Telegram.
              </span>
            </div>

            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 font-mono mb-1">
                Target Chat ID / Group ID:
              </label>
              <input
                type="text"
                value={config.chatId}
                onChange={(e) => setConfig({ ...config, chatId: e.target.value })}
                placeholder="e.g. -100234567890 or @albazzam_ops"
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono text-xs focus:outline-none"
              />
              <span className="text-[10px] text-neutral-400 mt-0.5 block">
                Channel ID, Group Chat ID, or Personal User ID receiving new dispatch alerts.
              </span>
            </div>

            <div className="pt-2">
              <label className="flex items-center gap-2 cursor-pointer font-medium text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  checked={config.isEnabled}
                  onChange={(e) => setConfig({ ...config, isEnabled: e.target.checked })}
                  className="rounded text-blue-600 focus:ring-0"
                />
                <span>Automatically dispatch Telegram alert when work order is created or updated in Web Console</span>
              </label>
            </div>

            {/* Test Connection Button */}
            <div className="pt-2 flex items-center justify-between">
              <button
                type="button"
                disabled={isTesting || !config.botToken || !config.chatId}
                onClick={handleTest}
                className="px-3 py-1.5 rounded-lg bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 font-bold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Send className="w-3 h-3" />
                <span>{isTesting ? 'Sending test...' : 'Send Test Notification'}</span>
              </button>

              {testResult && (
                <span className={`text-[11px] font-bold flex items-center gap-1 ${testResult.success ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}>
                  {testResult.success ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Verified! Message Delivered</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Failed: {testResult.error || 'Check Token & Chat ID'}</span>
                    </>
                  )}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-end gap-2 shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold transition-colors shadow-sm"
          >
            Save Gateway Settings
          </button>
        </div>

      </div>
    </div>
  );
}
