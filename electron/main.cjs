const { app, BrowserWindow, ipcMain, shell, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');

const getCredentialPath = () => path.join(app.getPath('userData'), 'ai-credentials.json');

function readAnthropicApiKey() {
  if (!safeStorage.isEncryptionAvailable()) return '';
  try {
    const record = JSON.parse(fs.readFileSync(getCredentialPath(), 'utf8'));
    return safeStorage.decryptString(Buffer.from(record.anthropicApiKey, 'base64'));
  } catch {
    return '';
  }
}

function assertTrustedAppFrame(event) {
  const appWindow = BrowserWindow.fromWebContents(event.sender);
  if (!appWindow || event.senderFrame !== event.sender.mainFrame) {
    throw new Error('Request is not from the application window.');
  }

  const frameUrl = event.senderFrame?.url || '';
  const isPackagedApp = frameUrl.startsWith('file://');
  let isDevApp = false;
  try {
    const allowedOrigin = process.env.VITE_DEV_SERVER_URL
      ? new URL(process.env.VITE_DEV_SERVER_URL).origin
      : 'http://localhost:5173';
    isDevApp = new URL(frameUrl).origin === allowedOrigin;
  } catch { }
  if (!isPackagedApp && !isDevApp) throw new Error('Request is not from the trusted application origin.');
}

function registerAnthropicHandlers() {
  ipcMain.handle('anthropic:key-status', (event) => {
    assertTrustedAppFrame(event);
    return {
      available: safeStorage.isEncryptionAvailable(),
      configured: Boolean(readAnthropicApiKey()),
    };
  });

  ipcMain.handle('anthropic:save-key', (event, value) => {
    assertTrustedAppFrame(event);
    const apiKey = String(value || '').trim();
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('Operating system secure storage is unavailable.');
    }
    if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(apiKey)) {
      throw new Error('Enter a valid Anthropic API key.');
    }

    const filePath = getCredentialPath();
    const tempPath = `${filePath}.tmp`;
    const encrypted = safeStorage.encryptString(apiKey).toString('base64');
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(tempPath, JSON.stringify({ anthropicApiKey: encrypted }), { mode: 0o600 });
    fs.renameSync(tempPath, filePath);
    return { configured: true };
  });

  ipcMain.handle('anthropic:clear-key', (event) => {
    assertTrustedAppFrame(event);
    try { fs.unlinkSync(getCredentialPath()); } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    return { configured: false };
  });

  ipcMain.handle('anthropic:message', async (event, request = {}) => {
    assertTrustedAppFrame(event);
    const apiKey = readAnthropicApiKey();
    if (!apiKey) throw new Error('Save a Claude API key in AI Integration Settings first.');

    const payload = request && typeof request === 'object' ? request : {};
    const model = String(payload.model || 'claude-sonnet-5').trim();
    const prompt = String(payload.prompt || '');
    const system = String(payload.system || '');
    const imageDataUrl = String(payload.imageDataUrl || '');
    const maxTokens = Math.max(16, Math.min(4096, Number(payload.maxTokens) || 1200));
    if (!/^claude-[a-z0-9-]{3,100}$/i.test(model)) throw new Error('Invalid Claude model id.');
    if (!prompt || prompt.length > 30000 || system.length > 10000) throw new Error('Claude request is empty or exceeds the allowed size.');

    const content = [];
    if (imageDataUrl) {
      const image = imageDataUrl.match(/^data:(image\/(?:jpeg|png|gif|webp));base64,([A-Za-z0-9+/=]+)$/i);
      if (!image || image[2].length > 7_000_000) throw new Error('Claude image must be a PNG, JPEG, GIF, or WebP under 5 MB.');
      content.push({
        type: 'image',
        source: { type: 'base64', media_type: image[1].toLowerCase(), data: image[2] },
      });
    }
    content.push({ type: 'text', text: prompt });

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        ...(system ? { system } : {}),
        messages: [{ role: 'user', content }],
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.error?.message || `Anthropic API returned HTTP ${response.status}.`);
    }
    return (data?.content || []).filter((block) => block.type === 'text').map((block) => block.text).join('\n').trim();
  });
}

function createWindow() {
  const iconPath = path.join(__dirname, '../public/logo.png');

  const mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1080,
    minHeight: 700,
    frame: false, // Custom modern titlebar
    titleBarStyle: 'hidden',
    icon: iconPath,
    title: 'Al Bazzam Enterprise IT Operations Suite',
    backgroundColor: '#090d16',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });

  const distPath = path.join(__dirname, '../dist/index.html');

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (fs.existsSync(distPath)) {
    mainWindow.loadFile(distPath);
  } else {
    mainWindow.loadURL('http://localhost:5173');
  }

  // Open external links in default OS browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Window control IPC handlers
  ipcMain.on('window-minimize', () => {
    mainWindow.minimize();
  });

  ipcMain.on('window-maximize', () => {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  });

  ipcMain.on('window-close', () => {
    mainWindow.close();
  });

  ipcMain.handle('is-window-maximized', () => {
    return mainWindow.isMaximized();
  });
}

app.whenReady().then(() => {
  registerAnthropicHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
