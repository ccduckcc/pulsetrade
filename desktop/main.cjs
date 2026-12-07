const { app, BrowserWindow, Menu, shell, nativeTheme } = require('electron');
const path = require('path');

const APP_URL = 'https://pulsetrade-three.vercel.app';
const APP_BG = '#0B0E14';

// Enforce dark titlebar/scrollbars on Windows & macOS
nativeTheme.themeSource = 'dark';

// Allow multiple PulseTrade windows for multi-monitor trading setups
const windows = new Set();

function isAppOrigin(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.hostname === 'pulsetrade-three.vercel.app' || u.hostname.endsWith('.vercel.app');
  } catch {
    return false;
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 920,
    minHeight: 620,
    title: 'PulseTrade — 即時台美股與台指期看盤',
    backgroundColor: APP_BG,
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: false,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  windows.add(win);

  win.once('ready-to-show', () => {
    win.show();
  });

  // Open external links (news articles, official filings, etc.) in default browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAppOrigin(url)) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file://') || isAppOrigin(url)) return;
    event.preventDefault();
    shell.openExternal(url);
  });

  // Graceful dark fallback if network is temporarily unavailable
  win.webContents.on('did-fail-load', (_event, errorCode, _desc, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (validatedURL && !validatedURL.startsWith('file://')) {
      win.loadFile(path.join(__dirname, 'error.html'));
    }
  });

  win.on('closed', () => {
    windows.delete(win);
  });

  win.loadURL(APP_URL);
  return win;
}

function buildMenu() {
  const isMac = process.platform === 'darwin';

  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about', label: '關於 PulseTrade' },
              { type: 'separator' },
              { role: 'hide', label: '隱藏 PulseTrade' },
              { role: 'hideOthers', label: '隱藏其他' },
              { role: 'unhide', label: '顯示全部' },
              { type: 'separator' },
              { role: 'quit', label: '結束 PulseTrade' },
            ],
          },
        ]
      : []),
    {
      label: '看盤',
      submenu: [
        {
          label: '新增看盤視窗（多螢幕）',
          accelerator: 'CmdOrCtrl+N',
          click: () => createWindow(),
        },
        {
          label: '視窗置頂看盤（釘選在最上層）',
          type: 'checkbox',
          accelerator: 'CmdOrCtrl+Shift+T',
          click: (menuItem, browserWindow) => {
            if (browserWindow) {
              browserWindow.setAlwaysOnTop(menuItem.checked);
            }
          },
        },
        { type: 'separator' },
        {
          label: '重新整理行情',
          accelerator: 'F5',
          click: (_item, browserWindow) => browserWindow?.webContents.reload(),
        },
        {
          label: '強制線上更新（清除快取）',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: async (_item, browserWindow) => {
            if (!browserWindow) return;
            await browserWindow.webContents.session.clearCache();
            browserWindow.loadURL(APP_URL);
          },
        },
        { type: 'separator' },
        {
          label: '在瀏覽器中開啟網頁版',
          click: () => shell.openExternal(APP_URL),
        },
        ...(isMac ? [] : [{ type: 'separator' }, { role: 'quit', label: '結束' }]),
      ],
    },
    {
      label: '編輯',
      submenu: [
        { role: 'undo', label: '復原' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪下' },
        { role: 'copy', label: '複製' },
        { role: 'paste', label: '貼上' },
        { role: 'selectAll', label: '全選' },
      ],
    },
    {
      label: '檢視',
      submenu: [
        { role: 'zoomIn', label: '放大畫面' },
        { role: 'zoomOut', label: '縮小畫面' },
        { role: 'resetZoom', label: '重設縮放 (100%)' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '全螢幕看盤' },
        { type: 'separator' },
        { role: 'toggleDevTools', label: '開發者工具' },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  buildMenu();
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
