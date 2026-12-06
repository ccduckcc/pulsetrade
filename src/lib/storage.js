// Persistent LocalStorage state for Watchlist, Alerts, Portfolio, and Settings

const KEYS = {
  WATCHLIST: 'pulsetrade_watchlist_v1',
  ALERTS: 'pulsetrade_alerts_v1',
  ALERT_LOGS: 'pulsetrade_alert_logs_v1',
  PORTFOLIO: 'pulsetrade_portfolio_v1',
  SETTINGS: 'pulsetrade_settings_v1',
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

const KNOWN_US_ETFS = new Set(['QQQ', 'SPY', 'VOO', 'VT', 'VTI', 'SOXL', 'SOXS', 'TQQQ', 'SQQQ', 'DIA', 'IWM', 'ARKK', 'SMH', 'TLT']);

export function inferMarketCategory(symbol, fallback = 'US') {
  const s = String(symbol || '').toUpperCase();
  if (s.includes(':NIGHT') || s.includes(':DAY')) return 'FUTURES';
  if (/^00\d{2,4}[A-Z]?\.TWO?$/.test(s) || KNOWN_US_ETFS.has(s)) return 'ETF';
  if (s.endsWith('.TW') || s.endsWith('.TWO') || s === '^TWII') return 'TW';
  return fallback || 'US';
}

export const DEFAULT_SETTINGS = {
  colorMode: 'tw', // 'tw' = 紅漲綠跌, 'us' = 綠漲紅跌
  refreshSec: 10,
  soundEnabled: true,
  usdTwd: 32.5,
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

  exportBackup() {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        watchlist: this.getWatchlist(),
        alerts: this.getAlerts(),
        portfolio: this.getPortfolio(),
        settings: this.getSettings(),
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
  },
};
