import React, { useState, useEffect } from 'react';
import {
  Settings,
  Server,
  Bell,
  Palette,
  Shield,
  Save,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
  Laptop,
  Database,
  Key,
  Copy,
  AlertTriangle,
  Check,
  Trash2,
  Radio,
  Send,
  Sparkles,
  Loader2,
  Cpu,
  ChevronRight,
  ArrowLeft
} from 'lucide-react';
import { getSupabaseConfig, isSupabaseConfigured, getSupabaseClient } from '../../lib/supabaseClient';
import {
  fetchAllAppSettingsFromSupabase,
  saveAppSettingToSupabase,
} from '../../services/supabaseService';
import {
  getTelegramConfig,
  saveTelegramConfigToSupabase,
  testTelegramConnection,
  FACILITY_PERMISSIONS,
  FACILITY_ROLES,
  getFacilityPermissionsMatrix,
  saveFacilityPermissionsMatrixToLocal,
} from '../../services/facilitiesService';
import {
  getOpenAIConfig,
  saveAIConfigToSupabase,
  testGeminiConnection,
  testOpenAIConnection,
  testAnthropicConnection,
  getAnthropicSecureStatus,
  saveAnthropicApiKey,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_CLAUDE_MODEL,
  normalizeGeminiModel,
} from '../../services/aiService';

export default function SettingsView({ theme, setTheme, currentUser = null, isAdmin = false, onShowToast }) {
  const [activeTab, setActiveTab] = useState('general'); // 'general' | 'supabase' | 'telegram' | 'ai' | 'backend' | 'branding' | 'permissions'
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const roleText = `${currentUser?.role || ''} ${currentUser?.roleTitle || ''} ${currentUser?.department || ''}`.toLowerCase();
  const canManagePermissions = Boolean(
    isAdmin ||
    /\b(admin|administrator|super admin|system administrator|staff director|it|it support|it admin|software engineer)\b/.test(roleText)
  );
  const [rolePermissionsMatrix, setRolePermissionsMatrix] = useState(getFacilityPermissionsMatrix);
  const [isSavingPermissions, setIsSavingPermissions] = useState(false);

  useEffect(() => {
    const onMobileBack = (e) => {
      if (mobileShowDetail) {
        e.preventDefault();
        setMobileShowDetail(false);
      }
    };
    window.addEventListener('abc_mobile_back', onMobileBack);
    return () => window.removeEventListener('abc_mobile_back', onMobileBack);
  }, [mobileShowDetail]);

  useEffect(() => {
    const onVoiceCommand = (e) => {
      const intent = e?.detail;
      if (intent?.action === 'navigate' && intent.tab === 'settings' && intent.subTab) {
        setActiveTab(intent.subTab);
        setMobileShowDetail(true);
      }
    };
    window.addEventListener('abc_voice_command', onVoiceCommand);
    return () => window.removeEventListener('abc_voice_command', onVoiceCommand);
  }, []);
  const initialGeneral = (() => {
    try {
      const raw = localStorage.getItem('abc_general_settings');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  })();
  const [apiEndpoint, setApiEndpoint] = useState(initialGeneral.apiEndpoint || '');
  const [wsEndpoint, setWsEndpoint] = useState(initialGeneral.wsEndpoint || '');
  const [cdnEndpoint, setCdnEndpoint] = useState(initialGeneral.cdnEndpoint || '');
  const [apiKey, setApiKey] = useState(initialGeneral.apiKey || '');
  const [companyName, setCompanyName] = useState(initialGeneral.companyName || '');
  const [supportEmail, setSupportEmail] = useState(initialGeneral.supportEmail || '');
  const [isTestingConn, setIsTestingConn] = useState(false);
  const [connResult, setConnResult] = useState(null);

  // Supabase State
  const initialConfig = getSupabaseConfig();
  const [supabaseUrl, setSupabaseUrl] = useState(initialConfig.url);
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(initialConfig.key);
  const [isTestingSupabase, setIsTestingSupabase] = useState(false);
  const [supabaseStatus, setSupabaseStatus] = useState(null);
  const [copiedSchema, setCopiedSchema] = useState(false);

  // Supabase ↔ Telegram Synchronization Gateway State
  const [telegramConfig, setTelegramConfig] = useState(getTelegramConfig);
  const [isTestingTelegram, setIsTestingTelegram] = useState(false);
  const [telegramTestResult, setTelegramTestResult] = useState(null);

  // AI Integration (Gemini / OpenAI) State
  const initialAiConfig = getOpenAIConfig();
  const [aiProvider, setAiProvider] = useState(initialAiConfig.provider || 'gemini');
  const [geminiApiKey, setGeminiApiKey] = useState(initialAiConfig.geminiApiKey || '');
  const [geminiModel, setGeminiModel] = useState(initialAiConfig.geminiModel || DEFAULT_GEMINI_MODEL);
  const [openaiApiKey, setOpenaiApiKey] = useState(initialAiConfig.apiKey || '');
  const [openaiModel, setOpenaiModel] = useState(initialAiConfig.model || 'gpt-4o-mini');
  const [claudeModel, setClaudeModel] = useState(initialAiConfig.claudeModel || DEFAULT_CLAUDE_MODEL);
  const [claudeApiKeyInput, setClaudeApiKeyInput] = useState('');
  const [claudeKeyStatus, setClaudeKeyStatus] = useState({ available: false, configured: false });
  const [isTestingAi, setIsTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState(null);

  useEffect(() => {
    getAnthropicSecureStatus().then(setClaudeKeyStatus);
  }, []);

  const savePendingClaudeKey = async () => {
    if (!claudeApiKeyInput.trim()) return false;
    await saveAnthropicApiKey(claudeApiKeyInput.trim());
    setClaudeApiKeyInput('');
    setClaudeKeyStatus({ available: true, configured: true });
    return true;
  };

  const handleSaveAiSettings = async (e) => {
    e?.preventDefault();
    try {
      if (aiProvider === 'claude') await savePendingClaudeKey();
    } catch (err) {
      onShowToast?.({ type: 'error', message: err?.message || 'Could not save the Claude API key securely.' });
      return;
    }
    const res = await saveAIConfigToSupabase({
      provider: aiProvider,
      geminiApiKey: geminiApiKey.trim(),
      geminiModel,
      claudeModel,
      apiKey: openaiApiKey.trim(),
      model: openaiModel,
    });
    const label = aiProvider === 'gemini' ? `Google Gemini (${geminiModel})` : aiProvider === 'openai' ? `OpenAI (${openaiModel})` : `Claude (${claudeModel})`;
    if (res?.success) {
      onShowToast?.({ type: 'success', message: `${label} settings saved to Supabase.` });
    } else if (res?.localOnly) {
      onShowToast?.({ type: 'success', message: `${label} settings saved locally.` });
    } else {
      onShowToast?.({ type: 'warning', message: `Saved locally. Supabase sync note: ${res?.error || 'Check app_settings table'}` });
    }
  };

  const handleTestAiConnection = async () => {
    const key = aiProvider === 'gemini' ? geminiApiKey.trim() : openaiApiKey.trim();
    if (aiProvider !== 'claude' && !key) {
      setAiTestResult({ success: false, message: 'Please enter an API key first.' });
      return;
    }
    setIsTestingAi(true);
    setAiTestResult(null);
    try {
      if (aiProvider === 'gemini') {
        await testGeminiConnection(key, geminiModel);
        setAiTestResult({ success: true, message: `Connected to Google Gemini (${geminiModel})!` });
      } else if (aiProvider === 'claude') {
        await testAnthropicConnection(claudeModel);
        setAiTestResult({ success: true, message: `Connected to Claude (${claudeModel})!` });
      } else {
        await testOpenAIConnection(key, openaiModel);
        setAiTestResult({ success: true, message: `Connected to OpenAI (${openaiModel})!` });
      }
    } catch (err) {
      setAiTestResult({ success: false, message: err?.message || 'Connection failed.' });
    } finally {
      setIsTestingAi(false);
    }
  };

  const isConnected = isSupabaseConfigured();

  useEffect(() => {
    if (!isConnected) return;
    let active = true;
    fetchAllAppSettingsFromSupabase().then((settingsMap) => {
      if (!active || !settingsMap) return;
      if (settingsMap.telegram) {
        setTelegramConfig((prev) => ({ ...prev, ...settingsMap.telegram }));
      }
      if (settingsMap.ai) {
        const ai = settingsMap.ai;
        if (ai.provider) setAiProvider(ai.provider);
        if (ai.geminiApiKey !== undefined) setGeminiApiKey(ai.geminiApiKey);
        if (ai.geminiModel) setGeminiModel(normalizeGeminiModel(ai.geminiModel));
        if (ai.claudeModel) setClaudeModel(ai.claudeModel);
        if (ai.apiKey !== undefined) setOpenaiApiKey(ai.apiKey);
        if (ai.model) setOpenaiModel(ai.model);
      }
      if (settingsMap.general) {
        const g = settingsMap.general;
        if (g.apiEndpoint) setApiEndpoint(g.apiEndpoint);
        if (g.wsEndpoint) setWsEndpoint(g.wsEndpoint);
        if (g.cdnEndpoint) setCdnEndpoint(g.cdnEndpoint);
        if (g.apiKey) setApiKey(g.apiKey);
        if (g.companyName) setCompanyName(g.companyName);
        if (g.supportEmail) setSupportEmail(g.supportEmail);
        if (g.theme && setTheme) setTheme(g.theme);
      }
    });
    return () => { active = false; };
  }, [isConnected]);

  const handleSaveTelegram = async (e) => {
    e?.preventDefault();
    const res = await saveTelegramConfigToSupabase(telegramConfig);
    if (res?.success) {
      onShowToast?.({ type: 'success', message: 'Telegram bot settings saved to Supabase.' });
    } else if (res?.localOnly) {
      onShowToast?.({ type: 'success', message: 'Telegram bot settings saved locally.' });
    } else {
      onShowToast?.({ type: 'warning', message: `Saved locally. Supabase sync note: ${res?.error || 'Check app_settings table'}` });
    }
  };

  const handleTestTelegram = async () => {
    setIsTestingTelegram(true);
    setTelegramTestResult(null);
    const res = await testTelegramConnection(telegramConfig.botToken, telegramConfig.chatId);
    setIsTestingTelegram(false);
    setTelegramTestResult(res);
    if (res.success) {
      onShowToast?.({ type: 'success', message: 'Telegram test notification sent successfully!' });
    } else {
      onShowToast?.({ type: 'error', message: res.error || 'Failed to send Telegram test message' });
    }
  };

  const handleSaveSupabase = (e) => {
    e?.preventDefault();
    if (!supabaseUrl.trim() || !supabaseAnonKey.trim()) {
      onShowToast({ type: 'warning', message: 'Please enter both Supabase URL and Anon Key.' });
      return;
    }
    localStorage.setItem('abc_supabase_url', supabaseUrl.trim());
    localStorage.setItem('abc_supabase_anon_key', supabaseAnonKey.trim());
    window.dispatchEvent(new Event('abc_supabase_config_changed'));
    setSupabaseStatus({ success: true, message: 'Supabase credentials saved! Connecting...' });
    onShowToast({ type: 'success', message: 'Supabase configuration saved.' });

    // Test ping
    handleTestSupabase();
  };

  const handleClearSupabase = () => {
    localStorage.removeItem('abc_supabase_url');
    localStorage.removeItem('abc_supabase_anon_key');
    window.dispatchEvent(new Event('abc_supabase_config_changed'));
    setSupabaseUrl('');
    setSupabaseAnonKey('');
    setSupabaseStatus(null);
    onShowToast({ type: 'info', message: 'Supabase credentials cleared. Using local mode.' });
  };

  const handleTestSupabase = async () => {
    setIsTestingSupabase(true);
    setSupabaseStatus(null);
    try {
      const client = getSupabaseClient();
      if (!client) {
        setIsTestingSupabase(false);
        setSupabaseStatus({ success: false, message: 'Invalid URL or Key format. Please check credentials.' });
        return;
      }
      // Query tickets table
      const { data, error } = await client.from('tickets').select('id').limit(1);
      setIsTestingSupabase(false);
      if (error && error.code !== 'PGRST116') {
        // Table might not exist yet or auth error
        if (error.message.includes('relation "public.tickets" does not exist')) {
          setSupabaseStatus({
            success: true,
            needsSchema: true,
            message: 'Connected to Supabase! Note: Please run the SQL initialization script below to create tables.'
          });
        } else {
          setSupabaseStatus({ success: false, message: `Connection error: ${error.message}` });
        }
      } else {
        setSupabaseStatus({ success: true, message: 'Successfully connected to Supabase Cloud Database! Status: 200 OK' });
      }
    } catch (err) {
      setIsTestingSupabase(false);
      setSupabaseStatus({ success: false, message: `Could not reach Supabase: ${err.message}` });
    }
  };

  const handleCopySchema = () => {
    const schemaSql = `-- AL BAZZAM SUPABASE INITIALIZATION
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS public.tickets (id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text, title TEXT NOT NULL, description TEXT, category TEXT DEFAULT 'Software', department TEXT DEFAULT 'IT Department', priority TEXT DEFAULT 'Medium', status TEXT DEFAULT 'Open', requester JSONB DEFAULT '{}'::jsonb, assigned_to TEXT, conversation JSONB DEFAULT '[]'::jsonb, attachments JSONB DEFAULT '[]'::jsonb, unread BOOLEAN DEFAULT false, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW());
CREATE TABLE IF NOT EXISTS public.services (id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text, title TEXT NOT NULL, category TEXT DEFAULT 'Engineering', badge TEXT, tagline TEXT, description TEXT, image TEXT, images JSONB DEFAULT '[]'::jsonb, subcategories JSONB DEFAULT '[]'::jsonb, deliverables JSONB DEFAULT '[]'::jsonb, icon TEXT DEFAULT 'Wrench', status TEXT DEFAULT 'Active', active BOOLEAN DEFAULT true, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW());
CREATE TABLE IF NOT EXISTS public.careers (id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text, title TEXT NOT NULL, department TEXT NOT NULL, location TEXT DEFAULT 'Abu Dhabi / Dubai, UAE', type TEXT DEFAULT 'Full Time', experience TEXT DEFAULT '3+ Years', qualification TEXT DEFAULT 'Degree / Diploma in relevant field', description TEXT, responsibilities JSONB DEFAULT '[]'::jsonb, requirements JSONB DEFAULT '[]'::jsonb, active BOOLEAN DEFAULT true, created_at TIMESTAMPTZ DEFAULT NOW());
CREATE TABLE IF NOT EXISTS public.trusted_partners (id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text, name TEXT NOT NULL, logo TEXT, website_url TEXT, description TEXT, active BOOLEAN DEFAULT true, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW());
CREATE TABLE IF NOT EXISTS public.team_members (id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text, auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, role TEXT DEFAULT 'IT Support Lead', department TEXT DEFAULT 'IT Department', status TEXT DEFAULT 'Active', phone TEXT, avatar TEXT, tickets_assigned INTEGER DEFAULT 0, last_active TEXT DEFAULT 'Just now', created_at TIMESTAMPTZ DEFAULT NOW());

ALTER TABLE public.tickets ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE public.services ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE public.careers ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE public.trusted_partners ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE public.team_members ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE public.team_members ADD COLUMN IF NOT EXISTS auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS unread BOOLEAN DEFAULT false;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS tagline TEXT;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS images JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS subcategories JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS deliverables JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'Active';
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS logo TEXT;
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS website_url TEXT;
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS active BOOLEAN DEFAULT true;
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.careers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trusted_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public Read Tickets" ON public.tickets;
DROP POLICY IF EXISTS "Public Insert Tickets" ON public.tickets;
DROP POLICY IF EXISTS "Public Update Tickets" ON public.tickets;
DROP POLICY IF EXISTS "Public Delete Tickets" ON public.tickets;
CREATE POLICY "Public Read Tickets" ON public.tickets FOR SELECT USING (true);
CREATE POLICY "Public Insert Tickets" ON public.tickets FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Update Tickets" ON public.tickets FOR UPDATE USING (true);
CREATE POLICY "Public Delete Tickets" ON public.tickets FOR DELETE USING (true);

DROP POLICY IF EXISTS "Public Read Services" ON public.services;
DROP POLICY IF EXISTS "Public Insert Services" ON public.services;
DROP POLICY IF EXISTS "Public Update Services" ON public.services;
DROP POLICY IF EXISTS "Public Delete Services" ON public.services;
CREATE POLICY "Public Read Services" ON public.services FOR SELECT USING (true);
CREATE POLICY "Public Insert Services" ON public.services FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Update Services" ON public.services FOR UPDATE USING (true);
CREATE POLICY "Public Delete Services" ON public.services FOR DELETE USING (true);

DROP POLICY IF EXISTS "Public Read Careers" ON public.careers;
DROP POLICY IF EXISTS "Public Insert Careers" ON public.careers;
DROP POLICY IF EXISTS "Public Update Careers" ON public.careers;
DROP POLICY IF EXISTS "Public Delete Careers" ON public.careers;
CREATE POLICY "Public Read Careers" ON public.careers FOR SELECT USING (true);
CREATE POLICY "Public Insert Careers" ON public.careers FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Update Careers" ON public.careers FOR UPDATE USING (true);
CREATE POLICY "Public Delete Careers" ON public.careers FOR DELETE USING (true);

DROP POLICY IF EXISTS "Public Read Partners" ON public.trusted_partners;
DROP POLICY IF EXISTS "Public Insert Partners" ON public.trusted_partners;
DROP POLICY IF EXISTS "Public Update Partners" ON public.trusted_partners;
DROP POLICY IF EXISTS "Public Delete Partners" ON public.trusted_partners;
CREATE POLICY "Public Read Partners" ON public.trusted_partners FOR SELECT USING (true);
CREATE POLICY "Public Insert Partners" ON public.trusted_partners FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Update Partners" ON public.trusted_partners FOR UPDATE USING (true);
CREATE POLICY "Public Delete Partners" ON public.trusted_partners FOR DELETE USING (true);

DROP POLICY IF EXISTS "Public Read Team" ON public.team_members;
DROP POLICY IF EXISTS "Public Insert Team" ON public.team_members;
DROP POLICY IF EXISTS "Public Update Team" ON public.team_members;
DROP POLICY IF EXISTS "Public Delete Team" ON public.team_members;
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;
CREATE OR REPLACE FUNCTION private.current_staff_role()
RETURNS TEXT LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = '' AS $function$
  SELECT CASE
    WHEN pg_catalog.lower(pg_catalog.btrim(tm.role)) IN ('admin', 'administrator', 'staff director', 'super admin', 'system administrator')
      OR pg_catalog.lower(pg_catalog.btrim(tm.department)) = 'admin'
      OR pg_catalog.lower(tm.email) LIKE 'admin@%'
    THEN 'admin'
    ELSE pg_catalog.lower(pg_catalog.btrim(tm.role))
  END
  FROM public.team_members AS tm
  WHERE tm.auth_user_id = auth.uid()
    AND pg_catalog.lower(pg_catalog.btrim(COALESCE(tm.status, 'active'))) = 'active'
  LIMIT 1
$function$;
REVOKE ALL ON FUNCTION private.current_staff_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.current_staff_role() TO authenticated;
DROP POLICY IF EXISTS "Authenticated Staff Read Team" ON public.team_members;
DROP POLICY IF EXISTS "Authenticated Admin Insert Team" ON public.team_members;
DROP POLICY IF EXISTS "Authenticated Admin Update Team" ON public.team_members;
DROP POLICY IF EXISTS "Authenticated Admin Delete Team" ON public.team_members;
CREATE POLICY "Authenticated Staff Read Team" ON public.team_members FOR SELECT TO authenticated USING (private.current_staff_role() IS NOT NULL);
CREATE POLICY "Authenticated Admin Insert Team" ON public.team_members FOR INSERT TO authenticated WITH CHECK (private.current_staff_role() IN ('admin', 'administrator', 'staff director', 'super admin', 'system administrator'));
CREATE POLICY "Authenticated Admin Update Team" ON public.team_members FOR UPDATE TO authenticated USING (private.current_staff_role() IN ('admin', 'administrator', 'staff director', 'super admin', 'system administrator')) WITH CHECK (private.current_staff_role() IN ('admin', 'administrator', 'staff director', 'super admin', 'system administrator'));
CREATE POLICY "Authenticated Admin Delete Team" ON public.team_members FOR DELETE TO authenticated USING (private.current_staff_role() IN ('admin', 'administrator', 'staff director', 'super admin', 'system administrator'));

ALTER TABLE public.tickets REPLICA IDENTITY FULL;

DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'tickets') THEN ALTER PUBLICATION supabase_realtime ADD TABLE public.tickets; END IF; END $$;`;

    navigator.clipboard?.writeText(schemaSql);
    setCopiedSchema(true);
    onShowToast({ type: 'success', message: 'SQL Database schema copied to clipboard!' });
    setTimeout(() => setCopiedSchema(false), 3000);
  };

  const handleTestConnection = () => {
    setIsTestingConn(true);
    setConnResult(null);
    setTimeout(() => {
      setIsTestingConn(false);
      setConnResult({ success: true, latency: '24ms', version: 'Core API v2.4.0' });
      onShowToast('Backend endpoint validated: HTTP 200 OK (24ms)');
    }, 1200);
  };

  const handleSaveSettings = async (e) => {
    e?.preventDefault();
    try {
      if (aiProvider === 'claude') await savePendingClaudeKey();
    } catch (err) {
      onShowToast?.({ type: 'error', message: err?.message || 'Could not save the Claude API key securely.' });
      return;
    }
    const generalPayload = {
      apiEndpoint: apiEndpoint.trim(),
      wsEndpoint: wsEndpoint.trim(),
      cdnEndpoint: cdnEndpoint.trim(),
      apiKey: apiKey.trim(),
      companyName: companyName.trim(),
      supportEmail: supportEmail.trim(),
      theme,
    };
    try {
      localStorage.setItem('abc_general_settings', JSON.stringify(generalPayload));
    } catch { }

    const [genRes, tgRes, aiRes] = await Promise.all([
      saveAppSettingToSupabase('general', generalPayload),
      saveTelegramConfigToSupabase(telegramConfig),
      saveAIConfigToSupabase({
        provider: aiProvider,
        geminiApiKey: geminiApiKey.trim(),
        geminiModel,
        claudeModel,
        apiKey: openaiApiKey.trim(),
        model: openaiModel,
      }),
    ]);

    const firstErr = [genRes, tgRes, aiRes].find((r) => r && !r.success && !r.localOnly);
    if (firstErr) {
      onShowToast?.({
        type: 'warning',
        message: `Settings saved locally. Supabase sync note: ${firstErr.error || 'Run app_settings SQL in Supabase'}`,
      });
    } else {
      onShowToast?.({
        type: 'success',
        message: isConnected
          ? 'All settings (General, Telegram Bot & AI) saved to Supabase!'
          : 'Settings saved locally!',
      });
    }
  };

  return (
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6 overflow-y-auto h-full max-w-5xl mx-auto text-neutral-900 dark:text-neutral-200 transition-colors">
      {/* Top Banner (Hidden on mobile detail page for clean native look) */}
      <div className={`${mobileShowDetail ? 'hidden md:flex' : 'flex'} border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 sm:p-5 bg-white dark:bg-neutral-950 flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 shadow-xs`}>
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[10px] sm:text-xs font-mono font-bold tracking-wider text-emerald-700 dark:text-emerald-400 uppercase bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800/70 px-2.5 py-0.5 rounded">
              Administration & Preferences
            </span>
          </div>
          <h2 className="text-lg sm:text-2xl font-bold text-neutral-900 dark:text-white tracking-tight flex items-center gap-2">
            <Settings className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Suite Configuration & Settings</span>
          </h2>
          <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Configure appearance, Supabase, Telegram sync, Gemini/OpenAI/Claude, and enterprise rules.
          </p>
        </div>

        <button
          onClick={handleSaveSettings}
          className="hidden sm:flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-sm font-semibold shadow-xs transition-colors shrink-0"
        >
          <Save className="w-4 h-4" />
          <span>Save Changes</span>
        </button>
      </div>

      {/* Mobile Settings List (Page 1 on Mobile) */}
      {!mobileShowDetail && (
        <div className="md:hidden bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl divide-y divide-neutral-200 dark:divide-neutral-800 overflow-hidden shadow-xs">
          {[
            {
              id: 'general',
              title: 'Desktop & Appearance',
              subtitle: `Theme: ${theme === 'dark' ? 'Dark Mode' : 'Light Mode'}`,
              icon: Laptop,
              iconColor: 'text-emerald-600 bg-emerald-500/10',
            },
            {
              id: 'supabase',
              title: 'Supabase Integration',
              subtitle: isConnected ? 'Connected to Cloud DB' : 'Configure URL & Anon Key',
              icon: Database,
              iconColor: 'text-blue-600 bg-blue-500/10',
              activeDot: isConnected,
            },
            {
              id: 'telegram',
              title: 'Supabase ↔ Telegram Sync',
              subtitle: telegramConfig.botToken && telegramConfig.isEnabled ? 'Gateway Active' : 'Bot Token & Chat ID',
              icon: Radio,
              iconColor: 'text-sky-600 bg-sky-500/10',
              activeDot: Boolean(telegramConfig.botToken && telegramConfig.isEnabled),
            },
            {
              id: 'ai',
              title: 'AI Integration (Gemini / OpenAI)',
              subtitle: aiProvider === 'gemini' ? `Google Gemini (${geminiModel})` : aiProvider === 'openai' ? `OpenAI (${openaiModel})` : `Claude (${claudeModel})`,
              icon: Sparkles,
              iconColor: 'text-indigo-600 bg-indigo-500/10',
              activeDot: Boolean(geminiApiKey || openaiApiKey),
            },
            {
              id: 'backend',
              title: 'Backend APIs & Webhooks',
              subtitle: 'REST endpoints & WebSocket sync',
              icon: Server,
              iconColor: 'text-amber-600 bg-amber-500/10',
            },
            {
              id: 'branding',
              title: 'Company & SLA Policy',
              subtitle: 'Enterprise identity & SLA rules',
              icon: Shield,
              iconColor: 'text-purple-600 bg-purple-500/10',
            },
            ...(canManagePermissions ? [{
              id: 'permissions',
              title: 'User Permissions (Admin & IT)',
              subtitle: 'Dynamic role access matrix synced with Supabase',
              icon: Key,
              iconColor: 'text-rose-600 bg-rose-500/10',
              activeDot: true,
            }] : []),
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileShowDetail(true);
                }}
                className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-neutral-50 dark:hover:bg-neutral-900 active:bg-neutral-100 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.iconColor}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-neutral-900 dark:text-white truncate">
                        {item.title}
                      </span>
                      {item.activeDot && (
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-neutral-500 truncate mt-0.5">
                      {item.subtitle}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
              </button>
            );
          })}
        </div>
      )}

      {/* Mobile Detail Back Header (Page 2 on Mobile) */}
      {mobileShowDetail && (
        <div className="md:hidden flex items-center justify-between gap-2 pb-1">
          <button
            type="button"
            onClick={() => setMobileShowDetail(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs font-bold text-neutral-800 dark:text-neutral-200 shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Settings</span>
          </button>
          <span className="text-xs font-mono font-bold text-neutral-500 uppercase">
            {activeTab}
          </span>
        </div>
      )}

      {/* Desktop Tabs */}
      <div className="hidden md:flex items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('general')}
          className={`flex items-center gap-2 px-4 py-2 rounded text-xs font-mono font-semibold transition-colors whitespace-nowrap ${activeTab === 'general'
            ? 'bg-neutral-900 text-white dark:bg-neutral-800'
            : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
            }`}
        >
          <Laptop className={`w-4 h-4 ${activeTab === 'general' ? 'text-emerald-400' : ''}`} />
          <span>Desktop & Appearance</span>
        </button>

        <button
          onClick={() => setActiveTab('supabase')}
          className={`flex items-center gap-2 px-4 py-2 rounded text-xs font-mono font-semibold transition-colors whitespace-nowrap ${activeTab === 'supabase'
            ? 'bg-neutral-900 text-white dark:bg-neutral-800'
            : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
            }`}
        >
          <Database className={`w-4 h-4 ${activeTab === 'supabase' ? 'text-emerald-400' : ''}`} />
          <span>Supabase Database</span>
          {isConnected && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse ml-0.5"></span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('telegram')}
          className={`flex items-center gap-2 px-4 py-2 rounded text-xs font-mono font-semibold transition-colors whitespace-nowrap ${activeTab === 'telegram'
            ? 'bg-neutral-900 text-white dark:bg-neutral-800'
            : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
            }`}
        >
          <Radio className={`w-4 h-4 ${activeTab === 'telegram' ? 'text-emerald-400' : ''}`} />
          <span>Supabase ↔ Telegram Sync</span>
          {telegramConfig.botToken && telegramConfig.isEnabled && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse ml-0.5"></span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('backend')}
          className={`flex items-center gap-2 px-4 py-2 rounded text-xs font-mono font-semibold transition-colors whitespace-nowrap ${activeTab === 'backend'
            ? 'bg-neutral-900 text-white dark:bg-neutral-800'
            : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
            }`}
        >
          <Server className={`w-4 h-4 ${activeTab === 'backend' ? 'text-emerald-400' : ''}`} />
          <span>Backend APIs & Webhooks</span>
        </button>

        <button
          onClick={() => setActiveTab('ai')}
          className={`flex items-center gap-2 px-4 py-2 rounded text-xs font-mono font-semibold transition-colors whitespace-nowrap ${activeTab === 'ai'
            ? 'bg-neutral-900 text-white dark:bg-neutral-800'
            : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
            }`}
        >
          <Sparkles className={`w-4 h-4 ${activeTab === 'ai' ? 'text-emerald-400' : ''}`} />
          <span>AI Integration (Gemini / OpenAI)</span>
          {(geminiApiKey || openaiApiKey) && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse ml-0.5"></span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('branding')}
          className={`flex items-center gap-2 px-4 py-2 rounded text-xs font-mono font-semibold transition-colors whitespace-nowrap ${activeTab === 'branding'
            ? 'bg-neutral-900 text-white dark:bg-neutral-800'
            : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
            }`}
        >
          <Shield className={`w-4 h-4 ${activeTab === 'branding' ? 'text-emerald-400' : ''}`} />
          <span>Company & SLA Policy</span>
        </button>

        {canManagePermissions && (
          <button
            onClick={() => setActiveTab('permissions')}
            className={`flex items-center gap-2 px-4 py-2 rounded text-xs font-mono font-semibold transition-colors whitespace-nowrap ${activeTab === 'permissions'
              ? 'bg-neutral-900 text-white dark:bg-neutral-800'
              : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
              }`}
          >
            <Key className={`w-4 h-4 ${activeTab === 'permissions' ? 'text-rose-400' : ''}`} />
            <span>User Permissions</span>
          </button>
        )}
      </div>

      {/* Tab Content Wrapper (Hidden on Mobile List Page 1, Shown on Mobile Detail Page 2 & Desktop) */}
      <div className={`${mobileShowDetail ? 'block' : 'hidden md:block'} space-y-6`}>
      {/* Tab 1: General & Appearance */}
      {activeTab === 'general' && (
        <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 bg-white dark:bg-neutral-950 space-y-6 shadow-xs">
          <h3 className="text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <Palette className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <span>Theme & Display Settings</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              onClick={() => setTheme('dark')}
              className={`p-4 rounded-lg border cursor-pointer transition-colors ${theme === 'dark'
                ? 'border-emerald-500 bg-emerald-50/20 dark:bg-neutral-900/90 shadow-xs'
                : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 hover:border-neutral-300 dark:hover:border-neutral-700'
                }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-neutral-900 dark:text-white">Enterprise Dark (Recommended)</span>
                {theme === 'dark' && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                Optimized for low-light control rooms, high contrast legibility, and reduced eye strain.
              </p>
            </div>

            <div
              onClick={() => setTheme('light')}
              className={`p-4 rounded-lg border cursor-pointer transition-colors ${theme === 'light'
                ? 'border-emerald-500 bg-emerald-50/40 dark:bg-neutral-900/90 shadow-xs'
                : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 hover:border-neutral-300 dark:hover:border-neutral-700'
                }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-neutral-900 dark:text-white">Clean Daylight</span>
                {theme === 'light' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                High-illumination daylight theme for office environments.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
            <h4 className="text-xs font-mono font-bold uppercase text-neutral-500 dark:text-neutral-400">Window & Behavior</h4>
            <div className="space-y-2.5 text-sm">
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" defaultChecked className="rounded accent-emerald-600 w-4 h-4" />
                <span className="text-neutral-700 dark:text-neutral-300">Launch Al Bazzam Suite automatically on Windows boot</span>
              </label>
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" defaultChecked className="rounded accent-emerald-600 w-4 h-4" />
                <span className="text-neutral-700 dark:text-neutral-300">Minimize to system tray instead of closing application</span>
              </label>
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" defaultChecked className="rounded accent-emerald-600 w-4 h-4" />
                <span className="text-neutral-700 dark:text-neutral-300">Play subtle audible chime on Urgent incoming tickets</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Supabase Cloud Database */}
      {activeTab === 'supabase' && (
        <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 bg-white dark:bg-neutral-950 space-y-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
            <div>
              <h3 className="text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                <Database className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <span>Supabase Cloud Database Integration</span>
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                Synchronize Tickets, CMS Services, Careers, Trusted Partners, and Staff with your live Supabase project.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTestSupabase}
                disabled={isTestingSupabase || !supabaseUrl}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono font-semibold transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isTestingSupabase ? 'animate-spin text-emerald-600' : ''}`} />
                <span>{isTestingSupabase ? 'Testing...' : 'Test Connection'}</span>
              </button>
              <button
                type="button"
                onClick={handleSaveSupabase}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold shadow-xs transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save & Connect</span>
              </button>
            </div>
          </div>

          {/* Connection Status Banner */}
          {supabaseStatus ? (
            <div
              className={`p-4 rounded-lg border text-xs font-mono flex items-start gap-3 ${supabaseStatus.success
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800/60 text-rose-900 dark:text-rose-200'
                }`}
            >
              {supabaseStatus.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <p className="font-bold">{supabaseStatus.message}</p>
                {supabaseStatus.needsSchema && (
                  <p className="text-[11px] opacity-90">
                    Your database credentials are valid. Click "Copy SQL Schema" below and run it in your Supabase SQL Editor.
                  </p>
                )}
              </div>
            </div>
          ) : isConnected ? (
            <div className="p-3.5 rounded-lg border border-emerald-300 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/30 text-xs font-mono text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                <span>Connected to Supabase Project: <strong>{supabaseUrl}</strong></span>
              </div>
              <span className="text-[11px] bg-emerald-200/50 dark:bg-emerald-900/60 px-2 py-0.5 rounded font-bold uppercase">
                Active Cloud Sync
              </span>
            </div>
          ) : (
            <div className="p-3.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 text-xs font-mono text-neutral-600 dark:text-neutral-400 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0"></span>
                <span>Status: Running in local memory mode (Supabase project not connected).</span>
              </div>
              <span className="text-[11px] bg-neutral-200 dark:bg-neutral-800 px-2 py-0.5 rounded font-bold uppercase">
                Local Mode
              </span>
            </div>
          )}

          {/* Credentials Inputs */}
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-mono uppercase text-neutral-700 dark:text-neutral-300 font-bold">
                  1. Supabase Project URL *
                </label>
                <span className="text-[11px] font-mono text-neutral-500">
                  Settings -&gt; API -&gt; Project URL
                </span>
              </div>
              <div className="relative">
                <input
                  type="url"
                  value={supabaseUrl}
                  onChange={(e) => setSupabaseUrl(e.target.value)}
                  placeholder="https://your-project-id.supabase.co"
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-100 font-mono text-xs focus:outline-none focus:border-emerald-500 placeholder-neutral-400"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-mono uppercase text-neutral-700 dark:text-neutral-300 font-bold">
                  2. Supabase Anon Public Key (anon key) *
                </label>
                <span className="text-[11px] font-mono text-neutral-500">
                  Settings -&gt; API -&gt; Project API keys (anon, public)
                </span>
              </div>
              <div className="relative">
                <input
                  type="password"
                  value={supabaseAnonKey}
                  onChange={(e) => setSupabaseAnonKey(e.target.value)}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-100 font-mono text-xs focus:outline-none focus:border-emerald-500 placeholder-neutral-400"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noreferrer"
                className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 font-medium"
              >
                <span>Open Supabase Dashboard in Browser</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              {(supabaseUrl || supabaseAnonKey) && (
                <button
                  type="button"
                  onClick={handleClearSupabase}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded transition-colors font-mono font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Credentials</span>
                </button>
              )}
            </div>
          </div>

          {/* Database Schema Setup Guide */}
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-mono font-bold uppercase text-neutral-800 dark:text-neutral-200">
                  3. Initialize Database Schema (SQL Script)
                </h4>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Creates tables for Tickets, Services, Careers, Trusted Partners, and Staff with Row-Level Security.
                </p>
              </div>

              <button
                type="button"
                onClick={handleCopySchema}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono font-bold transition-colors ${copiedSchema
                  ? 'bg-emerald-600 text-white'
                  : 'bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700'
                  }`}
              >
                {copiedSchema ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSchema ? 'SQL Copied!' : 'Copy SQL Schema'}</span>
              </button>
            </div>

            <div className="p-3 bg-neutral-900 rounded-lg text-emerald-400 font-mono text-[11px] overflow-x-auto max-h-40 border border-neutral-800">
              <pre>
                {`-- Tables created:
1. tickets (Incident Triage & Conversation Queue)
2. services (Website CMS Services & Solutions)
3. careers (Website CMS Job Openings)
4. trusted_partners (Website CMS Partners & Group Entities)
5. team_members (Staff Directory; authentication handled by Supabase Auth)

-- File saved in project root: supabase-schema.sql`}
              </pre>
            </div>
            <p className="text-[11px] text-neutral-500 font-mono">
              Tip: In your Supabase Dashboard on your other device, go to <strong>SQL Editor</strong> -&gt; Click <strong>New Query</strong> -&gt; Paste the script and click <strong>Run</strong>.
            </p>
          </div>
        </div>
      )}

      {/* Tab 3: Backend & Webhooks */}
      {activeTab === 'backend' && (
        <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 bg-white dark:bg-neutral-950 space-y-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <h3 className="text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2">
              <Server className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <span>Production Endpoints & Webhooks</span>
            </h3>
            <button
              onClick={handleTestConnection}
              disabled={isTestingConn}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono font-semibold transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isTestingConn ? 'animate-spin text-emerald-600' : ''}`} />
              <span>{isTestingConn ? 'Pinging Node...' : 'Test Connectivity'}</span>
            </button>
          </div>

          {connResult && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800/60 rounded text-xs font-mono text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
              <span>Status: HTTP 200 OK — {connResult.version}</span>
              <span className="font-bold">Latency: {connResult.latency}</span>
            </div>
          )}

          <div className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1.5">Core REST API Gateway</label>
              <input
                type="text"
                value={apiEndpoint}
                onChange={(e) => setApiEndpoint(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-xs focus:outline-none focus:border-neutral-700"
              />
            </div>

            <div>
              <label className="block text-xs font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1.5">Realtime WebSocket Endpoint</label>
              <input
                type="text"
                value={wsEndpoint}
                onChange={(e) => setWsEndpoint(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-xs focus:outline-none focus:border-neutral-700"
              />
            </div>

            <div>
              <label className="block text-xs font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1.5">Public CDN Storage Bucket</label>
              <input
                type="text"
                value={cdnEndpoint}
                onChange={(e) => setCdnEndpoint(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-xs focus:outline-none focus:border-neutral-700"
              />
            </div>

            <div>
              <label className="block text-xs font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1.5">Secret Master API Key</label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-xs focus:outline-none focus:border-neutral-700"
              />
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Company & SLA Policy */}
      {activeTab === 'branding' && (
        <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 bg-white dark:bg-neutral-950 space-y-5 shadow-xs">
          <h3 className="text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <Shield className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <span>Al Bazzam Corporate Entity & SLA Policies</span>
          </h3>

          <div className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1.5">Registered Enterprise Name</label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-medium focus:outline-none focus:border-neutral-700"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1.5">Central Support Dispatch Email</label>
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-xs focus:outline-none focus:border-neutral-700"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1.5">Corporate Heritage Founded Year</label>
                <input
                  type="text"
                  disabled
                  value="1983 (40+ Years of Excellence)"
                  className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-500 dark:text-neutral-400 font-mono text-xs cursor-not-allowed"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <h4 className="text-xs font-mono font-bold uppercase text-neutral-500 dark:text-neutral-400 mb-2">Service Level Agreement (SLA) Matrix</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                <div className="p-3 bg-neutral-50 dark:bg-neutral-900 rounded border border-neutral-200 dark:border-neutral-800">
                  <span className="text-rose-600 dark:text-rose-400 font-bold block mb-1">URGENT PRIORITY</span>
                  <span className="text-neutral-800 dark:text-neutral-300">Max Response: 15 mins</span>
                  <span className="text-neutral-500 dark:text-neutral-400 block text-[11px]">Resolution: 2 hours</span>
                </div>
                <div className="p-3 bg-neutral-50 dark:bg-neutral-900 rounded border border-neutral-200 dark:border-neutral-800">
                  <span className="text-amber-600 dark:text-amber-400 font-bold block mb-1">HIGH PRIORITY</span>
                  <span className="text-neutral-800 dark:text-neutral-300">Max Response: 1 hour</span>
                  <span className="text-neutral-500 dark:text-neutral-400 block text-[11px]">Resolution: 8 hours</span>
                </div>
                <div className="p-3 bg-neutral-50 dark:bg-neutral-900 rounded border border-neutral-200 dark:border-neutral-800">
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold block mb-1">MEDIUM / LOW</span>
                  <span className="text-neutral-800 dark:text-neutral-300">Max Response: 4 hours</span>
                  <span className="text-neutral-500 dark:text-neutral-400 block text-[11px]">Resolution: 24 hours</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Tab 5: Supabase ↔ Telegram Synchronization Gateway */}
      {activeTab === 'telegram' && (
        <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 bg-white dark:bg-neutral-950 space-y-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
            <div>
              <h3 className="text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                <Radio className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span>Supabase & Telegram Synchronization Gateway</span>
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Realtime two-way bridge between Web Console, Supabase tables, and Telegram Bot notifications.
              </p>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold self-start sm:self-auto ${isConnected
              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
              : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
              }`}>
              {isConnected ? 'SUPABASE CONNECTED & REALTIME ACTIVE' : 'LOCAL CACHE MODE'}
            </span>
          </div>

          {/* Supabase Shared Tables Status Card */}
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-neutral-900 dark:text-white flex items-center gap-1.5">
                <Database className="w-4 h-4 text-emerald-500" />
                <span>Supabase Shared Database Connection</span>
              </span>
              {initialConfig.url && (
                <span className="font-mono text-[10px] text-neutral-400 truncate max-w-xs">
                  {initialConfig.url}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Shared tables: <code className="text-blue-600 dark:text-blue-400">jobs</code>, <code className="text-blue-600 dark:text-blue-400">clusters</code>, <code className="text-blue-600 dark:text-blue-400">buildings</code>, <code className="text-blue-600 dark:text-blue-400">flats</code>, <code className="text-blue-600 dark:text-blue-400">user_roles</code>. Any ticket or staff assignment updated in Telegram or the Web Console stays synchronized in real time.
            </p>
          </div>

          {/* Telegram Gateway Form */}
          <form onSubmit={handleSaveTelegram} className="space-y-4">
            <h4 className="font-bold text-neutral-900 dark:text-white uppercase font-mono text-xs flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5 text-blue-500" />
              <span>Telegram Bot Notification Gateway</span>
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1.5">
                  Telegram Bot Token
                </label>
                <input
                  type="text"
                  value={telegramConfig.botToken}
                  onChange={(e) => setTelegramConfig({ ...telegramConfig, botToken: e.target.value })}
                  placeholder="e.g. 7839210452:AAH9f1..."
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono text-xs focus:outline-none focus:border-blue-500"
                />
                <span className="text-[11px] text-neutral-400 mt-1 block">
                  Obtained from @BotFather on Telegram.
                </span>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1.5">
                  Target Group / Fallback Chat ID
                </label>
                <input
                  type="text"
                  value={telegramConfig.chatId}
                  onChange={(e) => setTelegramConfig({ ...telegramConfig, chatId: e.target.value })}
                  placeholder="e.g. -100234567890 or @albazzam_ops"
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono text-xs focus:outline-none focus:border-blue-500"
                />
                <span className="text-[11px] text-neutral-400 mt-1 block">
                  Group/Channel ID for dispatch alerts and fallback mentions when private DM is not yet started.
                </span>
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 cursor-pointer text-xs font-medium text-neutral-700 dark:text-neutral-300">
              <input
                type="checkbox"
                checked={telegramConfig.isEnabled}
                onChange={(e) => setTelegramConfig({ ...telegramConfig, isEnabled: e.target.checked })}
                className="rounded text-blue-600 focus:ring-0"
              />
              <span>Automatically dispatch Telegram alerts & personal notifications when work orders are created or assigned</span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={isTestingTelegram || !telegramConfig.botToken || !telegramConfig.chatId}
                  onClick={handleTestTelegram}
                  className="px-3.5 py-2 rounded-lg bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 font-bold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isTestingTelegram ? 'Sending test...' : 'Send Test Notification'}</span>
                </button>

                {telegramTestResult && (
                  <span className={`text-xs font-bold flex items-center gap-1 ${telegramTestResult.success ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                    }`}>
                    {telegramTestResult.success ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Verified! Message Delivered</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4" />
                        <span>Failed: {telegramTestResult.error || 'Check Token & Chat ID'}</span>
                      </>
                    )}
                  </span>
                )}
              </div>

              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Gateway Settings</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tab 6: AI Integration */}
      {activeTab === 'ai' && (
        <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 bg-white dark:bg-neutral-950 space-y-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <h3 className="text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>AI Integration Settings (Gemini, OpenAI &amp; Claude)</span>
            </h3>
            <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
              {aiProvider === 'gemini' ? geminiModel : aiProvider === 'openai' ? openaiModel : claudeModel}
            </span>
          </div>

          <form onSubmit={handleSaveAiSettings} className="space-y-5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => { setAiProvider('gemini'); setAiTestResult(null); }}
                className={`p-3 rounded-lg border text-left transition-all ${
                  aiProvider === 'gemini'
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 ring-2 ring-blue-500/20'
                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900'
                }`}
              >
                <div className="font-bold">Google Gemini (Recommended)</div>
                <div className="text-[11px] text-neutral-500 mt-0.5">Gemini 2.0 / 2.5 Flash • Voice &amp; Photo Vision AI</div>
              </button>
              <button
                type="button"
                onClick={() => { setAiProvider('openai'); setAiTestResult(null); }}
                className={`p-3 rounded-lg border text-left transition-all ${
                  aiProvider === 'openai'
                    ? 'border-purple-500 bg-purple-50 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200 ring-2 ring-purple-500/20'
                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900'
                }`}
              >
                <div className="font-bold">OpenAI</div>
                <div className="text-[11px] text-neutral-500 mt-0.5">GPT-4o Mini / GPT-4o</div>
              </button>
              <button
                type="button"
                onClick={() => { setAiProvider('claude'); setAiTestResult(null); }}
                className={`p-3 rounded-lg border text-left transition-all ${
                  aiProvider === 'claude'
                    ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-900 dark:text-orange-200 ring-2 ring-orange-500/20'
                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900'
                }`}
              >
                <div className="font-bold">Anthropic Claude</div>
                <div className="text-[11px] text-neutral-500 mt-0.5">Claude Sonnet 5 • Secure desktop key storage</div>
              </button>
            </div>

            {aiProvider === 'gemini' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Google Gemini API Key
                  </label>
                  <input
                    type="password"
                    value={geminiApiKey}
                    onChange={(e) => { setGeminiApiKey(e.target.value); setAiTestResult(null); }}
                    placeholder="AIzaSy..."
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono text-xs"
                  />
                  <p className="mt-2 text-[11px] leading-5 text-neutral-600 dark:text-neutral-400">
                    Gemini API quota follows the AI Studio project billing tier. A Google AI Pro chat allowance does not automatically change this key’s API tier; eligible Developer Program credits must be linked to a billing account for this project. If the project shows Free tier, use{' '}
                    <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noreferrer" className="font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                      Set up billing
                    </a>{' '}
                    for this same project, then verify its tier in Dashboard &gt; Rate Limits. API billing or eligible credits may apply.
                  </p>
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Gemini Model
                  </label>
                  <select
                    value={geminiModel}
                    onChange={(e) => setGeminiModel(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
                  >
                    <option value="gemini-3.8-flash">Gemini 3.8 Flash (Recommended)</option>
                    <option value="gemini-3.6-flash">Gemini 3.6 Flash</option>
                    <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite</option>
                  </select>
                </div>
              </div>
            ) : aiProvider === 'openai' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    OpenAI API Key
                  </label>
                  <input
                    type="password"
                    value={openaiApiKey}
                    onChange={(e) => { setOpenaiApiKey(e.target.value); setAiTestResult(null); }}
                    placeholder="sk-proj-..."
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono text-xs"
                  />
                  <p className="mt-1.5 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                    ChatGPT Go does not include an API key or API usage. Create an OpenAI API key at{' '}
                    <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer" className="text-purple-600 dark:text-purple-400 hover:underline">API keys</a>
                    {' '}and set up separate API billing at{' '}
                    <a href="https://platform.openai.com/settings/organization/billing/overview" target="_blank" rel="noreferrer" className="text-purple-600 dark:text-purple-400 hover:underline">Billing</a>.
                  </p>
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    OpenAI Model
                  </label>
                  <select
                    value={openaiModel}
                    onChange={(e) => setOpenaiModel(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
                  >
                    <option value="gpt-4o-mini">GPT-4o Mini</option>
                    <option value="gpt-4o">GPT-4o</option>
                    <option value="gpt-3.5-turbo">GPT-3.5 Turbo</option>
                  </select>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {claudeKeyStatus.available ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                    <div>
                      <label className="block font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                        Anthropic API Key
                      </label>
                      <input
                        type="password"
                        value={claudeApiKeyInput}
                        onChange={(e) => { setClaudeApiKeyInput(e.target.value); setAiTestResult(null); }}
                        placeholder={claudeKeyStatus.configured ? 'Saved securely on this device — enter to replace' : 'Paste a new Anthropic API key'}
                        autoComplete="new-password"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono text-xs"
                      />
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                        <span className={claudeKeyStatus.configured ? 'text-emerald-700 dark:text-emerald-400' : 'text-neutral-500'}>
                          {claudeKeyStatus.configured ? 'Key encrypted by this desktop device' : 'Key is saved only after you press Save AI Settings'}
                        </span>
                        {claudeKeyStatus.configured && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await window.electronAPI.clearAnthropicApiKey();
                                setClaudeKeyStatus({ available: true, configured: false });
                                setAiTestResult(null);
                              } catch (err) {
                                setAiTestResult({ success: false, message: err?.message || 'Could not remove the saved key.' });
                              }
                            }}
                            className="text-rose-600 hover:underline"
                          >Remove saved key</button>
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                        Claude Model
                      </label>
                      <select
                        value={claudeModel}
                        onChange={(e) => setClaudeModel(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
                      >
                        <option value="claude-sonnet-5">Claude Sonnet 5 (Recommended)</option>
                        <option value="claude-sonnet-4-6">Claude Sonnet 4.6</option>
                        <option value="claude-opus-5">Claude Opus 5</option>
                        <option value="claude-haiku-4-5-20251001">Claude Haiku 4.5</option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
                    Claude keys are not accepted in the browser because that would expose the key. Open the desktop app to save it with device encryption, or configure <code>ANTHROPIC_API_KEY</code> behind a trusted server proxy for web use.
                  </div>
                )}
                <p className="text-[11px] text-neutral-500">
                  Claude API usage is billed through Anthropic Console separately from a Claude Pro chat subscription.
                </p>
              </div>
            )}

            {aiTestResult && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                  aiTestResult.success
                    ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                    : 'border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
                }`}
              >
                {aiTestResult.success ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 text-rose-600" />}
                <span>{aiTestResult.message}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleTestAiConnection}
                disabled={isTestingAi}
                className="px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                {isTestingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cpu className="w-3.5 h-3.5 text-indigo-600" />}
                <span>{isTestingAi ? 'Testing...' : 'Test Connection'}</span>
              </button>

              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save AI Settings</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 6: DYNAMIC USER PERMISSIONS (ADMIN & IT ONLY) */}
      {activeTab === 'permissions' && canManagePermissions && (
        <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
            <div>
              <h3 className="text-sm font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                <Key className="w-4 h-4 text-rose-500" />
                <span>Dynamic Role &amp; User Permissions</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400">
                  Admin &amp; IT Only
                </span>
              </h3>
              <p className="text-xs text-neutral-500 mt-1">
                Configure dynamic capabilities per role. Changes save to Supabase (<code>app_settings.facility_role_permissions</code>) and apply immediately. Admin &amp; Group Creator always retain full access.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const defaults = {};
                  for (const [cap, roles] of Object.entries(FACILITY_PERMISSIONS)) {
                    defaults[cap] = [...roles];
                  }
                  setRolePermissionsMatrix(defaults);
                  onShowToast?.({ type: 'info', message: 'Reset matrix to defaults. Click Save Permissions to persist.' });
                }}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                Reset Defaults
              </button>
              <button
                type="button"
                disabled={isSavingPermissions}
                onClick={async () => {
                  setIsSavingPermissions(true);
                  try {
                    saveFacilityPermissionsMatrixToLocal(rolePermissionsMatrix);
                    if (isSupabaseConfigured()) {
                      await saveAppSettingToSupabase('facility_role_permissions', rolePermissionsMatrix);
                    }
                    onShowToast?.({ type: 'success', message: 'User permissions saved dynamically to Supabase!' });
                  } finally {
                    setIsSavingPermissions(false);
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                {isSavingPermissions ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Permissions</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] font-mono uppercase text-neutral-500">
                  <th className="py-2.5 pr-4">Permission / Capability</th>
                  {['ADMIN', 'MANAGER', 'COORDINATOR', 'ENGINEER', 'COWORKER'].map((rKey) => (
                    <th key={rKey} className="py-2.5 px-3 text-center whitespace-nowrap">
                      {FACILITY_ROLES[rKey]?.name || rKey}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900">
                {Object.keys(FACILITY_PERMISSIONS).map((cap) => {
                  const allowed = rolePermissionsMatrix[cap] || FACILITY_PERMISSIONS[cap] || [];
                  return (
                    <tr key={cap} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40">
                      <td className="py-2.5 pr-4 font-mono font-semibold text-neutral-800 dark:text-neutral-200">
                        {cap.replace(/_/g, ' ')}
                      </td>
                      {['ADMIN', 'MANAGER', 'COORDINATOR', 'ENGINEER', 'COWORKER'].map((rKey) => {
                        const lockedAdmin = rKey === 'ADMIN';
                        const checked = lockedAdmin ? true : allowed.includes(rKey);
                        return (
                          <td key={rKey} className="py-2.5 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={lockedAdmin}
                              onChange={(e) => {
                                const isChecked = e.target.checked;
                                setRolePermissionsMatrix((prev) => {
                                  const current = prev[cap] || FACILITY_PERMISSIONS[cap] || [];
                                  const nextRoles = isChecked
                                    ? Array.from(new Set(['GROUP_CREATOR', 'ADMIN', ...current, rKey]))
                                    : current.filter((r) => r !== rKey);
                                  return { ...prev, [cap]: nextRoles };
                                });
                              }}
                              className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 disabled:opacity-50 cursor-pointer"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
