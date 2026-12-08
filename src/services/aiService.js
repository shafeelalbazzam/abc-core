/**
 * Enterprise OpenAI Service & Smart Local Heuristic Fallback
 * 
 * Provides:
 * - Direct OpenAI API calls (gpt-4o-mini, gpt-4o, gpt-3.5-turbo) with user-configured API key
 * - Zero-config smart offline heuristic fallback so that even without an API key,
 *   auto-fill, scope generation, and milestone suggestions work instantly with 0 errors!
 */

const DEFAULT_CONFIG = {
  provider: 'gemini',
  apiKey: '',
  geminiApiKey: '',
  geminiModel: 'gemini-2.0-flash',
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
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        geminiApiKey: parsed.geminiApiKey || envGeminiKey,
      };
    }
  } catch (e) {
    console.warn('Failed to read AI settings:', e);
  }
  return { ...DEFAULT_CONFIG, geminiApiKey: envGeminiKey };
};

export const saveOpenAIConfig = (newConfig) => {
  try {
    const updated = { ...getOpenAIConfig(), ...newConfig };
    localStorage.setItem('abc_openai_settings', JSON.stringify(updated));
    return updated;
  } catch (e) {
    console.error('Failed to save OpenAI settings:', e);
    return null;
  }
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

export const testGeminiConnection = async (apiKey, model = 'gemini-2.0-flash') => {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Gemini API Key is required to test connection');
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model || 'gemini-2.0-flash')}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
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
    throw new Error(errData?.error?.message || `HTTP ${response.status}: Failed to authenticate with Gemini API`);
  }

  const data = await response.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || 'CONNECTED';
};

async function callGeminiJSON({ apiKey, model = 'gemini-2.0-flash', prompt, imageDataUrl = null }) {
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

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model || 'gemini-2.0-flash')}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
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
    throw new Error(err?.error?.message || `Gemini HTTP ${response.status}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  return JSON.parse(rawText);
}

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

  // If no OpenAI API key is configured, instantly use the smart local heuristic parser
  if (!config.apiKey || !config.apiKey.trim()) {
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

  const fallbackScope = `1. SITE PREPARATION & ISOLATION:
- Conduct on-site safety briefing and apply Lockout/Tagout (LOTO) protocols at ${building} (${flat}).
- Protect surrounding flooring, sanitary fixtures, and architectural finishes with heavy-duty protective membranes.

2. DIAGNOSTIC & DISASSEMBLY:
- Perform root-cause inspection of ${title} under ${category} (${subCategory}).
- Document pre-existing conditions with timestamped photographic records.

3. TECHNICAL RECTIFICATION & COMPONENT REPLACEMENT:
- Dismantle and replace defective valves, gaskets, seals, and conduits per manufacturer specifications.
- Apply high-performance anti-fungal waterproofing silicone sealant and torque connections to rated tolerance.

4. SYSTEM RE-COMMISSIONING & CLIENT HANDOVER:
- Execute 2-hour continuous pressure/leak test under full operational load.
- Ensure zero drop in telemetry, clear work area of debris, and secure physical/digital sign-off from site supervisor.`;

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
            content: `Generate a professional 4-stage engineering scope of work for:
Title: ${title}
Category: ${category}
Sub-Category: ${subCategory}
Property: ${building}
Unit: ${flat}`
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
 * Analyze a snag/closure photo using Gemini Vision or OpenAI Vision,
 * with a compact table-driven fallback when no API key is configured.
 */
export const analyzeSnagPhotoWithAI = async (imageDataUrl, mode = 'takeover', contextHint = '') => {
  const config = getOpenAIConfig();

  const fallbackFromHint = () => {
    const matched = detectCategoryRule(contextHint);
    return {
      source: 'local-fallback',
      category: matched.category,
      equipmentName: matched.equipment,
      snagDescription: mode === 'handover'
        ? 'Rectification completed and inspected; area restored to handover standard.'
        : 'Visible defect / snag detected on inspection; requires rectification.',
      priority: 'Normal',
      estimatedRate: 150,
      remarks: mode === 'handover'
        ? 'Verified closure photo; work completed.'
        : 'Captured during takeover inspection.'
    };
  };

  if (!imageDataUrl) {
    return fallbackFromHint();
  }

  const useGemini =
    (config.provider === 'gemini' && config.geminiApiKey?.trim()) ||
    (!config.apiKey?.trim() && config.geminiApiKey?.trim());

  const prompt = mode === 'handover'
    ? `You are a Facilities Management Handover QA Inspector. Analyze this closure/rectification photo${contextHint ? ` (context: ${contextHint})` : ''} and return JSON with:
      - "category": one of ["HVAC & Cooling","Plumbing & Water","Electrical & Lighting","Civil & Painting","Carpentry & Doors","Lift & Elevator","Fire & Safety","General Maintenance"]
      - "equipmentName": concise equipment/asset name
      - "snagDescription": concise description of the completed rectification visible in the photo
      - "status": "Closed" or "In Progress"
      - "remarks": concise coordinator/manager closure remark
      Output only valid JSON.`
    : `You are a Facilities Management Takeover Snag Inspector. Analyze this site defect photo${contextHint ? ` (context: ${contextHint})` : ''} and return JSON with:
      - "category": one of ["HVAC & Cooling","Plumbing & Water","Electrical & Lighting","Civil & Painting","Carpentry & Doors","Lift & Elevator","Fire & Safety","General Maintenance"]
      - "equipmentName": concise equipment/asset name
      - "snagDescription": clear, professional snag description & required rectification
      - "priority": one of ["Normal","Urgent","Emergency"]
      - "estimatedRate": realistic numeric AED cost estimate (number only)
      - "remarks": brief inspector note
      Output only valid JSON.`;

  if (useGemini) {
    try {
      const parsed = await callGeminiJSON({
        apiKey: config.geminiApiKey,
        model: config.geminiModel || 'gemini-2.0-flash',
        prompt,
        imageDataUrl
      });
      return {
        source: 'gemini-vision',
        ...fallbackFromHint(),
        ...parsed
      };
    } catch (err) {
      console.warn('Gemini Vision error, falling back:', err);
      if (!config.apiKey?.trim()) return fallbackFromHint();
    }
  }

  if (!config.apiKey || !config.apiKey.trim()) {
    return fallbackFromHint();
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
              { type: 'image_url', image_url: { url: imageDataUrl, detail: 'low' } }
            ]
          }
        ],
        temperature: 0.2,
        max_tokens: 350,
        response_format: { type: 'json_object' }
      })
    });

    if (!response.ok) return fallbackFromHint();
    const data = await response.json();
    const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');
    return {
      source: 'openai-vision',
      ...fallbackFromHint(),
      ...parsed
    };
  } catch (err) {
    console.warn('analyzeSnagPhotoWithAI error, using fallback:', err);
    return fallbackFromHint();
  }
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

    const explicitCategory = extractColumnValue('category');
    const explicitEquipment = extractColumnValue('equipment|equipment name|asset|asset id');
    const explicitComplaint = extractColumnValue('complaint|description|snag description|snag|issue');
    const explicitRemarks = extractColumnValue('remarks|remark|note|notes');
    const explicitLocation = extractColumnValue('location');
    const explicitFloor = extractColumnValue('floor|level');
    const explicitFlat = extractColumnValue('flat|unit|area|flat area|common area');
    const explicitResponsible = extractColumnValue('responsibility|responsible party|responsible|assigned to|technician|engineer');

    const flatMatch = text.match(/\b(?:flat|unit|apt|apartment|room|villa|office)\s*(?:as|is|#|:|-)?\s*([a-zA-Z0-9\-]+)/i);
    const areaMatch = lower.match(/\b(common area|lobby|corridor|hallway|parking|basement|staircase|reception|kitchen|bathroom|toilet|washroom|balcony|roof)\b/i);
    const floorMatch = text.match(/\b(ground|mezzanine|roof|basement|\d+(?:st|nd|rd|th))\s+floor\b/i)
      || text.match(/\b(?:floor|level)\s*(?:as|is|#|:|-)?\s*(\d+|G|M|B\d*|P\d*)\b/i);
    const qtyMatch = text.match(/\b(?:qty|quantity)\s*(?:as|is|:|-)?\s*(\d+)\b/i)
      || text.match(/\b(\d+)\s*(?:nos?|pcs?|pieces?|units?|jobs?|meters?|m2)\b/i);
    const rateMatch = text.match(/(?:aed|cost|rate|price|amount)\s*(?:as|is|:|-)?\s*(\d+(?:\.\d+)?)/i)
      || text.match(/\b(\d+(?:\.\d+)?)\s*(?:aed|dirhams?|dhs?)\b/i);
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

    const stripNaturalFiller = (raw) => {
      const cleaned = raw
        .replace(/^(?:i\s+found|i\s+saw|i\s+noticed|there\s+is(?:\s+a)?|we\s+have(?:\s+a)?|please\s+check)\s+/i, '')
        .replace(/^(?:today|yesterday|tomorrow)\s+/i, '')
        .replace(/\s+\b(?:today|yesterday)\b$/i, '')
        .trim();
      if (!cleaned) return raw.trim();
      return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    };

    const cleanDescription = explicitComplaint
      ? explicitComplaint
      : (action === 'add' && !hasExplicitField ? stripNaturalFiller(text) : '');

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
      floor: explicitFloor || (floorMatch ? (floorMatch[1].toLowerCase().includes('floor') ? floorMatch[1] : `Floor ${floorMatch[1]}`) : ''),
      location: explicitLocation || (locMatch ? locMatch[1] : ''),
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
    (!config.apiKey?.trim() && config.geminiApiKey?.trim());

  const todayStr = new Date().toLocaleDateString('en-GB');
  const voicePrompt = `Extract structured facilities ${mode} snag fields from this voice transcript: "${finalTranscript}".
Today's date is ${todayStr} (DD/MM/YYYY).
Return a JSON object with:
- action: "add" | "edit" | "delete" (use "edit" if user says edit/update/replace/change, "delete" if delete/remove sn X, else "add")
- targetSn: integer S.N number if editing/deleting a specific row, else null
- replaceFrom: string if user says replace/edit X to Y, else ""
- replaceTo: string if user says replace/edit X to Y, else ""
- snagDate: string (if user says "today", use "${todayStr}"; if "yesterday"/"tomorrow", compute DD/MM/YYYY; if spoken like "8 12 2026" -> "8/12/2026"; else "")
- targetDate: string
- closureDate: string
- category: string (auto-detect from context e.g. "light is not working" -> "Electrical & Lighting", or preserve explicitly spoken category such as "Lift", "HVAC")
- equipmentName: string (auto-detect concise asset/equipment name e.g. "light is not working" -> "Light")
- snagDescription: string (clean professional complaint e.g. "i found today light is not working" -> "Light is not working"; leave "" for edit/delete commands or when only columns like date/category/responsibility were spoken without a complaint)
- qty: number or null
- unit: string
- priority: "Normal" | "Urgent" | "Emergency" | ""
- unitRate: number or null
- floor: string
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
        model: config.geminiModel || 'gemini-2.0-flash',
        prompt: voicePrompt
      });
      const cleanParsed = Object.fromEntries(
        Object.entries(parsed).filter(([, v]) => v !== '' && v !== null && v !== undefined)
      );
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
            content: `Extract structured facilities ${mode} snag fields from the voice transcript. Return JSON with:
            action ("add"|"edit"|"delete" - use "edit" if user says edit/update sn X, "delete" if delete/remove sn X, else "add"),
            targetSn (integer S.N number if editing/deleting a row, else null),
            snagDate, targetDate, closureDate,
            category (one of "HVAC & Cooling","Plumbing & Water","Electrical & Lighting","Civil & Painting","Carpentry & Doors","Lift & Elevator","Fire & Safety","General Maintenance"),
            equipmentName, snagDescription, qty (number), unit, priority ("Normal"|"Urgent"|"Emergency"),
            unitRate (number), floor, location, flatArea, status ("Open"|"In Progress"|"Closed"), responsibleParty, remarks.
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
    (!config.apiKey?.trim() && config.geminiApiKey?.trim());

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
          model: config.geminiModel || 'gemini-2.0-flash',
          prompt,
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('AI timeout')), 2500)),
      ]);
      return { source: 'gemini', ...fallback, ...parsed };
    } catch (e) {
      console.warn('parseWorkOrderNotificationWithAI Gemini fallback:', e?.message || e);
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
