/**
 * Enterprise OpenAI Service & Smart Local Heuristic Fallback
 * 
 * Provides:
 * - Direct OpenAI API calls (gpt-4o-mini, gpt-4o, gpt-3.5-turbo) with user-configured API key
 * - Zero-config smart offline heuristic fallback so that even without an API key,
 *   auto-fill, scope generation, and milestone suggestions work instantly with 0 errors!
 */

import { saveAppSettingToSupabase } from './supabaseService';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
export const DEFAULT_CLAUDE_MODEL = 'claude-sonnet-5';

const isRetiredGeminiModel = (model) => {
  const id = String(model || '').trim();
  return /^gemini-1\.5-/i.test(id)
    || /^gemini-2\.0-/i.test(id)
    || /^gemini-2\.5-(flash|pro)(?:-|$)/i.test(id)
    || /^gemini-3\.5-flash$/i.test(id);
};

export const normalizeGeminiModel = (model) => {
  const id = String(model || '').trim();
  return !id || isRetiredGeminiModel(id) ? DEFAULT_GEMINI_MODEL : id;
};

const DEFAULT_CONFIG = {
  provider: 'gemini',
  apiKey: '',
  geminiApiKey: '',
  geminiModel: DEFAULT_GEMINI_MODEL,
  claudeModel: DEFAULT_CLAUDE_MODEL,
  model: 'gpt-4o-mini',
  temperature: 0.3,
  organization: ''
};

export const getOpenAIConfig = () => {
  const envGeminiKey = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GEMINI_API_KEY) || '';
  try {
    const stored = localStorage.getItem('abc_openai_settings');
    if (stored) {
      const parsed = JSON.parse(stored);
      const config = sanitizeAIConfig({
        ...DEFAULT_CONFIG,
        ...parsed,
        geminiApiKey: parsed.geminiApiKey || envGeminiKey,
        geminiModel: normalizeGeminiModel(parsed.geminiModel),
      });
      if (parsed.geminiModel !== config.geminiModel || parsed.claudeApiKey || parsed.anthropicApiKey) {
        try {
          localStorage.setItem('abc_openai_settings', JSON.stringify(config));
        } catch (storageError) {
          console.warn('Could not persist the Gemini model migration:', storageError);
        }
      }
      return config;
    }
  } catch (e) {
    console.warn('Failed to read AI settings:', e);
  }
  return { ...DEFAULT_CONFIG, geminiApiKey: envGeminiKey };
};

const sanitizeAIConfig = (config) => {
  const safeConfig = { ...config };
  delete safeConfig.claudeApiKey;
  delete safeConfig.anthropicApiKey;
  return safeConfig;
};

export const saveOpenAIConfig = (newConfig) => {
  try {
    const current = getOpenAIConfig();
    const updated = {
      ...current,
      ...newConfig,
      geminiModel: normalizeGeminiModel(newConfig?.geminiModel ?? current.geminiModel),
      claudeModel: newConfig?.claudeModel ?? current.claudeModel ?? DEFAULT_CLAUDE_MODEL,
    };
    // Provider secrets are stored through the Electron secure-storage bridge only.
    const safeConfig = sanitizeAIConfig(updated);
    localStorage.setItem('abc_openai_settings', JSON.stringify(safeConfig));
    return safeConfig;
  } catch (e) {
    console.error('Failed to save OpenAI settings:', e);
    return null;
  }
};

export const saveAIConfigToSupabase = async (newConfig) => {
  const updated = sanitizeAIConfig(saveOpenAIConfig(newConfig) || newConfig);
  const res = await saveAppSettingToSupabase('ai', updated);
  return { ...res, config: updated };
};

const getElectronAI = () => typeof window !== 'undefined' ? window.electronAPI : null;

export const getAnthropicSecureStatus = async () => {
  const bridge = getElectronAI();
  if (!bridge?.getAnthropicKeyStatus) return { available: false, configured: false };
  try {
    return await bridge.getAnthropicKeyStatus();
  } catch {
    return { available: false, configured: false };
  }
};

export const saveAnthropicApiKey = async (apiKey) => {
  const bridge = getElectronAI();
  if (!bridge?.saveAnthropicApiKey) {
    throw new Error('Claude keys can only be saved in the desktop app. Configure ANTHROPIC_API_KEY on a trusted server for the web app.');
  }
  return bridge.saveAnthropicApiKey(String(apiKey || '').trim());
};

export const callClaudeText = async ({ prompt, system = '', model = DEFAULT_CLAUDE_MODEL, maxTokens = 1200, imageDataUrl = null }) => {
  const bridge = getElectronAI();
  if (!bridge?.callAnthropic) {
    throw new Error('Claude is unavailable in the browser build. Configure a server-side Claude proxy to use it on the web.');
  }
  return bridge.callAnthropic({ prompt, system, model, maxTokens, imageDataUrl });
};

export const testAnthropicConnection = async (model = DEFAULT_CLAUDE_MODEL) => {
  const status = await getAnthropicSecureStatus();
  if (!status.available) {
    throw new Error('Secure Claude key storage is available in the desktop app only.');
  }
  if (!status.configured) throw new Error('Save a Claude API key first.');
  return callClaudeText({
    model,
    system: 'You are checking an API connection. Reply exactly CONNECTED.',
    prompt: 'Reply exactly CONNECTED.',
    maxTokens: 16,
  });
};

export const testOpenAIConnection = async (apiKey, model = 'gpt-4o-mini') => {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('API Key is required to test connection');
  }

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey.trim()}`
    },
    body: JSON.stringify({
      model: model || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are an enterprise AI assistant for facilities management.' },
        { role: 'user', content: 'Respond with "CONNECTED" if you can read this.' }
      ],
      max_tokens: 10
    })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `HTTP ${response.status}: Failed to authenticate with OpenAI`);
  }

  const data = await response.json();
  return data?.choices?.[0]?.message?.content || 'CONNECTED';
};

const formatGeminiApiError = (errorData, status) => {
  const providerMessage = errorData?.error?.message || '';
  const details = `${providerMessage} ${errorData?.error?.status || ''}`.toLowerCase();
  if (status === 429 || /quota|rate limit|resource_exhausted|free tier/.test(details)) {
    return 'Gemini API quota was exceeded for this project/model. In Google AI Studio > API keys, open the same project used by this key and choose Set up billing, then verify the project tier in Dashboard > Rate limits. Creating another key in the same Free-tier project keeps the same project quota.';
  }
  if (status === 403 && /billing|tier|free/.test(details)) {
    return 'This Gemini API project is not enabled for the requested model or billing tier. Open the same project in Google AI Studio > API keys and complete Set up billing, then check Dashboard > Rate limits.';
  }
  return providerMessage || `HTTP ${status}: Failed to authenticate with Gemini API`;
};

export const testGeminiConnection = async (apiKey, model = DEFAULT_GEMINI_MODEL) => {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Gemini API Key is required to test connection');
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(normalizeGeminiModel(model))}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: 'Respond with CONNECTED if you can read this.' }] }],
      generationConfig: { maxOutputTokens: 16, temperature: 0 }
    })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(formatGeminiApiError(errData, response.status));
  }

  const data = await response.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || 'CONNECTED';
};

async function callGeminiJSON({ apiKey, model = DEFAULT_GEMINI_MODEL, prompt, imageDataUrl = null }) {
  const parts = [{ text: prompt }];
  if (imageDataUrl && String(imageDataUrl).startsWith('data:')) {
    const match = String(imageDataUrl).match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      parts.push({
        inline_data: {
          mime_type: match[1],
          data: match[2],
        }
      });
    }
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(normalizeGeminiModel(model))}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(formatGeminiApiError(err, response.status));
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  return JSON.parse(rawText);
}

const callClaudeJSON = async ({ model = DEFAULT_CLAUDE_MODEL, prompt, system = '', imageDataUrl = null }) => {
  const rawText = await callClaudeText({ model, prompt, system, maxTokens: 1800, imageDataUrl });
  return JSON.parse(String(rawText || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
};

/**
 * Smart Local Heuristic Parser (Offline Fallback)
 * Automatically extracts 19 form fields from raw WhatsApp or client notes
 */
const fallbackHeuristicParser = (rawText, sitesList = [], techList = []) => {
  const text = (rawText || '').trim();
  const lower = text.toLowerCase();

  // 1. Detect Building / Property
  let foundSite = sitesList.find((s) => {
    const nameMatch = s.name && lower.includes(s.name.toLowerCase());
    const codeMatch = s.code && lower.includes(s.code.toLowerCase());
    const idMatch = s.buildingId && lower.includes(s.buildingId.toLowerCase());
    const propMatch = s.propertyCode && lower.includes(s.propertyCode.toLowerCase());
    return nameMatch || codeMatch || idMatch || propMatch;
  });

  if (!foundSite) {
    if (lower.includes('ubs') || lower.includes('295')) {
      foundSite = sitesList.find(s => s.code?.includes('295') || s.name?.includes('295')) || sitesList[0];
    } else if (lower.includes('marina')) {
      foundSite = sitesList.find(s => s.name?.toLowerCase().includes('marina')) || sitesList[0];
    } else if (lower.includes('reem') || lower.includes('adcp')) {
      foundSite = sitesList.find(s => s.name?.toLowerCase().includes('reem') || s.code?.includes('ADCP')) || sitesList[0];
    } else {
      foundSite = sitesList[0] || {};
    }
  }

  // 2. Detect Flat / Unit
  let flat = '';
  const flatMatch = text.match(/(?:flat|unit|apt|room|villa|office)\s*#?[:\-]?\s*([a-zA-Z0-9\-]+)/i);
  if (flatMatch && flatMatch[1]) {
    flat = `Flat ${flatMatch[1]}`;
  } else if (/\b(\d{3,4})\b/.test(text)) {
    const num = text.match(/\b(\d{3,4})\b/)[1];
    flat = `Flat ${num}`;
  } else {
    flat = foundSite?.units?.[0] || 'Flat 2105';
  }

  // 3. Detect Category & Sub-Category
  let category = 'FM Civil';
  let subCategory = 'Sanitary/Bathtub';

  if (lower.includes('chiller') || lower.includes('ac') || lower.includes('cooling') || lower.includes('fcu') || lower.includes('thermostat') || lower.includes('compressor')) {
    category = 'FM HVAC & Cooling';
    subCategory = lower.includes('chiller') ? 'Chiller / FCU' : 'FCU & Thermostat';
  } else if (lower.includes('electric') || lower.includes('db') || lower.includes('tripping') || lower.includes('breaker') || lower.includes('light') || lower.includes('fuse') || lower.includes('power')) {
    category = 'FM Electric Equipments';
    subCategory = lower.includes('db') || lower.includes('tripping') ? 'DB Panel' : 'Light/Water';
  } else if (lower.includes('pump') || lower.includes('booster') || lower.includes('pipe') || lower.includes('drainage') || lower.includes('tank')) {
    category = 'FM Plumbing & Drainage';
    subCategory = lower.includes('pump') ? 'Booster Pump' : 'Drainage';
  } else if (lower.includes('fire') || lower.includes('smoke') || lower.includes('alarm')) {
    category = 'Fire & Life Safety';
    subCategory = 'Fire Alarm';
  } else {
    category = 'FM Civil';
    subCategory = lower.includes('tile') ? 'Tile/Plaster' : (lower.includes('paint') ? 'Painting' : 'Sanitary/Bathtub');
  }

  // 4. Detect Priority
  let priority = 'Normal';
  if (lower.includes('emergency') || lower.includes('danger') || lower.includes('critical') || lower.includes('flood') || lower.includes('spark')) {
    priority = 'Emergency';
  } else if (lower.includes('urgent') || lower.includes('asap') || lower.includes('today') || lower.includes('immediate')) {
    priority = 'Urgent';
  } else if (lower.includes('low') || lower.includes('routine')) {
    priority = 'Low';
  }

  // 5. Detect Status
  let status = 'Assigned to Vendor';
  if (lower.includes('quote') || lower.includes('approval') || lower.includes('proposal') || lower.includes('price')) {
    status = 'Quotation Approval';
  } else if (lower.includes('complete') || lower.includes('done') || lower.includes('finished')) {
    status = 'Work Completed';
  } else if (lower.includes('in progress') || lower.includes('on site')) {
    status = 'In Progress';
  }

  // 6. Detect Technician / Engineer
  let leadTech = 'Deepak Tech';
  if (lower.includes('deepak')) leadTech = 'Deepak Tech';
  else if (lower.includes('sabu')) leadTech = 'Sabu Tech';
  else if (lower.includes('ejaz')) leadTech = 'Ejaz Tech';
  else if (lower.includes('kursheed')) leadTech = 'Kursheed Focus';
  else if (foundSite?.assignedEngineers?.[0]) leadTech = foundSite.assignedEngineers[0];

  // 7. Detect Estimated Cost
  let estimatedCost = 1200;
  const costMatch = text.match(/(?:aed|dhs|\$|cost|budget|price)[:\s]*([0-9,.]+)/i) || text.match(/([0-9,.]+)\s*(?:aed|dhs)/i);
  if (costMatch && costMatch[1]) {
    estimatedCost = parseFloat(costMatch[1].replace(/,/g, '')) || 1200;
  } else if (priority === 'Emergency') {
    estimatedCost = 2800;
  } else if (category === 'FM HVAC & Cooling') {
    estimatedCost = 1850;
  }

  // 8. Detect PO Number
  let poNumber = '';
  const poMatch = text.match(/(?:po|p\.o\.|order)[:\s#\-]*([a-zA-Z0-9\-]+)/i);
  if (poMatch && poMatch[1]) {
    poNumber = `PO-${poMatch[1].toUpperCase()}`;
  }

  // 9. Clean Title
  let title = text.replace(/[\r\n]+/g, ' ').substring(0, 80).trim();
  if (!title || title.length < 10) {
    title = `${subCategory} rectification & overhaul at ${foundSite?.name || 'Property'} (${flat})`;
  }

  return {
    title,
    poNumber,
    siteId: foundSite?.id || 'SITE-003',
    siteName: foundSite?.name || 'UBS Commercial Tower 295',
    buildingId: foundSite?.buildingId || foundSite?.code || 'UBS-295',
    flatNumber: flat,
    clientName: foundSite?.client || 'United Building Services (UBS)',
    clientContact: foundSite?.contactPerson || 'Supervisor Praveen Al Bazzam',
    clientPhone: foundSite?.contactPhone || '+971 50 851 9358',
    clientEmail: foundSite?.contactEmail || 'praveen.albazzam@vendorcafe.com',
    category,
    subCategory,
    priority,
    status,
    leadEngineer: leadTech,
    assignedEngineers: [leadTech],
    estimatedCost,
    scopeOfWork: `1. Physical diagnosis and water/power isolation.\n2. Overhaul of defective components (${subCategory}).\n3. Replacement of seals/dampers and 2-hour stress verification.\n4. Clean-up, photographic documentation, and client handover sign-off.`
  };
};

/**
 * 1-Click Fast-Fill from WhatsApp / Note using OpenAI (with Smart Fallback)
 */
export const parseWorkOrderWithAI = async (rawText, sitesList = [], techList = []) => {
  const config = getOpenAIConfig();

  // Without a selected provider key, use the local parser.
  if (config.provider !== 'claude' && !(config.apiKey || '').trim()) {
    return fallbackHeuristicParser(rawText, sitesList, techList);
  }

  try {
    const systemPrompt = `You are an expert enterprise facilities management parser for Al Bazzam Facilities Management Group (UAE).
Your job is to parse raw unformatted text (from WhatsApp messages, client emails, or defect logs) into a strict JSON work order object with these exact keys:
- title: concise technical work order title (string)
- poNumber: PO number if mentioned, else empty string (string)
- buildingId: property building code or id e.g. p0002321, UBS-295, MHC-DXB (string)
- siteName: matching building name (string)
- flatNumber: flat or unit number e.g. Flat 2105, Unit 1125 (string)
- clientName: property owner / management organization name (string)
- clientContact: contact person name (string)
- clientPhone: phone number with UAE code (string)
- clientEmail: email address (string)
- category: one of ["FM Civil", "FM Electric Equipments", "FM HVAC & Cooling", "FM Plumbing & Drainage", "Fire & Life Safety", "BMS & Automation", "Elevators & Escalators", "Cleaning & Hygiene"]
- subCategory: specific trade e.g. "Sanitary/Bathtub", "DB Panel", "Chiller / FCU", "Booster Pump"
- priority: one of ["Emergency", "Urgent", "Normal", "Low"]
- status: one of ["Quotation Approval", "Assigned to Vendor", "Scheduled", "In Progress", "Pending Parts", "Work Completed"]
- leadEngineer: engineer name e.g. "Deepak Tech", "Sabu Tech", "Ejaz Tech", "Kursheed Focus"
- estimatedCost: number (in AED)
- scopeOfWork: multi-step technical engineering scope of work (string)

Available Buildings in System:
${sitesList.map(s => `${s.name} (${s.code || s.buildingId || s.id}) - Client: ${s.client || 'Client'}`).join('\n')}

Output ONLY valid JSON. No markdown ticks, no commentary.`;

    if (config.provider === 'claude') {
      const parsed = await callClaudeJSON({ model: config.claudeModel, system: systemPrompt, prompt: rawText });
      return { ...fallbackHeuristicParser(rawText, sitesList, techList), ...parsed };
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: config.model || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: rawText }
        ],
        temperature: 0.1,
        response_format: { type: 'json_object' }
      })
    });

    if (!response.ok) {
      console.warn('OpenAI API request failed, falling back to local smart parser');
      return fallbackHeuristicParser(rawText, sitesList, techList);
    }

    const data = await response.json();
    const parsed = JSON.parse(data.choices[0].message.content);
    return {
      ...fallbackHeuristicParser(rawText, sitesList, techList),
      ...parsed
    };
  } catch (err) {
    console.error('OpenAI auto-fill exception, using smart fallback:', err);
    return fallbackHeuristicParser(rawText, sitesList, techList);
  }
};

/**
 * AI Scope of Work Generator
 */
export const generateScopeWithAI = async (title, category, subCategory, building, flat) => {
  const config = getOpenAIConfig();

  const fallbackScope = `1. Inspect the reported ${category} issue (${title}) at ${building}, ${flat}; confirm the cause and affected area with the site representative.\n2. Submit the confirmed repair method and any required materials for approval before procurement or replacement.\n3. Complete the approved rectification using appropriate manufacturer and site safety procedures.\n4. Test the affected system, document before-and-after condition, clear the work area, and submit the completion record for verification.\n\nMaterials, quantities and rates are subject to site inspection and approval.`;

  const scopePrompt = `Generate a concise, technically sound facilities quotation scope for this reported issue. Do not add prices, parts, or site facts that were not supplied.\nTitle: ${title}\nCategory: ${category}\nProblem: ${subCategory}\nProperty: ${building}\nUnit: ${flat}`;

  if ((config.provider === 'gemini' || (!config.apiKey?.trim() && config.geminiApiKey?.trim())) && config.geminiApiKey?.trim()) {
    try {
      const parsed = await callGeminiJSON({
        apiKey: config.geminiApiKey,
        model: normalizeGeminiModel(config.geminiModel),
        prompt: `Return JSON with one string field named scope containing a plain-text quotation scope. ${scopePrompt}`,
      });
      return String(parsed?.scope || '').trim() || fallbackScope;
    } catch (e) {
      console.warn('Gemini scope generation error:', e);
      return fallbackScope;
    }
  }

  if (config.provider === 'claude') {
    try {
      return await callClaudeText({
        model: config.claudeModel,
        system: 'You are a senior facility engineer drafting professional, bulleted, 4-stage scopes of work for high-rise commercial and residential properties in Abu Dhabi / Dubai.',
        prompt: scopePrompt,
        maxTokens: 1200,
      }) || fallbackScope;
    } catch (e) {
      console.warn('Claude scope generation error:', e);
      return fallbackScope;
    }
  }

  if (!config.apiKey || !config.apiKey.trim()) {
    return fallbackScope;
  }

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: config.model || 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You are a senior facility engineer drafting professional, bulleted, 4-stage scopes of work for high-rise commercial and residential properties in Abu Dhabi / Dubai.'
          },
          {
            role: 'user',
            content: scopePrompt
          }
        ],
        temperature: 0.3
      })
    });

    if (!response.ok) return fallbackScope;
    const data = await response.json();
    return data?.choices?.[0]?.message?.content || fallbackScope;
  } catch (e) {
    console.error('Scope generation error:', e);
    return fallbackScope;
  }
};

/**
 * AI Milestones Suggestion Generator
 */
export const generateMilestonesWithAI = async (title, category, subCategory) => {
  const config = getOpenAIConfig();

  const fallbackMilestones = [
    { id: `m-${Date.now()}-1`, label: 'Initial Site Inspection & Diagnostics', completed: true, completedAt: new Date().toISOString().replace('T', ' ').substring(0, 16) },
    { id: `m-${Date.now()}-2`, label: 'Material & Replacement Parts Delivery & Verification', completed: false },
    { id: `m-${Date.now()}-3`, label: `Execute Technical Overhaul for ${subCategory || 'Fixtures'}`, completed: false },
    { id: `m-${Date.now()}-4`, label: '24-Hour Quality & Pressure Hold Test', completed: false },
    { id: `m-${Date.now()}-5`, label: 'Client Sign-off & Completion Certificate', completed: false }
  ];

  if (config.provider === 'claude') {
    try {
      const parsed = await callClaudeJSON({
        model: config.claudeModel,
        system: 'Return JSON with a "milestones" array containing 4-5 concise checkpoint objects with a "label" string.',
        prompt: `Suggest technical milestone checklist for: ${title} (${category} - ${subCategory})`,
      });
      const items = parsed.milestones || parsed.checkpoints || parsed.items || [];
      if (Array.isArray(items) && items.length) {
        return items.map((item, idx) => ({
          id: `m-${Date.now()}-${idx}`,
          label: typeof item === 'string' ? item : (item.label || item.title || 'Milestone Checkpoint'),
          completed: idx === 0,
          completedAt: idx === 0 ? new Date().toISOString().replace('T', ' ').substring(0, 16) : undefined,
        }));
      }
    } catch (e) {
      console.warn('Claude milestone generation error:', e);
    }
    return fallbackMilestones;
  }

  if (!config.apiKey || !config.apiKey.trim()) {
    return fallbackMilestones;
  }

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: config.model || 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'Return a JSON array of 4-5 concise milestone checkpoint objects with "label" (string). Output only valid JSON.'
          },
          {
            role: 'user',
            content: `Suggest technical milestone checklist for: ${title} (${category} - ${subCategory})`
          }
        ],
        temperature: 0.2,
        response_format: { type: 'json_object' }
      })
    });

    if (!response.ok) return fallbackMilestones;
    const data = await response.json();
    const parsed = JSON.parse(data.choices[0].message.content);
    const items = parsed.milestones || parsed.checkpoints || parsed.items || [];
    if (Array.isArray(items) && items.length > 0) {
      return items.map((item, idx) => ({
        id: `m-${Date.now()}-${idx}`,
        label: typeof item === 'string' ? item : (item.label || item.title || 'Milestone Checkpoint'),
        completed: idx === 0,
        completedAt: idx === 0 ? new Date().toISOString().replace('T', ' ').substring(0, 16) : undefined
      }));
    }
    return fallbackMilestones;
  } catch (e) {
    console.error('Milestone generation error:', e);
    return fallbackMilestones;
  }
};

const CATEGORY_RULES = [
  { keywords: ['lift', 'elevator', 'escalator'], category: 'Lift & Elevator', equipment: 'Passenger / Service Lift' },
  { keywords: ['fire', 'smoke', 'alarm', 'sprinkler'], category: 'Fire & Safety', equipment: 'Fire Alarm / Sprinkler' },
  { keywords: ['fan', 'ventilation', 'exhaust'], category: 'HVAC & Cooling', equipment: 'Ventilation Fan' },
  { keywords: ['ac', 'a/c', 'hvac', 'chiller', 'cool', 'fcu', 'thermostat'], category: 'HVAC & Cooling', equipment: 'Split AC / FCU' },
  { keywords: ['water', 'leak', 'pipe', 'plumb', 'toilet', 'tap', 'mixer', 'drain', 'heater'], category: 'Plumbing & Water', equipment: 'Plumbing Pipe / Fixture' },
  { keywords: ['light', 'lamp', 'bulb', 'tube'], category: 'Electrical & Lighting', equipment: 'Light' },
  { keywords: ['elect', 'switch', 'socket', 'power', 'breaker', 'db'], category: 'Electrical & Lighting', equipment: 'Electrical Fixture / DB' },
  { keywords: ['paint', 'wall', 'tile', 'crack', 'ceiling', 'plaster', 'grout'], category: 'Civil & Painting', equipment: 'Wall / Ceiling / Tile' },
  { keywords: ['door', 'lock', 'hinge', 'cabinet', 'window', 'handle'], category: 'Carpentry & Doors', equipment: 'Door / Cabinet / Lock' },
];

export const detectCategoryRule = (text = '') => {
  const lower = text.toLowerCase();
  return CATEGORY_RULES.find((rule) => rule.keywords.some((kw) => lower.includes(kw)))
    || { category: 'General Maintenance', equipment: 'General Fixture' };
};

/**
 * Analyze a snag/closure photo using Gemini Vision, OpenAI Vision, or Claude Vision.
 * Provider and incomplete-response errors are surfaced so an image is never reported
 * as successfully analyzed from a generic local fallback.
 */
export const analyzeSnagPhotoWithAI = async (imageDataUrl, mode = 'takeover', contextHint = '', complaintCatalog = []) => {
  const config = getOpenAIConfig();
  if (!imageDataUrl) throw new Error('Choose a photo before starting AI detection.');

  const normalizeVisionResult = (source, parsed = {}) => {
    const category = String(parsed.category || parsed.categoryName || parsed.complaintCategory || '').trim();
    const equipmentName = String(parsed.equipmentName || parsed.subcategory || parsed.problem || '').trim();
    if (!category || !equipmentName) {
      throw new Error('The photo model did not return both a category and subcategory. Try another photo or fill them manually.');
    }
    const estimatedRate = Number(parsed.estimatedRate ?? parsed.unitRate ?? 0);
    return {
      source,
      category,
      equipmentName,
      snagDescription: String(parsed.snagDescription || parsed.description || '').trim(),
      priority: parsed.priority || 'Normal',
      estimatedRate: Number.isFinite(estimatedRate) && estimatedRate > 0 ? estimatedRate : 0,
      status: parsed.status || '',
      remarks: String(parsed.remarks || '').trim(),
    };
  };

  const useGemini =
    (config.provider === 'gemini' && config.geminiApiKey?.trim()) ||
    (!config.apiKey?.trim() && config.provider !== 'claude' && config.geminiApiKey?.trim());

  const catalogRows = Array.isArray(complaintCatalog)
    ? complaintCatalog.filter((category) => category?.name)
    : [];
  const catalogInstructions = catalogRows.length
    ? `Use the active complaint catalog below. Return the exact catalog category name. For equipmentName, return an exact matching problem name when one fits; otherwise return a concise new problem name for the searchable catalog field.\n${catalogRows.map((category) => `- ${category.name}: ${(category.problems || []).map((problem) => problem.name).filter(Boolean).join(', ') || 'no saved problems'}`).join('\n')}`
    : 'Use the standard facilities complaint categories and identify a concise equipment/problem name.';

  const imageInstruction = `Analyze the attached image itself as a new, independent photo. Do not reuse any earlier photo's diagnosis or assume the previous category/problem. Use the visible defect to identify the category and subcategory. ${contextHint ? `Additional user context: ${contextHint}. Treat this only as context; the image is the primary evidence.` : ''}`;
  const prompt = mode === 'complaint'
    ? `You are analyzing a newly submitted facilities complaint photo. ${imageInstruction} Identify only visible evidence. Do not invent a defect when the photo only shows a room, building, flat number, or unrelated object. Return JSON with:
      - "category": exact active catalog category if supported by visible evidence; otherwise "Unclear"
      - "equipmentName": exact matching catalog problem if one fits, otherwise a concise issue/equipment name; use "Unclear" if no defect is visible
      - "snagDescription": concise factual description of the visible defect, or explain that the defect is not clear
      - "priority": one of ["Normal","Urgent","Emergency"] based only on visible risk; default "Normal"
      - "confidence": number from 0 to 1
      ${catalogInstructions}
      Output only valid JSON.`
    : mode === 'handover'
    ? `You are a Facilities Management Handover QA Inspector. ${imageInstruction} Return JSON with:
      - "category": selected from the active complaint catalog
      - "equipmentName": the specific subcategory/problem/equipment visible
      - "snagDescription": concise description of the completed rectification visible in the photo
      - "status": "Closed" or "In Progress"
      - "remarks": concise coordinator/manager closure remark
      ${catalogInstructions}
      Output only valid JSON.`
    : `You are a Facilities Management Takeover Snag Inspector. ${imageInstruction} Return JSON with:
      - "category": selected from the active complaint catalog
      - "equipmentName": the specific subcategory/problem/equipment visible
      - "snagDescription": clear, professional snag description & required rectification
      - "priority": one of ["Normal","Urgent","Emergency"]
      - "estimatedRate": realistic numeric AED cost estimate (number only)
      - "remarks": brief inspector note
      ${catalogInstructions}
      Output only valid JSON.`;

  if (useGemini) {
    try {
      const parsed = await callGeminiJSON({
        apiKey: config.geminiApiKey,
        model: normalizeGeminiModel(config.geminiModel),
        prompt,
        imageDataUrl
      });
      return normalizeVisionResult('gemini-vision', parsed);
    } catch (err) {
      console.warn('Gemini Vision error:', err);
      if (!config.apiKey?.trim()) throw err;
    }
  }

  if (config.provider === 'claude') {
    try {
      const parsed = await callClaudeJSON({ model: config.claudeModel, prompt, imageDataUrl });
      return normalizeVisionResult('claude-vision', parsed);
    } catch (err) {
      console.warn('Claude Vision error:', err);
      throw err;
    }
  }

  if (!config.apiKey || !config.apiKey.trim()) {
    throw new Error('Photo AI is not connected. Add a Gemini, OpenAI, or Claude API key in Settings to analyze images.');
  }

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: config.model || 'gpt-4o-mini',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageDataUrl, detail: 'high' } }
            ]
          }
        ],
        temperature: 0.2,
        max_tokens: 350,
        response_format: { type: 'json_object' }
      })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData?.error?.message || `OpenAI photo analysis failed (HTTP ${response.status}).`);
    }
    const data = await response.json();
    const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');
    return normalizeVisionResult('openai-vision', parsed);
  } catch (err) {
    console.warn('OpenAI Vision error:', err);
    throw err;
  }
};

/** Read an IT incident screenshot/photo and suggest fields for a human to review. */
export const analyzeIncidentImageWithAI = async (imageDataUrl, categories = ['Software', 'Network', 'Mail', 'Hardware', 'Other']) => {
  const config = getOpenAIConfig();
  if (!imageDataUrl) throw new Error('Choose an image before starting AI analysis.');
  const prompt = `Read this newly uploaded IT support screenshot or incident photo. Extract visible error text where possible, then suggest a concise incident subject, a factual description, a category from this list: ${categories.join(', ')}, and priority from Low, Medium, High, Urgent. Do not invent user details, actions taken, or root causes. If the image has no useful incident information, say that in the description. Return JSON only with subject, description, category, priority, recognizedText.`;
  const normalize = (source, parsed = {}) => ({
    source,
    subject: String(parsed.subject || '').trim(),
    description: String(parsed.description || '').trim(),
    category: String(parsed.category || '').trim(),
    priority: String(parsed.priority || '').trim(),
    recognizedText: String(parsed.recognizedText || parsed.ocrText || '').trim(),
  });
  const useGemini = (config.provider === 'gemini' || (!config.apiKey?.trim() && config.provider !== 'claude'))
    && config.geminiApiKey?.trim();
  if (useGemini) {
    const parsed = await callGeminiJSON({
      apiKey: config.geminiApiKey,
      model: normalizeGeminiModel(config.geminiModel),
      prompt,
      imageDataUrl,
    });
    return normalize('gemini-vision', parsed);
  }
  if (config.provider === 'claude') {
    const parsed = await callClaudeJSON({ model: config.claudeModel, prompt, imageDataUrl });
    return normalize('claude-vision', parsed);
  }
  if (!config.apiKey?.trim()) {
    throw new Error('Image AI is not connected. Add a Gemini, OpenAI, or Claude API key in Settings.');
  }
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey.trim()}` },
    body: JSON.stringify({
      model: config.model || 'gpt-4o-mini',
      messages: [{ role: 'user', content: [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: imageDataUrl, detail: 'high' } },
      ] }],
      temperature: 0.1,
      response_format: { type: 'json_object' },
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `Image analysis failed (HTTP ${response.status}).`);
  return normalize('openai-vision', JSON.parse(data.choices?.[0]?.message?.content || '{}'));
};

/**
 * Transcribe audio (if Blob/File provided) and parse voice instructions into structured Snag/Handover fields.
 */
export const parseVoiceSnagWithAI = async ({ transcript = '', audioBlob = null, mode = 'takeover' }) => {
  const config = getOpenAIConfig();
  let finalTranscript = String(transcript || '').trim();

  // Optional Whisper transcription if audioBlob is provided and OpenAI key is set
  if (!finalTranscript && audioBlob && config.apiKey && config.apiKey.trim()) {
    try {
      const formData = new FormData();
      formData.append('file', audioBlob, 'voice-note.webm');
      formData.append('model', 'whisper-1');

      const whisperRes = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${config.apiKey.trim()}`
        },
        body: formData
      });

      if (whisperRes.ok) {
        const wData = await whisperRes.json();
        finalTranscript = String(wData.text || '').trim();
      }
    } catch (e) {
      console.warn('Whisper transcription failed:', e);
    }
  }

  const localParse = (text) => {
    const lower = text.toLowerCase();

    // Helper: detect instant voice commands (clear all, approve, export, stop, delete/edit sn)
    const trimmedLower = lower.trim();
    if (/^(?:clear\s+all\s+rows|clear\s+table|delete\s+all\s+rows)$/.test(trimmedLower)) {
      return { source: 'local-command', action: 'clear_rows', transcript: text };
    }
    if (/^(?:clear\s+all|clear|clear\s+text|clear\s+draft|discard|cancel|reset)$/.test(trimmedLower)) {
      return { source: 'local-command', action: 'clear_all', transcript: text };
    }
    if (/^(?:approve|approve\s+row|confirm|save\s+row|apply)$/.test(trimmedLower)) {
      return { source: 'local-command', action: 'approve', transcript: text };
    }
    if (/^(?:download\s+excel|export\s+excel|download|export)$/.test(trimmedLower)) {
      return { source: 'local-command', action: 'export_excel', transcript: text };
    }
    if (/^(?:stop\s+listening|stop\s+voice|stop)$/.test(trimmedLower)) {
      return { source: 'local-command', action: 'stop_voice', transcript: text };
    }

    // Helper: detect voice row command ("edit sn 1", "delete sn 2", "edit 2016 to 2026")
    const deleteSnMatch = text.match(/\b(?:delete|remove)\s+(?:sn|s\.n\.?|row|item|number)?\s*#?(\d+)\b/i);
    const editSnMatch = text.match(/\b(?:edit|update|modify|change)\s+(?:sn|s\.n\.?|row|item|number)\s*#?(\d+)\b/i);
    const replaceMatch = text.match(/\b(?:edit|change|replace|update)\s+([a-zA-Z0-9\/.\-]+)\s+to\s+([a-zA-Z0-9\/.\-]+)\b/i);
    const hasEditVerb = /\b(?:edit|update|modify|change|replace)\b/i.test(text);
    const action = deleteSnMatch ? 'delete' : (editSnMatch || replaceMatch || hasEditVerb) ? 'edit' : 'add';
    const targetSn = deleteSnMatch
      ? Number(deleteSnMatch[1])
      : editSnMatch
        ? Number(editSnMatch[1])
        : null;
    const replaceFrom = replaceMatch ? replaceMatch[1].trim() : '';
    const replaceTo = replaceMatch ? replaceMatch[2].trim() : '';

    // Helper: extract explicit "<column> [as|is|:] <value>" spoken segments, stopping before the next column keyword
    const stopKeywords = 'date|snag date|category|equipment|asset|complaint|description|snag|issue|qty|quantity|unit|priority|rate|cost|price|floor|location|flat|area|status|responsible|responsibility|party|target date|closure date|remarks|note';
    const extractColumnValue = (colPattern) => {
      const re = new RegExp(
        `\\b(?:${colPattern})\\s+(?:as|is|:)?\\s*([\\s\\S]+?)(?=\\s+(?:and\\s+)?(?:${stopKeywords})\\b|$)`,
        'i'
      );
      const m = text.match(re);
      return m ? m[1].replace(/\s+and$/i, '').trim() : '';
    };

    // Dates: explicit snag/target/closure dates, relative dates (today/yesterday/tomorrow), or DD/MM/YYYY
    const formatOffsetDate = (offsetDays = 0) => {
      const d = new Date();
      d.setDate(d.getDate() + offsetDays);
      return d.toLocaleDateString('en-GB');
    };
    const explicitDate = extractColumnValue('snag date|date');
    const explicitTargetDate = extractColumnValue('target date|target completion date');
    const explicitClosureDate = extractColumnValue('closure date|closed date');
    const dateRegex = /\b(\d{1,2}[\/\-\s]\d{1,2}[\/\-\s]\d{2,4})\b/;
    const normalizeDateStr = (m) => (m ? m[1].trim().replace(/[\s\-]+/g, '/') : '');
    const snagDateMatch = (explicitDate && explicitDate.match(dateRegex)) || text.match(dateRegex);
    const targetDateMatch = explicitTargetDate && explicitTargetDate.match(dateRegex);
    const closureDateMatch = explicitClosureDate && explicitClosureDate.match(dateRegex);

    let detectedSnagDate = normalizeDateStr(snagDateMatch);
    if (!detectedSnagDate) {
      if (/\btoday\b/i.test(text)) detectedSnagDate = formatOffsetDate(0);
      else if (/\byesterday\b/i.test(text)) detectedSnagDate = formatOffsetDate(-1);
      else if (/\btomorrow\b/i.test(text) && !/\btarget\b/i.test(text)) detectedSnagDate = formatOffsetDate(1);
    }
    let detectedTargetDate = normalizeDateStr(targetDateMatch);
    if (!detectedTargetDate && /\btarget\b[\s\S]*\btomorrow\b/i.test(text)) {
      detectedTargetDate = formatOffsetDate(1);
    }
    if (!detectedTargetDate) {
      const dayWords = {
        a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5,
        six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
        twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
        seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
        'twenty-one': 21, 'twenty-two': 22, 'twenty-three': 23, 'twenty-four': 24,
        'twenty-five': 25, 'twenty-six': 26, 'twenty-seven': 27, 'twenty-eight': 28,
        'twenty-nine': 29, thirty: 30,
      };
      const withinDaysMatch = text.match(/\bwithin\s+(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty(?:-one|-two|-three|-four|-five|-six|-seven|-eight|-nine)?|thirty)\s+days?\b/i);
      const dayCount = withinDaysMatch
        ? Number(withinDaysMatch[1]) || dayWords[withinDaysMatch[1].toLowerCase()]
        : 0;
      if (dayCount > 0) {
        const deadline = new Date();
        deadline.setDate(deadline.getDate() + dayCount);
        detectedTargetDate = deadline.toLocaleDateString('en-GB');
      }
    }

    const explicitCategoryRaw = extractColumnValue('category');
    // If user said "category AC mechanic calling not working 5th floor", separate the category from the complaint phrase
    let explicitCategory = explicitCategoryRaw;
    let remainderAfterCategory = '';
    if (explicitCategoryRaw) {
      const catSplit = explicitCategoryRaw.match(
        /^([a-zA-Z0-9\s&\/\-]{2,28}?)\s+((?:is\s+)?(?:not\s+working|not\s+cooling|not\s+opening|leak(?:ing|age)?|broken|damaged|fault(?:y)?|issue|problem|trip(?:ping)?|blocked|jammed|noisy|noise|calling|stuck|overflow|cracked|loose|burnt|dead|off)[\s\S]*)$/i
      );
      if (catSplit) {
        explicitCategory = catSplit[1].trim();
        remainderAfterCategory = catSplit[2].trim();
      } else {
        // Also strip trailing floor/number tokens if category grabbed them
        explicitCategory = explicitCategoryRaw
          .replace(/\b\d+(?:st|nd|rd|th)\s*$/i, '')
          .trim();
      }
    }
    const explicitEquipment = extractColumnValue('equipment|equipment name|asset|asset id');
    const explicitComplaint = extractColumnValue('complaint|description|snag description|snag|issue');
    const explicitRemarks = extractColumnValue('remarks|remark|note|notes');
    const explicitLocation = extractColumnValue('location');
    const explicitFloor = extractColumnValue('floor|level');
    const explicitFlat = extractColumnValue('flat(?:\s+(?:number|no\.?))?|unit|area|flat area|common area')
      .replace(/[.,;]+$/g, '');
    const explicitResponsible = extractColumnValue('responsibility|responsible party|responsible|assigned to|technician|engineer');

    const flatMatch = text.match(/\b(?:flat|unit|apt|apartment|room|villa|office)\s*(?:number|no\.?)?\s*(?:as|is|#|:|-)?\s*([a-zA-Z0-9\-]+)/i);
    const areaMatch = lower.match(/\b(common area|lobby|corridor|hallway|parking|basement|staircase|reception|kitchen|bathroom|toilet|washroom|balcony|roof)\b/i);
    const floorWordMap = {
      first: '1', second: '2', third: '3', fourth: '4', fifth: '5',
      sixth: '6', seventh: '7', eighth: '8', ninth: '9', tenth: '10',
      eleventh: '11', twelfth: '12',
    };
    const floorMatch = text.match(/\b(ground|mezzanine|roof|basement|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\d+(?:st|nd|rd|th)?)\s+floor\b/i)
      || text.match(/\b(?:floor|level)\s*(?:as|is|#|:|-)?\s*(\d+|G|M|B\d*|P\d*)\b/i);
    const qtyMatch = text.match(/\b(?:qty|quantity)\s*(?:as|is|:|-)?\s*(\d+)\b/i)
      || text.match(/\b(\d+)\s*(?:nos?|pcs?|pieces?|units?|jobs?|meters?|m2)\b/i);
    const rateMatch = text.match(/(?:aed|cost|rate|price|amount)\s*(?:as|is|:|-)?\s*(\d+(?:\.\d+)?)/i)
      || text.match(/\b(\d+(?:\.\d+)?)\s*(?:aed|dirhams?|dhs?)\b/i);
    const clusterMatch = text.match(/\bcluster\s+([a-zA-Z0-9\-]+)\b/i);
    const buildingMatch = text.match(/\b(?:building|tower|block|wing)\s+([a-zA-Z0-9\-]+)\b/i);
    const locMatch = text.match(/\b((?:tower|building|block|wing|cluster)\s+[a-zA-Z0-9\-]+)\b/i);
    const respMatch = text.match(/(?:assign(?:ed)?\s+to|responsibilit(?:y|ies)|responsible(?:\s+party)?|technician|engineer|by)\s*(?:as|is|:|-)?\s*([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/i);

    const formatCap = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());
    const matchedRule = detectCategoryRule(text);
    const category = explicitCategory ? explicitCategory.trim() : matchedRule.category;
    const equipmentName = explicitEquipment ? formatCap(explicitEquipment) : matchedRule.equipment;

    const priority = /\b(emergency|critical|fire|flood|spark)\b/i.test(text)
      ? 'Emergency'
      : /\b(urgent|high|asap|immediate|leak)\b/i.test(text)
        ? 'Urgent'
        : 'Normal';

    const status = /\b(close|closed|done|complet|fixed|rectified)\b/i.test(text)
      ? 'Closed'
      : /\b(progress|working|ongoing)\b/i.test(text)
        ? 'In Progress'
        : mode === 'handover' ? 'Closed' : 'Open';

    const hasExplicitField = Boolean(
      explicitDate || explicitTargetDate || explicitClosureDate ||
      explicitCategory || explicitEquipment || explicitComplaint ||
      explicitRemarks || explicitLocation || explicitFloor ||
      explicitFlat || explicitResponsible || rateMatch || qtyMatch
    );

    const normalizeFloorValue = (raw) => {
      const s = String(raw || '').trim();
      if (!s) return '';
      const wordMatch = s.toLowerCase().match(/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)\b/);
      if (wordMatch && floorWordMap[wordMatch[1]]) {
        return floorWordMap[wordMatch[1]];
      }
      const numMatch = s.match(/\b(\d+)(?:st|nd|rd|th)?\b/i);
      if (numMatch && /floor|level|\d+(?:st|nd|rd|th)?/i.test(s)) {
        return numMatch[1];
      }
      if (/^\d+(?:st|nd|rd|th)$/i.test(s)) {
        return s.replace(/(?:st|nd|rd|th)$/i, '');
      }
      return s
        .replace(/\bfloor\b/gi, '')
        .replace(/(\d+)(?:st|nd|rd|th)\b/gi, '$1')
        .trim();
    };

    const stripNaturalFiller = (raw) => {
      const cleaned = raw
        .replace(/^(?:hi|hello|hey|okay|ok|sir|madam)[,\s]+/i, '')
        .replace(/^(?:i\s+found(?:\s+a|\s+an|\s+my|\s+the)?|i\s+saw(?:\s+a|\s+an|\s+my|\s+the)?|i\s+noticed(?:\s+a|\s+an|\s+my|\s+the)?|there\s+is(?:\s+a|\s+an)?|we\s+have(?:\s+a|\s+an)?|please\s+check)\s+/i, '')
        .replace(/\b(?:in|at)?\s*(?:cluster|building|tower|block|wing)\s+[a-zA-Z0-9\-]+\b/gi, '')
        .replace(/^(?:today|yesterday|tomorrow)\s+/i, '')
        .replace(/\b(?:on|at|in)?\s*(?:ground|mezzanine|roof|basement|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\d+(?:st|nd|rd|th)?)\s+floor\b/gi, '')
        .replace(/\b(?:on|at|in)?\s*(?:floor|level)\s*(?:as|is|#|:|-)?\s*(?:\d+|G|M|B\d*|P\d*)\b/gi, '')
        .replace(/\b(?:in|at)?\s*(?:flat|unit|apt|apartment|room|villa|office)\s*(?:number|no\.?)?\s*(?:as|is|#|:|-)?\s*[a-zA-Z0-9\-]+\b/gi, '')
        .replace(/\b(?:solve|complete|fix|rectify|resolve)\s+within\s+(?:\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty(?:-one|-two|-three|-four|-five|-six|-seven|-eight|-nine)?|thirty)\s+days?\b/gi, '')
        .replace(/\s+\b(?:today|yesterday|tomorrow|on|at|in)\b$/i, '')
        .replace(/\s+([,.;])/g, '$1')
        .replace(/[,;]{2,}/g, ',')
        .replace(/^[,.;\s]+|[,.;\s]+$/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (!cleaned) return raw.trim();
      return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    };

    const issueSignal = /\b(?:not working|not cooling|not opening|leak(?:ing|age)?|broken|damaged|faulty|issue|problem|trip(?:ping)?|blocked|jammed|noisy|noise|stuck|overflow|cracked|loose|burnt|dead|off)\b/i.test(text);
    const cleanDescription = explicitComplaint
      ? stripNaturalFiller(explicitComplaint)
      : remainderAfterCategory
        ? stripNaturalFiller(remainderAfterCategory)
        : (action === 'add' && (!hasExplicitField || issueSignal) ? stripNaturalFiller(text) : '');

    return {
      source: 'local-fallback',
      action,
      targetSn,
      replaceFrom,
      replaceTo,
      transcript: text,
      snagDate: detectedSnagDate,
      targetDate: detectedTargetDate,
      closureDate: normalizeDateStr(closureDateMatch),
      category: explicitCategory ? explicitCategory.trim() : (action === 'add' ? category : ''),
      equipmentName: explicitEquipment ? formatCap(explicitEquipment) : (action === 'add' ? equipmentName : ''),
      snagDescription: cleanDescription,
      qty: qtyMatch ? Number(qtyMatch[1]) : (action === 'add' ? 1 : null),
      unit: action === 'add' ? 'Job' : '',
      priority: action === 'add' ? priority : (/\b(emergency|urgent|normal)\b/i.test(text) ? priority : ''),
      unitRate: rateMatch ? Number(rateMatch[1]) : (action === 'add' ? 0 : null),
      floor: normalizeFloorValue(explicitFloor || (floorMatch ? floorMatch[1] : '')),
      location: explicitLocation || [
        clusterMatch ? 'Cluster ' + clusterMatch[1] : '',
        buildingMatch ? 'Building ' + buildingMatch[1] : '',
      ].filter(Boolean).join(', ') || (locMatch ? locMatch[1] : ''),
      clusterName: clusterMatch ? clusterMatch[1] : '',
      buildingName: buildingMatch ? buildingMatch[1] : '',
      flatArea: explicitFlat || (flatMatch ? `Flat ${flatMatch[1]}` : (areaMatch ? formatCap(areaMatch[1]) : '')),
      status: action === 'add' ? status : (/\b(close|closed|done|progress|open)\b/i.test(text) ? status : ''),
      responsibleParty: explicitResponsible || (respMatch ? respMatch[1].trim() : ''),
      remarks: explicitRemarks || ''
    };
  };

  if (!finalTranscript) {
    return {
      source: 'empty',
      transcript: '',
      error: 'No speech detected. Please speak clearly or configure an OpenAI API key for audio file transcription.'
    };
  }

  const fallback = localParse(finalTranscript);

  if (fallback.source === 'local-command') {
    return fallback;
  }

  const useGemini =
    (config.provider === 'gemini' && config.geminiApiKey?.trim()) ||
    (!config.apiKey?.trim() && config.provider !== 'claude' && config.geminiApiKey?.trim());

  const todayStr = new Date().toLocaleDateString('en-GB');
  const voicePrompt = `Extract structured facilities ${mode} snag fields from this voice transcript: "${finalTranscript}".
IMPORTANT: The transcript may be in ANY language (English, Arabic, Hindi, Malayalam, Tamil, Urdu, Tagalog, French, etc., or mixed). Automatically detect the language, understand the meaning, and output all extracted fields in clean, professional English.
Today's date is ${todayStr} (DD/MM/YYYY).
Return a JSON object with:
- action: "add" | "edit" | "delete" (use "edit" if user says edit/update/replace/change, "delete" if delete/remove sn X, else "add")
- targetSn: integer S.N number if editing/deleting a specific row, else null
- replaceFrom: string if user says replace/edit X to Y, else ""
- replaceTo: string if user says replace/edit X to Y, else ""
- snagDate: string (if user says "today", use "${todayStr}"; if "yesterday"/"tomorrow", compute DD/MM/YYYY; if spoken like "8 12 2026" -> "8/12/2026"; else "")
- targetDate: string (if the user says "within N days", calculate the date N days from today in DD/MM/YYYY)
- clusterName: string (cluster name or code when spoken)
- buildingName: string (building, tower, block, or wing name/code when spoken)
- closureDate: string
- category: string (auto-detect from context e.g. "light is not working" -> "Electrical & Lighting", or preserve explicitly spoken category such as "Lift", "HVAC")
- equipmentName: string (auto-detect concise asset/equipment name e.g. "light is not working" -> "Light")
- snagDescription: string (clean concise complaint ONLY, without repeating floor, flat, location, or date tokens — e.g. "Water leakage 10th Floor" -> "Water leakage", "date today category AC not cooling 5th floor flat 502" -> "AC not cooling"; leave "" for edit/delete commands or when only columns like date/category/responsibility were spoken without any issue/complaint)
- qty: number or null
- unit: string
- priority: "Normal" | "Urgent" | "Emergency" | ""
- unitRate: number or null
- floor: string (extract floor number/code ONLY whenever a floor is spoken — e.g. "5th floor" -> "5", "10th Floor" -> "10", "Ground floor" -> "Ground"; preserve leading zeroes such as "01")
- location: string
- flatArea: string
- status: "Open" | "In Progress" | "Closed" | ""
- responsibleParty: string (name of person/team if spoken, e.g. "Praveen")
- remarks: string
Output valid JSON only.`;

  if (useGemini) {
    try {
      const parsed = await callGeminiJSON({
        apiKey: config.geminiApiKey,
        model: normalizeGeminiModel(config.geminiModel),
        prompt: voicePrompt
      });
      const cleanParsed = Object.fromEntries(
        Object.entries(parsed).filter(([, v]) => v !== '' && v !== null && v !== undefined)
      );
      if (!cleanParsed.floor && fallback.floor) {
        cleanParsed.floor = fallback.floor;
      }
      if (!cleanParsed.snagDescription && fallback.snagDescription) {
        cleanParsed.snagDescription = fallback.snagDescription;
      }
      if (!cleanParsed.clusterName && fallback.clusterName) cleanParsed.clusterName = fallback.clusterName;
      if (!cleanParsed.buildingName && fallback.buildingName) cleanParsed.buildingName = fallback.buildingName;
      if (fallback.targetDate) cleanParsed.targetDate = fallback.targetDate;
      if (cleanParsed.floor) {
        const m = String(cleanParsed.floor).match(/\b(\d+)(?:st|nd|rd|th)?\b/i);
        if (m && /floor|level|\d+(?:st|nd|rd|th)/i.test(String(cleanParsed.floor))) {
          cleanParsed.floor = m[1];
        }
      }
      if (cleanParsed.snagDescription && fallback.snagDescription && /\bfloor\b/i.test(cleanParsed.snagDescription)) {
        cleanParsed.snagDescription = cleanParsed.snagDescription
          .replace(/\b(?:on|at|in)?\s*(?:ground|mezzanine|roof|basement|\d+(?:st|nd|rd|th))\s+floor\b/gi, '')
          .replace(/\s{2,}/g, ' ')
          .trim();
      }
      return {
        source: 'gemini-voice',
        transcript: finalTranscript,
        ...cleanParsed
      };
    } catch (err) {
      console.warn('Gemini Voice parse error, falling back:', err);
      if (!config.apiKey?.trim()) return fallback;
    }
  }

  if (config.provider === 'claude') {
    try {
      const parsed = await callClaudeJSON({ model: config.claudeModel, prompt: voicePrompt });
      const cleanParsed = Object.fromEntries(
        Object.entries(parsed).filter(([, value]) => value !== '' && value !== null && value !== undefined)
      );
      return { ...fallback, source: 'claude-voice', transcript: finalTranscript, ...cleanParsed };
    } catch (err) {
      console.warn('Claude Voice parse error, falling back:', err);
    }
  }

  if (!config.apiKey || !config.apiKey.trim()) {
    return fallback;
  }

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: config.model || 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `Extract structured facilities ${mode} snag fields from the voice transcript. The transcript may be in ANY language (English, Arabic, Hindi, Malayalam, Tamil, Urdu, Tagalog, etc., or mixed) — automatically detect the language and output all fields in clean English. Return JSON with:
            action ("add"|"edit"|"delete" - use "edit" if user says edit/update sn X, "delete" if delete/remove sn X, else "add"),
            targetSn (integer S.N number if editing/deleting a row, else null),
            snagDate, targetDate (calculate DD/MM/YYYY for "within N days"), closureDate, clusterName, buildingName,
            category (one of "HVAC & Cooling","Plumbing & Water","Electrical & Lighting","Civil & Painting","Carpentry & Doors","Lift & Elevator","Fire & Safety","General Maintenance"),
            equipmentName, snagDescription (concise issue ONLY without floor/flat/date), qty (number), unit, priority ("Normal"|"Urgent"|"Emergency"),
            unitRate (number), floor (string; preserve leading zeroes like "01"), location, flatArea, status ("Open"|"In Progress"|"Closed"), responsibleParty, remarks.
            Output valid JSON only.`
          },
          { role: 'user', content: finalTranscript }
        ],
        temperature: 0.2,
        response_format: { type: 'json_object' }
      })
    });

    if (!response.ok) return fallback;
    const data = await response.json();
    const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');
    const cleanParsed = Object.fromEntries(
      Object.entries(parsed).filter(([, v]) => v !== '' && v !== null && v !== undefined)
    );
    if (!cleanParsed.floor && fallback.floor) {
      cleanParsed.floor = fallback.floor;
    }
    if (!cleanParsed.snagDescription && fallback.snagDescription) {
      cleanParsed.snagDescription = fallback.snagDescription;
    }
    if (!cleanParsed.clusterName && fallback.clusterName) cleanParsed.clusterName = fallback.clusterName;
    if (!cleanParsed.buildingName && fallback.buildingName) cleanParsed.buildingName = fallback.buildingName;
    if (fallback.targetDate) cleanParsed.targetDate = fallback.targetDate;
    if (cleanParsed.floor) {
      const m = String(cleanParsed.floor).match(/\b(\d+)(?:st|nd|rd|th)?\b/i);
      if (m && /floor|level|\d+(?:st|nd|rd|th)/i.test(String(cleanParsed.floor))) {
        cleanParsed.floor = m[1];
      }
    }
    if (cleanParsed.snagDescription && /\bfloor\b/i.test(cleanParsed.snagDescription)) {
      cleanParsed.snagDescription = cleanParsed.snagDescription
        .replace(/\b(?:on|at|in)?\s*(?:ground|mezzanine|roof|basement|\d+(?:st|nd|rd|th))\s+floor\b/gi, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }
    return {
      source: 'openai-voice',
      transcript: finalTranscript,
      ...cleanParsed
    };
  } catch (err) {
    console.warn('parseVoiceSnagWithAI error:', err);
    return fallback;
  }
};

/**
 * Parse a pasted Work Order / NOTIFICATION text using integrated Gemini / OpenAI
 * (falling back cleanly to local CATEGORY_RULES if no API key is configured).
 */
export const parseWorkOrderNotificationWithAI = async (rawText, availableCategories = []) => {
  const config = getOpenAIConfig();
  const text = String(rawText || '').trim();
  const catNames = availableCategories.map((c) => c.name).filter(Boolean);
  const localMatched = detectCategoryRule(text);

  const fallback = {
    source: 'local-fallback',
    categoryName: localMatched.category,
    problemName: localMatched.equipment,
  };

  const useGemini =
    (config.provider === 'gemini' && config.geminiApiKey?.trim()) ||
    (!config.apiKey?.trim() && config.provider !== 'claude' && config.geminiApiKey?.trim());

  const prompt = `Analyze this pasted Facilities Work Order notification and return JSON for the Complaint & Dispatch form:
"${text}"

Available complaint categories: ${JSON.stringify(catNames)}

Return JSON with:
- "categoryName": pick the best matching category from the available list (or a concise new category name if none fit)
- "problemName": concise problem/equipment title (e.g. "EXHAUST FAN", "Water Leakage")
- "servicesDetail": clear services detail / scope of work
- "contractorNotes": contractor / field notes if present
- "detailNotes": additional technical detail notes if present
- "priority": "Normal" | "Urgent" | "Emergency" | "Critical"
- "complaintType": "AMC" | "Contractual" | "Work Order" | ""
- "complaintSource": "Client Portal" | "Call Portal" | "Building Security" | ""
Output valid JSON only.`;

  if (useGemini) {
    try {
      const parsed = await Promise.race([
        callGeminiJSON({
          apiKey: config.geminiApiKey,
          model: normalizeGeminiModel(config.geminiModel),
          prompt,
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('AI timeout')), 2500)),
      ]);
      return { source: 'gemini', ...fallback, ...parsed };
    } catch (e) {
      console.warn('parseWorkOrderNotificationWithAI Gemini fallback:', e?.message || e);
    }
  }

  if (config.provider === 'claude') {
    try {
      const parsed = await callClaudeJSON({ model: config.claudeModel, prompt });
      return { source: 'claude', ...fallback, ...parsed };
    } catch (e) {
      console.warn('parseWorkOrderNotificationWithAI Claude fallback:', e?.message || e);
    }
  }

  if (config.apiKey?.trim()) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: config.model || 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.2,
          response_format: { type: 'json_object' },
        }),
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        return { source: 'openai', ...fallback, ...JSON.parse(data.choices?.[0]?.message?.content || '{}') };
      }
    } catch (e) {
      console.warn('parseWorkOrderNotificationWithAI OpenAI fallback:', e?.message || e);
    }
  }

  return fallback;
};

/**
 * Read a photographed work-order document and extract fields for the create-job form.
 * Uses the currently selected AI provider's vision endpoint; it never creates jobs.
 */
export const parseWorkOrderImageWithAI = async (imageDataUrl, availableCategories = []) => {
  if (!/^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(String(imageDataUrl || ''))) {
    throw new Error('Choose a JPG, PNG, or WebP work-order photo first.');
  }

  const config = getOpenAIConfig();
  const categoryNames = availableCategories.map((category) => category.name).filter(Boolean);
  const prompt = `Read this photographed or camera-captured facilities work order. Extract only information that is visibly present; do not guess missing details, create assignments, or submit the form. Return valid JSON with these keys:
{
  "recognizedText": "the readable document text, preserving line breaks where practical",
  "clusterName": "cluster name/code or empty string",
  "buildingName": "building/tower/block name or code or empty string",
  "flatNumber": "flat/unit number or empty string; preserve leading zeroes",
  "floor": "floor number/text or empty string; preserve leading zeroes such as 01",
  "locationType": "Flat or Common Area or empty string",
  "commonAreaSection": "named common area or empty string",
  "clientName": "client/resident name or empty string",
  "clientPhone": "phone number or empty string",
  "clientEmail": "email or empty string",
  "categoryName": "best matching complaint category or empty string",
  "problemName": "specific problem/subcategory/equipment or empty string",
  "servicesDetail": "complaint and scope of work or empty string",
  "contractorNotes": "contractor/field notes or empty string",
  "specialInstructions": "additional site instructions or empty string",
  "priority": "Normal, Urgent, Critical, Emergency, or empty string",
  "complaintType": "AMC, Contractual, Work Order, or empty string",
  "complaintSource": "Client Portal, Call Portal, Building Security, or empty string",
  "engineerName": "explicitly named assigned engineer/supervisor or empty string",
  "resolutionDays": null,
  "jobNo": "job/work order number or empty string",
  "csrComplaintNo": "CSR complaint number or empty string",
  "loggedDate": "date as printed or empty string"
}
Available complaint categories: ${JSON.stringify(categoryNames)}. Prefer an exact category from this list when clearly applicable. If the image is blurry, leave uncertain fields empty.`;

  const useGemini =
    (config.provider === 'gemini' && config.geminiApiKey?.trim()) ||
    (!config.apiKey?.trim() && config.provider !== 'claude' && config.geminiApiKey?.trim());
  let parsed;

  if (useGemini) {
    parsed = await callGeminiJSON({
      apiKey: config.geminiApiKey,
      model: normalizeGeminiModel(config.geminiModel),
      prompt,
      imageDataUrl,
    });
  } else if (config.provider === 'claude') {
    parsed = await callClaudeJSON({
      model: config.claudeModel,
      system: 'You are a careful OCR and work-order form extraction assistant. Never invent unreadable values.',
      prompt,
      imageDataUrl,
    });
  } else if (config.apiKey?.trim()) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + config.apiKey.trim(),
        },
        body: JSON.stringify({
          model: config.model || 'gpt-4o-mini',
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageDataUrl, detail: 'high' } },
            ],
          }],
          temperature: 0.1,
          max_tokens: 1400,
          response_format: { type: 'json_object' },
        }),
      });
      clearTimeout(timeout);
      if (response.ok) {
        const data = await response.json();
        parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');
      } else {
        const data = await response.json().catch(() => ({}));
        throw new Error(data?.error?.message || 'Work-order photo OCR failed (HTTP ' + response.status + ').');
      }
    } catch (error) {
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  } else {
    throw new Error('Photo OCR needs an AI vision key. Configure Gemini or OpenAI in System Settings; Claude vision is available in the desktop app.');
  }

  const stringFields = [
    'recognizedText', 'clusterName', 'buildingName', 'flatNumber', 'floor', 'locationType',
    'commonAreaSection', 'clientName', 'clientPhone', 'clientEmail', 'categoryName', 'problemName',
    'servicesDetail', 'contractorNotes', 'specialInstructions', 'priority', 'complaintType',
    'complaintSource', 'engineerName', 'jobNo', 'csrComplaintNo', 'loggedDate',
  ];
  const result = {};
  for (const field of stringFields) {
    const value = parsed?.[field];
    if (typeof value === 'string' && value.trim()) result[field] = value.trim();
    else if (typeof value === 'number' && ['flatNumber', 'floor', 'jobNo', 'csrComplaintNo'].includes(field)) {
      result[field] = String(value);
    }
  }
  const resolutionDays = Number(parsed?.resolutionDays);
  if (Number.isInteger(resolutionDays) && resolutionDays > 0 && resolutionDays <= 365) {
    result.resolutionDays = resolutionDays;
  }
  return { source: config.provider + '-photo-ocr', ...result };
};

/**
 * Parse a global voice assistant command ("open facilities", "create new work order", "open clients", etc.)
 * using fast local command matching + Gemini / OpenAI natural-language intent fallback.
 */
const parseVoiceWorkOrderText = (rawText) => {
  const text = String(rawText || '').trim();
  if (!text) return null;

  const clusterMatch = text.match(/\bcluster\s+(.+?)(?=\s*,?\s*(?:building|tower|block)\b)/i);
  const buildingMatch = text.match(/\b(?:building|tower|block)\s+(?:number\s+|no\.?\s*|#\s*)?([a-z0-9][a-z0-9/-]*)/i);
  const flatMatch = text.match(/\b(?:flat|unit|apartment|apt)\s*(?:number\s+|no\.?\s*|#\s*)?([a-z0-9][a-z0-9/-]*)/i);
  const floorMatch = text.match(/\b(?:floor|level)\s*(?:number\s+|no\.?\s*|#\s*)?(\d{1,3}|ground|mezzanine|basement)\b/i)
    || text.match(/\b(\d{1,3})(?:st|nd|rd|th)?\s+floor\b/i);

  const dayWords = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
    seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
    eighteen: 18, nineteen: 19, twenty: 20, thirty: 30,
  };
  const deadlineMatch = text.match(/\b(?:within|in|by)\s+(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty)\s+days?\b/i);
  const resolutionDays = deadlineMatch
    ? Number(deadlineMatch[1]) || dayWords[deadlineMatch[1].toLowerCase()]
    : null;

  const clusterIndex = text.search(/\bcluster\b/i);
  const detailsText = clusterIndex >= 0 ? text.slice(0, clusterIndex) : text;
  const servicesDetail = detailsText
    .replace(/\b(?:in|at)\s*$/i, '')
    .replace(/^\s*(?:i|we)\s+(?:found|noticed|reported|have|see|saw)\s+/i, '')
    .replace(/^\s*(?:my|our|the)\s+/i, '')
    .replace(/[\s,.;]+$/g, '')
    .trim();

  if (!clusterMatch || !buildingMatch || !flatMatch || !servicesDetail) return null;

  const floor = floorMatch?.[1] || '';
  return {
    servicesDetail,
    problemName: servicesDetail,
    clusterName: clusterMatch[1].trim().replace(/[\s,.;]+$/g, ''),
    buildingName: buildingMatch[1].trim(),
    flatNumber: flatMatch[1].trim(),
    ...(floor ? { floor } : {}),
    ...(resolutionDays ? {
      resolutionDays,
      priority: resolutionDays <= 3 ? 'Urgent' : 'Normal',
    } : {}),
  };
};

export const parseGlobalVoiceCommandWithAI = async (rawTranscript, context = {}) => {
  const text = String(rawTranscript || '').trim();
  if (!text) {
    return { action: 'unknown', reply: 'Please say a command, such as "Open Facilities" or "New Work Order".' };
  }

  const normalizeFields = (fields) => {
    if (!fields || typeof fields !== 'object') return undefined;
    const f = { ...fields };
    if (f.phone && !f.clientPhone) f.clientPhone = f.phone;
    if (f.email && !f.clientEmail) f.clientEmail = f.email;
    if (f.clientName && !f.name) f.name = f.clientName;
    if (f.servicesDetail && !f.description) f.description = f.servicesDetail;
    if (f.description && !f.servicesDetail) f.servicesDetail = f.description;
    if (f.issue && !f.servicesDetail) f.servicesDetail = f.issue;
    if (f.problemDescription && !f.servicesDetail) f.servicesDetail = f.problemDescription;
    if (f.problem && !f.problemName) f.problemName = f.problem;
    if (f.cluster && !f.clusterName) f.clusterName = f.cluster;
    if (f.building && !f.buildingName) f.buildingName = f.building;
    if (f.flat && !f.flatNumber) f.flatNumber = f.flat;
    if (f.days && !f.resolutionDays) f.resolutionDays = f.days;
    return f;
  };

  const localWorkOrderFields = parseVoiceWorkOrderText(text);
  const normalizeIntent = (parsed) => {
    const fields = normalizeFields(parsed?.fields) || {};
    if (!localWorkOrderFields && parsed?.action !== 'create_work_order') return parsed;
    return {
      ...parsed,
      action: 'create_work_order',
      fields: { ...fields, ...(localWorkOrderFields || {}) },
      transcript: text,
      reply: parsed?.reply || 'I’m registering this work order now.',
    };
  };

  // Resolve common read and draft requests deterministically. These actions only
  // read records or open an editable draft; they never mutate a work order.
  const extractJobReference = (sourceText) => {
    const source = String(sourceText || '');
    const match = source.match(/\b(?:work\s*order|workorder|job)\s*(?:number|no\.?|#)?\s*([a-z0-9][a-z0-9-]{1,})\b/i)
      || source.match(/\b(?:quotation|quote|estimate)\b.{0,50}\b(?:for|job|work\s*order)\s*(?:number|no\.?|#)?\s*([a-z0-9][a-z0-9-]{1,})\b/i)
      || source.match(/\b(?:status|report|details|summary)\s+(?:of|for)\s+(?:work\s*order|job)?\s*#?([a-z0-9][a-z0-9-]{1,})\b/i);
    return match?.[1]?.replace(/[.,!?]+$/, '') || '';
  };
  const latestContextJobReference = [
    ...(Array.isArray(context?.conversation) ? context.conversation : []).slice().reverse().map((item) => item?.text),
    context?.lastTranscript,
  ].map(extractJobReference).find(Boolean) || '';
  const followUpAboutJob = /\b(?:it|that|this|there|assigned|technician|engineer|status|location|priority|due|who|where|when)\b/i.test(text);
  const jobReference = extractJobReference(text) || (followUpAboutJob ? latestContextJobReference : '');
  if (/\b(?:mail|email|inbox|conversation)\b/i.test(text) && /\b(?:open|show|review|check|read|inbox)\b/i.test(text)) {
    return {
      source: 'local-assistant-intent',
      action: 'navigate',
      tab: 'facilities',
      subTab: 'mail',
      reply: 'I’m opening Email Conversations for review.',
    };
  }
  const wantsQuotation = /\b(?:prepare|generate|draft|make|create)\b.{0,45}\b(?:quotation|quote|estimate)\b|\b(?:quotation|quote|estimate)\b.{0,45}\b(?:for|job|work\s*order)\b/i.test(text);
  if (wantsQuotation && jobReference) {
    return {
      source: 'local-assistant-intent',
      action: 'prepare_quotation',
      query: jobReference,
      reply: `I’ll prepare an editable quotation draft for work order ${jobReference}.`,
    };
  }
  if (jobReference && /\b(?:status|report|details|summary|show|check|find|tell|what|how|who|assigned|technician|engineer|coordinator|location|priority|due)\b/i.test(text)) {
    return {
      source: 'local-assistant-intent',
      action: 'query_work_order',
      query: jobReference,
      reply: `I’ll look up work order ${jobReference}.`,
    };
  }
  const asksWorkOrderList = /\b(?:work\s*orders?|jobs?)\b/i.test(text)
    && /\b(?:show|list|count|how\s+many|report|summary|status|open|closed|completed|cancelled|in\s+progress|under\s+review|today)\b/i.test(text);
  if (asksWorkOrderList) {
    const lower = text.toLowerCase();
    const status = /\b(?:under\s+review|review)\b/.test(lower) ? 'UNDER_REVIEW'
      : /\bin\s+progress\b/.test(lower) ? 'IN_PROGRESS'
        : /\bon\s+hold\b/.test(lower) ? 'ON_HOLD'
          : /\b(?:closed|complete|completed)\b/.test(lower) ? 'CLOSED'
            : /\bcancelled\b/.test(lower) ? 'CANCELLED'
              : /\bopen\b/.test(lower) ? 'OPEN' : 'ALL';
    return {
      source: 'local-assistant-intent',
      action: 'query_work_orders',
      fields: { status, today: /\btoday\b/.test(lower) },
      reply: 'I’ll summarize the work orders you’re allowed to view.',
    };
  }

  const config = getOpenAIConfig();
  const useGemini =
    (config.provider === 'gemini' && config.geminiApiKey?.trim()) ||
    (!config.apiKey?.trim() && config.provider !== 'claude' && config.geminiApiKey?.trim());

  const prompt = `You are the Voice AI Assistant for Al Bazzam Facilities & Operations Admin Console.
Follow these guidelines:
1. The user may speak or type in ANY language or mix languages. Automatically detect it, understand the request, preserve names and record values, and reply in the same language. Return structured field values in the source form language where useful.
2. Act directly on what the user wants: open pages/sections, open creation forms, fill form fields, save/submit forms, open/edit/delete work orders, search, export snag Excel, switch dark/light mode, or handle voice corrections/repeats.
3. If the user is correcting a previous voice mistake (e.g. "replace X with Y", "change X to Y"), use action="replace_last" with replaceFrom and replaceTo. If they say "repeat", use action="repeat_last". If they say "listen again" / "retry", use action="retry_voice".

Last spoken transcript: ${JSON.stringify(context?.lastTranscript || '')}
Recent chat context: ${JSON.stringify((Array.isArray(context?.conversation) ? context.conversation : []).slice(-8))}
User message: ${JSON.stringify(text)}

When the user reports a maintenance fault with its location, treat that as a request to register a new work order immediately, even if they do not say "create" or "register". Return action="create_work_order" and extract the spoken issue, cluster, building/tower, flat/unit, floor, and requested resolution days. Preserve leading zeroes in floor values such as "01". For example, "Fan is not working in cluster A building F, flat 101, floor 01. Solve within three days" means servicesDetail="Fan is not working", clusterName="A", buildingName="F", flatNumber="101", floor="01", resolutionDays=3, priority="Urgent". Do not invent a client or an engineer assignment.

Return ONE valid JSON object with:
- action: "create_work_order" | "navigate" | "open_create_job" | "open_create_ticket" | "open_create_staff" | "open_create_client" | "open_create_cluster" | "open_create_building" | "open_create_unit" | "open_create_category" | "open_job" | "query_work_order" | "query_work_orders" | "prepare_quotation" | "edit_job" | "delete_job" | "fill_form" | "submit_form" | "set_theme" | "facilities_export_snag" | "search" | "refresh" | "close" | "replace_last" | "retry_voice" | "repeat_last" | "unknown"
- tab: (for navigate / open_create_* / open_job / edit_job / delete_job) one of "dashboard" | "tickets" | "facilities" | "cms" | "team" | "settings" | "portal"
- subTab: (optional)
  - if tab="facilities": "jobs" | "mail" | "handover" | "approvals" | "quotations" | "locations" | "clients" | "categories" | "team"
  - if tab="settings": "general" | "supabase" | "telegram" | "ai" | "backend" | "branding"
- fields: object with any relevant values from { name, email, phone, role, password, code, subject, description, priority, flatNumber, floor, clusterName, buildingName, clientName, clientPhone, clientEmail, servicesDetail, contractorNotes, specialInstructions, categoryName, problemName, resolutionDays }
- replaceFrom: string (only for replace_last)
- replaceTo: string (only for replace_last)
- theme: "dark" | "light" (only for set_theme)
- query: string (only for search | open_job | edit_job | delete_job)
- reply: short, friendly response in the same language the user used. Keep record values and identifiers unchanged.

For questions about a specific work order, return action="query_work_order" and put its identifier in query. For a list/count/status report, return action="query_work_orders" and set fields.status to one of ALL, OPEN, IN_PROGRESS, UNDER_REVIEW, ON_HOLD, CLOSED, CANCELLED; set fields.today=true only when asked for today. For a quotation request tied to a work order, return action="prepare_quotation" and put the identifier in query. Quotation preparation only opens a draft for human review; never invent prices or claim the quotation was saved.

Output valid JSON only.`;

  if (useGemini) {
    try {
      const parsed = await callGeminiJSON({
        apiKey: config.geminiApiKey,
        model: normalizeGeminiModel(config.geminiModel),
        prompt,
      });
      return normalizeIntent({
        source: 'gemini-assistant',
        ...parsed,
      });
    } catch (e) {
      console.warn('Global voice Gemini error:', e?.message || e);
    }
  }

  if (config.provider === 'claude') {
    try {
      const parsed = await callClaudeJSON({ model: config.claudeModel, prompt });
      return normalizeIntent({ source: 'claude-assistant', ...parsed });
    } catch (e) {
      console.warn('Global voice Claude error:', e?.message || e);
    }
  }

  if (config.apiKey?.trim()) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: config.model || 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.1,
          response_format: { type: 'json_object' },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');
        return normalizeIntent({
          source: 'openai-assistant',
          ...parsed,
        });
      }
    } catch (e) {
      console.warn('Global voice OpenAI error:', e?.message || e);
    }
  }

  // Minimal offline fallback when no AI API key is configured
  const lower = text.toLowerCase();
  if (localWorkOrderFields) {
    return {
      source: 'voice-pattern',
      action: 'create_work_order',
      fields: localWorkOrderFields,
      transcript: text,
      reply: 'I’m registering this work order now.',
    };
  }
  const offlineTable = [
    [/\b(?:mail|email|inbox|conversation)\b/, { action: 'navigate', tab: 'facilities', subTab: 'mail', reply: 'Opening Email Conversations.' }],
    [/^(?:save|submit)\b/, { action: 'submit_form', reply: 'Saving form.' }],
    [/\b(?:new|create|add)\s+(?:a\s+)?(?:new\s+)?staff\b/, { action: 'open_create_staff', tab: 'team', reply: 'Opening Add Staff form.' }],
    [/\b(?:new|create|add)\s+(?:a\s+)?(?:new\s+)?client\b/, { action: 'open_create_client', tab: 'facilities', subTab: 'clients', reply: 'Opening Add Client form.' }],
    [/\b(?:new|create|add)\s+(?:a\s+)?(?:new\s+)?(?:work\s+order|job)\b/, { action: 'open_create_job', tab: 'facilities', reply: 'Opening New Work Order form.' }],
    [/\b(?:new|create|add)\s+(?:a\s+)?(?:new\s+)?category\b/, { action: 'open_create_category', tab: 'facilities', subTab: 'categories', reply: 'Opening Add Category form.' }],
    [/\b(?:staff\s+directory|team)\b/, { action: 'navigate', tab: 'team', reply: 'Opening Staff Directory.' }],
    [/\b(?:handover|takeover)\b/, { action: 'navigate', tab: 'facilities', subTab: 'handover', reply: 'Opening Handover & Takeover.' }],
    [/\bfacilities\b/, { action: 'navigate', tab: 'facilities', subTab: 'jobs', reply: 'Opening Facilities Console.' }],
    [/\btickets?\b/, { action: 'navigate', tab: 'tickets', reply: 'Opening Tickets.' }],
    [/\bdashboard\b/, { action: 'navigate', tab: 'dashboard', reply: 'Opening Dashboard.' }],
    [/\bsettings?\b/, { action: 'navigate', tab: 'settings', subTab: 'general', reply: 'Opening Settings.' }],
  ];
  for (const [pattern, intent] of offlineTable) {
    if (pattern.test(lower)) return { source: 'offline-fallback', ...intent };
  }

  return {
    action: 'unknown',
    reply: 'Please configure a Gemini, OpenAI, or Claude API connection in Settings for full AI Voice Assistant control.',
  };
};

export async function draftEmailReplyWithAI({ subject = '', bodyText = '', language = '' } = {}) {
  const config = getOpenAIConfig();
  const prompt = `Write a concise, professional facilities-management reply to the email below. Reply in the same language as the email, unless a different language is explicitly requested. Acknowledge the issue, ask only for critical missing information, and never promise a visit date, completion date, price, approval, or work-order number unless it appears in the supplied information. This is a draft for a human to review; do not claim that it was sent.\n\nDetected language: ${language || 'detect automatically'}\nSubject: ${String(subject).slice(0, 1000)}\nEmail content:\n${String(bodyText).slice(0, 12000)}\n\nReturn JSON with one key: replyText.`;

  if (config.provider === 'gemini' && config.geminiApiKey?.trim()) {
    const result = await callGeminiJSON({
      apiKey: config.geminiApiKey.trim(),
      model: normalizeGeminiModel(config.geminiModel),
      prompt,
    });
    if (result?.replyText) return String(result.replyText).trim();
  }

  if (config.provider === 'claude') {
    const result = await callClaudeText({
      model: config.claudeModel || DEFAULT_CLAUDE_MODEL,
      system: 'You draft careful customer-service emails for facilities maintenance. Keep the customer’s language and never invent promises.',
      prompt,
      maxTokens: 900,
    });
    return String(result || '').trim();
  }

  if (config.apiKey?.trim()) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey.trim()}` },
      body: JSON.stringify({
        model: config.model || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'You draft careful customer-service emails for facilities maintenance. Keep the customer’s language and never invent promises.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.2,
        response_format: { type: 'json_object' },
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.error?.message || `Email reply generation failed (${response.status}).`);
    const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{}');
    if (parsed?.replyText) return String(parsed.replyText).trim();
  }

  throw new Error('Configure a Gemini, OpenAI, or Claude API key to draft an email reply.');
}

export async function fixGrammarWithAI(text = '') {
  const clean = String(text || '').trim();
  if (!clean) return '';

  const localFix = (str) =>
    str
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.!?;:])/g, '$1')
      .replace(/(^\s*[a-z])|([.!?]\s+[a-z])/g, (m) => m.toUpperCase())
      .trim();

  const config = getOpenAIConfig();
  const prompt = `Fix spelling, grammar, and punctuation mistakes in the text below while keeping the exact same meaning and language. Return JSON with one key: correctedText.\n\nText:\n${clean.slice(0, 12000)}`;

  try {
    if (config.provider === 'gemini' && config.geminiApiKey?.trim()) {
      const result = await callGeminiJSON({
        apiKey: config.geminiApiKey.trim(),
        model: normalizeGeminiModel(config.geminiModel),
        prompt,
      });
      if (result?.correctedText) return String(result.correctedText).trim();
    }
    if (config.provider === 'claude') {
      const result = await callClaudeText({
        model: config.claudeModel || DEFAULT_CLAUDE_MODEL,
        system: 'You fix spelling, grammar, and punctuation mistakes cleanly without changing meaning. Return only the corrected text.',
        prompt: `Fix spelling, grammar, and punctuation in this text without changing its meaning:\n\n${clean.slice(0, 12000)}`,
        maxTokens: 900,
      });
      if (result) return String(result).trim();
    }
    if (config.apiKey?.trim()) {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey.trim()}` },
        body: JSON.stringify({
          model: config.model || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: 'Fix spelling, grammar, and punctuation mistakes without changing meaning. Return JSON { "correctedText": "..." }.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.1,
          response_format: { type: 'json_object' },
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{}');
        if (parsed?.correctedText) return String(parsed.correctedText).trim();
      }
    }
  } catch { }

  return localFix(clean);
}

export async function localizeAssistantReplyWithAI({ reply = '', userText = '', languageHint = '' } = {}) {
  const source = String(reply || '').trim();
  if (!source || !String(userText || '').trim()) return source;
  const config = getOpenAIConfig();
  const prompt = `Answer the user in the same language and script as their latest message. Translate the assistant reply below faithfully and naturally. Preserve job IDs, names, phone numbers, dates, and amounts exactly. Do not add new facts.\n\nUser message: ${JSON.stringify(String(userText).slice(0, 3000))}\nLanguage hint: ${languageHint || 'detect from user message'}\nAssistant reply to localize: ${JSON.stringify(source.slice(0, 5000))}\n\nReturn JSON with one key: replyText.`;
  try {
    if (config.provider === 'gemini' && config.geminiApiKey?.trim()) {
      const result = await callGeminiJSON({ apiKey: config.geminiApiKey.trim(), model: normalizeGeminiModel(config.geminiModel), prompt });
      return String(result?.replyText || source).trim();
    }
    if (config.provider === 'claude') {
      const result = await callClaudeText({ model: config.claudeModel || DEFAULT_CLAUDE_MODEL, system: 'Translate assistant responses into the same language as the user.', prompt, maxTokens: 700 });
      return String(result || source).trim();
    }
    if (config.apiKey?.trim()) {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey.trim()}` },
        body: JSON.stringify({
          model: config.model || 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.1,
          response_format: { type: 'json_object' },
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return source;
      const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{}');
      return String(parsed?.replyText || source).trim();
    }
  } catch (error) {
    console.warn('Assistant reply localization failed:', error?.message || error);
  }
  return source;
}
