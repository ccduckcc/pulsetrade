// Persistent LocalStorage state for Watchlist, Alerts, Portfolio, Settings, and Workspace Preferences

const KEYS = {
  WATCHLIST: 'pulsetrade_watchlist_v1',
  ALERTS: 'pulsetrade_alerts_v1',
  ALERT_LOGS: 'pulsetrade_alert_logs_v1',
  VOLUME_LOGS: 'pulsetrade_volume_logs_v1',
  PORTFOLIO: 'pulsetrade_portfolio_v1',
  SETTINGS: 'pulsetrade_settings_v1',
  WORKSPACE: 'pulsetrade_workspace_v1',
  QUOTES_SNAP: 'pulsetrade_quotes_snap_v1',
};

export const DEFAULT_WATCHLIST = [
  { symbol: 'TXF:NIGHT', name: '台指期夜盤', market: 'FUTURES' },
  { symbol: 'TXF:DAY',   name: '台指期日盤', market: 'FUTURES' },
  { symbol: 'MXF:NIGHT', name: '小台指夜盤', market: 'FUTURES' },
  { symbol: '2330.TW',   name: '台積電',     market: 'TW' },
  { symbol: '2317.TW',   name: '鴻海',       market: 'TW' },
  { symbol: '2454.TW',   name: '聯發科',     market: 'TW' },
  { symbol: '0050.TW',   name: '元大台灣50', market: 'ETF' },
  { symbol: '00878.TW',  name: '國泰永續高股息', market: 'ETF' },
  { symbol: 'NVDA',      name: 'NVIDIA 輝達', market: 'US' },
  { symbol: 'TSM',       name: '台積電 ADR',  market: 'US' },
  { symbol: 'AAPL',      name: 'Apple 蘋果',  market: 'US' },
  { symbol: 'TSLA',      name: 'Tesla 特斯拉', market: 'US' },
];

const KNOWN_US_ETFS = new Set([
  'QQQ', 'SPY', 'VOO', 'VT', 'VTI', 'SOXL', 'SOXS', 'TQQQ', 'SQQQ', 'DIA', 'IWM', 'ARKK', 'SMH', 'TLT',
]);

export function inferMarketCategory(symbol, fallback = 'US') {
  const s = String(symbol || '').toUpperCase();
  if (s.includes(':NIGHT') || s.includes(':DAY')) return 'FUTURES';
  if (/^00\d{2,4}[A-Z]?\.TWO?$/.test(s) || KNOWN_US_ETFS.has(s)) return 'ETF';
  if (s.endsWith('.TW') || s.endsWith('.TWO') || s === '^TWII') return 'TW';
  return fallback || 'US';
}

export const DEFAULT_SETTINGS = {
  colorMode: 'tw', // 'tw' = 紅漲綠跌, 'us' = 綠漲紅跌
  refreshSec: 5,
  soundEnabled: true,
  usdTwd: 32.5,
  fxAuto: true,
  volumeAlertEnabled: true,
  volumeAlertRatio: 2.0,
  fontScale: 'xl', // 'normal' | 'lg' | 'xl' (default 2x ultra-legible mode)
};

export const DEFAULT_WORKSPACE = {
  view: 'terminal',        // 'terminal' | 'alerts' | 'portfolio'
  detailTab: 'chart',      // 'chart' | 'orderbook' | 'brokers' | 'perf' | 'advisor' | 'earnings' | 'news'
  mobileTab: 'chart',      // 'chart' | 'watchlist' | 'alerts' | 'portfolio'
  activeSymbol: 'TXF:NIGHT',
  interval: '1m',
  perfRange: '1d',         // '1d' | '5d' | '10d' | '30d'
  brokerPeriod: '1',       // '1' (1d) | '2' (5d) | '3' (10d) | '4' (20d)
  trendTf: '1d',           // '1m' | '5m' | '15m' | '30m' | '60m' | '1d' | '1wk' | '1mo'
  showInlineOrderBook: false,
  symbolIntervals: {},     // remembers last-used timeframe per symbol
  marketFilter: 'ALL',
  watchSort: 'default',    // 'default' | 'chg_desc' | 'chg_asc' | 'hot'
  modalCategory: 'ALL',
  overlays: { ma: true, bb: true, volume: true, rsi: true, macd: true, vwap: true, levels: true },
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('localStorage write failed:', err);
  }
}

export const store = {
  getWatchlist() {
    const list = readJson(KEYS.WATCHLIST, null);
    if (!Array.isArray(list) || !list.length) return [...DEFAULT_WATCHLIST];
    return list.map(item => ({
      ...item,
      market: item.market === 'ETF' ? 'ETF' : inferMarketCategory(item.symbol, item.market),
    }));
  },
  saveWatchlist(list) {
    writeJson(KEYS.WATCHLIST, list);
  },

  getAlerts() {
    return readJson(KEYS.ALERTS, []);
  },
  saveAlerts(alerts) {
    writeJson(KEYS.ALERTS, alerts);
  },

  getAlertLogs() {
    return readJson(KEYS.ALERT_LOGS, []);
  },
  saveAlertLogs(logs) {
    writeJson(KEYS.ALERT_LOGS, logs.slice(0, 50));
  },

  getVolumeLogs() {
    return readJson(KEYS.VOLUME_LOGS, []);
  },
  saveVolumeLogs(logs) {
    writeJson(KEYS.VOLUME_LOGS, logs.slice(0, 60));
  },

  getPortfolio() {
    return readJson(KEYS.PORTFOLIO, []);
  },
  savePortfolio(items) {
    writeJson(KEYS.PORTFOLIO, items);
  },

  getSettings() {
    return { ...DEFAULT_SETTINGS, ...readJson(KEYS.SETTINGS, {}) };
  },
  saveSettings(settings) {
    writeJson(KEYS.SETTINGS, settings);
  },

  getWorkspace() {
    const saved = readJson(KEYS.WORKSPACE, {}) || {};
    return {
      ...DEFAULT_WORKSPACE,
      ...saved,
      overlays: { ...DEFAULT_WORKSPACE.overlays, ...(saved.overlays || {}) },
      symbolIntervals: { ...(saved.symbolIntervals || {}) },
    };
  },
  saveWorkspace(ws) {
    writeJson(KEYS.WORKSPACE, {
      view: ws.view,
      detailTab: ws.detailTab,
      mobileTab: ws.mobileTab,
      activeSymbol: ws.activeSymbol,
      interval: ws.interval,
      perfRange: ws.perfRange || '1d',
      brokerPeriod: ws.brokerPeriod || '1',
      trendTf: ws.trendTf || '1d',
      showInlineOrderBook: !!ws.showInlineOrderBook,
      symbolIntervals: ws.symbolIntervals || {},
      marketFilter: ws.marketFilter,
      watchSort: ws.watchSort || 'default',
      modalCategory: ws.modalCategory,
      overlays: ws.overlays,
    });
  },

  getQuotesSnapshot() {
    const snap = readJson(KEYS.QUOTES_SNAP, null);
    if (!snap || typeof snap !== 'object' || !snap.quotes) return {};
    // Only reuse cached quote snapshot if less than 12 hours old
    if (Date.now() - (snap.at || 0) > 12 * 3600 * 1000) return {};
    return snap.quotes;
  },
  saveQuotesSnapshot(quotes) {
    if (!quotes || typeof quotes !== 'object') return;
    writeJson(KEYS.QUOTES_SNAP, { at: Date.now(), quotes });
  },

  exportBackup() {
    return JSON.stringify(
      {
        version: 2,
        exportedAt: new Date().toISOString(),
        watchlist: this.getWatchlist(),
        alerts: this.getAlerts(),
        portfolio: this.getPortfolio(),
        settings: this.getSettings(),
        workspace: this.getWorkspace(),
      },
      null,
      2
    );
  },

  importBackup(jsonStr) {
    const data = JSON.parse(jsonStr);
    if (Array.isArray(data.watchlist) && data.watchlist.length) this.saveWatchlist(data.watchlist);
    if (Array.isArray(data.alerts)) this.saveAlerts(data.alerts);
    if (Array.isArray(data.portfolio)) this.savePortfolio(data.portfolio);
    if (data.settings && typeof data.settings === 'object') {
      this.saveSettings({ ...DEFAULT_SETTINGS, ...data.settings });
    }
    if (data.workspace && typeof data.workspace === 'object') {
      this.saveWorkspace({ ...DEFAULT_WORKSPACE, ...data.workspace });
    }
  },

  encodeSyncCode() {
    const payload = {
      v: 2,
      w: this.getWatchlist(),
      a: this.getAlerts(),
      p: this.getPortfolio(),
      s: this.getSettings(),
    };
    return `PT2:${toBase64Url(JSON.stringify(payload))}`;
  },

  importSyncCode(raw) {
    let text = String(raw || '').trim();
    if (!text) throw new Error('請輸入或貼上同步碼');
    const syncIdx = text.indexOf('sync=');
    if (syncIdx >= 0) {
      text = text.slice(syncIdx + 5).split('&')[0];
      try {
        text = decodeURIComponent(text);
      } catch {
        // keep extracted raw token if already unencoded
      }
    }
    text = text.trim();
    if (!text.startsWith('PT2:')) {
      throw new Error('同步碼格式錯誤（需為 PT2: 開頭的同步碼或同步連結）');
    }
    const decodedJson = fromBase64Url(text.slice(4));
    const data = JSON.parse(decodedJson);
    if (!data || typeof data !== 'object' || data.v !== 2) {
      throw new Error('同步碼內容無效或版本不相容');
    }
    if (Array.isArray(data.w) && data.w.length) this.saveWatchlist(data.w);
    if (Array.isArray(data.a)) this.saveAlerts(data.a);
    if (Array.isArray(data.p)) this.savePortfolio(data.p);
    if (data.s && typeof data.s === 'object') {
      this.saveSettings({ ...DEFAULT_SETTINGS, ...data.s });
    }
    return {
      watchlistCount: Array.isArray(data.w) ? data.w.length : 0,
      portfolioCount: Array.isArray(data.p) ? data.p.length : 0,
      alertsCount: Array.isArray(data.a) ? data.a.length : 0,
    };
  },
};

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64u) {
  let b64 = String(b64u || '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

