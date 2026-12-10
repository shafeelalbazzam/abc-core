import React, { useState, useEffect } from 'react';
import {
  X,
  Key,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Save,
  Cpu,
  Info,
  ExternalLink,
  ShieldCheck,
  Check
} from 'lucide-react';
import {
  getOpenAIConfig,
  saveOpenAIConfig,
  testOpenAIConnection,
  testGeminiConnection,
  DEFAULT_GEMINI_MODEL,
} from '../../services/aiService';

export default function OpenAISettingsModal({ isOpen, onClose, onShowToast }) {
  const [provider, setProvider] = useState('gemini');
  const [apiKey, setApiKey] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState(DEFAULT_GEMINI_MODEL);
  const [model, setModel] = useState('gpt-4o-mini');
  const [temperature, setTemperature] = useState(0.3);
  const [organization, setOrganization] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState(null); // { success: boolean, message: string }
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const cfg = getOpenAIConfig();
      setProvider(cfg.provider || 'gemini');
      setApiKey(cfg.apiKey || '');
      setGeminiApiKey(cfg.geminiApiKey || '');
      setGeminiModel(cfg.geminiModel || DEFAULT_GEMINI_MODEL);
      setModel(cfg.model || 'gpt-4o-mini');
      setTemperature(cfg.temperature ?? 0.3);
      setOrganization(cfg.organization || '');
      setTestResult(null);
      setIsSaved(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const activeKey = provider === 'gemini' ? geminiApiKey : apiKey;

  const handleTestConnection = async () => {
    if (!activeKey.trim()) {
      setTestResult({
        success: false,
        message: `Please enter a ${provider === 'gemini' ? 'Gemini' : 'OpenAI'} API key before testing.`
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    try {
      if (provider === 'gemini') {
        await testGeminiConnection(geminiApiKey.trim(), geminiModel);
        setTestResult({
          success: true,
          message: `Successfully connected to Google Gemini (${geminiModel})! Voice & Vision AI are ready.`
        });
      } else {
        await testOpenAIConnection(apiKey.trim(), model);
        setTestResult({
          success: true,
          message: 'Successfully connected to OpenAI API! Live AI features are ready.'
        });
      }
    } catch (err) {
      setTestResult({
        success: false,
        message: err.message || 'Connection failed. Please check your API key and quota.'
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = () => {
    saveOpenAIConfig({
      provider,
      apiKey: apiKey.trim(),
      geminiApiKey: geminiApiKey.trim(),
      geminiModel,
      model,
      temperature,
      organization: organization.trim()
    });

    setIsSaved(true);
    onShowToast?.({
      type: 'success',
      title: 'AI Settings Saved',
      message: activeKey.trim()
        ? `${provider === 'gemini' ? `Gemini (${geminiModel})` : `OpenAI (${model})`} is now active!`
        : 'Settings updated. Using smart offline local parser.'
    });

    setTimeout(() => {
      onClose();
    }, 700);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-lg bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-purple-600 text-white shadow-xs">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                <span>AI Integration Settings</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
                  {provider === 'gemini' ? geminiModel : model}
                </span>
              </h2>
              <p className="text-[11px] text-neutral-500">
                Powers Voice Snag Auto-Fill, Photo Vision Detection, and Work Order Parsing
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs text-neutral-800 dark:text-neutral-200">
          {/* Provider Switcher */}
          <div className="space-y-1.5">
            <label className="font-semibold text-neutral-700 dark:text-neutral-300 block">
              AI Provider
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { setProvider('gemini'); setTestResult(null); }}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  provider === 'gemini'
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 ring-2 ring-blue-500/30'
                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900'
                }`}
              >
                <div className="font-bold">Google Gemini (Recommended)</div>
                <div className="text-[10px] text-neutral-500 mt-0.5">Gemini 2.0 / 2.5 Flash • Vision &amp; Voice</div>
              </button>
              <button
                type="button"
                onClick={() => { setProvider('openai'); setTestResult(null); }}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                  provider === 'openai'
                    ? 'border-purple-500 bg-purple-50 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200 ring-2 ring-purple-500/30'
                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900'
                }`}
              >
                <div className="font-bold">OpenAI</div>
                <div className="text-[10px] text-neutral-500 mt-0.5">GPT-4o Mini / GPT-4o</div>
              </button>
            </div>
          </div>

          {provider === 'gemini' ? (
            <>
              <div className="space-y-1.5">
                <label className="font-semibold text-neutral-700 dark:text-neutral-300 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-neutral-500" />
                    <span>Google Gemini API Key</span>
                  </span>
                  <a
                    href="https://aistudio.google.com/app/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                  >
                    <span>Get Gemini Key</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </label>
                <input
                  type="password"
                  value={geminiApiKey}
                  onChange={(e) => {
                    setGeminiApiKey(e.target.value);
                    setTestResult(null);
                    setIsSaved(false);
                  }}
                  placeholder="AIzaSy..."
                  className="w-full text-xs font-mono py-2.5 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-[10px] text-neutral-500 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Stored locally in your browser and sent directly to Google Gemini API.</span>
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-neutral-500" />
                  <span>Gemini Model</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', desc: 'Recommended stable model' },
                    { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', desc: 'Stable multimodal model' },
                    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', desc: 'Fast and cost-efficient' }
                  ].map((m) => {
                    const isSelected = geminiModel === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setGeminiModel(m.id)}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 ring-2 ring-blue-500/30'
                            : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:border-neutral-300 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        <div className="font-bold flex items-center justify-between">
                          <span>{m.label}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-blue-600" />}
                        </div>
                        <div className="text-[10px] text-neutral-500 font-normal mt-0.5">{m.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* API Key Input */}
              <div className="space-y-1.5">
                <label className="font-semibold text-neutral-700 dark:text-neutral-300 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-neutral-500" />
                    <span>OpenAI API Key</span>
                  </span>
                  <a
                    href="https://platform.openai.com/api-keys"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-purple-600 dark:text-purple-400 hover:underline inline-flex items-center gap-1"
                  >
                    <span>Get API Key</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    setTestResult(null);
                    setIsSaved(false);
                  }}
                  placeholder="sk-proj-..."
                  className="w-full text-xs font-mono py-2.5 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-purple-500"
                />
                <p className="text-[10px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                  ChatGPT Go does not include API access or an API key. API calls need a key from{' '}
                  <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer" className="text-purple-600 dark:text-purple-400 hover:underline">OpenAI API keys</a>
                  {' '}and separate API billing.
                </p>
                <p className="text-[10px] text-neutral-500 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Key is stored in this browser's local storage and requests are sent directly to OpenAI. Use this only on a trusted device.</span>
                </p>
              </div>

              {/* Model Selection */}
              <div className="space-y-1.5">
                <label className="font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-neutral-500" />
                  <span>Model Selection</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'gpt-4o-mini', label: 'GPT-4o Mini', desc: 'Fastest & cheapest (~0.001c)' },
                    { id: 'gpt-4o', label: 'GPT-4o', desc: 'Maximum accuracy' },
                    { id: 'gpt-3.5-turbo', label: 'GPT-3.5 Turbo', desc: 'Legacy standard' }
                  ].map((m) => {
                    const isSelected = model === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setModel(m.id)}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-purple-500 bg-purple-50 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200 ring-2 ring-purple-500/30'
                            : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:border-neutral-300 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        <div className="font-bold flex items-center justify-between">
                          <span>{m.label}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-purple-600" />}
                        </div>
                        <div className="text-[10px] text-neutral-500 font-normal mt-0.5">{m.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Zero-Config Fallback Notice */}
          <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 flex items-start gap-2.5 text-[11px] text-neutral-600 dark:text-neutral-400">
            <Info className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-semibold text-neutral-800 dark:text-neutral-200">Zero-Config Smart Fallback Enabled:</span>
              <p>
                If you do not provide an API key, the system automatically uses a smart offline heuristic parser that extracts properties, unit numbers, categories, priorities, and technicians without needing an internet connection.
              </p>
            </div>
          </div>

          {/* Connection Test Result Box */}
          {testResult && (
            <div
              className={`p-3 rounded-lg border flex items-start gap-2.5 text-xs ${
                testResult.success
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                  : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <span className="font-bold">{testResult.success ? 'Connection Verified' : 'Connection Error'}</span>
                <p className="mt-0.5 text-[11px] opacity-90">{testResult.message}</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={isTesting || !activeKey.trim()}
            onClick={handleTestConnection}
            className="px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isTesting ? <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-600" /> : <Sparkles className="w-3.5 h-3.5 text-purple-600" />}
            <span>{isTesting ? 'Testing Key...' : 'Test Connection'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 text-xs font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              {isSaved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              <span>{isSaved ? 'Saved!' : 'Save Settings'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
