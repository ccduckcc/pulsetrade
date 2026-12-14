import './styles/index.css';
import { computeAllIndicators } from './lib/indicators.js';
import { evaluateSignals, evaluateResonanceDecision } from './lib/signals.js';
import { store, inferMarketCategory } from './lib/storage.js';
import { playAlertChime, requestNotificationPermission, sendBrowserNotification } from './lib/sound.js';
import { ChartPanel } from './components/ChartPanel.js';
import { PerformanceChart } from './components/PerformanceChart.js';
import { analyzeVolumeAnomalies } from './lib/volumeMonitor.js';

const PERF_RANGES = [
  { id: '1d',  label: '當日即時漲幅', short: '當日即時' },
  { id: '5d',  label: '5日漲幅',     short: '5日' },
  { id: '10d', label: '10日漲幅',    short: '10日' },
  { id: '30d', label: '30日漲幅',    short: '30日' },
];

const TICKER_BAR_SYMBOLS = [
  { symbol: 'TXF:NIGHT', label: '台指期夜盤' },
  { symbol: 'TXF:DAY',   label: '台指期日盤' },
  { symbol: '^TWII',     label: '加權指數' },
  { symbol: '^IXIC',     label: '那斯達克' },
  { symbol: '^SOX',      label: '費城半導體' },
  { symbol: '^GSPC',     label: '標普 500' },
];

const TIMEFRAMES = [
  { id: '1m',  label: '1分' },
  { id: '5m',  label: '5分' },
  { id: '15m', label: '15分' },
  { id: '30m', label: '30分' },
  { id: '60m', label: '60分' },
  { id: '1d',  label: '日K' },
  { id: '1wk', label: '週K' },
  { id: '1mo', label: '月K' },
];

const MARKET_CATEGORIES = [
  { id: 'ALL',     label: '全部' },
  { id: 'FUTURES', label: '台指期' },
  { id: 'TW',      label: '台股' },
  { id: 'ETF',     label: 'ETF' },
  { id: 'US',      label: '美股' },
];

const CATEGORY_GROUP_LABEL = {
  FUTURES: '台指期貨',
  TW: '台股個股',
  ETF: '熱門 ETF',
  US: '美股與指數',
};

const FUTURES_MULTIPLIER = {
  'TXF:NIGHT': 200,
  'TXF:DAY': 200,
  'MXF:NIGHT': 50,
  'MXF:DAY': 50,
  'TMF:NIGHT': 10,
  'TMF:DAY': 10,
  'EXF:NIGHT': 4000,
  'EXF:DAY': 4000,
};

const BROKER_PERIODS = [
  { id: '1', label: '近 1 日' },
  { id: '2', label: '近 5 日' },
  { id: '3', label: '近 10 日' },
  { id: '4', label: '近 20 日' },
];

const DETAIL_TAB_TO_CAT = {
  chart: 'market',
  perf: 'market',
  trend: 'market',
  orderbook: 'market',
  brokers: 'chips',
  advisor: 'chips',
  financials: 'intel',
  earnings: 'intel',
  news: 'intel',
};

// Restore saved workspace & settings across reloads / app updates
const savedWorkspace = store.getWorkspace();

const state = {
  view: savedWorkspace.view || 'terminal',
  detailTab: savedWorkspace.detailTab || 'chart', // 'chart' | 'perf' | 'trend' | 'orderbook' | 'brokers' | 'advisor' | 'financials' | 'earnings' | 'news'
  lastTabByCat: {
    market: DETAIL_TAB_TO_CAT[savedWorkspace.detailTab] === 'market' ? savedWorkspace.detailTab : 'chart',
    chips: DETAIL_TAB_TO_CAT[savedWorkspace.detailTab] === 'chips' ? savedWorkspace.detailTab : 'brokers',
    intel: DETAIL_TAB_TO_CAT[savedWorkspace.detailTab] === 'intel' ? savedWorkspace.detailTab : 'financials',
  },
  mobileTab: savedWorkspace.mobileTab || 'chart',
  activeSymbol: savedWorkspace.activeSymbol || 'TXF:NIGHT',
  interval: savedWorkspace.interval || '1m',
  perfRange: savedWorkspace.perfRange || '1d',
  brokerPeriod: savedWorkspace.brokerPeriod || '1',
  trendTf: savedWorkspace.trendTf || '1d',
  showInlineOrderBook: !!savedWorkspace.showInlineOrderBook,
  symbolIntervals: savedWorkspace.symbolIntervals || {},
  marketFilter: savedWorkspace.marketFilter || 'ALL',
  watchSort: savedWorkspace.watchSort || 'default',
  watchEditMode: false,
  indDrawerOpen: false,
  modalCategory: savedWorkspace.modalCategory || 'ALL',
  overlays: { ...savedWorkspace.overlays },
  watchlist: store.getWatchlist(),
  alerts: store.getAlerts(),
  alertLogs: store.getAlertLogs(),
  volumeLogs: store.getVolumeLogs(),
  portfolio: store.getPortfolio(),
  settings: store.getSettings(),
  quotes: store.getQuotesSnapshot(),
  prevVolumes: {},
  lastVolDelta: {},
  hotVolumeSymbols: {},
  volAlertCooldown: {},
  activeVolumeReport: null,
  history: null,
  indicators: null,
  signal: null,
  newsData: null,
  earningsData: null,
  perfData: null,
  brokerData: null,
  trendData: null,
  financialsData: null,
  loadingQuotes: false,
  loadingChart: false,
  loadingNews: false,
  loadingEarnings: false,
  loadingPerf: false,
  loadingBrokers: false,
  loadingTrend: false,
  loadingFinancials: false,
  lastUpdated: null,
  deferredInstallPrompt: null,
  editingPortfolioId: null,
  statsExpanded: false,
};

let chartPanel = null;
let perfChart = null;
let refreshTimer = null;
let searchDebounce = null;
let alertsViewMounted = false;
let portfolioViewMounted = false;
let quotesInFlight = false;
let pollTickCount = 0;
let isUserTouching = false;
let lastTouchEndAt = 0;
let deferredPollFlushTimer = null;
let pendingPollRender = false;
let lastHeroSwipeAt = 0;

function isTouchScrollBusy() {
  return window.innerWidth <= 960 && (isUserTouching || Date.now() - lastTouchEndAt < 420);
}

// In-memory per-symbol tab cache so switching tabs or returning to a stock renders in 0ms
const tabCache = new Map();
const TAB_TTL_MS = {
  perf: 15 * 1000,
  trend: 25 * 1000,
  brokers: 180 * 1000,
  financials: 180 * 1000,
  news: 120 * 1000,
  earnings: 180 * 1000,
};

function getTabCache(bucket, key) {
  const hit = tabCache.get(`${bucket}:${key}`);
  if (!hit) return null;
  if (Date.now() - hit.at > (TAB_TTL_MS[bucket] || 60000)) return null;
  return hit.data;
}

function setTabCache(bucket, key, data) {
  if (!data || data.error) return;
  tabCache.set(`${bucket}:${key}`, { data, at: Date.now() });
}

function clearSymbolTabCache(symbol) {
  for (const k of Array.from(tabCache.keys())) {
    if (k.includes(`:${symbol}`)) tabCache.delete(k);
  }
}

function persistWorkspace() {
  store.saveWorkspace(state);
}

const API_BASE_KEY = 'pulsetrade_api_base_v1';

function isNativeApp() {
  return typeof window !== 'undefined' && !!window.Capacitor?.isNativePlatform?.();
}

function needsRemoteApiBase() {
  return isNativeApp() && window.location.hostname === 'localhost';
}

function getApiBase() {
  if (!needsRemoteApiBase()) return '';
  try {
    const saved = (localStorage.getItem(API_BASE_KEY) || '').trim();
    if (saved) return saved.replace(/\/+$/, '');
  } catch {
    // ignore
  }
  const envBase = (import.meta.env?.VITE_API_BASE || '').trim();
  return envBase ? envBase.replace(/\/+$/, '') : '';
}

function saveApiBase(url) {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  try {
    if (clean) localStorage.setItem(API_BASE_KEY, clean);
    else localStorage.removeItem(API_BASE_KEY);
  } catch {
    // ignore
  }
}

// Fast fetch helper: supports Vercel Edge CDN hits on analytical endpoints & live no-store on tick endpoints
async function fetchLiveJson(url, { edgeCache = false, force = false } = {}) {
  const base = url.startsWith('/api/') ? getApiBase() : '';
  const fullUrl = `${base}${url}`;
  if (edgeCache && !force) {
    const res = await fetch(fullUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  }
  const sep = fullUrl.includes('?') ? '&' : '?';
  const res = await fetch(`${fullUrl}${sep}_t=${Date.now()}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

// Formatting helpers
function fmtPrice(v, digits = 2) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '--';
  return Number(v).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function fmtSigned(v, suffix = '') {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '--';
  const n = Number(v);
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${suffix}`;
}

function fmtVol(v) {
  if (!v) return '--';
  if (v >= 1e8) return `${(v / 1e8).toFixed(2)}億`;
  if (v >= 1e4) return `${(v / 1e4).toFixed(1)}萬`;
  return Number(v).toLocaleString('en-US');
}

function fmtRelTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = n => String(n).padStart(2, '0');
  const md = `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return `剛剛 · ${hm}`;
  if (diffMin < 60) return `${diffMin} 分鐘前 · ${hm}`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} 小時前 · ${md} ${hm}`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} 天前 · ${md}`;
  return `${d.getFullYear()}/${md}`;
}

function dirClass(v) {
  if (v > 0) return 'up';
  if (v < 0) return 'down';
  return 'flat';
}

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(title, body, type = 'alert', onClick = null) {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;

  // Never flood or cover the screen: max 1 toast on mobile, max 2 on desktop
  const maxToasts = window.innerWidth <= 960 ? 1 : 2;
  while (stack.children.length >= maxToasts) {
    stack.firstElementChild?.remove();
  }

  const el = document.createElement('div');
  el.className = `toast ${type}${onClick ? ' clickable' : ''}`;
  el.innerHTML = `
    <div class="toast-content">
      <div class="toast-title">${escHtml(title)}</div>
      ${body ? `<div class="toast-body">${escHtml(body)}</div>` : ''}
    </div>
    <button type="button" class="toast-close" aria-label="關閉通知">✕</button>
  `;

  let removed = false;
  const dismiss = () => {
    if (removed) return;
    removed = true;
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'opacity 0.2s, transform 0.2s';
    setTimeout(() => el.remove(), 210);
  };

  el.querySelector('.toast-close')?.addEventListener('click', e => {
    e.stopPropagation();
    dismiss();
  });

  el.addEventListener('click', () => {
    if (typeof onClick === 'function') onClick();
    dismiss();
  });

  stack.appendChild(el);
  setTimeout(dismiss, 3800);
}

// Resolve user-typed stock input (Chinese name, bare 4-digit TW code, or ticker) to exact symbol
async function resolveUserSymbolInput(rawInput) {
  const text = String(rawInput || '').trim();
  if (!text) return null;
  const upper = text.toUpperCase();

  // Already a known symbol in watchlist or standard format
  if (
    upper.includes(':NIGHT') ||
    upper.includes(':DAY') ||
    upper.endsWith('.TW') ||
    upper.endsWith('.TWO') ||
    upper.startsWith('^')
  ) {
    return { symbol: upper, name: state.quotes[upper]?.name || upper };
  }

  // Try searching backend (handles Chinese names like 台積電/國巨, 4-digit codes like 2330, and US tickers)
  try {
    const data = await fetchLiveJson(`/api/search?q=${encodeURIComponent(text)}`);
    const results = data.results || [];
    if (results.length) {
      // Exact code or symbol match first
      const exact = results.find(
        r =>
          r.symbol.toUpperCase() === upper ||
          r.symbol.toUpperCase() === `${upper}.TW` ||
          r.symbol.toUpperCase() === `${upper}.TWO` ||
          r.name === text
      );
      const picked = exact || results[0];
      return { symbol: picked.symbol.toUpperCase(), name: picked.name };
    }
  } catch {
    // Fallback below
  }

  // Fallback: 4-6 digit code -> .TW
  if (/^\d{4,6}[A-Z]?$/.test(upper)) {
    return { symbol: `${upper}.TW`, name: `${upper}.TW` };
  }
  return { symbol: upper, name: upper };
}

// Bind live Chinese/code symbol autocomplete to any form input
function attachSymbolAutocomplete(inputEl, dropdownEl, onPick) {
  let timer = null;
  const close = () => {
    dropdownEl.style.display = 'none';
  };

  const runSearch = async q => {
    try {
      const data = await fetchLiveJson(`/api/search?q=${encodeURIComponent(q)}`);
      const results = (data.results || []).slice(0, 8);
      if (!results.length) {
        close();
        return;
      }
      dropdownEl.innerHTML = results
        .map(
          r => `
          <button type="button" class="ac-item" data-ac-sym="${escHtml(r.symbol)}" data-ac-name="${escHtml(r.name)}">
            <div>
              <div style="font-weight:700;font-size:14px">${escHtml(r.name)}</div>
              <div class="mono text-muted" style="font-size:12px">${escHtml(r.symbol)} · ${escHtml(r.exchange || r.market)}</div>
            </div>
            <span class="session-tag">選擇</span>
          </button>
        `
        )
        .join('');
      dropdownEl.style.display = 'block';

      dropdownEl.querySelectorAll('[data-ac-sym]').forEach(btn => {
        btn.addEventListener('mousedown', e => {
          e.preventDefault(); // prevent blur before click
          const sym = btn.dataset.acSym;
          const name = btn.dataset.acName;
          inputEl.value = sym;
          inputEl.dataset.resolvedName = name;
          close();
          if (onPick) onPick(sym, name);
        });
      });
    } catch {
      close();
    }
  };

  inputEl.addEventListener('input', () => {
    clearTimeout(timer);
    delete inputEl.dataset.resolvedName;
    const q = inputEl.value.trim();
    timer = setTimeout(() => runSearch(q), 180);
  });

  inputEl.addEventListener('focus', () => {
    const q = inputEl.value.trim();
    if (!q || /[\u4e00-\u9fff]/.test(q) || /^\d{2,6}$/.test(q)) {
      runSearch(q);
    }
  });

  inputEl.addEventListener('blur', () => {
    setTimeout(close, 160);
  });
}

// Detect real-time price/volume market anomalies for the active symbol
function detectMarketEvents() {
  const events = [];
  const q = state.quotes[state.activeSymbol];
  const bars = state.history?.bars || [];
  const ind = state.indicators;

  if (q && q.changePct != null) {
    const absPct = Math.abs(q.changePct);
    const isTwStock = q.symbol.endsWith('.TW') || q.symbol.endsWith('.TWO');
    if (isTwStock && q.changePct >= 9.5) {
      events.push({
        impact: 'bullish',
        impactLabel: '盤面異動',
        tag: '漲停警示',
        title: `${q.name} 漲幅達 ${fmtSigned(q.changePct, '%')}，逼近或鎖住漲停板`,
        detail: '極端強勢買盤湧入，留意隔日開盤動能與追價風險。',
      });
    } else if (isTwStock && q.changePct <= -9.5) {
      events.push({
        impact: 'bearish',
        impactLabel: '盤面異動',
        tag: '跌停警示',
        title: `${q.name} 跌幅達 ${fmtSigned(q.changePct, '%')}，逼近或打入跌停板`,
        detail: '賣壓沉重，流動性風險升高，請嚴格控管停損。',
      });
    } else if (absPct >= 3.5) {
      events.push({
        impact: q.changePct > 0 ? 'bullish' : 'bearish',
        impactLabel: '盤面異動',
        tag: q.changePct > 0 ? '急漲波動' : '急跌波動',
        title: `${q.name} 單日劇烈波動 ${fmtSigned(q.changePct, '%')}（${fmtSigned(q.change)}）`,
        detail: `今日高低震幅 ${fmtPrice(q.low)} ~ ${fmtPrice(q.high)}，建議搭配新聞消息確認原因。`,
      });
    }
  }

  if (bars.length >= 20) {
    const last = bars[bars.length - 1];
    const prev = bars[bars.length - 2];
    const volSlice = bars.slice(-21, -1).map(b => b.volume || 0).filter(v => v > 0);
    if (volSlice.length >= 5 && last.volume > 0) {
      const avgVol = volSlice.reduce((a, b) => a + b, 0) / volSlice.length;
      const ratio = +(last.volume / avgVol).toFixed(1);
      if (ratio >= 2.2) {
        events.push({
          impact: last.close >= prev.close ? 'bullish' : 'bearish',
          impactLabel: '量能異動',
          tag: `爆量 ${ratio}x`,
          title: `最新 K 棒出現明顯爆量（成交量達 20 期均量 ${ratio} 倍）`,
          detail: last.close >= prev.close
            ? '帶量上攻，顯示資金大舉進場表態。'
            : '帶量下殺，留意法人或主力調節賣壓。',
        });
      }
    }

    const upperArr = ind?.bollinger?.upper;
    const lowerArr = ind?.bollinger?.lower;
    const bbUpper = upperArr && upperArr.length ? upperArr[upperArr.length - 1].value : undefined;
    const bbLower = lowerArr && lowerArr.length ? lowerArr[lowerArr.length - 1].value : undefined;
    if (bbUpper && last.close > bbUpper) {
      events.push({
        impact: 'catalyst',
        impactLabel: '技術突破',
        tag: '突破布林上軌',
        title: `現價 (${fmtPrice(last.close)}) 突破布林通道上軌 (${fmtPrice(bbUpper)})`,
        detail: '短線動能強勁但也伴隨乖離擴大，留意高檔震盪。',
      });
    } else if (bbLower && last.close < bbLower) {
      events.push({
        impact: 'bearish',
        impactLabel: '技術警訊',
        tag: '跌破布林下軌',
        title: `現價 (${fmtPrice(last.close)}) 跌破布林通道下軌 (${fmtPrice(bbLower)})`,
        detail: '短線超跌偏離均線，觀察是否出現止跌長下影線。',
      });
    }
  }

  return events;
}

function getAllTrackedSymbols() {
  const set = new Set();
  TICKER_BAR_SYMBOLS.forEach(t => set.add(t.symbol));
  set.add('2330.TW');
  set.add('TSM');
  set.add('TWD=X');
  state.watchlist.forEach(w => set.add(w.symbol));
  state.alerts.forEach(a => set.add(a.symbol));
  state.portfolio.forEach(p => set.add(p.symbol));
  set.add(state.activeSymbol);
  return Array.from(set);
}

const CJK_NAME_RE = /[\u4e00-\u9fff]/;

function isTwStockSymbol(sym) {
  const u = String(sym || '').toUpperCase();
  return u.endsWith('.TW') || u.endsWith('.TWO');
}

function isUsEquityClient(sym) {
  const u = String(sym || '').toUpperCase();
  return Boolean(
    u &&
    !u.endsWith('.TW') &&
    !u.endsWith('.TWO') &&
    !u.includes(':') &&
    !u.startsWith('^') &&
    !u.includes('=')
  );
}

function getEffectiveUsdTwd() {
  const live = state.quotes['TWD=X']?.price;
  if (state.settings.fxAuto !== false && live > 10 && live < 60) {
    return +Number(live).toFixed(2);
  }
  return Number(state.settings.usdTwd) || 32.5;
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(ta);
  if (!ok) throw new Error('裝置不支援自動複製，請手動複製備份');
}

function buildSyncLink() {
  const code = store.encodeSyncCode();
  const proto = window.location.protocol;
  if (proto === 'file:' || proto === 'capacitor:') {
    return code;
  }
  return `${window.location.origin}${window.location.pathname}#sync=${code}`;
}

function applyImportedSyncCode(raw) {
  try {
    const res = store.importSyncCode(raw);
    state.watchlist = store.getWatchlist();
    state.alerts = store.getAlerts();
    state.portfolio = store.getPortfolio();
    state.settings = store.getSettings();
    document.documentElement.dataset.colorMode = state.settings.colorMode || 'tw';
    const deskColorBtn = document.getElementById('btn-color-mode');
    if (deskColorBtn) {
      deskColorBtn.textContent = state.settings.colorMode === 'tw' ? '紅漲綠跌' : '綠漲紅跌';
    }
    chartPanel?.setColorMode(state.settings.colorMode);
    perfChart?.setColorMode(state.settings.colorMode);
    applyFontScale(state.settings.fontScale || 'xl');
    updateAlertBadge();
    renderTickerStrip();
    renderWatchlist();
    renderQuoteHero();
    if (alertsViewMounted) updateAlertsData();
    if (portfolioViewMounted) updatePortfolioData();
    if (state.detailTab === 'advisor') renderAdvisorPanel();
    fetchQuotes(true);
    showToast(
      '✅ 跨裝置同步成功',
      `已套用自選 ${res.watchlistCount} 檔、持股 ${res.portfolioCount} 筆、警示 ${res.alertsCount} 筆`,
      'info'
    );
    return true;
  } catch (err) {
    showToast('同步失敗', err.message, 'alert');
    return false;
  }
}

function pickDisplayName(symbol, incomingName, fallbackName) {
  const inc = String(incomingName || '').trim();
  const fb = String(fallbackName || '').trim();
  if (isTwStockSymbol(symbol)) {
    if (CJK_NAME_RE.test(inc)) return inc;
    if (CJK_NAME_RE.test(fb)) return fb;
  }
  return inc || fb || symbol;
}

function mergeIncomingQuotes(incomingQuotes) {
  const next = { ...state.quotes };
  let watchlistUpdated = false;
  const nowMs = Date.now();
  for (const [sym, rawQ] of Object.entries(incomingQuotes || {})) {
    if (!rawQ) continue;
    const prevQ = state.quotes[sym];
    const watchItem = state.watchlist.find(w => w.symbol === sym);
    const bestFallback = pickDisplayName(sym, prevQ?.name, watchItem?.name);
    const safeName = pickDisplayName(sym, rawQ.name, bestFallback);

    // Anti-flicker guard: during US 23/5 overnight, never overwrite a fresh live NIGHT quote
    // with a stale Yahoo CLOSED fallback caused by a transient upstream timeout
    if (
      prevQ &&
      prevQ.session === 'NIGHT' &&
      rawQ.session === 'CLOSED' &&
      rawQ.source === 'YAHOO' &&
      !isTwStockSymbol(sym) &&
      !sym.includes(':')
    ) {
      const prevAt = prevQ.updatedAt ? Date.parse(prevQ.updatedAt) : 0;
      if (Number.isFinite(prevAt) && nowMs - prevAt < 90 * 1000) {
        continue;
      }
    }

    next[sym] = { ...rawQ, name: safeName };

    // Keep watchlist Chinese name up to date whenever a valid Chinese name arrives
    if (watchItem && isTwStockSymbol(sym) && CJK_NAME_RE.test(safeName) && !CJK_NAME_RE.test(watchItem.name || '')) {
      watchItem.name = safeName;
      watchlistUpdated = true;
    }
  }
  state.quotes = next;
  if (watchlistUpdated) {
    store.saveWatchlist(state.watchlist);
  }
}

// Sanitize any stale English fallback names stored in localStorage quote snapshots on boot
for (const [sym, q] of Object.entries(state.quotes || {})) {
  if (!q || !isTwStockSymbol(sym)) continue;
  const watchItem = state.watchlist.find(w => w.symbol === sym);
  if (watchItem?.name) {
    q.name = pickDisplayName(sym, q.name, watchItem.name);
  }
}

// Fast single-symbol quote refresh so switching stocks updates the hero price in ~250ms
async function fetchActiveQuoteFast(symbol = state.activeSymbol) {
  if (!symbol) return;
  try {
    const data = await fetchLiveJson(`/api/quote?symbols=${encodeURIComponent(symbol)}`);
    if (data?.quotes?.[symbol]) {
      mergeIncomingQuotes(data.quotes);
      state.lastUpdated = new Date();
      store.saveQuotesSnapshot(state.quotes);
      renderQuoteHero();
      renderTickerStrip();
      renderWatchlist();
      renderInlineOrderBook();
      syncLiveQuoteIntoPerf();
      if (state.view === 'terminal' && state.detailTab === 'orderbook') renderOrderBookPanel();
      updateLiveIndicator();
    }
  } catch {
    // Full watchlist poll will still recover
  }
}

// API calls
async function fetchQuotes(force = false) {
  if (quotesInFlight && !force) return;
  const symbols = getAllTrackedSymbols();
  if (!symbols.length) return;
  quotesInFlight = true;
  state.loadingQuotes = true;
  updateLiveIndicator();

  try {
    const data = await fetchLiveJson(`/api/quote?symbols=${encodeURIComponent(symbols.join(','))}`);
    if (data?.quotes) {
      const nowMs = Date.now();
      for (const [sym, q] of Object.entries(data.quotes)) {
        const prev = state.prevVolumes[sym];
        const sameSource = prev && prev.source && q.source && prev.source === q.source;
        const recentPoll = prev && (nowMs - prev.at <= 60 * 1000);
        if (prev && sameSource && recentPoll && prev.volume > 0 && q.volume != null && q.volume >= prev.volume) {
          state.lastVolDelta[sym] = q.volume - prev.volume;
        } else {
          state.lastVolDelta[sym] = 0;
        }
        if (q.volume != null) {
          state.prevVolumes[sym] = { volume: q.volume, source: q.source || '', at: nowMs };
        }
      }
      mergeIncomingQuotes(data.quotes);
      state.lastUpdated = new Date();
      store.saveQuotesSnapshot(state.quotes);
      evaluatePriceAlerts();
      evaluateVolumeAnomalies(true);
    }
  } catch (err) {
    console.warn('fetchQuotes error:', err);
  } finally {
    quotesInFlight = false;
    state.loadingQuotes = false;
    updateLiveIndicator();
    renderTickerStrip();
    renderDetailTabBadges();
    // Non-destructive updates: NEVER re-create form inputs or jump scroll while user is touching/typing!
    syncLiveQuoteIntoPerf();
    if (state.view === 'terminal' && state.detailTab === 'brokers') patchBrokersLiveMetrics();

    if (isTouchScrollBusy()) {
      pendingPollRender = true;
    } else {
      pendingPollRender = false;
      renderWatchlist();
      renderQuoteHero();
      renderVolumeAlertBanner();
      renderEventBanner();
      renderInlineOrderBook();
      if (state.view === 'terminal' && state.detailTab === 'orderbook') renderOrderBookPanel(false);
      if (state.view === 'terminal' && state.detailTab === 'news') renderNewsPanel(false);
      if (state.view === 'alerts' && alertsViewMounted) updateAlertsData();
      if (state.view === 'portfolio' && portfolioViewMounted) updatePortfolioData();
    }
  }
}

async function fetchHistory(symbol = state.activeSymbol, interval = state.interval) {
  state.loadingChart = true;
  renderChartStatus('載入最新 K 線與技術指標中...');

  try {
    const data = await fetchLiveJson(
      `/api/history?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}`
    );
    if (symbol !== state.activeSymbol || interval !== state.interval) return;

    state.history = data;
    const bars = data.bars || [];
    state.indicators = computeAllIndicators(bars, interval);
    state.signal = evaluateSignals(bars, state.indicators);

    if (data.quote) {
      mergeIncomingQuotes({ [symbol]: data.quote });
    }
    if ((data.week52High != null || data.week52Low != null) && state.quotes[symbol]) {
      if (state.quotes[symbol].week52High == null && data.week52High != null) {
        state.quotes[symbol].week52High = data.week52High;
      }
      if (state.quotes[symbol].week52Low == null && data.week52Low != null) {
        state.quotes[symbol].week52Low = data.week52Low;
      }
    }
    if (data.quote || data.week52High != null || data.week52Low != null) {
      renderQuoteHero();
      renderWatchlist();
      renderTickerStrip();
    }

    if (chartPanel) {
      chartPanel.setLevels(state.signal?.levels || null);
      chartPanel.setData(bars, state.indicators, interval);
    }

    evaluateVolumeAnomalies(false);
    renderChartLegend(null);
    renderChartNote(
      data.referenceNote || (bars.length ? '' : `暫無 ${symbol} (${interval}) K 線資料，請切換週期或稍後重試。`)
    );
    renderDetailTabBadges();
    renderAdvisorPanel();
    renderVolumeAlertBanner();
    renderEventBanner();
    renderInlineOrderBook();
    if (state.detailTab === 'orderbook') renderOrderBookPanel();
    if (state.detailTab === 'news') renderNewsPanel();
  } catch (err) {
    console.warn('fetchHistory error:', err);
    renderChartNote(`無法取得 ${symbol} K 線資料：${err.message}`);
  } finally {
    state.loadingChart = false;
  }
}

async function fetchNews(symbol = state.activeSymbol, force = false) {
  const cached = !force ? getTabCache('news', symbol) : null;
  if (cached) {
    state.newsData = cached;
    state.loadingNews = false;
    renderDetailTabBadges();
    renderEventBanner();
    if (state.detailTab === 'news') renderNewsPanel();
    if (state.detailTab === 'advisor') renderAdvisorPanel();
    return;
  }

  state.loadingNews = true;
  state.newsData = null;
  if (state.detailTab === 'news') renderNewsPanel();

  const q = state.quotes[symbol];
  const watchMeta = state.watchlist.find(w => w.symbol === symbol);
  const name = q?.name || watchMeta?.name || '';

  try {
    const data = await fetchLiveJson(
      `/api/news?symbol=${encodeURIComponent(symbol)}&name=${encodeURIComponent(name)}`,
      { edgeCache: true, force }
    );
    if (symbol !== state.activeSymbol) return;
    state.newsData = data;
    setTabCache('news', symbol, data);
  } catch (err) {
    console.warn('fetchNews error:', err);
    if (symbol === state.activeSymbol) {
      state.newsData = { symbol, news: [], majorEvents: [], error: err.message };
    }
  } finally {
    state.loadingNews = false;
    renderDetailTabBadges();
    renderEventBanner();
    renderNewsPanel();
    if (state.detailTab === 'advisor') renderAdvisorPanel();
  }
}

async function fetchEarnings(symbol = state.activeSymbol, force = false) {
  const cached = !force ? getTabCache('earnings', symbol) : null;
  if (cached) {
    state.earningsData = cached;
    state.loadingEarnings = false;
    renderDetailTabBadges();
    if (state.detailTab === 'earnings') renderEarningsPanel();
    return;
  }

  state.loadingEarnings = true;
  state.earningsData = null;
  if (state.detailTab === 'earnings') renderEarningsPanel();

  const q = state.quotes[symbol];
  const watchMeta = state.watchlist.find(w => w.symbol === symbol);
  const name = q?.name || watchMeta?.name || '';

  try {
    const data = await fetchLiveJson(
      `/api/earnings?symbol=${encodeURIComponent(symbol)}&name=${encodeURIComponent(name)}`,
      { edgeCache: true, force }
    );
    if (symbol !== state.activeSymbol) return;
    state.earningsData = data;
    setTabCache('earnings', symbol, data);
  } catch (err) {
    console.warn('fetchEarnings error:', err);
    if (symbol === state.activeSymbol) {
      state.earningsData = { symbol, grouped: [], briefings: [], error: err.message };
    }
  } finally {
    state.loadingEarnings = false;
    renderDetailTabBadges();
    renderEarningsPanel();
  }
}

function syncLiveQuoteIntoPerf() {
  const q = state.quotes[state.activeSymbol];
  const periods = state.perfData?.periods;
  if (!q || q.price == null || !periods) return;
  const isLiveSession = q.session === 'REGULAR' || q.session === 'NIGHT' || q.session === 'PRE' || q.session === 'POST';

  // Keep 1d intraday line chart synced with the latest real-time TWSE/TAIFEX/Yahoo price
  const p1d = periods['1d'];
  if (p1d && p1d.basePrice > 0) {
    const pct = +(((q.price - p1d.basePrice) / p1d.basePrice) * 100).toFixed(2);
    p1d.lastPrice = q.price;
    p1d.change = +(q.price - p1d.basePrice).toFixed(2);
    p1d.changePct = pct;
    if (p1d.highPct == null || pct > p1d.highPct) p1d.highPct = pct;
    if (p1d.lowPct == null || pct < p1d.lowPct) p1d.lowPct = pct;

    if (isLiveSession && p1d.points.length) {
      const nowSec = Math.floor(Date.now() / 1000);
      const lastPt = p1d.points[p1d.points.length - 1];
      if (nowSec > lastPt.time) {
        p1d.points.push({ time: nowSec, value: pct, price: q.price });
      } else {
        lastPt.value = pct;
        lastPt.price = q.price;
      }
    }
  }

  // Also keep 5d/10d/30d latest price & % synced for stocks/ETFs (not TAIFEX which uses ^TWII ref)
  if (!state.activeSymbol.includes(':')) {
    for (const k of ['5d', '10d', '30d']) {
      const pk = periods[k];
      if (!pk || !pk.basePrice) continue;
      const pct = +(((q.price - pk.basePrice) / pk.basePrice) * 100).toFixed(2);
      pk.lastPrice = q.price;
      pk.change = +(q.price - pk.basePrice).toFixed(2);
      pk.changePct = pct;
    }
  }

  if (state.view === 'terminal' && state.detailTab === 'perf') {
    renderPerfPanel();
  }
}

async function fetchPerformance(symbol = state.activeSymbol, silent = false, force = false) {
  const cached = !silent && !force ? getTabCache('perf', symbol) : null;
  if (cached) {
    state.perfData = cached;
    state.loadingPerf = false;
    syncLiveQuoteIntoPerf();
    renderPerfPanel();
    if (state.detailTab === 'advisor') renderAdvisorPanel();
    return;
  }

  if (!silent) {
    state.loadingPerf = true;
    state.perfData = null;
    renderPerfPanel();
  }

  try {
    const data = await fetchLiveJson(`/api/performance?symbol=${encodeURIComponent(symbol)}`);
    if (symbol !== state.activeSymbol) return;
    state.perfData = data;
    setTabCache('perf', symbol, data);
    syncLiveQuoteIntoPerf();
  } catch (err) {
    console.warn('fetchPerformance error:', err);
    if (!silent && symbol === state.activeSymbol) {
      state.perfData = { symbol, periods: {}, error: err.message };
    }
  } finally {
    state.loadingPerf = false;
    renderPerfPanel();
    if (state.detailTab === 'advisor') renderAdvisorPanel();
  }
}

async function fetchBrokers(symbol = state.activeSymbol, period = state.brokerPeriod, force = false) {
  const cacheKey = `${symbol}:${period}`;
  const cached = !force ? getTabCache('brokers', cacheKey) : null;
  if (cached) {
    state.brokerData = cached;
    state.loadingBrokers = false;
    renderDetailTabBadges();
    if (cached?.usInsights?.earnings) renderQuoteHero();
    if (state.detailTab === 'brokers') renderBrokersPanel();
    if (state.detailTab === 'advisor') renderAdvisorPanel();
    return;
  }

  state.loadingBrokers = true;
  state.brokerData = null;
  if (state.detailTab === 'brokers') renderBrokersPanel();

  try {
    const data = await fetchLiveJson(
      `/api/brokers?symbol=${encodeURIComponent(symbol)}&period=${encodeURIComponent(period)}`,
      { edgeCache: true, force }
    );
    if (symbol !== state.activeSymbol || period !== state.brokerPeriod) return;
    state.brokerData = data;
    setTabCache('brokers', cacheKey, data);
  } catch (err) {
    console.warn('fetchBrokers error:', err);
    if (symbol === state.activeSymbol) {
      state.brokerData = { symbol, supported: true, error: err.message, buyers: [], sellers: [] };
    }
  } finally {
    state.loadingBrokers = false;
    renderDetailTabBadges();
    if (state.brokerData?.usInsights?.earnings) renderQuoteHero();
    if (state.detailTab === 'brokers') renderBrokersPanel();
    if (state.detailTab === 'advisor') renderAdvisorPanel();
  }
}

async function fetchTrend(symbol = state.activeSymbol, force = false) {
  const cached = !force ? getTabCache('trend', symbol) : null;
  if (cached) {
    state.trendData = cached;
    state.loadingTrend = false;
    if (!cached?.timeframes?.[state.trendTf]?.ready && cached?.defaultTf) {
      state.trendTf = cached.defaultTf;
    }
    renderDetailTabBadges();
    if (state.detailTab === 'trend') renderTrendPanel();
    if (state.detailTab === 'advisor') renderAdvisorPanel();
    return;
  }

  state.loadingTrend = true;
  state.trendData = null;
  if (state.detailTab === 'trend') renderTrendPanel();

  try {
    const data = await fetchLiveJson(`/api/trend?symbol=${encodeURIComponent(symbol)}`, {
      edgeCache: true,
      force,
    });
    if (symbol !== state.activeSymbol) return;
    state.trendData = data;
    setTabCache('trend', symbol, data);
    if (!data?.timeframes?.[state.trendTf]?.ready && data?.defaultTf) {
      state.trendTf = data.defaultTf;
    }
  } catch (err) {
    console.warn('fetchTrend error:', err);
    if (symbol === state.activeSymbol) {
      state.trendData = { symbol, error: err.message, matrix: [], timeframes: {} };
    }
  } finally {
    state.loadingTrend = false;
    renderDetailTabBadges();
    if (state.detailTab === 'trend') renderTrendPanel();
    if (state.detailTab === 'advisor') renderAdvisorPanel();
  }
}

async function fetchFinancials(symbol = state.activeSymbol, force = false) {
  const cached = !force ? getTabCache('financials', symbol) : null;
  if (cached) {
    state.financialsData = cached;
    state.loadingFinancials = false;
    renderDetailTabBadges();
    if (state.detailTab === 'financials') renderFinancialsPanel();
    if (state.detailTab === 'advisor') renderAdvisorPanel();
    return;
  }

  state.loadingFinancials = true;
  state.financialsData = null;
  if (state.detailTab === 'financials') renderFinancialsPanel();

  const q = state.quotes[symbol];
  const watchMeta = state.watchlist.find(w => w.symbol === symbol);
  const name = q?.name || watchMeta?.name || '';

  try {
    const data = await fetchLiveJson(
      `/api/financials?symbol=${encodeURIComponent(symbol)}&name=${encodeURIComponent(name)}`,
      { edgeCache: true, force }
    );
    if (symbol !== state.activeSymbol) return;
    state.financialsData = data;
    setTabCache('financials', symbol, data);
  } catch (err) {
    console.warn('fetchFinancials error:', err);
    if (symbol === state.activeSymbol) {
      state.financialsData = { symbol, error: err.message };
    }
  } finally {
    state.loadingFinancials = false;
    renderDetailTabBadges();
    if (state.detailTab === 'financials') renderFinancialsPanel();
    if (state.detailTab === 'advisor') renderAdvisorPanel();
  }
}

// On-demand loader: only fetches the tab the user is actually viewing (zero 8-request stampede!)
function ensureTabData(tab, force = false) {
  const sym = state.activeSymbol;
  if (tab === 'chart' || tab === 'orderbook') {
    if (force || state.history?.symbol !== sym || state.history?.interval !== state.interval) {
      fetchHistory(sym, state.interval);
    }
  } else if (tab === 'advisor') {
    if (force || state.history?.symbol !== sym || state.history?.interval !== state.interval) {
      fetchHistory(sym, state.interval);
    }
    if (force || state.trendData?.symbol !== sym) fetchTrend(sym, force);
    if (force || state.perfData?.symbol !== sym) fetchPerformance(sym, false, force);
    if (force || state.financialsData?.symbol !== sym) fetchFinancials(sym, force);
    if (force || state.newsData?.symbol !== sym) fetchNews(sym, force);
    if ((isTwStockSymbol(sym) || isUsEquityClient(sym)) && (force || state.brokerData?.symbol !== sym)) {
      fetchBrokers(sym, state.brokerPeriod, force);
    }
  } else if (tab === 'perf') {
    if (force || state.perfData?.symbol !== sym) {
      fetchPerformance(sym, false, force);
    }
  } else if (tab === 'trend') {
    if (force || state.trendData?.symbol !== sym) {
      fetchTrend(sym, force);
    }
  } else if (tab === 'brokers') {
    if (force || state.brokerData?.symbol !== sym) {
      fetchBrokers(sym, state.brokerPeriod, force);
    }
  } else if (tab === 'financials') {
    if (force || state.financialsData?.symbol !== sym) {
      fetchFinancials(sym, force);
    }
  } else if (tab === 'earnings') {
    if (force || state.earningsData?.symbol !== sym) {
      fetchEarnings(sym, force);
    }
  } else if (tab === 'news') {
    if (force || state.newsData?.symbol !== sym) {
      fetchNews(sym, force);
    }
  }
}

function evaluatePriceAlerts() {
  let changed = false;
  const triggered = [];

  for (const alert of state.alerts) {
    if (!alert.active) continue;
    const q = state.quotes[alert.symbol];
    if (!q || q.price == null) continue;

    let hit = false;
    let reason = '';
    if (alert.condition === 'above' && q.price >= alert.target) {
      hit = true;
      reason = `突破目標價 ${fmtPrice(alert.target)}（現價 ${fmtPrice(q.price)}）`;
    } else if (alert.condition === 'below' && q.price <= alert.target) {
      hit = true;
      reason = `跌破目標價 ${fmtPrice(alert.target)}（現價 ${fmtPrice(q.price)}）`;
    } else if (alert.condition === 'change_pct' && Math.abs(q.changePct) >= Math.abs(alert.target)) {
      hit = true;
      reason = `漲跌幅達 ${fmtSigned(q.changePct, '%')}（設定 ±${Math.abs(alert.target)}%）`;
    }

    if (hit) {
      alert.active = false;
      alert.triggeredAt = new Date().toISOString();
      alert.triggeredPrice = q.price;
      changed = true;

      const body = alert.note ? `${reason} — ${alert.note}` : reason;
      state.alertLogs.unshift({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        symbol: alert.symbol,
        name: q.name,
        message: body,
        time: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
      });
      triggered.push({ symbol: alert.symbol, name: q.name, body });
    }
  }

  if (changed) {
    store.saveAlerts(state.alerts);
    store.saveAlertLogs(state.alertLogs);
    updateAlertBadge();

    if (triggered.length === 1) {
      const t = triggered[0];
      const title = `🔔 到價警示：${t.name}`;
      showToast(title, t.body, 'alert', () => {
        if (window.innerWidth <= 960) switchMobileTab('alerts');
        else switchView('alerts');
      });
      sendBrowserNotification(title, t.body);
    } else if (triggered.length > 1) {
      const names = [...new Set(triggered.map(t => t.name))].slice(0, 2).join('、');
      const title = `🔔 ${triggered.length} 筆到價警示已觸發`;
      const body = `${names} 等（點擊查看警示紀錄）`;
      showToast(title, body, 'alert', () => {
        if (window.innerWidth <= 960) switchMobileTab('alerts');
        else switchView('alerts');
      });
      sendBrowserNotification(title, body);
    }
    if (triggered.length > 0 && state.settings.soundEnabled) playAlertChime();
  }
}

function evaluateVolumeAnomalies(scanWatchlist = false) {
  const threshold = Number(state.settings.volumeAlertRatio) || 2.0;
  const now = Date.now();
  const COOLDOWN_MS = 90 * 1000;
  const newlyTriggered = [];

  const recordAnomaly = (sym, q, anomaly) => {
    state.hotVolumeSymbols[sym] = now;
    const cdKey = `${sym}:${anomaly.type}`;
    const lastFired = state.volAlertCooldown[cdKey] || 0;
    if (now - lastFired < COOLDOWN_MS) return;

    state.volAlertCooldown[cdKey] = now;
    state.volumeLogs.unshift({
      id: `${now}-${Math.random().toString(36).slice(2, 6)}`,
      symbol: sym,
      name: q?.name || sym,
      tag: anomaly.tag,
      title: anomaly.title,
      tone: anomaly.tone,
      severity: anomaly.severity,
      price: q?.price ?? null,
      changePct: q?.changePct ?? null,
      time: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
    });
    state.volumeLogs = state.volumeLogs.slice(0, 60);
    store.saveVolumeLogs(state.volumeLogs);

    newlyTriggered.push({
      symbol: sym,
      name: q?.name || sym,
      tag: anomaly.tag,
      title: anomaly.title,
    });
  };

  // 1. Deep analysis on active symbol (K-bar volume ratio + tick delta + 5-level book)
  const activeQuote = state.quotes[state.activeSymbol];
  const activeBars = state.history?.symbol === state.activeSymbol ? (state.history?.bars || []) : [];
  const activeReport = analyzeVolumeAnomalies({
    quote: activeQuote,
    bars: activeBars,
    threshold,
    deltaVol: state.lastVolDelta[state.activeSymbol] || 0,
  });
  state.activeVolumeReport = activeReport;

  for (const a of activeReport.anomalies) {
    if (a.severity === 'critical' || a.severity === 'warning') {
      recordAnomaly(state.activeSymbol, activeQuote, a);
    }
  }

  // 2. Scan all watchlist symbols for live tick bursts / poll surges / extreme 5-level imbalance
  if (scanWatchlist) {
    for (const item of state.watchlist) {
      if (item.symbol === state.activeSymbol) continue;
      const q = state.quotes[item.symbol];
      if (!q) continue;
      const rep = analyzeVolumeAnomalies({
        quote: q,
        bars: [],
        threshold,
        deltaVol: state.lastVolDelta[item.symbol] || 0,
      });
      for (const a of rep.anomalies) {
        if (a.severity === 'critical' || a.severity === 'warning') {
          recordAnomaly(item.symbol, q, a);
        }
      }
    }
  }

  // Emit AT MOST 1 concise toast + 1 sound per scan so alerts NEVER flood or cover the screen
  if (state.settings.volumeAlertEnabled && newlyTriggered.length > 0) {
    const openOrderBook = () => {
      if (window.innerWidth <= 960) switchMobileTab('chart');
      else switchView('terminal');
      switchDetailTab('orderbook');
    };
    if (newlyTriggered.length === 1) {
      const hit = newlyTriggered[0];
      const title = `⚡ 量能異常：${hit.name}`;
      const body = `${hit.tag}（點此查看五檔）`;
      showToast(title, body, 'alert', openOrderBook);
      sendBrowserNotification(title, `${hit.tag} — ${hit.title}`);
    } else {
      const uniqueNames = [...new Set(newlyTriggered.map(h => h.name))];
      const preview = uniqueNames.slice(0, 2).join('、');
      const title = `⚡ ${uniqueNames.length} 檔量能異常（${preview}${uniqueNames.length > 2 ? ' 等' : ''}）`;
      const body = `點此前往「五檔」查看完整異常清單`;
      showToast(title, body, 'alert', openOrderBook);
      sendBrowserNotification(title, body);
    }
    if (state.settings.soundEnabled) playAlertChime();
  }

  // Expire hot badges older than 5 minutes
  for (const [sym, ts] of Object.entries(state.hotVolumeSymbols)) {
    if (now - ts > 5 * 60 * 1000) delete state.hotVolumeSymbols[sym];
  }
}

function restartPolling() {
  if (refreshTimer) clearInterval(refreshTimer);
  pollTickCount = 0;
  const sec = Number(state.settings.refreshSec);
  if (sec > 0) {
    refreshTimer = setInterval(() => {
      if (document.hidden) return;
      pollTickCount += 1;
      fetchQuotes();
      // Sync heavy K-line / 1d perf bars every ~15s (every 3rd tick on 5s, 5th tick on 3s) while quotes stream every tick!
      const barModulo = sec <= 3 ? 5 : sec <= 5 ? 3 : 2;
      if (pollTickCount % barModulo === 0) {
        if (state.view === 'terminal' && state.detailTab === 'chart' && ['1m', '5m', '15m'].includes(state.interval)) {
          fetchHistory();
        } else if (state.view === 'terminal' && state.detailTab === 'perf' && state.perfRange === '1d') {
          fetchPerformance(state.activeSymbol, true);
        }
      }
    }, sec * 1000);
  }
}

function getFontScaleLabel(scale) {
  if (scale === 'xl') return '字 2x';
  if (scale === 'lg') return '字 1.5x';
  return '字 1x';
}

function applyFontScale(scale) {
  const valid = ['normal', 'lg', 'xl'].includes(scale) ? scale : 'xl';
  state.settings.fontScale = valid;
  document.documentElement.dataset.fontScale = valid;
  const quickBtn = document.getElementById('btn-font-scale');
  if (quickBtn) quickBtn.textContent = getFontScaleLabel(valid);
  chartPanel?.setFontScale(valid);
  perfChart?.setFontScale(valid);
}

// Initial Shell Skeleton (restores all persisted user preferences!)
function mountShell() {
  document.documentElement.dataset.colorMode = state.settings.colorMode;
  document.documentElement.dataset.fontScale = state.settings.fontScale || 'xl';

  document.getElementById('app').innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="topbar-main">
          <div class="brand">
            <img src="/favicon.svg" alt="PulseTrade" class="brand-icon" />
            <div>
              <div class="brand-title">PulseTrade <span class="brand-sub">免 API Key 即時行情</span></div>
            </div>
          </div>

          <nav class="nav-tabs" aria-label="主導覽">
            <button class="nav-tab cat-blue ${state.view === 'terminal' ? 'active' : ''}" data-nav="terminal" id="nav-terminal">📈 行情看盤</button>
            <button class="nav-tab cat-rose ${state.view === 'alerts' ? 'active' : ''}" data-nav="alerts" id="nav-alerts">🔔 到價警示 <span class="badge-count" id="alert-badge">0</span></button>
            <button class="nav-tab cat-green ${state.view === 'portfolio' ? 'active' : ''}" data-nav="portfolio" id="nav-portfolio">💼 持股損益</button>
          </nav>

          <div class="topbar-actions">
            <button class="ctrl-btn primary" id="btn-open-search" title="支援中文搜尋全市場台美股與期貨 (快捷鍵 /)">
              🔍<span class="search-btn-txt"> 搜尋</span>
            </button>
            <button class="ctrl-btn font-btn" id="btn-font-scale" title="一鍵切換字體大小（2x / 1.5x / 標準）">
              ${getFontScaleLabel(state.settings.fontScale || 'xl')}
            </button>
            <button class="ctrl-btn desktop-only" id="btn-color-mode" title="切換台股紅漲綠跌 / 美股綠漲紅跌">
              ${state.settings.colorMode === 'tw' ? '紅漲綠跌' : '綠漲紅跌'}
            </button>
            <select class="ctrl-select desktop-only" id="select-refresh" aria-label="自動更新頻率">
              <option value="3" ${state.settings.refreshSec == 3 ? 'selected' : ''}>3秒極速</option>
              <option value="5" ${state.settings.refreshSec == 5 ? 'selected' : ''}>5秒更新</option>
              <option value="10" ${state.settings.refreshSec == 10 ? 'selected' : ''}>10秒更新</option>
              <option value="30" ${state.settings.refreshSec == 30 ? 'selected' : ''}>30秒更新</option>
              <option value="0" ${state.settings.refreshSec == 0 ? 'selected' : ''}>手動更新</option>
            </select>
            <button class="ctrl-btn" id="btn-refresh" title="立即重新抓最新資料">
              <span class="live-dot" id="live-dot"></span>
              <span id="last-updated-text" class="mono">同步中</span>
            </button>
            <button class="ctrl-btn" id="btn-open-settings" title="看盤設定">⚙️</button>
            <button class="ctrl-btn primary" id="btn-install-pwa" style="display:none">安裝</button>
          </div>
        </div>

        <div class="ticker-strip">
          <div class="ticker-inner" id="ticker-strip"></div>
        </div>
      </header>

      <main class="workspace">
        <!-- View 1: Terminal -->
        <section id="view-terminal" class="terminal-grid">
          <aside class="panel watchlist-panel section-block cat-amber" id="watchlist-panel">
            <div class="section-block-head">
              <span class="section-block-title">⭐ 自選股分類清單</span>
              <button type="button" class="btn-ghost watch-manage-btn" id="btn-watch-manage">✎ 管理</button>
            </div>
            <div class="search-box">
              <input type="text" class="search-input" id="symbol-search" placeholder="中文股名 / 代號搜尋（如 國巨、大立光、2330、NVDA）" autocomplete="off" />
              <div class="search-dropdown" id="search-dropdown" style="display:none"></div>
            </div>
            <div class="watch-ctrl-row">
              <span class="watch-ctrl-lbl">市場</span>
              <div class="filter-pills" id="market-filters">
                ${MARKET_CATEGORIES.map(c => {
                  const mCls = { ALL: 'cat-all', FUTURES: 'cat-amber', TW: 'cat-blue', ETF: 'cat-green', US: 'cat-purple' }[c.id] || 'cat-all';
                  return `<button class="filter-pill ${mCls} ${c.id === state.marketFilter ? 'active' : ''}" data-filter="${c.id}">${c.label}</button>`;
                }).join('')}
              </div>
            </div>
            <div class="watch-ctrl-row sort-row">
              <span class="watch-ctrl-lbl">排序</span>
              <div class="watch-sort-bar" id="watch-sort-bar">
                <button type="button" class="watch-sort-btn ${state.watchSort === 'default' ? 'active' : ''}" data-wsort="default">分組</button>
                <button type="button" class="watch-sort-btn ${state.watchSort === 'chg_desc' ? 'active' : ''}" data-wsort="chg_desc">漲幅▼</button>
                <button type="button" class="watch-sort-btn ${state.watchSort === 'chg_asc' ? 'active' : ''}" data-wsort="chg_asc">跌幅▼</button>
                <button type="button" class="watch-sort-btn ${state.watchSort === 'hot' ? 'active' : ''}" data-wsort="hot">爆量🔥</button>
              </div>
            </div>
            <div class="watchlist-items" id="watchlist-items"></div>
          </aside>

          <div class="main-col" id="main-col">
            <div class="panel main-terminal-panel">
              <div class="quick-switch-bar" id="quick-switch-bar"></div>
              <div class="quote-hero cat-blue" id="quote-hero"></div>
              <div id="unified-notice-slot"></div>
              <div class="sticky-mini-bar" id="sticky-mini-bar"></div>

              <!-- 3 Color-Coded Major Category Navigation Blocks (大項分類 + 小項功能鈕) -->
              <div class="detail-nav-groups" id="detail-tabs" data-active-cat="${DETAIL_TAB_TO_CAT[state.detailTab] || 'market'}">
                <div class="mobile-cat-bar" id="mobile-cat-bar" role="tablist" aria-label="功能大類">
                  <button type="button" class="mobile-cat-btn cat-blue ${(DETAIL_TAB_TO_CAT[state.detailTab] || 'market') === 'market' ? 'active' : ''}" data-dcat="market">📊 盤面技術</button>
                  <button type="button" class="mobile-cat-btn cat-purple ${DETAIL_TAB_TO_CAT[state.detailTab] === 'chips' ? 'active' : ''}" data-dcat="chips">🏛️ 籌碼決策</button>
                  <button type="button" class="mobile-cat-btn cat-green ${DETAIL_TAB_TO_CAT[state.detailTab] === 'intel' ? 'active' : ''}" data-dcat="intel">📑 財報情報</button>
                </div>

                <div class="detail-nav-group cat-blue ${(DETAIL_TAB_TO_CAT[state.detailTab] || 'market') === 'market' ? 'cat-active' : ''}" data-dgroup="market">
                  <div class="detail-group-head">
                    <span class="detail-group-label">📊 盤面技術</span>
                    <span class="detail-group-hint">K線・漲幅・趨勢・五檔</span>
                  </div>
                  <div class="detail-group-pills cols-4">
                    <button class="detail-tab ${state.detailTab === 'chart' ? 'active' : ''}" data-dtab="chart">📈 K 線</button>
                    <button class="detail-tab ${state.detailTab === 'perf' ? 'active' : ''}" data-dtab="perf">📊 漲幅</button>
                    <button class="detail-tab ${state.detailTab === 'trend' ? 'active' : ''}" data-dtab="trend">🧭 趨勢 <span class="badge-count" id="badge-trend">--</span></button>
                    <button class="detail-tab ${state.detailTab === 'orderbook' ? 'active' : ''}" data-dtab="orderbook">📋 五檔 <span class="badge-count" id="badge-orderbook">正常</span></button>
                  </div>
                </div>

                <div class="detail-nav-group cat-purple ${DETAIL_TAB_TO_CAT[state.detailTab] === 'chips' ? 'cat-active' : ''}" data-dgroup="chips">
                  <div class="detail-group-head">
                    <span class="detail-group-label">🏛️ 籌碼決策</span>
                    <span class="detail-group-hint">法人籌碼・五維決策</span>
                  </div>
                  <div class="detail-group-pills cols-2">
                    <button class="detail-tab ${state.detailTab === 'brokers' ? 'active' : ''}" data-dtab="brokers">🏛️ 法人 <span class="badge-count" id="badge-brokers">--</span></button>
                    <button class="detail-tab ${state.detailTab === 'advisor' ? 'active' : ''}" data-dtab="advisor">🎯 決策 <span class="badge-count" id="badge-advisor">--</span></button>
                  </div>
                </div>

                <div class="detail-nav-group cat-green ${DETAIL_TAB_TO_CAT[state.detailTab] === 'intel' ? 'cat-active' : ''}" data-dgroup="intel">
                  <div class="detail-group-head">
                    <span class="detail-group-label">📑 財報情報</span>
                    <span class="detail-group-hint">財報・法說・新聞</span>
                  </div>
                  <div class="detail-group-pills cols-3">
                    <button class="detail-tab ${state.detailTab === 'financials' ? 'active' : ''}" data-dtab="financials">📑 財報 <span class="badge-count" id="badge-financials">--</span></button>
                    <button class="detail-tab ${state.detailTab === 'earnings' ? 'active' : ''}" data-dtab="earnings">🎙️ 法說 <span class="badge-count" id="badge-earnings">0</span></button>
                    <button class="detail-tab ${state.detailTab === 'news' ? 'active' : ''}" data-dtab="news">📰 新聞 <span class="badge-count" id="badge-events">0</span></button>
                  </div>
                </div>
              </div>

              <!-- Sub-Tab 1: K-Line Chart -->
              <div id="dtab-chart" class="tab-content-wrap">
                <div class="section-block cat-blue">
                  <div class="section-block-head">
                    <span class="section-block-title">📈 K 線走勢與技術指標（含月K / 月線）</span>
                    <span class="section-major-tag">即時看盤</span>
                  </div>
                  <div class="chart-toolbar">
                    <div class="toolbar-sub-group tf-toolbar-row">
                      <span class="sub-item-tag">週期</span>
                      <div class="tf-group" id="tf-group">
                        ${TIMEFRAMES.map(tf => `<button class="tf-btn ${tf.id === state.interval ? 'active' : ''}" data-tf="${tf.id}">${tf.label}</button>`).join('')}
                      </div>
                      <button type="button" class="ind-drawer-toggle ${state.indDrawerOpen ? 'active' : ''}" id="btn-ind-drawer">⚙️ 指標 ▾</button>
                    </div>
                    <div class="toolbar-sub-group">
                      <span class="sub-item-tag">指標</span>
                      <div class="overlay-group ${state.indDrawerOpen ? 'mobile-expanded' : ''}" id="overlay-group">
                        <button class="ind-btn ${state.overlays.ma ? 'active' : ''}" data-ind="ma">MA/月線</button>
                        <button class="ind-btn ${state.overlays.vwap !== false ? 'active' : ''}" data-ind="vwap">VWAP均價</button>
                        <button class="ind-btn ${state.overlays.levels !== false ? 'active' : ''}" data-ind="levels">支撐壓力</button>
                        <button class="ind-btn ${state.overlays.bb ? 'active' : ''}" data-ind="bb">布林</button>
                        <button class="ind-btn ${state.overlays.volume ? 'active' : ''}" data-ind="volume">成交量</button>
                        <button class="ind-btn ${state.overlays.rsi ? 'active' : ''}" data-ind="rsi">RSI</button>
                        <button class="ind-btn ${state.overlays.macd ? 'active' : ''}" data-ind="macd">MACD</button>
                        <button class="ind-btn ${state.showInlineOrderBook ? 'active' : ''}" id="btn-inline-ob" type="button">五檔模式</button>
                      </div>
                    </div>
                  </div>

                  <div id="chart-note" class="chart-note" style="display:none"></div>
                  <div id="chart-legend" class="chart-legend mono"></div>

                  <div class="chart-stack">
                    <div id="chart-main"></div>
                    <div class="subchart-wrap ${state.overlays.rsi ? '' : 'hidden'}" id="wrap-rsi">
                      <span class="subchart-label" id="label-rsi">RSI(14)</span>
                      <div id="chart-rsi"></div>
                    </div>
                    <div class="subchart-wrap ${state.overlays.macd ? '' : 'hidden'}" id="wrap-macd">
                      <span class="subchart-label" id="label-macd">MACD(12, 26, 9)</span>
                      <div id="chart-macd"></div>
                    </div>
                  </div>

                  <!-- Optional Inline 5-Level Order Book under K-Line -->
                  <div class="inline-ob-panel ${state.showInlineOrderBook ? '' : 'hidden'}" id="inline-ob-panel"></div>
                </div>
              </div>

              <!-- Sub-Tab: Multi-Timeframe Trend Analysis (趨勢分析) -->
              <div id="dtab-trend" class="tab-content-wrap" style="display:none"></div>

              <!-- Sub-Tab 2: 5-Level Order Book & Volume Anomaly Monitor -->
              <div id="dtab-orderbook" class="tab-content-wrap" style="display:none"></div>

              <!-- Sub-Tab 3: Broker-Branch Buy/Sell Flow (券商分點進出) -->
              <div id="dtab-brokers" class="tab-content-wrap" style="display:none"></div>

              <!-- Sub-Tab 4: Multi-Period Percentage Return Chart (當日 / 5日 / 10日 / 30日) — Unified Single Screen -->
              <div id="dtab-perf" class="tab-content-wrap" style="display:none">
                <div class="section-block cat-blue perf-unified">
                  <div class="section-block-head">
                    <span class="section-block-title">📊 漲幅走勢時間線</span>
                    <span class="section-major-tag">當日・5日・10日・30日</span>
                  </div>
                  <div class="perf-unified-body">
                    <div class="perf-cards-grid" id="perf-cards-grid"></div>
                    <div id="perf-note" class="chart-note" style="display:none"></div>
                    <div class="perf-chart-box">
                      <div class="perf-stats-bar mono">
                        <div class="perf-hover-readout" id="perf-hover-readout">載入漲幅走勢中...</div>
                        <div class="perf-extremes" id="perf-extremes"></div>
                      </div>
                      <div class="perf-vol-strip mono" id="perf-vol-strip"></div>
                      <div id="chart-perf"></div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Sub-Tab 5: Buy/Sell Signal Advisor -->
              <div id="dtab-advisor" class="tab-content-wrap" style="display:none"></div>

              <!-- Sub-Tab: Company Financial Analysis & Market Importance (公司財報分析與市場重要性) -->
              <div id="dtab-financials" class="tab-content-wrap" style="display:none"></div>

              <!-- Sub-Tab 6: Earnings Call Summary (法說會重點整理) -->
              <div id="dtab-earnings" class="tab-content-wrap" style="display:none"></div>

              <!-- Sub-Tab 7: News & Major Price-Impacting Events -->
              <div id="dtab-news" class="tab-content-wrap" style="display:none"></div>
            </div>
          </div>
        </section>

        <!-- View 2: Alerts -->
        <section id="view-alerts" style="display:none"></section>

        <!-- View 3: Portfolio -->
        <section id="view-portfolio" style="display:none"></section>
      </main>

      <!-- Mobile Bottom Navigation (Color-Coded Major Categories) -->
      <nav class="mobile-nav" aria-label="行動導覽">
        <button class="mobile-nav-btn cat-blue ${state.mobileTab === 'chart' ? 'active' : ''}" data-mob="chart"><span class="mob-ico">📈</span><span>看盤</span></button>
        <button class="mobile-nav-btn cat-amber ${state.mobileTab === 'watchlist' ? 'active' : ''}" data-mob="watchlist"><span class="mob-ico">⭐</span><span>自選</span></button>
        <button class="mobile-nav-btn cat-rose ${state.mobileTab === 'alerts' ? 'active' : ''}" data-mob="alerts"><span class="mob-ico">🔔</span><span>警示</span></button>
        <button class="mobile-nav-btn cat-green ${state.mobileTab === 'portfolio' ? 'active' : ''}" data-mob="portfolio"><span class="mob-ico">💼</span><span>持股</span></button>
      </nav>

      <div class="toast-stack" id="toast-stack"></div>

      <!-- Global Search & Add Stock Modal -->
      <div class="modal-backdrop hidden" id="search-modal-backdrop" role="dialog" aria-modal="true" aria-label="搜尋並加入個股">
        <div class="search-modal">
          <div class="search-modal-head">
            <span style="font-size:22px">🔍</span>
            <input
              type="text"
              class="search-modal-input"
              id="modal-search-input"
              placeholder="輸入中文股名或代號（如 大立光、國巨、2330、00940、NVDA）"
              autocomplete="off"
            />
            <button class="btn-ghost" id="btn-close-search" type="button">關閉</button>
          </div>
          <div class="search-modal-cats" id="modal-cats">
            ${MARKET_CATEGORIES.map(c => `<button class="filter-pill ${c.id === state.modalCategory ? 'active' : ''}" data-mcat="${c.id}">${c.label}</button>`).join('')}
          </div>
          <div class="search-modal-hint">
            <span>支援全台股上市櫃 2,400+ 檔中文名稱與代號即時搜尋</span>
            <span class="mono">ESC 關閉</span>
          </div>
          <div class="search-modal-list" id="modal-search-list"></div>
        </div>
      </div>

      <!-- Unified Settings & Server Modal -->
      <div class="modal-backdrop hidden" id="api-modal-backdrop" role="dialog" aria-modal="true" aria-label="看盤設定">
        <div class="search-modal" style="max-width:500px">
          <div class="search-modal-head">
            <span style="font-weight:700;flex:1">⚙️ 看盤設定</span>
            <button class="btn-ghost" id="btn-close-api" type="button">關閉</button>
          </div>
          <form class="form-body" id="api-base-form">
            <div class="settings-section-title">🎨 畫面與配色</div>
            <div class="form-row">
              <label class="form-label" for="set-font-scale">字體大小模式</label>
              <select class="form-select" id="set-font-scale">
                <option value="xl" ${(state.settings.fontScale || 'xl') === 'xl' ? 'selected' : ''}>超大 2x（高易讀推薦）</option>
                <option value="lg" ${state.settings.fontScale === 'lg' ? 'selected' : ''}>放大 1.5x</option>
                <option value="normal" ${state.settings.fontScale === 'normal' ? 'selected' : ''}>標準 1x</option>
              </select>
            </div>
            <div class="form-row-2">
              <div class="form-row">
                <label class="form-label" for="set-color-mode">漲跌配色</label>
                <select class="form-select" id="set-color-mode">
                  <option value="tw" ${state.settings.colorMode === 'tw' ? 'selected' : ''}>台股（紅漲綠跌）</option>
                  <option value="us" ${state.settings.colorMode === 'us' ? 'selected' : ''}>美股（綠漲紅跌）</option>
                </select>
              </div>
              <div class="form-row">
                <label class="form-label" for="set-refresh-sec">自動更新頻率</label>
                <select class="form-select" id="set-refresh-sec">
                  <option value="3" ${state.settings.refreshSec == 3 ? 'selected' : ''}>每 3 秒（極速）</option>
                  <option value="5" ${state.settings.refreshSec == 5 ? 'selected' : ''}>每 5 秒（推薦）</option>
                  <option value="10" ${state.settings.refreshSec == 10 ? 'selected' : ''}>每 10 秒</option>
                  <option value="30" ${state.settings.refreshSec == 30 ? 'selected' : ''}>每 30 秒</option>
                  <option value="0" ${state.settings.refreshSec == 0 ? 'selected' : ''}>手動更新</option>
                </select>
              </div>
            </div>
            <div class="settings-section-title">⏱️ 更新頻率與提醒</div>
            <div class="form-row">
              <label class="form-label" for="set-vol-alert">成交量異常即時推播</label>
              <select class="form-select" id="set-vol-alert">
                <option value="on" ${state.settings.volumeAlertEnabled ? 'selected' : ''}>開啟（精簡單條提示，不遮畫面）</option>
                <option value="off" ${!state.settings.volumeAlertEnabled ? 'selected' : ''}>關閉（僅面板顯示，不彈窗）</option>
              </select>
            </div>
            ${needsRemoteApiBase() ? `
              <div class="form-row">
                <label class="form-label" for="input-api-base">Vercel 行情伺服器網址（Android App 連線用）</label>
                <input class="form-input mono" id="input-api-base" type="url" placeholder="https://pulsetrade-three.vercel.app" value="${escHtml(getApiBase())}" required />
              </div>
            ` : ''}
            <button type="submit" class="btn-primary">儲存設定</button>
            <div class="sync-box">
              <div class="settings-section-title" style="margin-top:0">📱↔💻 跨裝置免帳號同步</div>
              <div class="sync-box-head">
                <span class="text-secondary fs-xs">自選、持股與警示一鍵帶著走</span>
                <button type="button" class="btn-ghost" id="btn-copy-sync-set">📋 複製同步連結</button>
              </div>
              <div class="sync-row">
                <input type="text" class="form-input mono" id="input-sync-set" placeholder="貼上其他裝置的 PT2:... 同步碼或同步連結" autocomplete="off" />
                <button type="button" class="btn-ghost" id="btn-apply-sync-set">還原</button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <!-- iOS Safari Install Guide Modal -->
      <div class="modal-backdrop hidden" id="ios-install-backdrop" role="dialog" aria-modal="true" aria-label="安裝到 iPhone 主畫面">
        <div class="search-modal" style="max-width:480px">
          <div class="search-modal-head">
            <span style="font-weight:800;flex:1">🍎 安裝成 iPhone / iPad App</span>
            <button class="btn-ghost" id="btn-close-ios-install" type="button">關閉</button>
          </div>
          <div class="form-body" style="gap:16px">
            <div class="section-block cat-blue">
              <div class="section-block-body" style="gap:10px">
                <div style="font-weight:800">步驟 1：點擊 Safari 下方的「分享」按鈕 ⬆️</div>
                <div class="text-secondary fs-sm">（方形框裡面有一個向上箭頭的圖示）</div>
              </div>
            </div>
            <div class="section-block cat-green">
              <div class="section-block-body" style="gap:10px">
                <div style="font-weight:800">步驟 2：往下滑點選「加入主畫面」➕</div>
                <div class="text-secondary fs-sm">按下右上角「新增」，桌面立刻出現全螢幕 PulseTrade App，免電腦、永不過期、自動線上更新！</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  chartPanel = new ChartPanel({
    mainEl: document.getElementById('chart-main'),
    rsiEl: document.getElementById('chart-rsi'),
    macdEl: document.getElementById('chart-macd'),
    onCrosshair: point => renderChartLegend(point),
  });
  chartPanel.setColorMode(state.settings.colorMode);
  chartPanel.setOverlays(state.overlays);
  chartPanel.setFontScale(state.settings.fontScale || 'xl');

  perfChart = new PerformanceChart({
    el: document.getElementById('chart-perf'),
    onCrosshair: pt => renderPerfReadout(pt),
  });
  perfChart.setColorMode(state.settings.colorMode);
  perfChart.setFontScale(state.settings.fontScale || 'xl');

  bindGlobalEvents();
  updateAlertBadge();
  renderTickerStrip();
  renderWatchlist();
  renderQuoteHero();

  // Restore saved view, detail tab, and mobile tab immediately
  switchDetailTab(state.detailTab, false);
  if (window.innerWidth <= 960) {
    switchMobileTab(state.mobileTab, false);
  } else {
    switchView(state.view, false);
  }
}

function bindGlobalEvents() {
  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.nav));
  });

  document.querySelectorAll('[data-mob]').forEach(btn => {
    btn.addEventListener('click', () => switchMobileTab(btn.dataset.mob));
  });

  // Quick 1-tap font scale cycle (2x -> 1.5x -> 1x -> 2x)
  document.getElementById('btn-font-scale')?.addEventListener('click', () => {
    const order = ['xl', 'lg', 'normal'];
    const cur = state.settings.fontScale || 'xl';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    applyFontScale(next);
    store.saveSettings(state.settings);
    const label = next === 'xl' ? '超大 2x' : next === 'lg' ? '放大 1.5x' : '標準 1x';
    showToast('已切換字體大小', `目前模式：${label}`, 'info');
  });

  // Detail sub-tabs & 3-category pills
  document.getElementById('detail-tabs').addEventListener('click', e => {
    const catBtn = e.target.closest('[data-dcat]');
    if (catBtn) {
      const cat = catBtn.dataset.dcat;
      const fallbackByCat = { market: 'chart', chips: 'brokers', intel: 'financials' };
      const targetTab = state.lastTabByCat?.[cat] || fallbackByCat[cat] || 'chart';
      switchDetailTab(targetTab);
      return;
    }
    const btn = e.target.closest('[data-dtab]');
    if (!btn) return;
    switchDetailTab(btn.dataset.dtab);
  });

  // Color mode toggle
  document.getElementById('btn-color-mode').addEventListener('click', () => {
    state.settings.colorMode = state.settings.colorMode === 'tw' ? 'us' : 'tw';
    store.saveSettings(state.settings);
    document.documentElement.dataset.colorMode = state.settings.colorMode;
    document.getElementById('btn-color-mode').textContent =
      state.settings.colorMode === 'tw' ? '紅漲綠跌' : '綠漲紅跌';
    chartPanel?.setColorMode(state.settings.colorMode);
    perfChart?.setColorMode(state.settings.colorMode);
    if (state.detailTab === 'advisor') renderAdvisorPanel();
  });

  // Refresh interval
  document.getElementById('select-refresh').addEventListener('change', e => {
    state.settings.refreshSec = Number(e.target.value);
    store.saveSettings(state.settings);
    restartPolling();
  });

  // Manual refresh (force live re-fetch of quotes + current active tab immediately!)
  document.getElementById('btn-refresh').addEventListener('click', () => {
    clearSymbolTabCache(state.activeSymbol);
    fetchActiveQuoteFast(state.activeSymbol);
    ensureTabData(state.detailTab, true);
    fetchQuotes(true);
    showToast('已更新', '正在高速同步最新報價與目前分頁資料', 'info');
  });

  // Auto-refresh immediately when returning to the PWA from background
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      fetchQuotes();
      if (state.view === 'terminal' && state.detailTab === 'chart') {
        fetchHistory();
      } else if (state.view === 'terminal' && state.detailTab === 'perf') {
        fetchPerformance();
      }
    }
  });

  // Watchlist Manage Mode (prevents accidental deletion & unlocks reorder arrows)
  document.getElementById('btn-watch-manage')?.addEventListener('click', () => {
    state.watchEditMode = !state.watchEditMode;
    renderWatchlist();
  });

  // Watchlist category filter pills
  document.getElementById('market-filters').addEventListener('click', e => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    state.marketFilter = btn.dataset.filter;
    persistWorkspace();
    document.querySelectorAll('#market-filters .filter-pill').forEach(b =>
      b.classList.toggle('active', b === btn)
    );
    renderWatchlist();
    renderQuickSwitchBar();
  });

  // Watchlist Radar Sort Bar
  document.getElementById('watch-sort-bar')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-wsort]');
    if (!btn) return;
    state.watchSort = btn.dataset.wsort;
    persistWorkspace();
    document.querySelectorAll('#watch-sort-bar .watch-sort-btn').forEach(b =>
      b.classList.toggle('active', b === btn)
    );
    renderWatchlist();
    renderQuickSwitchBar();
  });

  // Sticky mini quote bar observer when #quote-hero scrolls off screen on mobile
  const heroEl = document.getElementById('quote-hero');
  const miniBarEl = document.getElementById('sticky-mini-bar');
  const termPanelEl = document.querySelector('.main-terminal-panel');
  if (heroEl && miniBarEl && 'IntersectionObserver' in window) {
    const obs = new IntersectionObserver(
      entries => {
        const entry = entries[0];
        const showMini = window.innerWidth <= 960 && !entry.isIntersecting && entry.boundingClientRect.bottom <= 0;
        miniBarEl.classList.toggle('visible', showMini);
        termPanelEl?.classList.toggle('has-sticky-mini', showMini);
      },
      { threshold: 0 }
    );
    obs.observe(heroEl);
  }

  // Mobile single-hand horizontal swipe on quote hero & sticky mini bar
  const attachHorizontalSwipe = el => {
    if (!el) return;
    let startX = 0;
    let startY = 0;
    let startT = 0;
    let tracking = false;
    el.addEventListener(
      'touchstart',
      e => {
        if (window.innerWidth > 960 || e.touches.length !== 1 || e.target.closest('button, input, select, a')) {
          tracking = false;
          return;
        }
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        startT = Date.now();
        tracking = true;
      },
      { passive: true }
    );
    el.addEventListener(
      'touchend',
      e => {
        if (!tracking || window.innerWidth > 960 || !e.changedTouches.length) return;
        tracking = false;
        const t = e.changedTouches[0];
        const dx = t.clientX - startX;
        const dy = t.clientY - startY;
        const dt = Date.now() - startT;
        if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.5 && dt < 650) {
          lastHeroSwipeAt = Date.now();
          const flashCls = dx < 0 ? 'swipe-flash-left' : 'swipe-flash-right';
          heroEl?.classList.remove('swipe-flash-left', 'swipe-flash-right');
          heroEl?.classList.add(flashCls);
          setTimeout(() => heroEl?.classList.remove('swipe-flash-left', 'swipe-flash-right'), 220);
          stepWatchlistSymbol(dx < 0 ? 1 : -1);
        }
      },
      { passive: true }
    );
  };
  attachHorizontalSwipe(heroEl);
  attachHorizontalSwipe(miniBarEl);

  // Pause heavy DOM re-renders while user is actively scrolling/touching on mobile
  const flushPendingPoll = () => {
    clearTimeout(deferredPollFlushTimer);
    deferredPollFlushTimer = setTimeout(() => {
      if (!pendingPollRender || isTouchScrollBusy()) return;
      pendingPollRender = false;
      renderWatchlist();
      renderQuoteHero();
      if (state.view === 'terminal' && state.detailTab === 'orderbook') renderOrderBookPanel(false);
      if (state.view === 'terminal' && state.detailTab === 'news') renderNewsPanel(false);
    }, 430);
  };
  window.addEventListener('touchstart', () => {
    isUserTouching = true;
    clearTimeout(deferredPollFlushTimer);
  }, { passive: true });
  window.addEventListener('touchend', () => {
    isUserTouching = false;
    lastTouchEndAt = Date.now();
    if (pendingPollRender) flushPendingPoll();
  }, { passive: true });
  window.addEventListener('touchcancel', () => {
    isUserTouching = false;
    lastTouchEndAt = Date.now();
    if (pendingPollRender) flushPendingPoll();
  }, { passive: true });

  // Timeframe buttons (remembered per symbol AND globally!)
  document.getElementById('tf-group').addEventListener('click', e => {
    const btn = e.target.closest('[data-tf]');
    if (!btn) return;
    state.interval = btn.dataset.tf;
    state.symbolIntervals[state.activeSymbol] = state.interval;
    persistWorkspace();
    document.querySelectorAll('#tf-group .tf-btn').forEach(b =>
      b.classList.toggle('active', b === btn)
    );
    fetchHistory();
  });

  // Mobile indicator drawer toggle
  document.getElementById('btn-ind-drawer')?.addEventListener('click', () => {
    state.indDrawerOpen = !state.indDrawerOpen;
    const btn = document.getElementById('btn-ind-drawer');
    const grp = document.getElementById('overlay-group');
    if (btn) {
      btn.classList.toggle('active', state.indDrawerOpen);
      btn.textContent = state.indDrawerOpen ? '⚙️ 指標 ▴' : '⚙️ 指標 ▾';
    }
    grp?.classList.toggle('mobile-expanded', state.indDrawerOpen);
    setTimeout(() => chartPanel?.resize(), 20);
  });

  // Indicator toggles (persisted!)
  document.getElementById('overlay-group').addEventListener('click', e => {
    const btn = e.target.closest('[data-ind]');
    if (!btn) return;
    const key = btn.dataset.ind;
    state.overlays[key] = !state.overlays[key];
    persistWorkspace();
    btn.classList.toggle('active', state.overlays[key]);
    chartPanel?.setOverlays(state.overlays);
    document.getElementById('wrap-rsi').classList.toggle('hidden', !state.overlays.rsi);
    document.getElementById('wrap-macd').classList.toggle('hidden', !state.overlays.macd);
    chartPanel?.resize();
  });

  // Inline 5-Level Order Book Mode Toggle on K-Line Tab (persisted!)
  document.getElementById('btn-inline-ob')?.addEventListener('click', () => {
    state.showInlineOrderBook = !state.showInlineOrderBook;
    persistWorkspace();
    document.getElementById('btn-inline-ob')?.classList.toggle('active', state.showInlineOrderBook);
    document.getElementById('inline-ob-panel')?.classList.toggle('hidden', !state.showInlineOrderBook);
    renderInlineOrderBook();
  });

  // Sidebar quick search
  const searchInput = document.getElementById('symbol-search');
  const dropdown = document.getElementById('search-dropdown');

  searchInput.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    const q = searchInput.value.trim();
    searchDebounce = setTimeout(async () => {
      try {
        const data = await fetchLiveJson(`/api/search?q=${encodeURIComponent(q)}`);
        renderSearchDropdown(data.results || []);
      } catch {
        dropdown.style.display = 'none';
      }
    }, 220);
  });

  searchInput.addEventListener('focus', () => {
    if (!searchInput.value.trim()) {
      fetchLiveJson('/api/search?q=').then(d => renderSearchDropdown(d.results || [])).catch(() => {});
    } else if (dropdown.innerHTML) {
      dropdown.style.display = 'block';
    }
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('.search-box')) {
      dropdown.style.display = 'none';
    }
  });

  // PWA Install (Android Chrome prompt + iOS Safari Home-Screen guide)
  const isIosBrowser =
    /iPad|iPhone|iPod/.test(navigator.userAgent || '') &&
    !window.MSStream &&
    !window.navigator.standalone &&
    !window.matchMedia?.('(display-mode: standalone)')?.matches &&
    !isNativeApp();

  const installBtn = document.getElementById('btn-install-pwa');
  const iosBackdrop = document.getElementById('ios-install-backdrop');

  if (isIosBrowser && installBtn) {
    installBtn.textContent = '📲 安裝';
    installBtn.style.display = 'inline-flex';
  }

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    if (installBtn) installBtn.style.display = 'inline-flex';
  });

  installBtn?.addEventListener('click', async () => {
    if (state.deferredInstallPrompt) {
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      installBtn.style.display = 'none';
    } else if (isIosBrowser && iosBackdrop) {
      iosBackdrop.classList.remove('hidden');
    }
  });

  document.getElementById('btn-close-ios-install')?.addEventListener('click', () => {
    iosBackdrop?.classList.add('hidden');
  });
  iosBackdrop?.addEventListener('click', e => {
    if (e.target === iosBackdrop) iosBackdrop.classList.add('hidden');
  });

  // Global Search & Add Stock Modal
  const backdrop = document.getElementById('search-modal-backdrop');
  const modalInput = document.getElementById('modal-search-input');
  let modalDebounce = null;

  document.getElementById('btn-open-search').addEventListener('click', () => openSearchModal());
  document.getElementById('btn-close-search').addEventListener('click', () => closeSearchModal());
  backdrop.addEventListener('click', e => {
    if (e.target === backdrop) closeSearchModal();
  });

  document.getElementById('modal-cats').addEventListener('click', e => {
    const btn = e.target.closest('[data-mcat]');
    if (!btn) return;
    state.modalCategory = btn.dataset.mcat;
    persistWorkspace();
    document.querySelectorAll('#modal-cats .filter-pill').forEach(b =>
      b.classList.toggle('active', b === btn)
    );
    runModalSearch(modalInput.value.trim());
  });

  modalInput.addEventListener('input', () => {
    clearTimeout(modalDebounce);
    modalDebounce = setTimeout(() => runModalSearch(modalInput.value.trim()), 220);
  });

  modalInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const firstRow = document.querySelector('#modal-search-list [data-modal-view]');
      if (firstRow) firstRow.click();
    }
  });

  document.addEventListener('keydown', e => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) {
      closeSearchModal();
    } else if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !isTyping)) {
      e.preventDefault();
      openSearchModal();
    }
  });
}

function switchDetailTab(tab, save = true) {
  state.detailTab = tab;
  const activeCat = DETAIL_TAB_TO_CAT[tab] || 'market';
  state.lastTabByCat[activeCat] = tab;
  if (save) persistWorkspace();

  const detailTabsEl = document.getElementById('detail-tabs');
  if (detailTabsEl) {
    detailTabsEl.dataset.activeCat = activeCat;
    detailTabsEl.querySelectorAll('[data-dcat]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.dcat === activeCat);
    });
    detailTabsEl.querySelectorAll('[data-dgroup]').forEach(grp => {
      grp.classList.toggle('cat-active', grp.dataset.dgroup === activeCat);
    });
    detailTabsEl.querySelectorAll('.detail-tab').forEach(b => {
      b.classList.toggle('active', b.dataset.dtab === tab);
    });
  }

  document.getElementById('dtab-chart').style.display = tab === 'chart' ? '' : 'none';
  document.getElementById('dtab-trend').style.display = tab === 'trend' ? '' : 'none';
  document.getElementById('dtab-orderbook').style.display = tab === 'orderbook' ? '' : 'none';
  document.getElementById('dtab-brokers').style.display = tab === 'brokers' ? '' : 'none';
  document.getElementById('dtab-perf').style.display = tab === 'perf' ? '' : 'none';
  document.getElementById('dtab-advisor').style.display = tab === 'advisor' ? '' : 'none';
  document.getElementById('dtab-financials').style.display = tab === 'financials' ? '' : 'none';
  document.getElementById('dtab-earnings').style.display = tab === 'earnings' ? '' : 'none';
  document.getElementById('dtab-news').style.display = tab === 'news' ? '' : 'none';

  if (tab === 'chart') {
    renderInlineOrderBook();
    setTimeout(() => chartPanel?.resize(), 20);
  } else if (tab === 'trend') {
    renderTrendPanel();
  } else if (tab === 'orderbook') {
    renderOrderBookPanel(true);
  } else if (tab === 'brokers') {
    renderBrokersPanel();
  } else if (tab === 'perf') {
    renderPerfPanel();
    setTimeout(() => perfChart?.resize(), 20);
  } else if (tab === 'advisor') {
    renderAdvisorPanel();
  } else if (tab === 'financials') {
    renderFinancialsPanel();
  } else if (tab === 'earnings') {
    renderEarningsPanel();
  } else if (tab === 'news') {
    renderNewsPanel(true);
  }

  if (save) {
    ensureTabData(tab);
  }
}

function renderTrendPanel() {
  const el = document.getElementById('dtab-trend');
  if (!el) return;

  const data = state.trendData;
  if (state.loadingTrend && !data) {
    el.innerHTML = `<div class="empty-state">正在即時計算多週期（1分～月線）趨勢矩陣、6 大均線與 6 大技術指標...</div>`;
    return;
  }

  if (!data || !data.matrix?.length) {
    el.innerHTML = `<div class="empty-state">暫無趨勢分析資料，請點擊重新整理。</div>`;
    return;
  }

  const tfKey = data.timeframes?.[state.trendTf]?.ready ? state.trendTf : (data.defaultTf || '1d');
  const tf = data.timeframes?.[tfKey];

  const slopeArrow = slope =>
    slope === 'up'
      ? '<span class="trend-arrow bull">↑</span>'
      : slope === 'down'
      ? '<span class="trend-arrow bear">↓</span>'
      : '<span class="trend-arrow neutral">·</span>';

  const renderMetricCard = c => `
    <div class="trend-card ${c.tone}">
      <div class="trend-card-label">${escHtml(c.label)}${c.sub ? `<span class="trend-card-sub"> ${escHtml(c.sub)}</span>` : ''}</div>
      <div class="trend-card-val mono">
        ${c.value != null ? fmtPrice(c.value) : '--'}${c.suffix ? `<span class="trend-card-suf">${escHtml(c.suffix)}</span>` : ''}
        ${slopeArrow(c.slope)}
      </div>
      <div class="trend-card-status ${c.tone}">${escHtml(c.status)}</div>
    </div>
  `;

  el.innerHTML = `
    <div class="trend-wrap">
      <div class="section-block cat-blue">
        <div class="section-block-head">
          <span class="section-block-title">🧭 多週期趨勢分析</span>
          <div style="display:flex;align-items:center;gap:8px">
            ${tf?.updatedAt ? `<span class="mono text-muted fs-xs">${escHtml(tf.updatedAt)}</span>` : ''}
            <button type="button" class="btn-ghost" id="btn-reload-trend">🔄</button>
          </div>
        </div>
        <div class="section-block-body" style="gap:10px">
          <!-- Multi-Timeframe Matrix Strip (1分 / 5分 / 15分 / 30分 / 60分 / 日 / 週 / 月) -->
          <div class="trend-tf-strip" id="trend-tf-strip">
            ${data.matrix.map(m => `
              <button type="button" class="trend-tf-cell ${m.id === tfKey ? 'active' : ''}" data-trend-tf="${escHtml(m.id)}" ${!m.ready ? 'disabled' : ''}>
                <span class="trend-tf-name">${escHtml(m.label)}</span>
                <span class="trend-pill ${m.tone}">${escHtml(m.verdict)}</span>
              </button>
            `).join('')}
          </div>

          ${tf && tf.ready ? `
            <!-- Recent 5-Bar Trend History Strip -->
            <div class="trend-hist-strip">
              ${tf.history5.map(h => `
                <div class="trend-hist-cell ${h.isLatest ? 'latest' : ''}">
                  <div class="trend-hist-date mono">${escHtml(h.dateLabel)}</div>
                  <div class="trend-pill ${h.tone}">${escHtml(h.label)}</div>
                </div>
              `).join('')}
            </div>

            <!-- Two-Line Summary (移動平均線 / 技術分析 強弱家數統計) -->
            <div class="trend-summary-box">
              <div class="trend-summary-row">
                <span class="trend-sum-label">移動平均線</span>
                <span class="trend-pill ${tf.maSummary.tone}">${escHtml(tf.maSummary.label)}</span>
                <span class="mono trend-sum-cnt bull">強(${tf.maSummary.bull})</span>
                <span class="mono trend-sum-cnt bear">弱(${tf.maSummary.bear})</span>
              </div>
              <div class="trend-summary-row">
                <span class="trend-sum-label">技術分析</span>
                <span class="trend-pill ${tf.techSummary.tone}">${escHtml(tf.techSummary.label)}</span>
                <span class="mono trend-sum-cnt bull">強(${tf.techSummary.bull})</span>
                <span class="mono trend-sum-cnt bear">弱(${tf.techSummary.bear})</span>
              </div>
            </div>

            <!-- 6 Moving Averages 3x2 Grid (含 MA20 月線 / MA60 季線 / MA120 半年線 / MA240 年線) -->
            <div>
              <div class="trend-sub-bar">移動平均線（週 / 雙週 / 月線 / 季線 / 半年線 / 年線）</div>
              <div class="trend-cards-grid">
                ${tf.maCards.map(renderMetricCard).join('')}
              </div>
            </div>

            <!-- 6 Technical Indicators 3x2 Grid (軌道 / KD / MACD / RSI / DMI / 威廉) -->
            <div>
              <div class="trend-sub-bar">技術指標分析（軌道 / KD / MACD / RSI / DMI / 威廉）</div>
              <div class="trend-cards-grid">
                ${tf.techCards.map(renderMetricCard).join('')}
              </div>
            </div>
          ` : `
            <div class="empty-state sub-empty">此週期暫無足夠 K 線資料，請點選上方其他週期（如 日 / 週 / 月）。</div>
          `}
        </div>
      </div>
    </div>
  `;

  el.querySelectorAll('[data-trend-tf]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.trendTf = btn.dataset.trendTf;
      persistWorkspace();
      renderTrendPanel();
    });
  });

  document.getElementById('btn-reload-trend')?.addEventListener('click', () => fetchTrend(state.activeSymbol, true));
}

function renderFinancialsPanel() {
  const el = document.getElementById('dtab-financials');
  if (!el) return;

  const data = state.financialsData;
  if (state.loadingFinancials && !data) {
    el.innerHTML = `<div class="empty-state">正在即時抓取官方月營收、季報損益、估值指標與市場重要性分析...</div>`;
    return;
  }

  if (!data || data.error) {
    el.innerHTML = `
      <div class="empty-state">
        暫時無法讀取財報分析：${escHtml(data?.error || '請稍後重試')}
        <div style="margin-top:12px"><button type="button" class="btn-ghost" id="btn-retry-fin">重新整理</button></div>
      </div>
    `;
    document.getElementById('btn-retry-fin')?.addEventListener('click', () => fetchFinancials(state.activeSymbol, true));
    return;
  }

  const rev = data.monthlyRevenue;
  const inc = data.twIncome;
  const val = data.valuation;
  const qtrs = data.quarters || [];
  const mix = data.businessMix || null;
  const imp = data.marketImportance || {};
  const highlights = data.highlights || [];
  const news = data.reportNews || [];

  const MIX_COLORS = ['#38BDF8', '#A855F7', '#10B981', '#F59E0B', '#F43F5E', '#6366F1', '#64748B'];
  const fmtPctSign = v => (v == null ? '--' : `${v > 0 ? '+' : ''}${v}%`);
  const toneCls = t => (t === 'bull' || t === 'bullish' ? 'up' : t === 'bear' || t === 'bearish' ? 'down' : 'flat');

  el.innerHTML = `
    <div class="fin-wrap">
      <!-- 大項 1: 財報趨勢與核心數據 -->
      <div class="section-block cat-purple">
        <div class="section-block-head">
          <span class="section-block-title">📑 公司財報趨勢分析</span>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span class="source-badge">${escHtml(data.industry)}</span>
            <span class="trend-pill ${data.trendVerdict?.tone || 'neutral'}">${escHtml(data.trendVerdict?.label || '分析中')}</span>
            <button type="button" class="btn-ghost" id="btn-reload-fin">🔄</button>
          </div>
        </div>
        <div class="section-block-body">
          ${(rev || inc || val) ? `
            <div class="ob-metrics-grid mono">
              ${rev ? `
                <div class="ob-metric-card">
                  <div class="ob-metric-label">最新單月營收（${escHtml(rev.monthLabel)}）</div>
                  <div class="ob-metric-val">${escHtml(rev.revenueLabel)}</div>
                  <div class="ob-metric-sub">
                    年增 <b class="text-${dirClass(rev.yoyPct)}">${fmtPctSign(rev.yoyPct)}</b> · 月增 <b class="text-${dirClass(rev.momPct)}">${fmtPctSign(rev.momPct)}</b>
                  </div>
                </div>
                <div class="ob-metric-card">
                  <div class="ob-metric-label">今年累計營收</div>
                  <div class="ob-metric-val">${escHtml(rev.cumRevenueLabel)}</div>
                  <div class="ob-metric-sub">累計年增 <b class="text-${dirClass(rev.cumYoyPct)}">${fmtPctSign(rev.cumYoyPct)}</b></div>
                </div>
              ` : ''}
              ${inc ? `
                <div class="ob-metric-card">
                  <div class="ob-metric-label">官方累計 EPS（${escHtml(inc.periodLabel)}）</div>
                  <div class="ob-metric-val text-${dirClass(inc.eps)}">${inc.eps != null ? `${inc.eps} 元` : '--'}</div>
                  <div class="ob-metric-sub">營益率 ${inc.opMarginPct ?? '--'}% · 淨利率 ${inc.netMarginPct ?? '--'}%</div>
                </div>
              ` : ''}
              ${val ? `
                <div class="ob-metric-card">
                  <div class="ob-metric-label">估值與現金殖利率</div>
                  <div class="ob-metric-val">PE ${val.pe ?? '--'}x</div>
                  <div class="ob-metric-sub">PB ${val.pb ?? '--'}x · 殖利率 ${val.dividendYield != null ? `${val.dividendYield}%` : '--'}</div>
                </div>
                ${val.marketCapLabel ? `
                  <div class="ob-metric-card">
                    <div class="ob-metric-label">公司總市值</div>
                    <div class="ob-metric-val">${escHtml(val.marketCapLabel)}</div>
                    <div class="ob-metric-sub">${escHtml(data.industry)}</div>
                  </div>
                ` : ''}
              ` : ''}
            </div>
          ` : ''}

          ${qtrs.length ? `
            <div>
              <div class="sub-section-head">
                <span class="sub-item-tag">季度趨勢</span>
                <span>近 ${qtrs.length} 季營收、三率與 EPS 變化（${escHtml(data.currency)}）</span>
              </div>
              <div class="ob-card">
                <div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>季度</th>
                        <th class="num-col">營業收入</th>
                        <th class="num-col">季增 / 年增</th>
                        <th class="num-col">毛利率</th>
                        <th class="num-col">營益率</th>
                        <th class="num-col">單季 EPS</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${[...qtrs].reverse().map(q => `
                        <tr>
                          <td class="mono" style="font-weight:700">${escHtml(q.label)}${q.isPreliminary ? ' <span class="text-muted fs-xs">待補</span>' : ''}</td>
                          <td class="num-col mono">${q.isPreliminary ? '<span class="text-muted">待完整季報</span>' : escHtml(q.revenueLabel)}</td>
                          <td class="num-col mono">
                            <span class="text-${dirClass(q.revQoQPct)}">${fmtPctSign(q.revQoQPct)}</span>
                            <span class="text-muted"> / </span>
                            <span class="text-${dirClass(q.revYoYPct)}">${fmtPctSign(q.revYoYPct)}</span>
                          </td>
                          <td class="num-col mono">${q.grossMarginPct != null ? `${q.grossMarginPct}%` : '--'}</td>
                          <td class="num-col mono">${q.opMarginPct != null ? `${q.opMarginPct}%` : '--'}</td>
                          <td class="num-col mono text-${dirClass(q.eps)}" style="font-weight:700">${q.eps != null ? q.eps : '--'}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ` : ''}
        </div>
      </div>

      ${mix ? `
        <!-- 大項 2: 營運項目營收佔比與主力業務商品 -->
        <div class="section-block cat-green">
          <div class="section-block-head">
            <span class="section-block-title">🏭 營運項目佔比與主力業務商品</span>
            <span class="section-major-tag">${escHtml(mix.yearLabel || '營收結構')}</span>
          </div>
          <div class="section-block-body">
            ${mix.summary ? `<div class="fin-mix-summary">${escHtml(mix.summary)}</div>` : ''}

            ${mix.segments?.length ? `
              <div>
                <div class="sub-section-head">
                  <span class="sub-item-tag">營收比重</span>
                  <span>各營運項目 / 產品線佔比（來源：${escHtml(mix.source || '公開財報')}）</span>
                </div>
                <div class="fin-mix-card">
                  <div class="fin-mix-stack" aria-label="營運項目營收佔比長條圖">
                    ${mix.segments.map((s, idx) => `
                      <div class="fin-mix-seg" style="width:${Math.max(1.5, s.pct)}%;background:${MIX_COLORS[idx % MIX_COLORS.length]}" title="${escHtml(s.name)} ${s.pct}%"></div>
                    `).join('')}
                  </div>
                  <div class="fin-mix-list">
                    ${mix.segments.map((s, idx) => {
                      const col = MIX_COLORS[idx % MIX_COLORS.length];
                      return `
                        <div class="fin-mix-row">
                          <div class="fin-mix-row-top">
                            <span class="fin-mix-name"><span class="fin-mix-dot" style="background:${col}"></span>${escHtml(s.name)}</span>
                            <span class="fin-mix-pct mono">${s.pct.toFixed(2)}%</span>
                          </div>
                          <div class="fin-mix-bar-bg">
                            <div class="fin-mix-bar-fill" style="width:${Math.min(100, Math.max(2, s.pct))}%;background:${col}"></div>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                </div>
              </div>
            ` : ''}

            ${mix.coreProducts?.length ? `
              <div>
                <div class="sub-section-head">
                  <span class="sub-item-tag">主力業務商品</span>
                  <span>核心產品線與主要獲利引擎</span>
                </div>
                <div class="fin-prod-list">
                  ${mix.coreProducts.map((p, i) => `
                    <div class="fin-prod-item">
                      <span class="fin-prod-num mono">${i + 1}</span>
                      <span class="fin-prod-text">${escHtml(p)}</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      ` : ''}

      <!-- 大項 3: 財報分析重點整理 -->
      <div class="section-block cat-blue">
        <div class="section-block-head">
          <span class="section-block-title">📌 財報核心重點整理</span>
          <span class="section-major-tag">共 ${highlights.length} 項重點</span>
        </div>
        <div class="section-block-body">
          <div class="event-cards-grid">
            ${highlights.map(h => `
              <div class="event-card ${h.tone === 'bullish' ? 'bullish' : h.tone === 'bearish' ? 'bearish' : 'catalyst'}">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                  <span class="impact-chip ${h.tone === 'bullish' ? 'bullish' : h.tone === 'bearish' ? 'bearish' : 'catalyst'}">${escHtml(h.tag)}</span>
                  <span class="mono fs-xs text-${toneCls(h.tone)}">${h.tone === 'bullish' ? '正向動能' : h.tone === 'bearish' ? '留意風險' : '重點觀察'}</span>
                </div>
                <div class="card-title-md">${escHtml(h.title)}</div>
                <div class="card-desc-sm">${escHtml(h.detail)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- 大項 3: 對於市場與產業的重要性 -->
      <div class="section-block cat-amber">
        <div class="section-block-head">
          <span class="section-block-title">🌍 對市場與產業的重要性</span>
          <span class="section-major-tag">${escHtml(imp.tier || '市場角色')}</span>
        </div>
        <div class="section-block-body">
          <div class="fin-imp-summary">${escHtml(imp.summary || '')}</div>
          <div class="fin-imp-grid">
            <div class="fin-imp-card">
              <div class="fin-imp-head">🏛️ 對大盤指數的影響</div>
              <div class="card-desc-sm">${escHtml(imp.indexImpact || '')}</div>
            </div>
            <div class="fin-imp-card">
              <div class="fin-imp-head">🔗 對上下游產業鏈的牽動</div>
              <div class="card-desc-sm">${escHtml(imp.chainImpact || '')}</div>
            </div>
            <div class="fin-imp-card">
              <div class="fin-imp-head">🎯 市場法人必看風向球</div>
              <div class="card-desc-sm">${escHtml(imp.watchPoints || '')}</div>
            </div>
          </div>
        </div>
      </div>

      ${news.length ? `
        <!-- 大項 4: 最新財報與營收新聞 -->
        <div class="section-block cat-green">
          <div class="section-block-head">
            <span class="section-block-title">📰 最新財報 / 營收相關新聞</span>
            <span class="section-major-tag">${news.length} 則</span>
          </div>
          <div class="section-block-body">
            <div class="news-list">
              ${news.map(item => `
                <a class="news-item" href="${escHtml(item.link)}" target="_blank" rel="noopener noreferrer">
                  <div style="flex:1;min-width:0">
                    <div class="news-title">${escHtml(item.title)}</div>
                    <div class="news-meta">
                      <span>${escHtml(item.source)}</span>
                      <span class="mono">${escHtml(fmtRelTime(item.timestamp))}</span>
                    </div>
                  </div>
                  <span class="news-link-btn">閱讀 ↗</span>
                </a>
              `).join('')}
            </div>
          </div>
        </div>
      ` : ''}
    </div>
  `;

  document.getElementById('btn-reload-fin')?.addEventListener('click', () => fetchFinancials(state.activeSymbol, true));
}

function patchBrokersLiveMetrics() {
  const el = document.getElementById('dtab-brokers');
  if (!el) return;
  const q = state.quotes[state.activeSymbol];
  const data = state.brokerData;
  if (!data || data.symbol !== state.activeSymbol) return;
  if (data.marketType === 'US' && data.usInsights?.analyst?.targetMean > 0 && q?.price > 0) {
    const sub = document.getElementById('us-upside-sub');
    if (sub) {
      const upsidePct = +(((data.usInsights.analyst.targetMean - q.price) / q.price) * 100).toFixed(1);
      sub.className = `ob-metric-sub text-${dirClass(upsidePct)}`;
      sub.textContent = `潛在空間 ${fmtSigned(upsidePct, '%')}`;
    }
  }
}

function renderBrokersPanel() {
  const el = document.getElementById('dtab-brokers');
  if (!el) return;

  const q = state.quotes[state.activeSymbol];
  const rep = state.activeVolumeReport;
  const book = rep?.book;
  const data = state.brokerData;

  if (state.loadingBrokers && !data) {
    el.innerHTML = `<div class="empty-state">正在即時讀取籌碼與法人目標價分析...</div>`;
    return;
  }

  if (data && data.marketType === 'US' && data.usInsights) {
    const us = data.usInsights;
    const curPrice = q?.price ?? null;
    const a = us.analyst;
    const er = us.earnings;
    const sh = us.shortInterest;
    const ins = us.institutional;

    let upsidePct = null;
    if (a?.targetMean > 0 && curPrice > 0) {
      upsidePct = +(((a.targetMean - curPrice) / curPrice) * 100).toFixed(1);
    }
    let priceInTargetPct = null;
    if (a?.targetHigh > a?.targetLow && curPrice > 0) {
      priceInTargetPct = Math.max(0, Math.min(100, Math.round(((curPrice - a.targetLow) / (a.targetHigh - a.targetLow)) * 100)));
    }
    const totAnalysts = a?.totalAnalysts || 0;
    const buyPct = totAnalysts > 0 ? Math.round((a.buy / totAnalysts) * 100) : 0;
    const holdPct = totAnalysts > 0 ? Math.round((a.hold / totAnalysts) * 100) : 0;
    const sellPct = totAnalysts > 0 ? Math.max(0, 100 - buyPct - holdPct) : 0;

    el.innerHTML = `
      <div class="broker-wrap">
        ${a ? `
          <div class="section-block cat-purple">
            <div class="section-block-head">
              <span class="section-block-title">🎯 華爾街分析師目標價 & 評等共識</span>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                ${a.ratingZh ? `<span class="trend-pill ${upsidePct >= 0 || a.buy >= a.sell ? 'bull' : 'bear'}">${escHtml(a.ratingZh)} (${escHtml(a.rating || '')})</span>` : ''}
                <button type="button" class="btn-ghost" id="btn-reload-brokers">🔄 重整</button>
              </div>
            </div>
            <div class="section-block-body">
              <div class="ob-metrics-grid mono">
                <div class="ob-metric-card">
                  <div class="ob-metric-label">華爾街目標均價</div>
                  <div class="ob-metric-val">${a.targetMean != null ? `$${fmtPrice(a.targetMean)}` : '--'}</div>
                  <div id="us-upside-sub" class="ob-metric-sub ${upsidePct != null ? `text-${dirClass(upsidePct)}` : ''}">
                    ${upsidePct != null ? `潛在空間 ${fmtSigned(upsidePct, '%')}` : '目標價參考'}
                  </div>
                </div>
                <div class="ob-metric-card">
                  <div class="ob-metric-label">目標價區間 (低 ~ 高)</div>
                  <div class="ob-metric-val">${a.targetLow != null ? `$${fmtPrice(a.targetLow, 0)}` : '--'} ~ ${a.targetHigh != null ? `$${fmtPrice(a.targetHigh, 0)}` : '--'}</div>
                  ${priceInTargetPct != null ? `
                    <div class="w52-track" title="現價在分析師目標區間 ${priceInTargetPct}% 位置">
                      <div class="w52-fill" style="width:${priceInTargetPct}%"></div>
                      <div class="w52-dot" style="left:${priceInTargetPct}%"></div>
                    </div>
                  ` : `<div class="ob-metric-sub">${totAnalysts ? `共 ${totAnalysts} 位分析師` : ''}</div>`}
                </div>
                <div class="ob-metric-card" style="grid-column:span 2">
                  <div class="ob-metric-label">分析師評等分布（共 ${totAnalysts} 家）</div>
                  ${totAnalysts > 0 ? `
                    <div class="us-rating-bar" title="買進 ${a.buy} · 持有 ${a.hold} · 賣出 ${a.sell}">
                      ${a.buy > 0 ? `<div class="seg-buy" style="width:${buyPct}%"></div>` : ''}
                      ${a.hold > 0 ? `<div class="seg-hold" style="width:${holdPct}%"></div>` : ''}
                      ${a.sell > 0 ? `<div class="seg-sell" style="width:${sellPct}%"></div>` : ''}
                    </div>
                    <div class="ob-metric-sub" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:4px">
                      <span class="text-up">買進 ${a.buy} 家 (${buyPct}%)</span>
                      <span style="color:var(--amber)">持有 ${a.hold} 家 (${holdPct}%)</span>
                      <span class="text-down">賣出 ${a.sell} 家 (${sellPct}%)</span>
                    </div>
                  ` : `<div class="ob-metric-sub">尚無買賣評等細項統計</div>`}
                </div>
              </div>
            </div>
          </div>
        ` : ''}

        ${(er || sh) ? `
          <div class="section-block cat-amber">
            <div class="section-block-head">
              <span class="section-block-title">📅 下次財報倒數 & 空單籌碼</span>
              <span class="source-badge">Nasdaq / Zacks</span>
            </div>
            <div class="section-block-body">
              <div class="ob-metrics-grid mono">
                ${er ? `
                  <div class="ob-metric-card">
                    <div class="ob-metric-label">預估財報日期</div>
                    <div class="ob-metric-val">${escHtml(er.dateLabel)}</div>
                    <div class="ob-metric-sub ${er.daysUntil <= 10 ? 'text-up' : ''}">
                      ${er.daysUntil === 0 ? '今日公布財報' : `倒數 ${er.daysUntil} 天`}
                    </div>
                  </div>
                  <div class="ob-metric-card">
                    <div class="ob-metric-label">市場預估 EPS vs 去年同期</div>
                    <div class="ob-metric-val">${er.epsForecast != null ? `$${er.epsForecast}` : '--'}</div>
                    <div class="ob-metric-sub">去年同期 EPS ${er.lastYearEps != null ? `$${er.lastYearEps}` : '--'}</div>
                  </div>
                ` : `<div class="ob-metric-card"><div class="ob-metric-label">下次財報日期</div><div class="ob-metric-val">--</div><div class="ob-metric-sub">尚未公布預估日期</div></div>`}

                ${sh ? `
                  <div class="ob-metric-card">
                    <div class="ob-metric-label">空單餘額 / 佔總股本</div>
                    <div class="ob-metric-val">${sh.shares != null ? fmtVol(sh.shares) : '--'}</div>
                    <div class="ob-metric-sub ${sh.changePct != null ? `text-${dirClass(sh.changePct)}` : ''}">
                      ${sh.shortPctOfShares != null ? `佔比 ${sh.shortPctOfShares}% · ` : ''}${sh.changePct != null ? `較前期 ${fmtSigned(sh.changePct, '%')}` : ''}
                    </div>
                  </div>
                  <div class="ob-metric-card">
                    <div class="ob-metric-label">空單回補天數 (Days to Cover)</div>
                    <div class="ob-metric-val ${sh.daysToCover >= 5 ? 'text-up' : ''}">${sh.daysToCover != null ? `${sh.daysToCover} 天` : '--'}</div>
                    <div class="ob-metric-sub">結算日 ${escHtml(sh.settlementDate || '--')}</div>
                  </div>
                ` : `
                  <div class="ob-metric-card" style="grid-column:span 2">
                    <div class="ob-metric-label">空單籌碼 (Short Interest)</div>
                    <div class="ob-metric-sub" style="margin-top:6px">NYSE / ADR 個股公開端點暫不提供 Nasdaq 空單明細</div>
                  </div>
                `}
              </div>
            </div>
          </div>
        ` : ''}

        ${ins ? `
          <div class="section-block cat-blue">
            <div class="section-block-head">
              <span class="section-block-title">🏦 華爾街機構持股動態 (13F)</span>
              <span class="trend-pill ${ins.tone}">${escHtml(ins.verdict)}</span>
            </div>
            <div class="section-block-body">
              <div class="ob-metrics-grid mono">
                <div class="ob-metric-card">
                  <div class="ob-metric-label">機構持股佔比</div>
                  <div class="ob-metric-val">${ins.ownershipPct != null ? `${ins.ownershipPct}%` : '--'}</div>
                  <div class="ob-metric-sub">${ins.totalHoldingsValueM ? `總持倉市值 ${escHtml(ins.totalHoldingsValueM)}M` : ''}</div>
                </div>
                <div class="ob-metric-card">
                  <div class="ob-metric-label">本季加碼機構</div>
                  <div class="ob-metric-val text-up">${ins.increasedHolders != null ? `${ins.increasedHolders.toLocaleString()} 家` : '--'}</div>
                  <div class="ob-metric-sub">增持 ${ins.increasedShares != null ? fmtVol(ins.increasedShares) : '--'} 股（新建倉 ${ins.newHolders?.toLocaleString() || '--'} 家）</div>
                </div>
                <div class="ob-metric-card">
                  <div class="ob-metric-label">本季減碼機構</div>
                  <div class="ob-metric-val text-down">${ins.decreasedHolders != null ? `${ins.decreasedHolders.toLocaleString()} 家` : '--'}</div>
                  <div class="ob-metric-sub">減持 ${ins.decreasedShares != null ? fmtVol(ins.decreasedShares) : '--'} 股（清倉 ${ins.soldOutHolders?.toLocaleString() || '--'} 家）</div>
                </div>
                <div class="ob-metric-card">
                  <div class="ob-metric-label">機構持股淨變動</div>
                  <div class="ob-metric-val ${ins.netSharesChange != null ? `text-${dirClass(ins.netSharesChange)}` : ''}">
                    ${ins.netSharesChange != null ? `${ins.netSharesChange > 0 ? '+' : '-'}${fmtVol(Math.abs(ins.netSharesChange))}` : '--'}
                  </div>
                  <div class="ob-metric-sub">依最新一季 SEC 13F 申報彙整</div>
                </div>
              </div>

              ${ins.topHolders?.length ? `
                <div class="ob-card">
                  <div class="table-wrap">
                    <table class="data-table">
                      <thead>
                        <tr>
                          <th>前五大機構股東</th>
                          <th class="num-col">持股數</th>
                          <th class="num-col">季變動</th>
                          <th class="num-col">申報日</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${ins.topHolders.map(h => `
                          <tr>
                            <td style="font-weight:700">${escHtml(h.ownerName)}</td>
                            <td class="num-col mono">${h.sharesHeld != null ? fmtVol(h.sharesHeld) : '--'}</td>
                            <td class="num-col mono text-${dirClass(h.sharesChange || 0)}">${escHtml(h.sharesChangePct || '--')}</td>
                            <td class="num-col mono text-muted">${escHtml(h.date)}</td>
                          </tr>
                        `).join('')}
                      </tbody>
                    </table>
                  </div>
                </div>
              ` : ''}
            </div>
          </div>
        ` : ''}

        <div class="disclaimer">資料來源：Nasdaq / Zacks 公開分析師與 SEC 13F 申報統計，僅供研究參考，不構成任何投資建議。</div>
      </div>
    `;

    document.getElementById('btn-reload-brokers')?.addEventListener('click', () => {
      fetchBrokers(state.activeSymbol, state.brokerPeriod, true);
    });
    return;
  }

  if (data && data.supported === false) {
    el.innerHTML = `
      <div class="broker-wrap">
        <div class="empty-state" style="background:var(--bg-base);border:1px solid var(--border);border-radius:var(--radius-md)">
          <div style="font-size:16px;font-weight:700;color:var(--text-primary);margin-bottom:8px">🏦 台股分點法人 & 美股華爾街機構籌碼</div>
          <div>${escHtml(data.reason)}</div>
          <div style="margin-top:16px;display:flex;justify-content:center;gap:10px;flex-wrap:wrap">
            <button type="button" class="btn-primary" id="btn-broker-demo-2330">查看台積電 (2330.TW) 法人分點</button>
            <button type="button" class="btn-ghost" id="btn-broker-to-ob">切換至五檔與量能監控</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-broker-demo-2330')?.addEventListener('click', () => selectSymbol('2330.TW'));
    document.getElementById('btn-broker-to-ob')?.addEventListener('click', () => switchDetailTab('orderbook'));
    return;
  }

  const sum = data?.summary;
  const inst = data?.institutional;
  const margin = data?.margin;
  const buyers = data?.buyers || [];
  const sellers = data?.sellers || [];
  const instSeries = state.instChartSeries || 'total';

  const fmtLots = v => {
    if (v === null || v === undefined) return '--';
    const sign = v > 0 ? '+' : '';
    return `${sign}${Number(v).toLocaleString()} 張`;
  };

  const fmtShortLots = v => {
    if (v === null || v === undefined) return '--';
    const abs = Math.abs(v);
    const sign = v > 0 ? '+' : v < 0 ? '-' : '';
    if (abs >= 10000) return `${sign}${(abs / 10000).toFixed(1)}萬`;
    if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(1)}k`;
    return `${sign}${abs}`;
  };

  const fmtStreak = s => {
    if (!s) return '持平';
    return s > 0 ? `連買 ${s} 日` : `連賣 ${Math.abs(s)} 日`;
  };

  const renderBrokerList = (list, side) => {
    if (!list.length) {
      return `<div class="empty-state">暫無分點明細資料</div>`;
    }
    return list.map(item => `
      <div class="broker-row ${side}">
        <div class="broker-row-bg" style="width:${item.barPct}%"></div>
        <span class="broker-rank mono">${item.rank}</span>
        <div style="min-width:0">
          <div class="broker-name-line">
            <span>${escHtml(item.broker)}</span>
            ${item.tag ? `<span class="broker-tag ${item.tag.cls}">${escHtml(item.tag.label)}</span>` : ''}
          </div>
          <div class="broker-detail-line mono">
            買 ${item.buy.toLocaleString()} / 賣 ${item.sell.toLocaleString()} 張${item.ratio ? ` · 佔比 ${escHtml(item.ratio)}` : ''}
          </div>
        </div>
        <div class="mono ${side === 'buy' ? 'text-up' : 'text-down'}" style="font-size:15px;font-weight:700;text-align:right">
          ${side === 'buy' ? '+' : '-'}${item.net.toLocaleString()} 張
        </div>
      </div>
    `).join('');
  };

  // Build interactive 10-day diverging bar chart data (oldest left -> newest right)
  const histAsc = inst?.history?.length ? [...inst.history].reverse() : [];
  const seriesKeyMap = { total: 'totalNet', foreign: 'foreignNet', trust: 'trustNet', dealer: 'dealerNet' };
  const activeKey = seriesKeyMap[instSeries] || 'totalNet';
  const maxAbsBar = Math.max(1, ...histAsc.map(r => Math.abs(r[activeKey] || 0)));

  el.innerHTML = `
    <div class="broker-wrap">
      ${inst ? `
        <!-- 大項 1: 三大法人買賣張數與籌碼趨勢分析 -->
        <div class="section-block cat-blue">
          <div class="section-block-head">
            <span class="section-block-title">🏛️ 三大法人買賣張數與趨勢分析</span>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              ${inst.date ? `<span class="source-badge">官方 ${escHtml(inst.date)}</span>` : ''}
              ${inst.trend ? `<span class="trend-pill ${inst.trend.tone}">${escHtml(inst.trend.verdict)}</span>` : ''}
            </div>
          </div>
          <div class="section-block-body">
            ${inst.trend ? `
              <div class="inst-trend-box ${inst.trend.tone}">
                <div class="inst-trend-summary">${escHtml(inst.trend.summary)}</div>
                ${inst.trend.signals?.length ? `
                  <div class="inst-signals">
                    ${inst.trend.signals.map(s => `<div class="inst-signal-item">• ${escHtml(s)}</div>`).join('')}
                  </div>
                ` : ''}
              </div>
            ` : ''}

            <div class="broker-inst-grid mono">
              <div class="ob-metric-card">
                <div class="ob-metric-label">外資及陸資</div>
                <div class="ob-metric-val text-${dirClass(inst.foreignNet)}">${fmtLots(inst.foreignNet)}</div>
                ${inst.foreignBuy != null ? `<div class="ob-metric-sub">買 ${inst.foreignBuy.toLocaleString()} / 賣 ${inst.foreignSell.toLocaleString()} 張</div>` : ''}
                <div class="ob-metric-sub">
                  <b class="text-${dirClass(inst.streaks?.foreign)}">${fmtStreak(inst.streaks?.foreign)}</b>
                  ${inst.sum5 ? ` · 5日 <span class="text-${dirClass(inst.sum5.foreign)}">${fmtShortLots(inst.sum5.foreign)}</span>` : ''}
                </div>
              </div>
              <div class="ob-metric-card">
                <div class="ob-metric-label">投信</div>
                <div class="ob-metric-val text-${dirClass(inst.trustNet)}">${fmtLots(inst.trustNet)}</div>
                ${inst.trustBuy != null ? `<div class="ob-metric-sub">買 ${inst.trustBuy.toLocaleString()} / 賣 ${inst.trustSell.toLocaleString()} 張</div>` : ''}
                <div class="ob-metric-sub">
                  <b class="text-${dirClass(inst.streaks?.trust)}">${fmtStreak(inst.streaks?.trust)}</b>
                  ${inst.sum5 ? ` · 5日 <span class="text-${dirClass(inst.sum5.trust)}">${fmtShortLots(inst.sum5.trust)}</span>` : ''}
                </div>
              </div>
              <div class="ob-metric-card">
                <div class="ob-metric-label">自營商</div>
                <div class="ob-metric-val text-${dirClass(inst.dealerNet)}">${fmtLots(inst.dealerNet)}</div>
                ${inst.dealerBuy != null ? `<div class="ob-metric-sub">買 ${inst.dealerBuy.toLocaleString()} / 賣 ${inst.dealerSell.toLocaleString()} 張</div>` : ''}
                <div class="ob-metric-sub">
                  <b class="text-${dirClass(inst.streaks?.dealer)}">${fmtStreak(inst.streaks?.dealer)}</b>
                  ${inst.sum5 ? ` · 5日 <span class="text-${dirClass(inst.sum5.dealer)}">${fmtShortLots(inst.sum5.dealer)}</span>` : ''}
                </div>
              </div>
              <div class="ob-metric-card">
                <div class="ob-metric-label">三大法人合計</div>
                <div class="ob-metric-val text-${dirClass(inst.totalNet)}">${fmtLots(inst.totalNet)}</div>
                ${inst.totalBuy != null ? `<div class="ob-metric-sub">總買 ${inst.totalBuy.toLocaleString()} / 總賣 ${inst.totalSell.toLocaleString()} 張</div>` : ''}
                <div class="ob-metric-sub">
                  ${inst.foreignHoldPct != null ? `外資持股 ${inst.foreignHoldPct}%` : `5日 ${fmtShortLots(inst.sum5?.total)} 張`}
                  ${inst.totalHoldPct != null ? ` · 三法 ${inst.totalHoldPct}%` : ''}
                </div>
              </div>
            </div>

            ${histAsc.length ? `
              <div>
                <div class="inst-chart-head">
                  <span class="sub-item-tag">近 ${histAsc.length} 日趨勢</span>
                  <div class="inst-series-pills">
                    ${[
                      { id: 'total', label: '合計' },
                      { id: 'foreign', label: '外資' },
                      { id: 'trust', label: '投信' },
                      { id: 'dealer', label: '自營商' },
                    ].map(opt => `<button type="button" class="tf-btn ${opt.id === instSeries ? 'active' : ''}" data-inst-series="${opt.id}">${opt.label}</button>`).join('')}
                  </div>
                </div>
                <div class="inst-chart-card">
                  <div class="inst-bars-grid">
                    ${histAsc.map(r => {
                      const val = r[activeKey] || 0;
                      const pct = Math.max(8, Math.round((Math.abs(val) / maxAbsBar) * 100));
                      const isPos = val >= 0;
                      return `
                        <div class="inst-bar-col">
                          <div class="inst-bar-val mono text-${dirClass(val)}">${fmtShortLots(val)}</div>
                          <div class="inst-bar-track">
                            <div class="inst-bar-half top">
                              ${isPos && val !== 0 ? `<div class="inst-bar-fill bull" style="height:${pct}%"></div>` : ''}
                            </div>
                            <div class="inst-bar-axis"></div>
                            <div class="inst-bar-half bottom">
                              ${!isPos ? `<div class="inst-bar-fill bear" style="height:${pct}%"></div>` : ''}
                            </div>
                          </div>
                          <div class="inst-bar-date mono">${escHtml(r.shortDate)}</div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                </div>
              </div>

              <div class="ob-card">
                <div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>日期</th>
                        <th class="num-col">外資 (張)</th>
                        <th class="num-col">投信 (張)</th>
                        <th class="num-col">自營商 (張)</th>
                        <th class="num-col">合計 (張)</th>
                        <th class="num-col">外資持股%</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${inst.history.map(r => `
                        <tr>
                          <td class="mono" style="font-weight:700">${escHtml(r.shortDate)}</td>
                          <td class="num-col mono text-${dirClass(r.foreignNet)}">${r.foreignNet > 0 ? '+' : ''}${r.foreignNet.toLocaleString()}</td>
                          <td class="num-col mono text-${dirClass(r.trustNet)}">${r.trustNet > 0 ? '+' : ''}${r.trustNet.toLocaleString()}</td>
                          <td class="num-col mono text-${dirClass(r.dealerNet)}">${r.dealerNet > 0 ? '+' : ''}${r.dealerNet.toLocaleString()}</td>
                          <td class="num-col mono text-${dirClass(r.totalNet)}" style="font-weight:700">${r.totalNet > 0 ? '+' : ''}${r.totalNet.toLocaleString()}</td>
                          <td class="num-col mono">${r.foreignHoldPct != null ? `${r.foreignHoldPct}%` : '--'}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      ` : ''}

      ${margin ? `
        <!-- 融資融券籌碼（散戶 vs 法人對照） -->
        <div class="section-block cat-amber">
          <div class="section-block-head">
            <span class="section-block-title">💳 融資融券籌碼（散戶 vs 法人對照）</span>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              ${margin.date ? `<span class="source-badge">官方 ${escHtml(margin.date)}</span>` : ''}
              <span class="trend-pill ${margin.tone}">${escHtml(margin.verdict)}</span>
            </div>
          </div>
          <div class="section-block-body">
            <div class="inst-trend-box ${margin.tone}">
              <div class="inst-trend-summary">${escHtml(margin.summary)}</div>
            </div>
            <div class="ob-metrics-grid mono">
              <div class="ob-metric-card">
                <div class="ob-metric-label">融資餘額 / 增減</div>
                <div class="ob-metric-val">${margin.marginBalance.toLocaleString()} 張</div>
                <div class="ob-metric-sub text-${dirClass(margin.marginChange)}">
                  較前日 ${margin.marginChange > 0 ? '+' : ''}${margin.marginChange.toLocaleString()} 張（買 ${margin.marginBuy.toLocaleString()} / 賣 ${margin.marginSell.toLocaleString()}）
                </div>
              </div>
              <div class="ob-metric-card">
                <div class="ob-metric-label">融券餘額 / 增減</div>
                <div class="ob-metric-val">${margin.shortBalance.toLocaleString()} 張</div>
                <div class="ob-metric-sub text-${dirClass(margin.shortChange)}">
                  較前日 ${margin.shortChange > 0 ? '+' : ''}${margin.shortChange.toLocaleString()} 張（賣 ${margin.shortSell.toLocaleString()} / 買 ${margin.shortBuy.toLocaleString()}）
                </div>
              </div>
              <div class="ob-metric-card">
                <div class="ob-metric-label">券資比 (軋空指標)</div>
                <div class="ob-metric-val ${margin.shortMarginRatio >= 20 ? 'text-up' : ''}">${margin.shortMarginRatio}%</div>
                <div class="ob-metric-sub">${margin.shortMarginRatio >= 20 ? '偏高：具潛在軋空動能' : '正常水位（< 20%）'}</div>
              </div>
              <div class="ob-metric-card">
                <div class="ob-metric-label">融資使用率 / 當沖互抵</div>
                <div class="ob-metric-val">${margin.marginUsePct != null ? `${margin.marginUsePct}%` : '--'}</div>
                <div class="ob-metric-sub">資券互抵 ${(margin.offsetting || 0).toLocaleString()} 張</div>
              </div>
            </div>
          </div>
        </div>
      ` : ''}

      <!-- 大項 2: 主力分點動向總覽 -->
      <div class="section-block cat-purple">
        <div class="section-block-head">
          <span class="section-block-title">🏦 券商分點主力動向（Top 15）</span>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            ${data?.dataDate ? `<span class="source-badge">資料日 ${escHtml(data.dataDate)}</span>` : ''}
            ${sum ? `<span class="session-tag ${sum.majorNet >= 0 ? 'live' : 'night'}">${escHtml(sum.bias)}</span>` : ''}
          </div>
        </div>
        <div class="section-block-body">
          <div class="ob-toolbar">
            <div class="ob-toolbar-group">
              <span class="sub-item-tag">統計區間</span>
              <div class="tf-group" id="broker-period-group">
                ${BROKER_PERIODS.map(p => `<button type="button" class="tf-btn ${p.id === state.brokerPeriod ? 'active' : ''}" data-bperiod="${p.id}">${p.label}</button>`).join('')}
              </div>
            </div>
            <button type="button" class="btn-ghost" id="btn-reload-brokers">🔄 重新整理</button>
          </div>

          <div class="broker-live-strip">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <span style="font-weight:700;color:var(--accent)">⚡ 盤中即時主力</span>
              ${q?.session === 'REGULAR'
                ? `<span class="session-tag live">台股盤中即時</span>`
                : `<span class="session-tag">${escHtml(q?.sessionLabel || '收盤')}</span>`}
              ${book
                ? `<span class="mono">內外盤：<b class="text-${book.tapeTone}">${escHtml(book.tapeSide)}</b> · 五檔買賣比 <b>${book.bidAskRatio}x</b>（買 ${book.bidPct}% / 賣 ${book.askPct}%）</span>`
                : `<span class="text-secondary">今日累計量 <b class="mono">${q ? fmtVol(q.volume) : '--'}</b> 張</span>`}
            </div>
            <span class="text-muted fs-xs">註：三大法人與券商分點由證交所／櫃買中心於每日盤後約 15:30–17:00 公告</span>
          </div>

          ${sum ? `
            <div class="ob-metrics-grid mono">
              <div class="ob-metric-card">
                <div class="ob-metric-label">前 15 大主力淨買賣超（${escHtml(data.periodLabel)}）</div>
                <div class="ob-metric-val text-${dirClass(sum.majorNet)}">${fmtLots(sum.majorNet)}</div>
                <div class="ob-metric-sub">買超 ${sum.totalBuyNet.toLocaleString()} / 賣超 ${sum.totalSellNet.toLocaleString()} 張</div>
              </div>
              <div class="ob-metric-card">
                <div class="ob-metric-label">主力平均買超成本</div>
                <div class="ob-metric-val">${sum.avgBuyCost != null ? fmtPrice(sum.avgBuyCost) : '--'}</div>
                <div class="ob-metric-sub">
                  ${sum.avgBuyCost && q?.price
                    ? `現價相對成本 ${fmtSigned(((q.price - sum.avgBuyCost) / sum.avgBuyCost) * 100, '%')}`
                    : 'Top 15 買超加權均價'}
                </div>
              </div>
              <div class="ob-metric-card">
                <div class="ob-metric-label">主力平均賣超成本</div>
                <div class="ob-metric-val">${sum.avgSellCost != null ? fmtPrice(sum.avgSellCost) : '--'}</div>
                <div class="ob-metric-sub">Top 15 賣超加權均價</div>
              </div>
              <div class="ob-metric-card">
                <div class="ob-metric-label">外資分點進出家數</div>
                <div class="ob-metric-val">
                  <span class="text-up">買 ${sum.foreignBuyCount}</span>
                  <span class="text-muted"> vs </span>
                  <span class="text-down">賣 ${sum.foreignSellCount}</span>
                </div>
                <div class="ob-metric-sub">前 15 大外資券商家數</div>
              </div>
            </div>
          ` : ''}
        </div>
      </div>

      <!-- 大項 3: 買超 / 賣超分點 TOP 15 明細 -->
      <div class="section-block cat-green">
        <div class="section-block-head">
          <span class="section-block-title">📊 買超 / 賣超分點明細</span>
          <span class="section-major-tag">分點排行</span>
        </div>
        <div class="section-block-body">
          ${data?.error && !buyers.length ? `
            <div class="empty-state">暫時無法讀取分點資料：${escHtml(data.error)}</div>
          ` : `
            <div class="broker-split">
              <div class="broker-table-card">
                <div class="broker-table-head">
                  <span class="text-up">🔺 買超分點 TOP ${buyers.length}</span>
                  <span class="mono text-up">+${(sum?.totalBuyNet || 0).toLocaleString()} 張</span>
                </div>
                ${renderBrokerList(buyers, 'buy')}
              </div>

              <div class="broker-table-card">
                <div class="broker-table-head">
                  <span class="text-down">🔻 賣超分點 TOP ${sellers.length}</span>
                  <span class="mono text-down">-${(sum?.totalSellNet || 0).toLocaleString()} 張</span>
                </div>
                ${renderBrokerList(sellers, 'sell')}
              </div>
            </div>
          `}
        </div>
      </div>
    </div>
  `;

  el.querySelectorAll('[data-inst-series]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.instChartSeries = btn.dataset.instSeries;
      renderBrokersPanel();
    });
  });

  el.querySelectorAll('[data-bperiod]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.brokerPeriod = btn.dataset.bperiod;
      persistWorkspace();
      fetchBrokers(state.activeSymbol, state.brokerPeriod);
    });
  });

  document.getElementById('btn-reload-brokers')?.addEventListener('click', () => {
    fetchBrokers(state.activeSymbol, state.brokerPeriod, true);
  });
}

function renderOrderBookCardHtml(quote, book, compact = false) {
  if (!book) {
    const isUs = quote?.market === 'US';
    return `
      <div class="ob-card">
        <div class="ob-card-head">
          <span style="font-weight:700">📋 最佳五檔委買 / 委賣報價</span>
          <span class="source-badge">${escHtml(quote?.source || '--')}</span>
        </div>
        <div class="empty-state">
          ${isUs
            ? '美股公開端點不提供 Level 2 五檔深度，下方仍持續提供即時成交量與爆量異常監控。'
            : '目前為休市或暫無五檔掛單資料（台股盤中 09:00–13:30 與期交所日/夜盤開盤時將自動顯示即時五檔深度）。'}
        </div>
      </div>
    `;
  }

  const maxRows = Math.max(book.bids.length, book.asks.length, 5);
  const bidRowsHtml = Array.from({ length: maxRows }, (_, i) => {
    const b = book.bids[i];
    if (!b) return `<div class="ob-row ob-row-bid mono"><span class="text-muted">--</span><span class="text-muted">--</span></div>`;
    return `
      <div class="ob-row ob-row-bid mono">
        <div class="ob-row-bar" style="width:${b.barPct}%"></div>
        <span>${b.volume.toLocaleString()}${b.isBig ? `<span class="ob-big-tag">大單</span>` : ''}</span>
        <span class="text-up" style="font-weight:700">${fmtPrice(b.price)}</span>
      </div>
    `;
  }).join('');

  const askRowsHtml = Array.from({ length: maxRows }, (_, i) => {
    const a = book.asks[i];
    if (!a) return `<div class="ob-row ob-row-ask mono"><span class="text-muted">--</span><span class="text-muted">--</span></div>`;
    return `
      <div class="ob-row ob-row-ask mono">
        <div class="ob-row-bar" style="width:${a.barPct}%"></div>
        <span class="text-down" style="font-weight:700">${fmtPrice(a.price)}</span>
        <span>${a.isBig ? `<span class="ob-big-tag">大單</span>` : ''}${a.volume.toLocaleString()}</span>
      </div>
    `;
  }).join('');

  return `
    <div class="ob-card">
      <div class="ob-card-head">
        <span style="font-weight:700">📋 即時最佳五檔報價（單位：${escHtml(book.unit)}）</span>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px">
          <span class="text-${book.tapeTone}" style="font-weight:700">${escHtml(book.tapeSide)}</span>
          ${book.spread != null ? `<span class="mono text-muted">價差 ${fmtPrice(book.spread)}</span>` : ''}
          ${book.singleVol != null ? `<span class="mono">單筆 <b>${book.singleVol.toLocaleString()}</b> ${escHtml(book.unit)}</span>` : ''}
          ${compact ? `<button type="button" class="btn-ghost" id="btn-open-full-ob">完整量能監控 →</button>` : ''}
        </div>
      </div>

      <div class="ob-power-wrap">
        <div class="ob-power-labels mono">
          <span class="text-up">委買合計 ${book.totalBid.toLocaleString()} ${escHtml(book.unit)} (${book.bidPct}%)</span>
          <span class="text-down">(${book.askPct}%) ${book.totalAsk.toLocaleString()} ${escHtml(book.unit)} 委賣合計</span>
        </div>
        <div class="ob-power-bar">
          <div class="ob-power-bid" style="width:${book.bidPct}%"></div>
          <div class="ob-power-ask" style="width:${book.askPct}%"></div>
        </div>
      </div>

      <div class="ob-grid">
        <div class="ob-col ob-col-bid">
          <div class="ob-col-head"><span>買量 (${escHtml(book.unit)})</span><span>買價</span></div>
          ${bidRowsHtml}
        </div>
        <div class="ob-col">
          <div class="ob-col-head"><span>賣價</span><span>賣量 (${escHtml(book.unit)})</span></div>
          ${askRowsHtml}
        </div>
      </div>
    </div>
  `;
}

function renderInlineOrderBook() {
  const el = document.getElementById('inline-ob-panel');
  if (!el) return;
  if (!state.showInlineOrderBook) {
    el.classList.add('hidden');
    return;
  }
  el.classList.remove('hidden');
  const q = state.quotes[state.activeSymbol];
  const rep = state.activeVolumeReport;
  el.innerHTML = renderOrderBookCardHtml(q, rep?.book || null, true);

  document.getElementById('btn-open-full-ob')?.addEventListener('click', () => {
    switchDetailTab('orderbook');
  });
}

function renderUnifiedNoticeStrip() {
  const slot = document.getElementById('unified-notice-slot');
  if (!slot) return;

  const chips = [];

  // 1. Volume / Order Book anomaly chip
  const rep = state.activeVolumeReport;
  const volAlerts = (rep?.anomalies || []).filter(a => a.severity === 'critical' || a.severity === 'warning');
  if (volAlerts.length) {
    const top = volAlerts[0];
    chips.push({
      cls: top.severity === 'critical' ? 'critical' : 'warning',
      text: `${top.tag}${volAlerts.length > 1 ? ` (+${volAlerts.length - 1})` : ''}`,
      target: 'orderbook',
    });
  }

  // 2. Major news / price event chip (deduplicated from volume spike)
  const marketEvents = detectMarketEvents().filter(e => !e.tag.startsWith('爆量'));
  const newsEvents = state.newsData?.majorEvents || [];
  const totalEvents = marketEvents.length + newsEvents.length;
  if (totalEvents > 0) {
    const topLabel = marketEvents[0]?.tag || newsEvents[0]?.event?.tag || '重大事件';
    chips.push({
      cls: 'info',
      text: `📰 ${topLabel} · 共 ${totalEvents} 則事件`,
      target: 'news',
    });
  }

  if (!chips.length) {
    slot.innerHTML = '';
    return;
  }

  slot.innerHTML = `
    <div class="notice-strip">
      ${chips.map(c => `<button type="button" class="notice-chip ${c.cls}" data-notice-tab="${c.target}">${escHtml(c.text)} →</button>`).join('')}
    </div>
  `;

  slot.querySelectorAll('[data-notice-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchDetailTab(btn.dataset.noticeTab));
  });
}

function renderVolumeAlertBanner() {
  renderUnifiedNoticeStrip();
}

let lastOrderBookRenderFp = '';
function renderOrderBookPanel(force = false) {
  const el = document.getElementById('dtab-orderbook');
  if (!el) return;

  const q = state.quotes[state.activeSymbol];
  const rep = state.activeVolumeReport || analyzeVolumeAnomalies({
    quote: q,
    bars: state.history?.symbol === state.activeSymbol ? (state.history?.bars || []) : [],
    threshold: Number(state.settings.volumeAlertRatio) || 2.0,
    deltaVol: state.lastVolDelta[state.activeSymbol] || 0,
  });
  const book = rep.book;
  const fp = JSON.stringify([
    state.activeSymbol,
    q?.price ?? null,
    q?.volume ?? null,
    q?.singleVol ?? null,
    book?.totalBid ?? null,
    book?.totalAsk ?? null,
    rep.volRatio ?? null,
    rep.level ?? '',
    rep.anomalies?.length || 0,
    state.volumeLogs[0]?.id || '',
    state.volumeLogs.length,
    !!state.settings.volumeAlertEnabled,
    state.settings.volumeAlertRatio || 2,
  ]);
  if (!force && fp === lastOrderBookRenderFp && el.childElementCount > 0) {
    return;
  }
  const prevTblLeft = el.querySelector('.table-wrap')?.scrollLeft || 0;
  lastOrderBookRenderFp = fp;

  const unit = book?.unit || (q?.market === 'FUTURES' ? '口' : (q?.market === 'US' ? '股' : '張'));
  const ratioCls = rep.volRatio != null && rep.volRatio >= (state.settings.volumeAlertRatio || 2)
    ? 'text-up'
    : 'text-primary';

  el.innerHTML = `
    <div class="ob-wrap">
      <!-- 大項 1: 最佳五檔委買委賣（點進來單一畫面立刻看到） -->
      <div class="section-block cat-blue">
        <div class="section-block-head">
          <span class="section-block-title">📋 最佳五檔深度明細</span>
          <span class="session-tag ${rep.level === 'normal' ? 'live' : 'night'}">
            ${rep.level === 'critical' ? '🚨 極端巨量' : rep.level === 'warning' ? '⚡ 量能異常' : rep.level === 'info' ? '留意大單' : '量能正常'}
          </span>
        </div>
        <div class="section-block-body">
          ${renderOrderBookCardHtml(q, book, false)}
        </div>
      </div>

      <!-- 大項 2: 成交量監控設定與即時指標（手機支援左右滑動） -->
      <div class="section-block cat-amber">
        <div class="section-block-head">
          <span class="section-block-title">⚡ 成交量異常即時監控</span>
          <span class="section-major-tag">左右滑動看指標</span>
        </div>
        <div class="section-block-body">
          <div class="ob-toolbar">
            <div class="ob-toolbar-group">
              <button type="button" class="ctrl-btn ${state.settings.volumeAlertEnabled ? 'primary' : ''}" id="btn-vol-alert-toggle">
                ${state.settings.volumeAlertEnabled ? '🔔 推播警告：開啟' : '🔕 推播警告：關閉'}
              </button>
              <label class="text-secondary fs-sm" style="display:flex;align-items:center;gap:6px">
                門檻
                <select class="ctrl-select" id="select-vol-ratio" style="display:inline-block">
                  <option value="1.8" ${state.settings.volumeAlertRatio == 1.8 ? 'selected' : ''}>1.8x 均量</option>
                  <option value="2" ${state.settings.volumeAlertRatio == 2 ? 'selected' : ''}>2.0x 均量</option>
                  <option value="3" ${state.settings.volumeAlertRatio == 3 ? 'selected' : ''}>3.0x 均量</option>
                  <option value="5" ${state.settings.volumeAlertRatio == 5 ? 'selected' : ''}>5.0x 均量</option>
                </select>
              </label>
            </div>
          </div>

          <div class="ob-metrics-grid mono">
            <div class="ob-metric-card">
              <div class="ob-metric-label">目前 K 棒量比</div>
              <div class="ob-metric-val ${ratioCls}">${rep.volRatio != null ? `${rep.volRatio}x` : '--'}</div>
              <div class="ob-metric-sub">${rep.avgVol != null ? `均量 ${fmtVol(rep.avgVol)}` : '等待 K 線'}</div>
            </div>
            <div class="ob-metric-card">
              <div class="ob-metric-label">最新單筆 / 增量</div>
              <div class="ob-metric-val">${q?.singleVol != null ? `${q.singleVol.toLocaleString()} ${unit}` : (rep.deltaVol > 0 ? `+${rep.deltaVol.toLocaleString()} ${unit}` : '--')}</div>
              <div class="ob-metric-sub">增量 +${(rep.deltaVol || 0).toLocaleString()}</div>
            </div>
            <div class="ob-metric-card">
              <div class="ob-metric-label">今日累計成交量</div>
              <div class="ob-metric-val">${q ? fmtVol(q.volume) : '--'}</div>
              <div class="ob-metric-sub">單位：${escHtml(unit)}</div>
            </div>
            <div class="ob-metric-card">
              <div class="ob-metric-label">五檔委買 / 賣比</div>
              <div class="ob-metric-val ${book ? (book.bidAskRatio >= 1.2 ? 'text-up' : book.bidAskRatio <= 0.8 ? 'text-down' : '') : ''}">
                ${book ? `${book.bidAskRatio}x` : '--'}
              </div>
              <div class="ob-metric-sub">${book ? `買 ${book.bidPct}% / 賣 ${book.askPct}%` : '無五檔'}</div>
            </div>
          </div>
        </div>
      </div>

      <!-- 大項 3: 本標的異常分析 & 全自選紀錄 -->
      <div class="section-block cat-rose">
        <div class="section-block-head">
          <span class="section-block-title">🚨 量能異常分析與警示紀錄</span>
          <span class="badge-count">${rep.anomalies.length}</span>
        </div>
        <div class="section-block-body">
          <div>
            <div class="sub-section-head">
              <span class="sub-item-tag">小項</span>
              <span>本標的即時成交量與盤口異常</span>
            </div>
            ${rep.anomalies.length ? `
              <div class="event-cards-grid">
                ${rep.anomalies.map(a => `
                  <div class="event-card ${a.tone}">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                      <span class="impact-chip ${a.tone}">${escHtml(a.tag)}</span>
                      <span class="mono text-muted fs-xs">${a.severity === 'critical' ? '極高警戒' : a.severity === 'warning' ? '異常警告' : '盤口提示'}</span>
                    </div>
                    <div class="card-title-md">${escHtml(a.title)}</div>
                    <div class="card-desc-sm">${escHtml(a.detail)}</div>
                  </div>
                `).join('')}
              </div>
            ` : `
              <div class="empty-state sub-empty">
                目前成交量與五檔掛單結構正常，無爆量或極端失衡異常（達 ${state.settings.volumeAlertRatio || 2}x 均量時自動提示）。
              </div>
            `}
          </div>

          <div>
            <div class="sub-section-head">
              <span class="sub-item-tag">小項</span>
              <span>全自選股爆量警示紀錄</span>
              ${state.volumeLogs.length ? `<button type="button" class="btn-ghost" id="btn-clear-vol-logs" style="margin-left:auto">清除紀錄</button>` : ''}
            </div>
            ${state.volumeLogs.length ? `
              <div class="ob-card">
                <div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>時間</th>
                        <th>標的</th>
                        <th>異常類型</th>
                        <th class="num-col">當時價格</th>
                        <th>詳細說明</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${state.volumeLogs.slice(0, 20).map(log => `
                        <tr style="cursor:pointer" data-vol-jump="${escHtml(log.symbol)}">
                          <td class="mono text-muted">${escHtml(log.time)}</td>
                          <td>
                            <div style="font-weight:700">${escHtml(log.name)}</div>
                            <div class="mono text-muted fs-xs">${escHtml(log.symbol)}</div>
                          </td>
                          <td><span class="impact-chip ${log.tone || 'catalyst'}">${escHtml(log.tag)}</span></td>
                          <td class="num-col mono">${log.price != null ? fmtPrice(log.price) : '--'}</td>
                          <td style="white-space:normal;min-width:220px">${escHtml(log.title)}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              </div>
            ` : `
              <div class="empty-state sub-empty">
                尚無爆量異常紀錄。系統會持續監控自選股，發現爆量或五檔極端失衡時記錄於此。
              </div>
            `}
          </div>
        </div>
      </div>
    </div>
  `;

  const newTblWrap = el.querySelector('.table-wrap');
  if (newTblWrap && prevTblLeft) newTblWrap.scrollLeft = prevTblLeft;

  document.getElementById('btn-vol-alert-toggle')?.addEventListener('click', () => {
    state.settings.volumeAlertEnabled = !state.settings.volumeAlertEnabled;
    store.saveSettings(state.settings);
    showToast(
      state.settings.volumeAlertEnabled ? '已開啟爆量警告' : '已關閉爆量警告',
      state.settings.volumeAlertEnabled ? '偵測到異常爆量時將跳出即時通知與提示音' : '仍會在面板顯示量能分析，但不再彈窗通知',
      'info'
    );
    renderOrderBookPanel(true);
  });

  document.getElementById('select-vol-ratio')?.addEventListener('change', e => {
    state.settings.volumeAlertRatio = Number(e.target.value);
    store.saveSettings(state.settings);
    evaluateVolumeAnomalies(false);
    renderVolumeAlertBanner();
    renderDetailTabBadges();
    renderOrderBookPanel(true);
  });

  document.getElementById('btn-clear-vol-logs')?.addEventListener('click', () => {
    state.volumeLogs = [];
    store.saveVolumeLogs([]);
    renderOrderBookPanel(true);
  });

  el.querySelectorAll('[data-vol-jump]').forEach(tr => {
    tr.addEventListener('click', () => selectSymbol(tr.dataset.volJump));
  });
}

function renderPerfReadout(point) {
  const el = document.getElementById('perf-hover-readout');
  if (!el) return;
  const period = state.perfData?.periods?.[state.perfRange];
  if (!period || !period.points?.length) {
    el.innerHTML = state.loadingPerf
      ? '<span class="text-secondary">載入當日 / 5日 / 10日 / 30日漲幅走勢中...</span>'
      : '<span class="text-muted">暫無此區間走勢資料</span>';
    return;
  }

  const label = PERF_RANGES.find(r => r.id === state.perfRange)?.label || '區間漲幅';
  const lastPt = period.points[period.points.length - 1];
  const p = point || {
    time: '最新',
    pct: period.changePct,
    price: period.lastPrice,
    change: period.change,
    volume: lastPt?.volume ?? null,
    side: lastPt?.side ?? null,
  };
  const d = dirClass(p.pct);
  const unit = period.volUnit || '';
  const volSideTxt = p.side === 'sell' ? '賣量' : '買量';
  const volSideCls = p.side === 'sell' ? 'down' : 'up';

  el.innerHTML = `
    <span style="color:var(--accent);font-weight:700">${escHtml(label)}</span>
    <span class="text-muted">${escHtml(p.time)}</span>
    <span>股價 <b>${fmtPrice(p.price)}</b></span>
    <span>漲幅 <b class="text-${d}">${fmtSigned(p.pct, '%')}</b></span>
    ${p.change != null ? `<span>漲跌 <b class="text-${d}">${fmtSigned(p.change)}</b></span>` : ''}
    ${p.volume != null && p.volume > 0 ? `<span>${volSideTxt} <b class="text-${volSideCls}">${fmtVol(p.volume)}${escHtml(unit)}</b></span>` : ''}
  `;
}

function renderPerfPanel() {
  const cardsEl = document.getElementById('perf-cards-grid');
  const noteEl = document.getElementById('perf-note');
  const extremesEl = document.getElementById('perf-extremes');
  const volStripEl = document.getElementById('perf-vol-strip');
  if (!cardsEl) return;

  const periods = state.perfData?.periods || {};

  cardsEl.innerHTML = PERF_RANGES.map(r => {
    const p = periods[r.id];
    const hasVal = p && p.changePct !== null && p.changePct !== undefined;
    const d = hasVal ? dirClass(p.changePct) : 'flat';
    const active = state.perfRange === r.id ? 'active' : '';
    return `
      <button type="button" class="perf-card ${active}" data-perf-range="${r.id}">
        <div class="perf-card-top">
          <span>${escHtml(r.short)}</span>
        </div>
        <div class="perf-card-pct mono text-${d}">
          ${hasVal ? fmtSigned(p.changePct, '%') : (state.loadingPerf ? '...' : '--')}
        </div>
        <div class="perf-card-sub mono">
          ${hasVal ? `${fmtPrice(p.basePrice)}→${fmtPrice(p.lastPrice)}` : '--'}
        </div>
      </button>
    `;
  }).join('');

  cardsEl.querySelectorAll('[data-perf-range]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.perfRange = btn.dataset.perfRange;
      persistWorkspace();
      renderPerfPanel();
    });
  });

  if (noteEl) {
    const note = state.perfData?.referenceNote || '';
    noteEl.textContent = note;
    noteEl.style.display = note ? 'block' : 'none';
  }

  const activePeriod = periods[state.perfRange];
  if (extremesEl) {
    if (activePeriod && activePeriod.points?.length) {
      extremesEl.innerHTML = `
        <span>基準價 <b>${fmtPrice(activePeriod.basePrice)}</b></span>
        <span>區間最高 <b class="text-${dirClass(activePeriod.highPct)}">${fmtSigned(activePeriod.highPct, '%')}</b></span>
        <span>區間最低 <b class="text-${dirClass(activePeriod.lowPct)}">${fmtSigned(activePeriod.lowPct, '%')}</b></span>
      `;
    } else {
      extremesEl.innerHTML = '';
    }
  }

  if (volStripEl) {
    if (activePeriod && activePeriod.totalVol > 0) {
      const unit = activePeriod.volUnit || '';
      const net = activePeriod.netVol || 0;
      const netSign = net > 0 ? '+' : (net < 0 ? '-' : '');
      volStripEl.style.display = '';
      volStripEl.innerHTML = `
        <div class="perf-vol-labels">
          <span class="text-up">▲ 買進量 <b>${fmtVol(activePeriod.buyVol)}</b> ${escHtml(unit)} (${activePeriod.buyPct}%)</span>
          <span class="perf-vol-net text-${dirClass(net)}">淨量 ${netSign}${fmtVol(Math.abs(net))}${escHtml(unit)}</span>
          <span class="text-down">(${activePeriod.sellPct}%) <b>${fmtVol(activePeriod.sellVol)}</b> ${escHtml(unit)} 賣出量 ▼</span>
        </div>
        <div class="perf-vol-bar">
          <div class="perf-vol-buy" style="width:${activePeriod.buyPct}%"></div>
          <div class="perf-vol-sell" style="width:${activePeriod.sellPct}%"></div>
        </div>
      `;
    } else {
      volStripEl.style.display = 'none';
      volStripEl.innerHTML = '';
    }
  }

  renderPerfReadout(null);
  if (perfChart) {
    perfChart.setPeriodData(activePeriod, state.perfRange);
    if (state.detailTab === 'perf') {
      setTimeout(() => perfChart?.resize(), 15);
    }
  }
}

function toggleWatchlist(symbol, name, market) {
  const upper = symbol.toUpperCase();
  const exists = state.watchlist.some(w => w.symbol === upper);
  if (exists) {
    state.watchlist = state.watchlist.filter(w => w.symbol !== upper);
    store.saveWatchlist(state.watchlist);
    showToast('已移出自選', `${name || upper} (${upper})`, 'info');
  } else {
    const cat = market === 'ETF' ? 'ETF' : inferMarketCategory(upper, market);
    state.watchlist.unshift({ symbol: upper, name: name || upper, market: cat });
    store.saveWatchlist(state.watchlist);
    showToast('已加入自選', `${name || upper} (${upper})`, 'info');
    fetchQuotes();
  }
  renderWatchlist();
  renderQuoteHero();
  return !exists;
}

function openSearchModal() {
  const backdrop = document.getElementById('search-modal-backdrop');
  const input = document.getElementById('modal-search-input');
  backdrop.classList.remove('hidden');
  input.value = '';
  setTimeout(() => input.focus(), 30);
  runModalSearch('');
}

function closeSearchModal() {
  document.getElementById('search-modal-backdrop').classList.add('hidden');
}

async function runModalSearch(q) {
  const listEl = document.getElementById('modal-search-list');
  if (!listEl) return;
  listEl.innerHTML = `<div class="empty-state">搜尋中...</div>`;

  try {
    const data = await fetchLiveJson(
      `/api/search?q=${encodeURIComponent(q)}&category=${encodeURIComponent(state.modalCategory)}`
    );
    const results = data.results || [];

    const cleanQ = q.trim().toUpperCase();
    if (cleanQ && /^[A-Z0-9.^=:-]{1,12}$/.test(cleanQ) && !results.some(r => r.symbol === cleanQ)) {
      results.push({
        symbol: cleanQ,
        name: `自訂代碼 ${cleanQ}`,
        market: inferMarketCategory(cleanQ),
        exchange: '直接加入',
      });
    }

    if (!results.length) {
      listEl.innerHTML = `<div class="empty-state">找不到符合「${escHtml(q)}」的標的，請嘗試輸入中文股名（如 大立光、國巨）或代碼（2330、00940、NVDA）。</div>`;
      return;
    }

    listEl.innerHTML = results.map(r => {
      const inWatch = state.watchlist.some(w => w.symbol === r.symbol);
      return `
        <div class="search-modal-row">
          <div class="search-modal-info" data-modal-view="${escHtml(r.symbol)}" data-modal-name="${escHtml(r.name)}" data-modal-mkt="${escHtml(r.market)}">
            <div style="font-weight:700;font-size:15px">${escHtml(r.name)}</div>
            <div class="mono text-muted" style="font-size:12px;margin-top:3px">${escHtml(r.symbol)} · ${escHtml(r.exchange || r.market)}</div>
          </div>
          <div class="search-modal-actions">
            <button type="button" class="btn-ghost" data-modal-view="${escHtml(r.symbol)}" data-modal-name="${escHtml(r.name)}" data-modal-mkt="${escHtml(r.market)}">看盤</button>
            <button type="button" class="btn-watch-toggle ${inWatch ? 'added' : ''}" data-modal-toggle="${escHtml(r.symbol)}" data-modal-name="${escHtml(r.name)}" data-modal-mkt="${escHtml(r.market)}">
              ${inWatch ? '✓ 已加入' : '+ 加入自選'}
            </button>
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-modal-view]').forEach(el => {
      el.addEventListener('click', () => {
        const sym = el.dataset.modalView;
        const name = el.dataset.modalName;
        const market = el.dataset.modalMkt;
        closeSearchModal();
        selectSymbol(sym, { name, market });
      });
    });

    listEl.querySelectorAll('[data-modal-toggle]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const added = toggleWatchlist(btn.dataset.modalToggle, btn.dataset.modalName, btn.dataset.modalMkt);
        btn.classList.toggle('added', added);
        btn.textContent = added ? '✓ 已加入' : '+ 加入自選';
      });
    });
  } catch (err) {
    listEl.innerHTML = `<div class="empty-state">搜尋失敗：${escHtml(err.message)}</div>`;
  }
}

function switchView(view, save = true) {
  state.view = view;
  if (save) persistWorkspace();
  document.querySelectorAll('[data-nav]').forEach(b =>
    b.classList.toggle('active', b.dataset.nav === view)
  );
  document.getElementById('view-terminal').style.display = view === 'terminal' ? '' : 'none';
  document.getElementById('view-alerts').style.display = view === 'alerts' ? '' : 'none';
  document.getElementById('view-portfolio').style.display = view === 'portfolio' ? '' : 'none';

  if (view === 'terminal' && state.detailTab === 'chart') {
    setTimeout(() => chartPanel?.resize(), 20);
  } else if (view === 'terminal' && state.detailTab === 'perf') {
    setTimeout(() => perfChart?.resize(), 20);
  } else if (view === 'alerts') {
    if (!alertsViewMounted) mountAlertsView();
    updateAlertsData();
  } else if (view === 'portfolio') {
    if (!portfolioViewMounted) mountPortfolioView();
    updatePortfolioData();
  }
}

function switchMobileTab(tab, save = true) {
  state.mobileTab = tab;
  if (save) persistWorkspace();
  document.querySelectorAll('[data-mob]').forEach(b =>
    b.classList.toggle('active', b.dataset.mob === tab)
  );
  const watchEl = document.getElementById('watchlist-panel');
  const mainEl = document.getElementById('main-col');

  if (tab === 'chart') {
    switchView('terminal', save);
    watchEl.classList.add('mobile-hidden');
    mainEl.classList.remove('mobile-hidden');
    if (state.detailTab === 'chart') setTimeout(() => chartPanel?.resize(), 20);
    if (state.detailTab === 'perf') setTimeout(() => perfChart?.resize(), 20);
  } else if (tab === 'watchlist') {
    switchView('terminal', save);
    watchEl.classList.remove('mobile-hidden');
    mainEl.classList.add('mobile-hidden');
  } else if (tab === 'alerts') {
    switchView('alerts', save);
  } else if (tab === 'portfolio') {
    switchView('portfolio', save);
  }
}

function selectSymbol(symbol, meta) {
  state.activeSymbol = symbol;
  if (meta && !state.watchlist.some(w => w.symbol === symbol)) {
    const cat = meta.market === 'ETF' ? 'ETF' : inferMarketCategory(symbol, meta.market);
    state.watchlist.unshift({ symbol, name: meta.name || symbol, market: cat });
    store.saveWatchlist(state.watchlist);
  }

  // Restore this symbol's last-used timeframe if remembered, otherwise sensible default
  if (state.symbolIntervals[symbol]) {
    state.interval = state.symbolIntervals[symbol];
  } else {
    const isTaifex = symbol.includes(':NIGHT') || symbol.includes(':DAY');
    if (isTaifex && (state.interval === '1d' || state.interval === '1wk' || state.interval === '1mo')) {
      state.interval = '1m';
    } else if (!isTaifex && state.interval === '1m') {
      state.interval = '15m';
    }
  }
  persistWorkspace();

  document.querySelectorAll('#tf-group .tf-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.tf === state.interval)
  );

  if (window.innerWidth <= 960) {
    switchMobileTab('chart');
  } else {
    switchView('terminal');
  }

  // Hydrate any cached tab data for this symbol instantly (0ms), otherwise clear stale symbol data
  state.perfData = getTabCache('perf', symbol);
  state.trendData = getTabCache('trend', symbol);
  state.brokerData = getTabCache('brokers', `${symbol}:${state.brokerPeriod}`);
  state.financialsData = getTabCache('financials', symbol);
  state.newsData = getTabCache('news', symbol);
  state.earningsData = getTabCache('earnings', symbol);

  renderTickerStrip();
  renderWatchlist();
  renderQuoteHero();
  renderDetailTabBadges();

  // Priority 1 (0ms): active symbol quote + ONLY the currently visible tab (no 8-request congestion!)
  fetchActiveQuoteFast(symbol);
  ensureTabData(state.detailTab);
  // Priority 2: refresh full watchlist quotes shortly after without blocking active chart
  setTimeout(() => fetchQuotes(), 250);
}

function updateLiveIndicator() {
  const dot = document.getElementById('live-dot');
  const text = document.getElementById('last-updated-text');
  if (!dot || !text) return;
  dot.classList.toggle('loading', state.loadingQuotes);
  if (state.lastUpdated) {
    text.textContent = state.lastUpdated.toLocaleTimeString('zh-TW', { hour12: false });
  }
}

function updateAlertBadge() {
  const activeCount = state.alerts.filter(a => a.active).length;
  const badge = document.getElementById('alert-badge');
  if (badge) badge.textContent = String(activeCount);
}

function getBenchmarkQuoteForSymbol(symbol) {
  const upper = String(symbol || '').toUpperCase();
  if (!upper || upper.startsWith('^')) return null;
  if (upper.endsWith('.TW') || upper.endsWith('.TWO') || upper.includes(':')) {
    return state.quotes['^TWII'] || null;
  }
  return state.quotes['^GSPC'] || null;
}

function createQuickPriceAlert(symbol, target, condition, note = '', silent = false) {
  const numTarget = Number(target);
  if (!symbol || !Number.isFinite(numTarget) || numTarget <= 0) {
    if (!silent) showToast('無法建立警示', '參考價位尚未就緒，請稍後再試', 'alert');
    return false;
  }
  const q = state.quotes[symbol];
  const watchMeta = state.watchlist.find(w => w.symbol === symbol);
  const name = pickDisplayName(symbol, q?.name, watchMeta?.name || symbol);
  const exists = state.alerts.some(
    a => a.active && a.symbol === symbol && a.condition === condition && Math.abs(Number(a.target) - numTarget) < 0.001
  );
  if (exists) {
    if (!silent) showToast('警示已存在', `${name} ${fmtPrice(numTarget)} 已有相同監控條件`, 'info');
    return false;
  }
  state.alerts.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    symbol,
    name,
    condition,
    target: +numTarget.toFixed(2),
    note,
    active: true,
    createdAt: new Date().toISOString(),
  });
  store.saveAlerts(state.alerts);
  updateAlertBadge();
  if (alertsViewMounted) updateAlertsData();
  const dirLabel = condition === 'below' ? '≤' : '≥';
  if (!silent) {
    showToast('🔔 已建立到價警示', `${name} ${dirLabel} ${fmtPrice(numTarget)}${note ? `（${note}）` : ''}`, 'info');
  }
  return true;
}

function computeActiveResonance() {
  const sym = state.activeSymbol;
  const qRaw = state.quotes[sym] || {};
  const histW52Hi = state.history?.symbol === sym ? state.history.week52High : null;
  const histW52Lo = state.history?.symbol === sym ? state.history.week52Low : null;
  const q = {
    ...qRaw,
    week52High: qRaw.week52High ?? histW52Hi ?? null,
    week52Low: qRaw.week52Low ?? histW52Lo ?? null,
  };
  const bars = state.history?.symbol === sym ? (state.history?.bars || []) : [];
  return evaluateResonanceDecision({
    symbol: sym,
    quote: q,
    bars,
    indicators: state.history?.symbol === sym ? state.indicators : null,
    signal: state.signal,
    trendData: state.trendData?.symbol === sym ? state.trendData : null,
    perfData: state.perfData?.symbol === sym ? state.perfData : null,
    brokerData: state.brokerData?.symbol === sym ? state.brokerData : null,
    financialsData: state.financialsData?.symbol === sym ? state.financialsData : null,
    newsData: state.newsData?.symbol === sym ? state.newsData : null,
    benchmarkQuote: getBenchmarkQuoteForSymbol(sym),
    volumeReport: state.activeVolumeReport,
  });
}

function renderDetailTabBadges() {
  const trBadge = document.getElementById('badge-trend');
  if (trBadge) {
    const tfKey = state.trendData?.timeframes?.[state.trendTf]?.ready
      ? state.trendTf
      : (state.trendData?.defaultTf || '1d');
    const verdict = state.trendData?.timeframes?.[tfKey]?.overall?.label;
    trBadge.textContent = verdict || '--';
  }
  const obBadge = document.getElementById('badge-orderbook');
  if (obBadge) {
    const rep = state.activeVolumeReport;
    const warnCount = (rep?.anomalies || []).filter(a => a.severity === 'critical' || a.severity === 'warning').length;
    obBadge.textContent = warnCount > 0 ? `⚡${warnCount}` : (rep?.volRatio ? `${rep.volRatio}x` : '正常');
  }
  const brkBadge = document.getElementById('badge-brokers');
  if (brkBadge) {
    const net = state.brokerData?.summary?.majorNet;
    const usTarget = state.brokerData?.usInsights?.analyst?.targetMean;
    if (net != null) {
      brkBadge.textContent = `${net > 0 ? '+' : ''}${net.toLocaleString()}`;
    } else if (usTarget > 0) {
      brkBadge.textContent = `$${Math.round(usTarget)}`;
    } else {
      brkBadge.textContent = '--';
    }
  }
  const advBadge = document.getElementById('badge-advisor');
  if (advBadge) {
    if (state.signal?.ready) {
      const res = computeActiveResonance();
      advBadge.textContent = res.bullCount + res.bearCount > 0 ? `${res.bullCount}/5多` : state.signal.rating;
    } else {
      advBadge.textContent = '--';
    }
  }
  const finBadge = document.getElementById('badge-financials');
  if (finBadge) {
    const lbl = state.financialsData?.trendVerdict?.label;
    finBadge.textContent = lbl ? lbl.slice(0, 4) : '--';
  }
  const earnBadge = document.getElementById('badge-earnings');
  if (earnBadge) {
    earnBadge.textContent = String(state.earningsData?.briefings?.length || 0);
  }
  const marketEvents = detectMarketEvents();
  const newsEvents = state.newsData?.majorEvents || [];
  const totalEvents = marketEvents.length + newsEvents.length;
  const evBadge = document.getElementById('badge-events');
  if (evBadge) {
    evBadge.textContent = String(totalEvents);
  }
}

function getHoldingSummaryForSymbol(symbol) {
  const upper = String(symbol || '').toUpperCase();
  const rows = (state.portfolio || []).filter(p => String(p.symbol || '').toUpperCase() === upper);
  if (!rows.length) return null;

  const q = state.quotes[upper] || state.quotes[symbol];
  const isFut = !!FUTURES_MULTIPLIER[upper];
  const mult = isFut ? FUTURES_MULTIPLIER[upper] : 1;

  let totalCostBase = 0;
  let totalPnl = 0;
  let totalQty = 0;
  let weightedCost = 0;
  let firstSide = rows[0].side || 'LONG';

  for (const r of rows) {
    const qty = Number(r.qty || 0);
    const avgCost = Number(r.avgCost || 0);
    if (qty <= 0 || avgCost <= 0) continue;
    const sign = r.side === 'SHORT' ? -1 : 1;
    const currPrice = q?.price ?? avgCost;
    totalQty += qty;
    weightedCost += avgCost * qty;
    totalCostBase += avgCost * qty * mult;
    totalPnl += (currPrice - avgCost) * qty * mult * sign;
  }

  if (totalQty <= 0) return null;
  const avgCost = +(weightedCost / totalQty).toFixed(2);
  const pnlPct = totalCostBase > 0 ? +((totalPnl / totalCostBase) * 100).toFixed(2) : 0;
  return {
    qty: totalQty,
    avgCost,
    pnl: +totalPnl.toFixed(2),
    pnlPct,
    side: firstSide,
    isFut,
    hasLivePrice: q?.price != null,
  };
}

// Renderers
function renderTickerStrip() {
  const el = document.getElementById('ticker-strip');
  if (!el) return;
  const stripWrap = el.parentElement;
  const prevScrollLeft = stripWrap ? stripWrap.scrollLeft : 0;

  let adrHtml = '';
  const qTw = state.quotes['2330.TW'];
  const qAdr = state.quotes['TSM'];
  const qFx = state.quotes['TWD=X'];
  const fx = qFx?.price || Number(state.settings.usdTwd) || 32.5;
  if (qTw?.price > 0 && qAdr?.price > 0 && fx > 0) {
    const impliedTwd = (qAdr.price * fx) / 5;
    const premPct = +(((impliedTwd - qTw.price) / qTw.price) * 100).toFixed(2);
    const premDir = dirClass(premPct);
    const targetSym = state.activeSymbol === 'TSM' ? '2330.TW' : 'TSM';
    adrHtml = `
      <button class="ticker-pill adr-premium-pill" data-select="${escHtml(targetSym)}" title="台積ADR $${fmtPrice(qAdr.price)} × 匯率 ${fx.toFixed(2)} ÷ 5 = 折合台幣 NT$ ${fmtPrice(impliedTwd, 0)} vs 台積電現貨 NT$ ${fmtPrice(qTw.price, 0)}">
        <span class="ticker-pill-name">台積ADR${premPct >= 0 ? '溢價' : '折價'}</span>
        <span class="ticker-pill-chg mono ${premDir}">${fmtSigned(premPct, '%')}</span>
      </button>
    `;
  }

  el.innerHTML = adrHtml + TICKER_BAR_SYMBOLS.map(item => {
    const q = state.quotes[item.symbol];
    const d = q ? dirClass(q.change) : 'flat';
    const active = state.activeSymbol === item.symbol ? 'active' : '';
    return `
      <button class="ticker-pill ${active}" data-select="${escHtml(item.symbol)}">
        <span class="ticker-pill-name">${escHtml(item.label)}</span>
        <span class="ticker-pill-price mono">${q ? fmtPrice(q.price) : '--'}</span>
        <span class="ticker-pill-chg mono ${d}">${q ? fmtSigned(q.changePct, '%') : '--'}</span>
      </button>
    `;
  }).join('');

  el.querySelectorAll('[data-select]').forEach(btn => {
    btn.addEventListener('click', () => selectSymbol(btn.dataset.select));
  });

  if (stripWrap) {
    stripWrap.scrollLeft = prevScrollLeft;
  }
}

function renderSearchDropdown(results) {
  const dropdown = document.getElementById('search-dropdown');
  if (!results.length) {
    dropdown.style.display = 'none';
    return;
  }
  dropdown.innerHTML = results.map(r => {
    const inWatch = state.watchlist.some(w => w.symbol === r.symbol);
    return `
      <button class="search-item" data-add-sym="${escHtml(r.symbol)}" data-add-name="${escHtml(r.name)}" data-add-mkt="${escHtml(r.market)}">
        <div>
          <div style="font-weight:700;font-size:14px">${escHtml(r.name)}</div>
          <div class="mono text-muted" style="font-size:12px">${escHtml(r.symbol)} · ${escHtml(r.exchange || r.market)}</div>
        </div>
        <span class="session-tag">${inWatch ? '已追蹤' : '+ 加入'}</span>
      </button>
    `;
  }).join('');
  dropdown.style.display = 'block';

  dropdown.querySelectorAll('[data-add-sym]').forEach(btn => {
    btn.addEventListener('click', () => {
      const symbol = btn.dataset.addSym;
      const name = btn.dataset.addName;
      const market = btn.dataset.addMkt;
      dropdown.style.display = 'none';
      document.getElementById('symbol-search').value = '';
      selectSymbol(symbol, { name, market });
    });
  });
}

function renderWatchRowHtml(item, editOpts = null) {
  const q = state.quotes[item.symbol];
  const d = q ? dirClass(q.change) : 'flat';
  const active = state.activeSymbol === item.symbol ? 'active' : '';
  const sessClass = q?.session === 'NIGHT' ? 'night' : (q?.session === 'REGULAR' ? 'live' : '');
  const sessLabel = q?.sessionLabel || item.market;
  const isHotVol = !!state.hotVolumeSymbols[item.symbol];
  const hold = getHoldingSummaryForSymbol(item.symbol);

  let rangeHtml = '';
  if (q && q.high > q.low && q.price != null) {
    const posPct = Math.max(0, Math.min(100, Math.round(((q.price - q.low) / (q.high - q.low)) * 100)));
    rangeHtml = `
      <div class="watch-range-track" title="今日價位區間 ${posPct}% (${fmtPrice(q.low)} ~ ${fmtPrice(q.high)})">
        <div class="watch-range-fill ${d}" style="width:${posPct}%"></div>
      </div>
    `;
  }

  const mktCode = String(item.market || 'US').toUpperCase();
  const mktCls = `mkt-${mktCode.toLowerCase()}`;
  const mktShort = { FUTURES: '期', TW: '台', ETF: 'ETF', US: '美' }[mktCode] || '';
  const showMktTag = (state.watchSort || 'default') !== 'default' && state.marketFilter === 'ALL' && mktShort;

  return `
    <div class="watch-row ${mktCls} ${active}" data-watch-sym="${escHtml(item.symbol)}">
      <div style="min-width:0">
        <div class="watch-name" style="display:flex;align-items:center;gap:6px">
          <span style="overflow:hidden;text-overflow:ellipsis">${escHtml(pickDisplayName(item.symbol, q?.name, item.name))}</span>
          ${isHotVol ? `<span class="vol-hot-badge">🔥爆量</span>` : ''}
        </div>
        <div class="watch-sym mono">
          ${showMktTag ? `<span class="watch-mkt-tag ${mktCls}">${mktShort}</span>` : ''}
          <span>${escHtml(item.symbol)}</span>
          <span class="session-tag ${sessClass}">${escHtml(sessLabel)}</span>
          ${hold ? `<span class="hold-pnl-pill ${dirClass(hold.pnlPct)}">持倉 ${fmtSigned(hold.pnlPct, '%')}</span>` : ''}
        </div>
        ${rangeHtml}
      </div>
      <div class="watch-price-col mono">
        <div class="watch-price text-${d}">${q ? fmtPrice(q.price) : '--'}</div>
        <div class="watch-chg text-${d}">${q ? fmtSigned(q.changePct, '%') : '--'}</div>
      </div>
      ${state.watchEditMode ? `
        <div class="watch-edit-actions">
          <button type="button" class="watch-move-btn" data-move-up="${escHtml(item.symbol)}" ${editOpts?.isFirst ? 'disabled' : ''} title="上移">↑</button>
          <button type="button" class="watch-move-btn" data-move-down="${escHtml(item.symbol)}" ${editOpts?.isLast ? 'disabled' : ''} title="下移">↓</button>
          <button type="button" class="watch-remove" data-del-sym="${escHtml(item.symbol)}" title="移出自選">✕</button>
        </div>
      ` : `<button type="button" class="watch-remove" data-del-sym="${escHtml(item.symbol)}" title="移出自選">✕</button>`}
    </div>
  `;
}

function renderWatchlist() {
  const el = document.getElementById('watchlist-items');
  if (!el) return;

  const manageBtn = document.getElementById('btn-watch-manage');
  if (manageBtn) {
    manageBtn.classList.toggle('active', state.watchEditMode);
    manageBtn.textContent = state.watchEditMode ? '✓ 完成' : '✎ 管理';
  }
  el.classList.toggle('edit-mode', !!state.watchEditMode);

  const filtered = state.watchlist.filter(item =>
    state.marketFilter === 'ALL' ? true : item.market === state.marketFilter
  );

  if (!filtered.length) {
    el.innerHTML = `<div class="empty-state">此分類尚無自選標的，可點擊上方「🔍 搜尋個股」輸入中文股名加入。</div>`;
    return;
  }

  const sortMode = state.watchSort || 'default';
  if (sortMode !== 'default') {
    const sorted = [...filtered].sort((a, b) => {
      const qa = state.quotes[a.symbol];
      const qb = state.quotes[b.symbol];
      const pa = qa?.changePct != null ? Number(qa.changePct) : null;
      const pb = qb?.changePct != null ? Number(qb.changePct) : null;
      if (sortMode === 'chg_desc') {
        return (pb ?? -9999) - (pa ?? -9999);
      }
      if (sortMode === 'chg_asc') {
        return (pa ?? 9999) - (pb ?? 9999);
      }
      if (sortMode === 'hot') {
        const ha = state.hotVolumeSymbols[a.symbol] ? 1 : 0;
        const hb = state.hotVolumeSymbols[b.symbol] ? 1 : 0;
        if (ha !== hb) return hb - ha;
        return Math.abs(pb ?? 0) - Math.abs(pa ?? 0);
      }
      return 0;
    });
    el.innerHTML = sorted
      .map((item, idx) => renderWatchRowHtml(item, { isFirst: idx === 0, isLast: idx === sorted.length - 1 }))
      .join('');
  } else if (state.marketFilter === 'ALL') {
    const order = ['FUTURES', 'TW', 'ETF', 'US'];
    const grpCat = { FUTURES: 'cat-amber', TW: 'cat-blue', ETF: 'cat-green', US: 'cat-purple' };
    let html = '';
    for (const grp of order) {
      const groupItems = filtered.filter(i => i.market === grp);
      if (!groupItems.length) continue;
      html += `<div class="watch-group-header ${grpCat[grp]}"><span>${CATEGORY_GROUP_LABEL[grp]}</span><span class="watch-group-count">${groupItems.length} 檔</span></div>`;
      html += groupItems.map(item => {
        const rawIdx = state.watchlist.findIndex(w => w.symbol === item.symbol);
        return renderWatchRowHtml(item, {
          isFirst: rawIdx <= 0,
          isLast: rawIdx >= state.watchlist.length - 1,
        });
      }).join('');
    }
    el.innerHTML = html;
  } else {
    el.innerHTML = filtered.map(item => {
      const rawIdx = state.watchlist.findIndex(w => w.symbol === item.symbol);
      return renderWatchRowHtml(item, {
        isFirst: rawIdx <= 0,
        isLast: rawIdx >= state.watchlist.length - 1,
      });
    }).join('');
  }

  el.querySelectorAll('[data-watch-sym]').forEach(row => {
    row.addEventListener('click', e => {
      if (e.target.closest('[data-del-sym]') || e.target.closest('[data-move-up]') || e.target.closest('[data-move-down]')) return;
      selectSymbol(row.dataset.watchSym);
    });
  });

  el.querySelectorAll('[data-move-up], [data-move-down]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const sym = btn.dataset.moveUp || btn.dataset.moveDown;
      const dir = btn.dataset.moveUp ? -1 : 1;
      const idx = state.watchlist.findIndex(w => w.symbol === sym);
      if (idx < 0) return;
      const targetIdx = idx + dir;
      if (targetIdx < 0 || targetIdx >= state.watchlist.length) return;
      const tmp = state.watchlist[idx];
      state.watchlist[idx] = state.watchlist[targetIdx];
      state.watchlist[targetIdx] = tmp;
      store.saveWatchlist(state.watchlist);
      renderWatchlist();
      renderQuickSwitchBar();
    });
  });

  el.querySelectorAll('[data-del-sym]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const sym = btn.dataset.delSym;
      state.watchlist = state.watchlist.filter(w => w.symbol !== sym);
      store.saveWatchlist(state.watchlist);
      renderWatchlist();
      renderQuoteHero();
    });
  });
}

function getDisplayWatchlist() {
  const all = state.watchlist || [];
  const filtered = all.filter(item =>
    state.marketFilter === 'ALL' ? true : item.market === state.marketFilter
  );
  if (!filtered.length) return [];

  const sortMode = state.watchSort || 'default';
  if (sortMode !== 'default') {
    return [...filtered].sort((a, b) => {
      const qa = state.quotes[a.symbol];
      const qb = state.quotes[b.symbol];
      const pa = qa?.changePct != null ? Number(qa.changePct) : null;
      const pb = qb?.changePct != null ? Number(qb.changePct) : null;
      if (sortMode === 'chg_desc') return (pb ?? -9999) - (pa ?? -9999);
      if (sortMode === 'chg_asc') return (pa ?? 9999) - (pb ?? 9999);
      if (sortMode === 'hot') {
        const ha = state.hotVolumeSymbols[a.symbol] ? 1 : 0;
        const hb = state.hotVolumeSymbols[b.symbol] ? 1 : 0;
        if (ha !== hb) return hb - ha;
        return Math.abs(pb ?? 0) - Math.abs(pa ?? 0);
      }
      return 0;
    });
  }

  if (state.marketFilter === 'ALL') {
    const order = ['FUTURES', 'TW', 'ETF', 'US'];
    const grouped = [];
    for (const grp of order) {
      grouped.push(...filtered.filter(i => i.market === grp));
    }
    const rest = filtered.filter(i => !order.includes(i.market));
    return grouped.concat(rest);
  }

  return filtered;
}

function stepWatchlistSymbol(delta) {
  const disp = getDisplayWatchlist();
  const list = disp.length ? disp : (state.watchlist || []);
  if (!list.length) return;
  const idx = list.findIndex(w => w.symbol === state.activeSymbol);
  const nextIdx = idx < 0 ? 0 : (idx + delta + list.length) % list.length;
  selectSymbol(list[nextIdx].symbol);
}

function scrollHorizontalCenter(container, target, smooth = false) {
  if (!container || !target) return;
  const cRect = container.getBoundingClientRect();
  const tRect = target.getBoundingClientRect();
  const nextLeft = container.scrollLeft + (tRect.left - cRect.left) - (cRect.width - tRect.width) / 2;
  container.scrollTo({ left: Math.max(0, nextLeft), behavior: smooth ? 'smooth' : 'auto' });
}

let lastQuickSwitchKey = '';
function renderQuickSwitchBar() {
  const el = document.getElementById('quick-switch-bar');
  if (!el) return;
  const disp = getDisplayWatchlist();
  const list = disp.length ? disp : (state.watchlist || []);
  if (!list.length) {
    el.style.display = 'none';
    return;
  }
  const prevScrollLeft = document.getElementById('qs-pills')?.scrollLeft || 0;
  el.style.display = '';
  el.innerHTML = `
    <button type="button" class="qs-nav-btn" id="btn-qs-prev" title="上一檔自選股">◀</button>
    <div class="qs-pills" id="qs-pills">
      ${list.map(w => {
        const q = state.quotes[w.symbol];
        const d = q ? dirClass(q.changePct) : 'flat';
        const active = w.symbol === state.activeSymbol ? 'active' : '';
        const dispName = pickDisplayName(w.symbol, q?.name, w.name).replace(/\s+Common.*$/i, '');
        return `
          <button type="button" class="qs-pill ${active}" data-qs-sym="${escHtml(w.symbol)}">
            <span class="qs-name">${escHtml(dispName)}</span>
            <span class="qs-chg mono text-${d}">${q ? fmtSigned(q.changePct, '%') : '--'}</span>
          </button>
        `;
      }).join('')}
    </div>
    <button type="button" class="qs-nav-btn" id="btn-qs-next" title="下一檔自選股">▶</button>
  `;

  document.getElementById('btn-qs-prev')?.addEventListener('click', () => stepWatchlistSymbol(-1));
  document.getElementById('btn-qs-next')?.addEventListener('click', () => stepWatchlistSymbol(1));
  el.querySelectorAll('[data-qs-sym]').forEach(btn => {
    btn.addEventListener('click', () => selectSymbol(btn.dataset.qsSym));
  });

  const pillsEl = document.getElementById('qs-pills');
  const nextKey = `${state.activeSymbol}|${state.marketFilter}|${state.watchSort}`;
  if (pillsEl) {
    pillsEl.scrollLeft = prevScrollLeft;
    if (nextKey !== lastQuickSwitchKey) {
      lastQuickSwitchKey = nextKey;
      scrollHorizontalCenter(pillsEl, el.querySelector('.qs-pill.active'), false);
    }
  }
}

function renderStickyMiniBar() {
  const el = document.getElementById('sticky-mini-bar');
  if (!el) return;
  const q = state.quotes[state.activeSymbol];
  const watchMeta = state.watchlist.find(w => w.symbol === state.activeSymbol);
  const name = pickDisplayName(state.activeSymbol, q?.name, watchMeta?.name || state.activeSymbol);
  const d = q ? dirClass(q.change) : 'flat';
  const sessClass = q?.session === 'NIGHT' ? 'night' : (q?.session === 'REGULAR' ? 'live' : '');

  el.innerHTML = `
    <button type="button" class="qs-nav-btn" id="btn-mini-prev" title="上一檔">◀</button>
    <div class="sticky-mini-main">
      <span class="sticky-mini-name">${escHtml(name)}</span>
      ${q?.sessionLabel ? `<span class="session-tag ${sessClass}">${escHtml(q.sessionLabel)}</span>` : ''}
      <span class="sticky-mini-price mono text-${d}">${q ? fmtPrice(q.price) : '--'}</span>
      <span class="sticky-mini-chg mono text-${d}">${q ? fmtSigned(q.changePct, '%') : '--'}</span>
    </div>
    <button type="button" class="qs-nav-btn" id="btn-mini-next" title="下一檔">▶</button>
  `;
  document.getElementById('btn-mini-prev')?.addEventListener('click', () => stepWatchlistSymbol(-1));
  document.getElementById('btn-mini-next')?.addEventListener('click', () => stepWatchlistSymbol(1));
  el.querySelector('.sticky-mini-main')?.addEventListener('click', () => {
    if (Date.now() - lastHeroSwipeAt < 400) return;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

function renderQuoteHero() {
  renderQuickSwitchBar();
  renderStickyMiniBar();
  const el = document.getElementById('quote-hero');
  if (!el) return;
  const q = state.quotes[state.activeSymbol];
  const watchMeta = state.watchlist.find(w => w.symbol === state.activeSymbol);
  const name = pickDisplayName(state.activeSymbol, q?.name, watchMeta?.name || state.activeSymbol);
  const d = q ? dirClass(q.change) : 'flat';
  const sessClass = q?.session === 'NIGHT' ? 'night' : (q?.session === 'REGULAR' ? 'live' : '');

  const benchQ = getBenchmarkQuoteForSymbol(state.activeSymbol);
  let rsPct = null;
  if (q?.changePct != null && benchQ?.changePct != null && benchQ.symbol !== state.activeSymbol) {
    rsPct = +(Number(q.changePct) - Number(benchQ.changePct)).toFixed(2);
  }
  const hold = getHoldingSummaryForSymbol(state.activeSymbol);
  const usEarn = state.brokerData?.symbol === state.activeSymbol ? state.brokerData?.usInsights?.earnings : null;
  const showEarnPill = Boolean(usEarn && usEarn.daysUntil != null && usEarn.daysUntil >= 0 && usEarn.daysUntil <= 30);

  el.innerHTML = `
    <div class="quote-identity">
      <div class="quote-top-line">
        <div class="quote-title-row">
          <h1>${escHtml(name)}</h1>
          <span class="mono text-secondary fs-xs">${escHtml(state.activeSymbol)}</span>
          ${q?.sessionLabel ? `<span class="session-tag ${sessClass}">${escHtml(q.sessionLabel)}</span>` : ''}
        </div>
        <div class="quote-actions-row">
          <button class="btn-watch-toggle ${watchMeta ? 'added' : ''}" id="btn-toggle-watch" title="加入/移出自選">
            ${watchMeta ? '★' : '☆'}<span class="act-txt">${watchMeta ? ' 已自選' : ' 自選'}</span>
          </button>
          <button class="btn-ghost" id="btn-quick-alert" title="設定到價警示">🔔<span class="act-txt"> 警示</span></button>
          <button class="btn-ghost" id="btn-quick-portfolio" title="記錄持股">💼<span class="act-txt"> 持股</span></button>
        </div>
      </div>
      <div class="quote-price-row">
        <span class="quote-big-price mono text-${d}">${q ? fmtPrice(q.price) : '--'}</span>
        <span class="quote-change-pill mono ${d}">
          ${q ? `${fmtSigned(q.change)} (${fmtSigned(q.changePct, '%')})` : '--'}
        </span>
        <button type="button" class="btn-ghost mobile-stats-btn" id="btn-toggle-stats">
          ${state.statsExpanded ? '收合 ▴' : '明細 ▾'}
        </button>
      </div>
      ${(rsPct != null || hold || showEarnPill) ? `
        <div class="quote-meta-badges">
          ${rsPct != null ? `<span class="rs-hero-pill mono ${dirClass(rsPct)}" title="相對於 ${escHtml(benchQ.symbol)} 強弱差">${rsPct >= 0 ? '強於大盤' : '弱於大盤'} ${fmtSigned(rsPct, '%')}</span>` : ''}
          ${hold ? `<button type="button" class="hold-hero-pill mono ${dirClass(hold.pnl)}" id="btn-hero-holding" title="點擊查看完整持股損益明細">💼 持倉均價 ${fmtPrice(hold.avgCost)} · ${fmtSigned(hold.pnlPct, '%')}</button>` : ''}
          ${showEarnPill ? `<button type="button" class="earn-hero-pill mono ${usEarn.daysUntil <= 10 ? 'urgent' : ''}" id="btn-hero-earnings" title="預計公布財報與華爾街籌碼明細">📅 財報倒數 ${usEarn.daysUntil}天 (${escHtml(usEarn.dateLabel.slice(5))})</button>` : ''}
        </div>
      ` : ''}
    </div>

    <div class="quote-stats mono ${state.statsExpanded ? '' : 'mobile-collapsed'}">
      <div class="stat-item"><span class="stat-label">開盤</span><span class="stat-val">${q ? fmtPrice(q.open) : '--'}</span></div>
      <div class="stat-item"><span class="stat-label">最高</span><span class="stat-val text-up">${q ? fmtPrice(q.high) : '--'}</span></div>
      <div class="stat-item"><span class="stat-label">最低</span><span class="stat-val text-down">${q ? fmtPrice(q.low) : '--'}</span></div>
      <div class="stat-item"><span class="stat-label">昨收 / 參考</span><span class="stat-val">${q ? fmtPrice(q.prevClose) : '--'}</span></div>
      <div class="stat-item"><span class="stat-label">成交量</span><span class="stat-val">${q ? fmtVol(q.volume) : '--'}</span></div>
      <div class="stat-item"><span class="stat-label">買價</span><span class="stat-val">${q?.bid ? fmtPrice(q.bid) : '--'}</span></div>
      <div class="stat-item"><span class="stat-label">賣價</span><span class="stat-val">${q?.ask ? fmtPrice(q.ask) : '--'}</span></div>
      <div class="stat-item"><span class="stat-label">幣別</span><span class="stat-val">${escHtml(q?.currency || '--')}</span></div>
    </div>
  `;

  document.getElementById('btn-toggle-stats')?.addEventListener('click', () => {
    state.statsExpanded = !state.statsExpanded;
    renderQuoteHero();
  });

  document.getElementById('btn-hero-holding')?.addEventListener('click', () => {
    if (window.innerWidth <= 960) switchMobileTab('portfolio');
    else switchView('portfolio');
  });

  document.getElementById('btn-hero-earnings')?.addEventListener('click', () => {
    switchDetailTab('brokers');
  });

  document.getElementById('btn-toggle-watch')?.addEventListener('click', () => {
    toggleWatchlist(state.activeSymbol, name, q?.market);
  });

  document.getElementById('btn-quick-alert')?.addEventListener('click', () => {
    if (window.innerWidth <= 960) switchMobileTab('alerts');
    else switchView('alerts');
    const symInput = document.getElementById('alert-symbol');
    const targetInput = document.getElementById('alert-target');
    if (symInput) symInput.value = state.activeSymbol;
    if (targetInput && q?.price) targetInput.value = q.price;
  });

  document.getElementById('btn-quick-portfolio')?.addEventListener('click', () => {
    if (window.innerWidth <= 960) switchMobileTab('portfolio');
    else switchView('portfolio');
    const symInput = document.getElementById('pf-symbol');
    const costInput = document.getElementById('pf-cost');
    if (symInput) {
      symInput.value = state.activeSymbol;
      symInput.dataset.resolvedName = name;
    }
    if (costInput && q?.price) costInput.value = q.price;
    document.getElementById('pf-qty')?.focus();
  });
}

function renderEventBanner() {
  renderUnifiedNoticeStrip();
}

function renderChartStatus(msg) {
  const el = document.getElementById('chart-legend');
  if (el) el.innerHTML = `<span class="text-secondary">${escHtml(msg)}</span>`;
}

function renderChartNote(msg) {
  const el = document.getElementById('chart-note');
  if (!el) return;
  if (!msg) {
    el.style.display = 'none';
    return;
  }
  el.textContent = msg;
  el.style.display = 'block';
}

function renderChartLegend(point) {
  const el = document.getElementById('chart-legend');
  if (!el) return;
  const bars = state.history?.bars || [];
  if (!bars.length) {
    el.innerHTML = '<span class="text-muted">尚無 K 線數據</span>';
    return;
  }

  const lastBar = bars[bars.length - 1];
  const lastInd = arr => (arr && arr.length ? arr[arr.length - 1].value : null);

  const p = point || {
    time: '最新',
    open: lastBar.open,
    high: lastBar.high,
    low: lastBar.low,
    close: lastBar.close,
    volume: lastBar.volume,
    ma5: lastInd(state.indicators?.ma5),
    ma20: lastInd(state.indicators?.ma20),
    ma60: lastInd(state.indicators?.ma60),
    vwap: lastInd(state.indicators?.vwap),
  };

  el.innerHTML = `
    <span class="text-muted">${escHtml(p.time)}</span>
    <span>開 <b>${fmtPrice(p.open)}</b></span>
    <span>高 <b class="text-up">${fmtPrice(p.high)}</b></span>
    <span>低 <b class="text-down">${fmtPrice(p.low)}</b></span>
    <span>收 <b>${fmtPrice(p.close)}</b></span>
    <span>量 <b>${fmtVol(p.volume)}</b></span>
    ${p.vwap != null ? `<span style="color:#C084FC">VWAP ${fmtPrice(p.vwap)}</span>` : ''}
    ${p.ma5 != null ? `<span style="color:#F59E0B">MA5 ${fmtPrice(p.ma5)}</span>` : ''}
    ${p.ma20 != null ? `<span style="color:#38BDF8">月線(MA20) ${fmtPrice(p.ma20)}</span>` : ''}
    ${p.ma60 != null ? `<span style="color:#E2E8F0">季線(MA60) ${fmtPrice(p.ma60)}</span>` : ''}
  `;

  const rsiVal = lastInd(state.indicators?.rsi);
  const difVal = lastInd(state.indicators?.macd?.dif);
  const deaVal = lastInd(state.indicators?.macd?.dea);
  const histVal = lastInd(state.indicators?.macd?.hist);

  const rsiLbl = document.getElementById('label-rsi');
  if (rsiLbl) rsiLbl.textContent = rsiVal != null ? `RSI(14)  ${rsiVal}` : 'RSI(14)';

  const macdLbl = document.getElementById('label-macd');
  if (macdLbl) {
    macdLbl.textContent = difVal != null
      ? `MACD(12,26,9)  DIF ${difVal}  DEA ${deaVal ?? '--'}  OSC ${histVal ?? '--'}`
      : 'MACD(12, 26, 9)';
  }
}

const rrDraftBySymbol = {};

function renderAdvisorPanel() {
  const el = document.getElementById('dtab-advisor');
  if (!el) return;
  if (document.activeElement && document.activeElement.closest('#rr-calc-box')) return;
  const wasDetailsOpen = !!el.querySelector('details.advisor-details')?.open;

  const sig = state.signal;
  if (!sig || !sig.ready) {
    el.innerHTML = `<div class="empty-state">${escHtml(sig?.summary || '載入五維度決策與技術共振分析中...')}</div>`;
    return;
  }

  const sym = state.activeSymbol;
  const res = computeActiveResonance();
  const m = res.metrics || {};
  const pct = Math.max(2, Math.min(98, ((res.compositeScore + 100) / 200) * 100));

  const toneDot = t => {
    const cls = t === 'bull' ? 'bull' : t === 'bear' ? 'bear' : 'neutral';
    return `<span class="tone-dot ${cls}" aria-hidden="true"></span>`;
  };
  const toneCls = t => (t === 'bull' ? 'up' : t === 'bear' ? 'down' : 'flat');

  const isTw = isTwStockSymbol(sym);
  const isFut = sym.includes(':');
  const defaultBudget = isTw ? 10000 : isFut ? 20000 : 500;
  const draft = rrDraftBySymbol[sym] || {
    entry: m.price ?? sig.levels?.support ?? 100,
    stop: sig.levels?.stopLoss ?? (m.price ? +(m.price * 0.96).toFixed(2) : 95),
    target: sig.levels?.resistance ?? (m.price ? +(m.price * 1.06).toFixed(2) : 108),
    riskBudget: defaultBudget,
  };

  el.innerHTML = `
    <div class="advisor-wrap">
      <!-- 1. 3-Second 5D Resonance Conclusion Card -->
      <div class="section-block cat-purple">
        <div class="section-block-head">
          <span class="section-block-title">🧭 五維度多空共振總評</span>
          <span class="section-major-tag">${res.bullCount}/5 偏多 · ${res.bearCount}/5 偏空</span>
        </div>
        <div class="section-block-body">
          <div class="advisor-summary-box">
            <div class="rating-row">
              <span class="rating-badge ${res.tone}">${escHtml(res.rating)}</span>
              <span class="mono rating-score">${res.compositeScore > 0 ? '+' : ''}${res.compositeScore}</span>
            </div>
            <div class="score-bar-track" title="五維度共振分數 -100 ~ +100">
              <div class="score-bar-thumb" style="left:${pct}%"></div>
            </div>
            <p class="advisor-summary-text">${escHtml(res.actionAdvice)}</p>

            <div class="res-chips-grid">
              ${res.dimensions.map(d => `
                <div class="res-chip ${d.tone}">
                  <div class="res-chip-top">
                    <span>${d.icon} ${escHtml(d.name)}</span>
                    <span class="res-chip-status">${toneDot(d.tone)}${escHtml(d.status)}</span>
                  </div>
                  <div class="res-chip-sub mono">${escHtml(d.headline)}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>

      <!-- 2. Positioning Metrics (VWAP + MA20 Bias + 52W Range + RS) -->
      <div class="section-block cat-blue">
        <div class="section-block-head">
          <span class="section-block-title">📐 均價・位階與強弱定位</span>
          <span class="section-major-tag">週期 ${escHtml(state.interval)}</span>
        </div>
        <div class="section-block-body">
          <div class="pos-metrics-grid mono">
            <div class="ob-metric-card">
              <div class="ob-metric-label">盤中均價 (VWAP)</div>
              <div class="ob-metric-val">${m.vwap != null ? fmtPrice(m.vwap) : '--'}</div>
              <div class="ob-metric-sub ${m.vwapDiffPct != null ? `text-${dirClass(m.vwapDiffPct)}` : ''}">
                ${m.vwapDiffPct != null ? `現價 ${fmtSigned(m.vwapDiffPct, '%')}（${m.vwapDiffPct >= 0 ? '站穩均價' : '低於均價'}）` : '等待盤中量價'}
              </div>
            </div>

            <div class="ob-metric-card">
              <div class="ob-metric-label">月線 / 季線乖離率</div>
              <div class="ob-metric-val ${m.ma20BiasPct != null ? `text-${dirClass(m.ma20BiasPct)}` : ''}">
                ${m.ma20BiasPct != null ? fmtSigned(m.ma20BiasPct, '%') : '--'}
              </div>
              <div class="ob-metric-sub">
                ${m.dailyMa20 ? `月線 ${fmtPrice(m.dailyMa20)}` : '--'}
                ${m.ma60BiasPct != null ? ` · 季線 ${fmtSigned(m.ma60BiasPct, '%')}` : ''}
              </div>
            </div>

            <div class="ob-metric-card">
              <div class="ob-metric-label">52 週價格位階</div>
              <div class="ob-metric-val">${m.week52PosPct != null ? `${m.week52PosPct}%` : '--'}</div>
              ${m.week52PosPct != null ? `
                <div class="w52-track">
                  <div class="w52-fill" style="width:${m.week52PosPct}%"></div>
                  <div class="w52-dot" style="left:${m.week52PosPct}%"></div>
                </div>
                <div class="ob-metric-sub">${fmtPrice(m.week52Low)} ~ ${fmtPrice(m.week52High)}</div>
              ` : `<div class="ob-metric-sub">期貨/指數無 52 週區間</div>`}
            </div>

            <div class="ob-metric-card">
              <div class="ob-metric-label">相對大盤強弱 (RS)</div>
              <div class="ob-metric-val ${m.rsPct != null ? `text-${dirClass(m.rsPct)}` : ''}">
                ${m.rsPct != null ? fmtSigned(m.rsPct, '%') : '--'}
              </div>
              <div class="ob-metric-sub">
                ${m.rsPct != null ? `對比 ${escHtml(m.benchmarkSymbol)}（${m.rsPct >= 0 ? '領先抗跌' : '弱於大盤'}）` : '大盤基準標的本身'}
              </div>
            </div>
          </div>

          ${sig.levels ? `
            <div class="levels-grid mono">
              <div class="level-cell">
                <div class="level-label">參考支撐</div>
                <div class="level-val text-down">${fmtPrice(sig.levels.support)}</div>
                <button type="button" class="level-alert-btn" data-qalert="${sig.levels.support}" data-qcond="below" data-qnote="觸及支撐">🔔 設警示</button>
              </div>
              <div class="level-cell">
                <div class="level-label">參考壓力</div>
                <div class="level-val text-up">${fmtPrice(sig.levels.resistance)}</div>
                <button type="button" class="level-alert-btn" data-qalert="${sig.levels.resistance}" data-qcond="above" data-qnote="突破壓力">🔔 設警示</button>
              </div>
              <div class="level-cell">
                <div class="level-label">ATR 停損</div>
                <div class="level-val" style="color:var(--amber)">${fmtPrice(sig.levels.stopLoss)}</div>
                <button type="button" class="level-alert-btn" data-qalert="${sig.levels.stopLoss}" data-qcond="${sig.score >= 0 ? 'below' : 'above'}" data-qnote="ATR停損">🔔 設停損</button>
              </div>
            </div>
          ` : ''}
        </div>
      </div>

      <!-- 3. Risk/Reward & Position Size Calculator -->
      <div class="section-block cat-amber" id="rr-calc-box">
        <div class="section-block-head">
          <span class="section-block-title">⚖️ 風報比 & 單筆停損試算</span>
          <span class="section-major-tag">${isTw ? '台股張數' : isFut ? '期貨口數' : '美股股數'}</span>
        </div>
        <div class="section-block-body">
          <div class="rr-calc-card mono">
            <div class="rr-inputs-grid">
              <label class="rr-field">
                <span>預計進場價</span>
                <input type="number" step="any" inputmode="decimal" class="form-input" id="rr-entry" value="${escHtml(draft.entry)}" />
              </label>
              <label class="rr-field">
                <span>防守停損價</span>
                <input type="number" step="any" inputmode="decimal" class="form-input" id="rr-stop" value="${escHtml(draft.stop)}" />
              </label>
              <label class="rr-field">
                <span>目標獲利價</span>
                <input type="number" step="any" inputmode="decimal" class="form-input" id="rr-target" value="${escHtml(draft.target)}" />
              </label>
              <label class="rr-field">
                <span>願意承擔最大虧損 (${isTw || isFut ? 'TWD' : 'USD'})</span>
                <input type="number" step="any" inputmode="decimal" class="form-input" id="rr-budget" value="${escHtml(draft.riskBudget)}" />
              </label>
            </div>
            <div class="rr-results-bar" id="rr-results-bar"></div>
          </div>
        </div>
      </div>

      <!-- 4. Collapsible Deep Details -->
      <details class="advisor-details" ${wasDetailsOpen ? 'open' : ''}>
        <summary class="advisor-details-summary">📋 展開五維度詳細推論與 K 線技術因子（${res.dimensions.length + sig.factors.length} 項）</summary>
        <div class="advisor-details-body">
          <div class="factors-list">
            ${res.dimensions.map(d => `
              <div class="factor-card">
                <div class="factor-top">
                  <span>${d.icon} ${escHtml(d.name)}</span>
                  <span class="factor-tag ${d.tone}">${escHtml(d.status)} (${d.score > 0 ? '+' : ''}${d.score})</span>
                </div>
                <div class="factor-detail">${escHtml(d.detail)}</div>
              </div>
            `).join('')}
            ${sig.factors.map(f => {
              const tagCls = f.status === '偏多' ? 'bull' : (f.status === '偏空' ? 'bear' : 'neutral');
              return `
                <div class="factor-card">
                  <div class="factor-top">
                    <span>🧩 ${escHtml(f.name)}</span>
                    <span class="factor-tag ${tagCls}">${escHtml(f.status)} (${f.score > 0 ? '+' : ''}${f.score})</span>
                  </div>
                  <div class="factor-detail">${escHtml(f.detail)}</div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </details>

      <div class="disclaimer">免責聲明：五維度多空共振由多週期趨勢、VWAP 均價、法人籌碼、52 週位階及公開新聞即時運算（K線週期：${escHtml(state.interval)}），僅供分析輔助參考，不構成任何投資買賣建議。</div>
    </div>
  `;

  el.querySelectorAll('[data-qalert]').forEach(btn => {
    btn.addEventListener('click', () => {
      createQuickPriceAlert(sym, btn.dataset.qalert, btn.dataset.qcond, btn.dataset.qnote);
    });
  });

  const updateRrCalc = () => {
    const entry = Number(document.getElementById('rr-entry')?.value);
    const stop = Number(document.getElementById('rr-stop')?.value);
    const target = Number(document.getElementById('rr-target')?.value);
    const budget = Number(document.getElementById('rr-budget')?.value);
    rrDraftBySymbol[sym] = { entry, stop, target, riskBudget: budget };

    const outEl = document.getElementById('rr-results-bar');
    if (!outEl) return;

    const riskPerUnit = Math.abs(entry - stop);
    const rewardPerUnit = Math.abs(target - entry);
    if (!Number.isFinite(entry) || entry <= 0 || riskPerUnit <= 0 || rewardPerUnit <= 0) {
      outEl.innerHTML = `<span class="text-muted">請輸入有效的進場、停損與目標價位</span>`;
      return;
    }

    const rrRatio = +(rewardPerUnit / riskPerUnit).toFixed(2);
    const riskPct = +((riskPerUnit / entry) * 100).toFixed(2);
    const rewardPct = +((rewardPerUnit / entry) * 100).toFixed(2);
    const rrTone = rrRatio >= 2 ? 'up' : rrRatio >= 1.2 ? 'flat' : 'down';

    let sizeTxt = '--';
    if (Number.isFinite(budget) && budget > 0) {
      if (isTw) {
        const lots = Math.floor(budget / (riskPerUnit * 1000));
        const oddShares = Math.floor(budget / riskPerUnit);
        sizeTxt = lots >= 1 ? `${lots} 張 (${(lots * 1000).toLocaleString()} 股)` : `${oddShares} 股 (零股)`;
      } else if (isFut) {
        const mult = FUTURES_MULTIPLIER[sym] || 200;
        const contracts = Math.floor(budget / (riskPerUnit * mult));
        sizeTxt = `${contracts} 口 (${(riskPerUnit * mult).toLocaleString()} 元/口)`;
      } else {
        const shares = Math.floor(budget / riskPerUnit);
        sizeTxt = `${shares.toLocaleString()} 股`;
      }
    }

    outEl.innerHTML = `
      <div class="rr-stat">
        <span class="rr-stat-lbl">風報比 (R:R)</span>
        <b class="rr-stat-val text-${rrTone}">1 : ${rrRatio}</b>
      </div>
      <div class="rr-stat">
        <span class="rr-stat-lbl">停損距離 / 潛在空間</span>
        <b>-${riskPct}% / <span class="text-up">+${rewardPct}%</span></b>
      </div>
      <div class="rr-stat">
        <span class="rr-stat-lbl">風險控管上限試算</span>
        <b style="color:var(--accent)">${escHtml(sizeTxt)}</b>
      </div>
      <button type="button" class="rr-pair-btn" id="btn-rr-pair-alert">🔔 一鍵設定停損 (${fmtPrice(stop)}) ＋ 停利 (${fmtPrice(target)}) 雙警示</button>
    `;

    document.getElementById('btn-rr-pair-alert')?.addEventListener('click', () => {
      const isShortPlan = stop > entry && target < entry;
      const r1 = createQuickPriceAlert(sym, stop, isShortPlan ? 'above' : 'below', '風報比停損', true);
      const r2 = createQuickPriceAlert(sym, target, isShortPlan ? 'below' : 'above', '風報比停利', true);
      if (r1 || r2) {
        showToast(
          '🔔 已建立停損＋停利雙警示',
          `停損 ${fmtPrice(stop)} ／ 停利 ${fmtPrice(target)} 已加入即時監控`,
          'info'
        );
      } else {
        showToast('警示已存在', `停損 ${fmtPrice(stop)} 與停利 ${fmtPrice(target)} 均已設定`, 'info');
      }
    });
  };

  ['rr-entry', 'rr-stop', 'rr-target', 'rr-budget'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateRrCalc);
  });
  updateRrCalc();
}

// Sub-Tab 3: Earnings Call / Investor Conference Summary (法說會重點整理)
function renderEarningsPanel() {
  const el = document.getElementById('dtab-earnings');
  if (!el) return;

  const data = state.earningsData;
  if (state.loadingEarnings && !data) {
    el.innerHTML = `<div class="empty-state">正在即時整理法說會重點、財測展望、毛利率與資本支出資訊...</div>`;
    return;
  }

  const grouped = data?.grouped || [];
  const briefings = data?.briefings || [];

  el.innerHTML = `
    <div class="news-section">
      <div class="section-block cat-green">
        <div class="section-block-head">
          <span class="section-block-title">🎙️ 法說會核心重點分類</span>
          <button type="button" class="btn-ghost" id="btn-reload-earnings">🔄 重新整理</button>
        </div>
        <div class="section-block-body">
          ${grouped.length ? `
            <div class="earnings-topics-grid">
              ${grouped.map(g => `
                <div class="earnings-topic-card">
                  <div class="earnings-topic-head">
                    <span>${g.icon} ${escHtml(g.label)}</span>
                    <span class="badge-count">${g.items.length}</span>
                  </div>
                  ${g.items.map(item => `
                    <a class="earnings-bullet" href="${escHtml(item.link)}" target="_blank" rel="noopener noreferrer">
                      <div class="earnings-bullet-title">${escHtml(item.title)}</div>
                      <div class="earnings-bullet-meta">
                        <span>${escHtml(item.source)}</span>
                        <span class="mono">${escHtml(fmtRelTime(item.timestamp))} · 原文 ↗</span>
                      </div>
                    </a>
                  `).join('')}
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="empty-state sub-empty">
              近期暫無此標的之法說會重點整理報導，可切換其他個股或點擊「重新整理」。
            </div>
          `}
        </div>
      </div>

      ${briefings.length ? `
        <div class="section-block cat-blue">
          <div class="section-block-head">
            <span class="section-block-title">📑 完整法說會 / 財報會議報導</span>
            <span class="section-major-tag">共 ${briefings.length} 篇</span>
          </div>
          <div class="section-block-body">
            <div class="news-list">
              ${briefings.map(item => `
                <a class="news-item" href="${escHtml(item.link)}" target="_blank" rel="noopener noreferrer">
                  <div style="flex:1;min-width:0">
                    <div class="news-title">${escHtml(item.title)}</div>
                    <div class="news-meta">
                      <span class="session-tag">${item.topic.icon} ${escHtml(item.topic.label)}</span>
                      ${item.sentiment ? `<span class="impact-chip ${item.sentiment.impact}">${escHtml(item.sentiment.tag)}</span>` : ''}
                      <span>${escHtml(item.source)}</span>
                      <span class="mono">${escHtml(fmtRelTime(item.timestamp))}</span>
                    </div>
                  </div>
                  <span class="news-link-btn">看整理 ↗</span>
                </a>
              `).join('')}
            </div>
          </div>
        </div>
      ` : ''}
    </div>
  `;

  document.getElementById('btn-reload-earnings')?.addEventListener('click', () => fetchEarnings(state.activeSymbol, true));
}

// Sub-Tab 4: News Links & Major Price-Impacting Events
let lastNewsRenderFp = '';
function renderNewsPanel(force = false) {
  const el = document.getElementById('dtab-news');
  if (!el) return;

  const marketEvents = detectMarketEvents();
  const newsData = state.newsData;

  const newsEvents = newsData?.majorEvents || [];
  const allNews = newsData?.news || [];
  const fp = JSON.stringify([
    state.activeSymbol,
    !!state.loadingNews,
    newsData?.timestamp || 0,
    allNews.length,
    marketEvents.map(e => `${e.tag}:${e.title}`),
    newsData?.error || '',
  ]);
  if (!force && fp === lastNewsRenderFp && el.childElementCount > 0) {
    return;
  }

  if (state.loadingNews && !newsData) {
    lastNewsRenderFp = fp;
    el.innerHTML = `<div class="empty-state">正在即時抓取相關財經新聞與重大事件分析...</div>`;
    return;
  }

  lastNewsRenderFp = fp;
  el.innerHTML = `
    <div class="news-section">
      <div class="section-block cat-rose">
        <div class="section-block-head">
          <span class="section-block-title">⚡ 影響股價重大事件告知</span>
          <span class="badge-count">${marketEvents.length + newsEvents.length}</span>
        </div>
        <div class="section-block-body">
          ${(marketEvents.length || newsEvents.length) ? `
            <div class="event-cards-grid">
              ${marketEvents.map(ev => `
                <div class="event-card ${ev.impact}">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                    <span class="impact-chip ${ev.impact}">${escHtml(ev.impactLabel)} · ${escHtml(ev.tag)}</span>
                    <span class="mono text-muted fs-xs">即時盤面</span>
                  </div>
                  <div class="card-title-md">${escHtml(ev.title)}</div>
                  <div class="card-desc-sm">${escHtml(ev.detail)}</div>
                </div>
              `).join('')}

              ${newsEvents.map(item => `
                <a class="event-card ${item.event.impact}" href="${escHtml(item.link)}" target="_blank" rel="noopener noreferrer">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                    <span class="impact-chip ${item.event.impact}">${escHtml(item.event.impactLabel)} · ${escHtml(item.event.tag)}</span>
                    <span class="mono text-muted fs-xs">${escHtml(fmtRelTime(item.timestamp))}</span>
                  </div>
                  <div class="card-title-md">${escHtml(item.title)}</div>
                  <div class="card-desc-sm" style="color:var(--accent);display:flex;align-items:center;justify-content:space-between">
                    <span class="text-muted">${escHtml(item.source)}</span>
                    <span>閱讀來源 ↗</span>
                  </div>
                </a>
              `).join('')}
            </div>
          ` : `
            <div class="empty-state sub-empty">
              目前未偵測到急漲急跌、爆量或重大利多/利空新聞事件，盤勢相對平穩。
            </div>
          `}
        </div>
      </div>

      <div class="section-block cat-green">
        <div class="section-block-head">
          <span class="section-block-title">📰 最新相關財經新聞</span>
          <button type="button" class="btn-ghost" id="btn-reload-news">🔄 重新整理</button>
        </div>
        <div class="section-block-body">
          ${allNews.length ? `
            <div class="news-list">
              ${allNews.map(item => `
                <a class="news-item" href="${escHtml(item.link)}" target="_blank" rel="noopener noreferrer">
                  <div style="flex:1;min-width:0">
                    <div class="news-title">${escHtml(item.title)}</div>
                    <div class="news-meta">
                      ${item.event ? `<span class="impact-chip ${item.event.impact}">${escHtml(item.event.tag)}</span>` : ''}
                      <span>${escHtml(item.source)}</span>
                      <span class="mono">${escHtml(fmtRelTime(item.timestamp))}</span>
                    </div>
                  </div>
                  <span class="news-link-btn">開啟新聞 ↗</span>
                </a>
              `).join('')}
            </div>
          ` : `
            <div class="empty-state sub-empty">
              暫無相關新聞，請點擊「重新整理」再試。
            </div>
          `}
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-reload-news')?.addEventListener('click', () => fetchNews(state.activeSymbol, true));
}

// =========================================================================
// View 2: Price Alerts (Form mounted ONCE so live quote refreshes NEVER wipe inputs!)
// =========================================================================
function mountAlertsView() {
  const el = document.getElementById('view-alerts');
  if (!el) return;
  alertsViewMounted = true;

  el.innerHTML = `
    <div class="two-col-view">
      <div class="panel section-block cat-rose">
        <div class="section-block-head">
          <div class="section-block-title">🔔 新增到價警示</div>
          <button class="btn-ghost" id="btn-sound-toggle" type="button"></button>
        </div>
        <form class="form-body" id="alert-form">
          <div class="form-row">
            <label class="form-label" for="alert-symbol">股票 / 期貨（可輸中文股名或代號）</label>
            <div class="ac-wrap">
              <input class="form-input" id="alert-symbol" placeholder="如 台積電、2330、NVDA、TXF:NIGHT" value="${escHtml(state.activeSymbol)}" autocomplete="off" required />
              <div class="ac-dropdown" id="alert-ac-dropdown" style="display:none"></div>
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-row">
              <label class="form-label" for="alert-condition">觸發條件</label>
              <select class="form-select" id="alert-condition">
                <option value="above">價格高於等於 (≥)</option>
                <option value="below">價格低於等於 (≤)</option>
                <option value="change_pct">單日漲跌幅超過 (±%)</option>
              </select>
            </div>
            <div class="form-row">
              <label class="form-label" for="alert-target">目標價 / 百分比</label>
              <input class="form-input mono" id="alert-target" type="number" step="any" inputmode="decimal" placeholder="例如 2300" value="${state.quotes[state.activeSymbol]?.price ?? ''}" required />
            </div>
          </div>
          <div class="form-row">
            <label class="form-label" for="alert-note">備註（選填）</label>
            <input class="form-input" id="alert-note" placeholder="例如：突破關鍵壓力、停利提醒" />
          </div>
          <button type="submit" class="btn-primary">建立監控警示</button>
          <div id="alert-notif-row" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:4px;flex-wrap:wrap"></div>
        </form>
      </div>

      <div style="display:flex;flex-direction:column;gap:18px">
        <div class="panel section-block cat-amber">
          <div class="section-block-head">
            <div class="section-block-title">📋 監控中警示清單</div>
            <span class="section-major-tag">監控中 <span id="alerts-active-count">0</span> 筆</span>
          </div>
          <div class="table-wrap" id="alerts-list-wrap"></div>
        </div>

        <div class="panel section-block cat-purple">
          <div class="section-block-head">
            <div class="section-block-title">📜 近期觸發紀錄</div>
            <button class="btn-ghost" id="btn-clear-logs" type="button" style="display:none">清除紀錄</button>
          </div>
          <div id="alerts-logs-wrap"></div>
        </div>
      </div>
    </div>
  `;

  attachSymbolAutocomplete(
    document.getElementById('alert-symbol'),
    document.getElementById('alert-ac-dropdown'),
    sym => {
      const q = state.quotes[sym];
      if (q?.price) document.getElementById('alert-target').value = q.price;
    }
  );

  document.getElementById('btn-sound-toggle').addEventListener('click', () => {
    state.settings.soundEnabled = !state.settings.soundEnabled;
    store.saveSettings(state.settings);
    if (state.settings.soundEnabled) playAlertChime();
    updateAlertsData();
  });

  document.getElementById('btn-clear-logs').addEventListener('click', () => {
    state.alertLogs = [];
    store.saveAlertLogs([]);
    updateAlertsData();
  });

  document.getElementById('alert-form').addEventListener('submit', async e => {
    e.preventDefault();
    const symInput = document.getElementById('alert-symbol');
    const targetInput = document.getElementById('alert-target');
    const noteInput = document.getElementById('alert-note');
    const condition = document.getElementById('alert-condition').value;
    const target = Number(targetInput.value);

    if (!symInput.value.trim() || !Number.isFinite(target)) {
      showToast('輸入錯誤', '請輸入有效的標的與目標數值', 'alert');
      return;
    }

    const resolved = await resolveUserSymbolInput(symInput.value);
    if (!resolved) return;

    state.alerts.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      symbol: resolved.symbol,
      name: symInput.dataset.resolvedName || resolved.name,
      condition,
      target,
      note: noteInput.value.trim(),
      active: true,
      createdAt: new Date().toISOString(),
    });
    store.saveAlerts(state.alerts);
    updateAlertBadge();
    noteInput.value = '';
    showToast('已建立警示', `${resolved.name} (${resolved.symbol}) 目標 ${target}`, 'info');
    updateAlertsData();
    fetchQuotes();
  });
}

function updateAlertsData() {
  if (!alertsViewMounted) return;

  const soundBtn = document.getElementById('btn-sound-toggle');
  if (soundBtn) soundBtn.textContent = state.settings.soundEnabled ? '🔔 音效開' : '🔇 靜音';

  const notifRow = document.getElementById('alert-notif-row');
  if (notifRow) {
    const notifStatus = 'Notification' in window ? Notification.permission : 'unsupported';
    notifRow.innerHTML = `
      <span class="text-muted" style="font-size:13px">瀏覽器推播通知：${notifStatus === 'granted' ? '已啟用' : notifStatus === 'denied' ? '已封鎖' : '未開啟'}</span>
      ${notifStatus !== 'granted' && notifStatus !== 'unsupported'
        ? `<button type="button" class="btn-ghost" id="btn-req-notif">開啟系統推播</button>`
        : ''}
    `;
    document.getElementById('btn-req-notif')?.addEventListener('click', async () => {
      await requestNotificationPermission();
      updateAlertsData();
    });
  }

  const activeCnt = document.getElementById('alerts-active-count');
  if (activeCnt) activeCnt.textContent = String(state.alerts.filter(a => a.active).length);

  const listWrap = document.getElementById('alerts-list-wrap');
  if (listWrap) {
    listWrap.innerHTML = state.alerts.length
      ? `
        <table class="data-table">
          <thead>
            <tr>
              <th>標的</th>
              <th>條件</th>
              <th class="num-col">目標值</th>
              <th class="num-col">現價</th>
              <th>狀態</th>
              <th class="num-col">操作</th>
            </tr>
          </thead>
          <tbody>
            ${state.alerts.map(a => {
              const q = state.quotes[a.symbol];
              const condLabel = a.condition === 'above' ? '價格 ≥' : a.condition === 'below' ? '價格 ≤' : '漲跌幅 ≥ ±';
              return `
                <tr>
                  <td style="cursor:pointer" data-alert-jump="${escHtml(a.symbol)}">
                    <div style="font-weight:700">${escHtml(q?.name || a.name || a.symbol)}</div>
                    <div class="mono text-muted" style="font-size:12px">${escHtml(a.symbol)}${a.note ? ` · ${escHtml(a.note)}` : ''}</div>
                  </td>
                  <td>${condLabel}</td>
                  <td class="num-col mono">${fmtPrice(a.target)}${a.condition === 'change_pct' ? '%' : ''}</td>
                  <td class="num-col mono">${q ? fmtPrice(q.price) : '--'}</td>
                  <td><span class="session-tag ${a.active ? 'live' : 'night'}">${a.active ? '監控中' : '已觸發'}</span></td>
                  <td class="num-col">
                    ${!a.active ? `<button class="btn-ghost" data-rearm="${escHtml(a.id)}">重啟</button>` : ''}
                    <button class="btn-danger-ghost" data-del-alert="${escHtml(a.id)}">刪除</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      `
      : `<div class="empty-state">尚未設定任何到價警示。左側表單可快速建立即時監控提醒。</div>`;

    listWrap.querySelectorAll('[data-alert-jump]').forEach(td => {
      td.addEventListener('click', () => selectSymbol(td.dataset.alertJump));
    });

    listWrap.querySelectorAll('[data-rearm]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = state.alerts.find(a => a.id === btn.dataset.rearm);
        if (target) {
          target.active = true;
          store.saveAlerts(state.alerts);
          updateAlertBadge();
          updateAlertsData();
        }
      });
    });

    listWrap.querySelectorAll('[data-del-alert]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.alerts = state.alerts.filter(a => a.id !== btn.dataset.delAlert);
        store.saveAlerts(state.alerts);
        updateAlertBadge();
        updateAlertsData();
      });
    });
  }

  const clearBtn = document.getElementById('btn-clear-logs');
  if (clearBtn) clearBtn.style.display = state.alertLogs.length ? '' : 'none';

  const logsWrap = document.getElementById('alerts-logs-wrap');
  if (logsWrap) {
    logsWrap.innerHTML = state.alertLogs.length
      ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>時間</th><th>標的</th><th>觸發內容</th></tr></thead>
            <tbody>
              ${state.alertLogs.slice(0, 15).map(log => `
                <tr>
                  <td class="mono text-muted">${escHtml(log.time)}</td>
                  <td style="font-weight:700">${escHtml(log.name)} <span class="mono text-muted">${escHtml(log.symbol)}</span></td>
                  <td>${escHtml(log.message)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `
      : `<div class="empty-state">目前尚無觸發紀錄。</div>`;
  }
}

// =========================================================================
// View 3: Portfolio & P&L (Form mounted ONCE — typing is NEVER interrupted!)
// =========================================================================
function mountPortfolioView() {
  const el = document.getElementById('view-portfolio');
  if (!el) return;
  portfolioViewMounted = true;
  const fx = getEffectiveUsdTwd();

  el.innerHTML = `
    <div class="section-block cat-green" style="margin-bottom:18px">
      <div class="section-block-head">
        <span class="section-block-title">💰 資產與損益總覽</span>
        <span class="section-major-tag">即時換算</span>
      </div>
      <div class="section-block-body">
        <div class="kpi-grid" id="portfolio-kpis" style="margin-bottom:0"></div>
      </div>
    </div>

    <div class="two-col-view">
      <div class="panel section-block cat-blue">
        <div class="section-block-head">
          <div class="section-block-title" id="pf-form-title">➕ 新增持股 / 期貨部位</div>
          <button type="button" class="btn-ghost" id="btn-pf-cancel-edit" style="display:none">取消編輯</button>
        </div>
        <form class="form-body" id="portfolio-form">
          <div class="form-row">
            <label class="form-label" for="pf-symbol">個股 / 期貨（可輸中文股名或代號，如 台積電、2330、NVDA）</label>
            <div class="ac-wrap">
              <input class="form-input" id="pf-symbol" placeholder="輸入中文股名或代號（如 2330、台積電、NVDA）" autocomplete="off" required />
              <div class="ac-dropdown" id="pf-ac-dropdown" style="display:none"></div>
            </div>
            <div class="form-hint-row">
              <span id="pf-symbol-hint">選擇股票後會自動帶入現價參考</span>
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-row">
              <label class="form-label" for="pf-side">方向</label>
              <select class="form-select" id="pf-side">
                <option value="LONG">做多 (買進)</option>
                <option value="SHORT">做空 (期貨/放空)</option>
              </select>
            </div>
            <div class="form-row">
              <label class="form-label" for="pf-qty">股數 / 口數</label>
              <input class="form-input mono" id="pf-qty" type="number" step="any" min="0.0001" inputmode="decimal" placeholder="1000 或 1" required />
            </div>
          </div>
          <div class="form-row">
            <label class="form-label" for="pf-cost">平均成交均價</label>
            <input class="form-input mono" id="pf-cost" type="number" step="any" min="0.0001" inputmode="decimal" placeholder="例如 1050" required />
          </div>
          <button type="submit" class="btn-primary" id="btn-pf-submit">加入持股部位</button>
          <div style="border-top:1px solid var(--border);padding-top:14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <div class="text-secondary fs-sm" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span>USD/TWD</span>
              <input id="input-fx" class="form-input mono" type="number" step="0.05" value="${fx}" style="width:88px;padding:7px 9px" />
              <button type="button" class="btn-ghost ${state.settings.fxAuto !== false ? 'active' : ''}" id="btn-fx-auto" style="padding:5px 8px;font-size:12px">${state.settings.fxAuto !== false ? '✓ 即時匯率' : '🔄 同步即時'}</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn-ghost" id="btn-copy-sync-pf">📱 跨裝置同步</button>
              <button type="button" class="btn-ghost" id="btn-export-backup">匯出備份</button>
              <label class="btn-ghost" style="cursor:pointer">
                匯入備份
                <input type="file" id="input-import-backup" accept=".json" style="display:none" />
              </label>
            </div>
          </div>
        </form>
      </div>

      <div class="panel section-block cat-purple">
        <div class="section-block-head">
          <div class="section-block-title">📑 持股損益明細</div>
          <span class="section-major-tag">部位列表</span>
        </div>
        <div class="table-wrap" id="portfolio-table-wrap"></div>
      </div>
    </div>
  `;

  const symInput = document.getElementById('pf-symbol');
  const costInput = document.getElementById('pf-cost');
  const hintEl = document.getElementById('pf-symbol-hint');

  attachSymbolAutocomplete(
    symInput,
    document.getElementById('pf-ac-dropdown'),
    async (sym, name) => {
      hintEl.textContent = `已選取：${name} (${sym})`;
      let q = state.quotes[sym];
      if (!q) {
        try {
          const data = await fetchLiveJson(`/api/quote?symbols=${encodeURIComponent(sym)}`);
          if (data?.quotes?.[sym]) {
            state.quotes[sym] = data.quotes[sym];
            q = data.quotes[sym];
          }
        } catch {
          // ignore
        }
      }
      if (q?.price) {
        hintEl.textContent = `已選取：${name} (${sym}) · 現價 ${fmtPrice(q.price)}`;
        if (!costInput.value) costInput.value = q.price;
      }
    }
  );

  const resetForm = () => {
    state.editingPortfolioId = null;
    document.getElementById('pf-form-title').textContent = '新增持股 / 期貨部位';
    document.getElementById('btn-pf-submit').textContent = '加入持股部位';
    document.getElementById('btn-pf-cancel-edit').style.display = 'none';
    symInput.value = '';
    delete symInput.dataset.resolvedName;
    document.getElementById('pf-side').value = 'LONG';
    document.getElementById('pf-qty').value = '';
    costInput.value = '';
    hintEl.textContent = '選擇股票後會自動帶入現價參考';
  };

  document.getElementById('btn-pf-cancel-edit').addEventListener('click', resetForm);

  document.getElementById('portfolio-form').addEventListener('submit', async e => {
    e.preventDefault();
    const rawSym = symInput.value.trim();
    const side = document.getElementById('pf-side').value;
    const qty = Number(document.getElementById('pf-qty').value);
    const avgCost = Number(costInput.value);

    if (!rawSym || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(avgCost) || avgCost <= 0) {
      showToast('欄位不完整', '請填寫正確的標的、股數/口數與成交均價', 'alert');
      return;
    }

    const submitBtn = document.getElementById('btn-pf-submit');
    submitBtn.disabled = true;
    submitBtn.textContent = '處理中...';

    try {
      const resolved = await resolveUserSymbolInput(rawSym);
      if (!resolved) throw new Error('無法辨識股票代碼');
      const finalName = symInput.dataset.resolvedName || resolved.name;

      if (state.editingPortfolioId) {
        const target = state.portfolio.find(p => p.id === state.editingPortfolioId);
        if (target) {
          target.symbol = resolved.symbol;
          target.name = finalName;
          target.side = side;
          target.qty = qty;
          target.avgCost = avgCost;
        }
        showToast('已更新部位', `${finalName} (${resolved.symbol}) ${qty} @ ${avgCost}`, 'info');
      } else {
        state.portfolio.unshift({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          symbol: resolved.symbol,
          name: finalName,
          side,
          qty,
          avgCost,
        });
        showToast('已加入持股', `${finalName} (${resolved.symbol}) ${qty} @ ${avgCost}`, 'info');
      }

      store.savePortfolio(state.portfolio);
      resetForm();
      updatePortfolioData();
      renderWatchlist();
      renderQuoteHero();
      fetchQuotes();
    } catch (err) {
      showToast('新增失敗', err.message, 'alert');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = state.editingPortfolioId ? '儲存修改' : '加入持股部位';
    }
  });

  document.getElementById('input-fx').addEventListener('change', e => {
    const val = Number(e.target.value);
    if (val > 10 && val < 60) {
      state.settings.fxAuto = false;
      state.settings.usdTwd = val;
      store.saveSettings(state.settings);
      updatePortfolioData();
    }
  });

  document.getElementById('btn-fx-auto')?.addEventListener('click', () => {
    state.settings.fxAuto = true;
    store.saveSettings(state.settings);
    updatePortfolioData();
    showToast('匯率已同步', `目前 USD/TWD 即時匯率 ${getEffectiveUsdTwd()}`, 'info');
  });

  document.getElementById('btn-copy-sync-pf')?.addEventListener('click', async () => {
    try {
      const url = buildSyncLink();
      await copyTextToClipboard(url);
      showToast('已複製跨裝置同步連結', '在手機或電腦開啟連結（或於設定頁貼入同步碼）即可還原持股與自選', 'info');
    } catch (err) {
      showToast('複製失敗', err.message, 'alert');
    }
  });

  document.getElementById('btn-export-backup').addEventListener('click', () => {
    const blob = new Blob([store.exportBackup()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulsetrade-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('input-import-backup').addEventListener('change', async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      store.importBackup(text);
      state.watchlist = store.getWatchlist();
      state.alerts = store.getAlerts();
      state.portfolio = store.getPortfolio();
      state.settings = store.getSettings();
      document.documentElement.dataset.colorMode = state.settings.colorMode;
      applyFontScale(state.settings.fontScale || 'xl');
      showToast('匯入成功', '自選股、警示、持股與看盤設定已還原', 'info');
      renderWatchlist();
      renderQuoteHero();
      updatePortfolioData();
      fetchQuotes();
    } catch (err) {
      showToast('匯入失敗', err.message, 'alert');
    }
  });
}

function updatePortfolioData() {
  if (!portfolioViewMounted) return;

  const fx = getEffectiveUsdTwd();
  const fxInputEl = document.getElementById('input-fx');
  if (fxInputEl && state.settings.fxAuto !== false && document.activeElement !== fxInputEl) {
    fxInputEl.value = fx;
  }
  const fxAutoBtn = document.getElementById('btn-fx-auto');
  if (fxAutoBtn) {
    fxAutoBtn.textContent = state.settings.fxAuto !== false ? '✓ 即時匯率' : '🔄 同步即時';
    fxAutoBtn.classList.toggle('active', state.settings.fxAuto !== false);
  }

  let totalCostTwd = 0;
  let totalMarketTwd = 0;
  let totalPnlTwd = 0;
  let totalDayPnlTwd = 0;

  const rows = state.portfolio.map(item => {
    const q = state.quotes[item.symbol];
    const isFut = !!FUTURES_MULTIPLIER[item.symbol];
    const isUsd = !isFut && !item.symbol.endsWith('.TW') && !item.symbol.endsWith('.TWO') && item.symbol !== '^TWII';
    const mult = isFut ? FUTURES_MULTIPLIER[item.symbol] : 1;
    const sign = item.side === 'SHORT' ? -1 : 1;
    const currPrice = q?.price ?? item.avgCost;
    const prevClose = q?.prevClose ?? currPrice;

    const pnlNative = (currPrice - item.avgCost) * item.qty * mult * sign;
    const dayPnlNative = (currPrice - prevClose) * item.qty * mult * sign;
    const costNative = isFut ? 0 : item.avgCost * item.qty;
    const marketNative = isFut ? pnlNative : currPrice * item.qty;
    const pnlPct = item.avgCost > 0
      ? (((currPrice - item.avgCost) * sign) / item.avgCost) * 100
      : 0;

    const rate = isUsd ? fx : 1;
    totalCostTwd += costNative * rate;
    totalMarketTwd += marketNative * rate;
    totalPnlTwd += pnlNative * rate;
    totalDayPnlTwd += dayPnlNative * rate;

    return {
      ...item,
      name: q?.name || item.name || item.symbol,
      currency: isFut ? 'TWD' : (isUsd ? 'USD' : 'TWD'),
      currPrice,
      pnlNative,
      pnlPct,
      dayPnlNative,
      isFut,
    };
  });

  const totalPnlPct = totalCostTwd > 0 ? (totalPnlTwd / totalCostTwd) * 100 : 0;

  const kpiEl = document.getElementById('portfolio-kpis');
  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">總資產市值（折合台幣）</div>
        <div class="kpi-value mono">NT$ ${fmtPrice(totalMarketTwd, 0)}</div>
        <div class="kpi-sub text-muted">USD/TWD ${state.settings.fxAuto !== false ? '即時匯率' : '手動匯率'} ${fx}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">總投入成本（股票）</div>
        <div class="kpi-value mono">NT$ ${fmtPrice(totalCostTwd, 0)}</div>
        <div class="kpi-sub text-muted">持股 / 期貨共 ${rows.length} 筆</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">未實現總損益</div>
        <div class="kpi-value mono text-${dirClass(totalPnlTwd)}">${totalPnlTwd >= 0 ? '+' : ''}NT$ ${fmtPrice(totalPnlTwd, 0)}</div>
        <div class="kpi-sub mono text-${dirClass(totalPnlPct)}">${fmtSigned(totalPnlPct, '%')}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">當日預估損益</div>
        <div class="kpi-value mono text-${dirClass(totalDayPnlTwd)}">${totalDayPnlTwd >= 0 ? '+' : ''}NT$ ${fmtPrice(totalDayPnlTwd, 0)}</div>
        <div class="kpi-sub text-muted">依即時報價自動換算</div>
      </div>
    `;
  }

  const tableWrap = document.getElementById('portfolio-table-wrap');
  if (tableWrap) {
    tableWrap.innerHTML = rows.length
      ? `
        <table class="data-table">
          <thead>
            <tr>
              <th>標的</th>
              <th>方向</th>
              <th class="num-col">數量</th>
              <th class="num-col">均價</th>
              <th class="num-col">現價</th>
              <th class="num-col">未實現損益</th>
              <th class="num-col">報酬率</th>
              <th class="num-col">操作</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => {
              const d = dirClass(r.pnlNative);
              return `
                <tr>
                  <td style="cursor:pointer" data-pf-jump="${escHtml(r.symbol)}">
                    <div style="font-weight:700">${escHtml(r.name)}</div>
                    <div class="mono text-muted" style="font-size:12px">${escHtml(r.symbol)} · ${r.currency}</div>
                  </td>
                  <td><span class="session-tag ${r.side === 'LONG' ? 'live' : 'night'}">${r.side === 'LONG' ? '多' : '空'}</span></td>
                  <td class="num-col mono">${r.qty}${r.isFut ? ' 口' : ' 股'}</td>
                  <td class="num-col mono">${fmtPrice(r.avgCost)}</td>
                  <td class="num-col mono">${fmtPrice(r.currPrice)}</td>
                  <td class="num-col mono text-${d}">${fmtSigned(r.pnlNative)}</td>
                  <td class="num-col mono text-${d}">${fmtSigned(r.pnlPct, '%')}</td>
                  <td class="num-col">
                    <button class="btn-ghost" data-edit-pf="${escHtml(r.id)}">編輯</button>
                    <button class="btn-danger-ghost" data-del-pf="${escHtml(r.id)}">刪除</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      `
      : `<div class="empty-state">尚未建立持股或期貨部位。左側可直接輸入中文股名（如「台積電」）或代號（如「2330」）快速新增，資料安全儲存於本機。</div>`;

    tableWrap.querySelectorAll('[data-pf-jump]').forEach(td => {
      td.addEventListener('click', () => selectSymbol(td.dataset.pfJump));
    });

    tableWrap.querySelectorAll('[data-edit-pf]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = state.portfolio.find(p => p.id === btn.dataset.editPf);
        if (!item) return;
        state.editingPortfolioId = item.id;
        const symInput = document.getElementById('pf-symbol');
        symInput.value = item.symbol;
        symInput.dataset.resolvedName = item.name || item.symbol;
        document.getElementById('pf-side').value = item.side;
        document.getElementById('pf-qty').value = item.qty;
        document.getElementById('pf-cost').value = item.avgCost;
        document.getElementById('pf-form-title').textContent = `編輯部位：${item.name || item.symbol}`;
        document.getElementById('btn-pf-submit').textContent = '儲存修改';
        document.getElementById('btn-pf-cancel-edit').style.display = '';
        document.getElementById('pf-qty').focus();
      });
    });

    tableWrap.querySelectorAll('[data-del-pf]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.portfolio = state.portfolio.filter(p => p.id !== btn.dataset.delPf);
        store.savePortfolio(state.portfolio);
        updatePortfolioData();
        renderWatchlist();
        renderQuoteHero();
      });
    });
  }
}

// Register PWA Service Worker when running on https web / live OTA server
if ('serviceWorker' in navigator && !needsRemoteApiBase()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

function bindNativeServerModal() {
  const backdrop = document.getElementById('api-modal-backdrop');
  const openBtn = document.getElementById('btn-open-settings');
  const closeBtn = document.getElementById('btn-close-api');
  const form = document.getElementById('api-base-form');
  const fontSel = document.getElementById('set-font-scale');
  const colorSel = document.getElementById('set-color-mode');
  const refreshSel = document.getElementById('set-refresh-sec');
  const volSel = document.getElementById('set-vol-alert');
  const input = document.getElementById('input-api-base');
  const syncInput = document.getElementById('input-sync-set');

  const open = () => {
    if (fontSel) fontSel.value = state.settings.fontScale || 'xl';
    if (colorSel) colorSel.value = state.settings.colorMode;
    if (refreshSel) refreshSel.value = String(state.settings.refreshSec);
    if (volSel) volSel.value = state.settings.volumeAlertEnabled ? 'on' : 'off';
    if (input) input.value = getApiBase();
    if (syncInput) syncInput.value = '';
    backdrop?.classList.remove('hidden');
  };
  const close = () => backdrop?.classList.add('hidden');

  openBtn?.addEventListener('click', open);
  closeBtn?.addEventListener('click', close);
  backdrop?.addEventListener('click', e => {
    if (e.target === backdrop) close();
  });

  document.getElementById('btn-copy-sync-set')?.addEventListener('click', async () => {
    try {
      const url = buildSyncLink();
      await copyTextToClipboard(url);
      showToast('已複製跨裝置同步連結', '到另一台手機或電腦開啟連結（或貼入同步框）即可還原自選、持股與警示', 'info');
    } catch (err) {
      showToast('複製失敗', err.message, 'alert');
    }
  });

  document.getElementById('btn-apply-sync-set')?.addEventListener('click', () => {
    const raw = syncInput?.value || '';
    if (applyImportedSyncCode(raw)) {
      if (syncInput) syncInput.value = '';
      close();
    }
  });

  form?.addEventListener('submit', e => {
    e.preventDefault();

    if (fontSel) {
      applyFontScale(fontSel.value);
    }

    if (colorSel) {
      state.settings.colorMode = colorSel.value === 'us' ? 'us' : 'tw';
      document.documentElement.dataset.colorMode = state.settings.colorMode;
      const deskColorBtn = document.getElementById('btn-color-mode');
      if (deskColorBtn) deskColorBtn.textContent = state.settings.colorMode === 'tw' ? '紅漲綠跌' : '綠漲紅跌';
      chartPanel?.setColorMode(state.settings.colorMode);
      perfChart?.setColorMode(state.settings.colorMode);
      if (state.detailTab === 'advisor') renderAdvisorPanel();
    }

    if (refreshSel) {
      state.settings.refreshSec = Number(refreshSel.value);
      const deskRef = document.getElementById('select-refresh');
      if (deskRef) deskRef.value = String(state.settings.refreshSec);
      restartPolling();
    }

    if (volSel) {
      state.settings.volumeAlertEnabled = volSel.value === 'on';
    }

    store.saveSettings(state.settings);

    let apiChanged = false;
    if (input) {
      const val = input.value.trim();
      if (!/^https?:\/\//i.test(val)) {
        showToast('網址格式錯誤', '請輸入以 https:// 開頭的 Vercel 網址', 'alert');
        return;
      }
      if (val.replace(/\/+$/, '') !== getApiBase()) {
        saveApiBase(val);
        apiChanged = true;
      }
    }

    close();
    showToast('設定已儲存', '看盤偏好設定已套用並記住', 'info');
    if (state.detailTab === 'orderbook') renderOrderBookPanel();

    if (apiChanged) {
      fetchQuotes();
      fetchHistory(state.activeSymbol, state.interval);
      fetchPerformance(state.activeSymbol);
      fetchTrend(state.activeSymbol);
      fetchFinancials(state.activeSymbol);
      fetchBrokers(state.activeSymbol, state.brokerPeriod);
      fetchNews(state.activeSymbol);
      fetchEarnings(state.activeSymbol);
    }
  });

  if (needsRemoteApiBase() && !getApiBase()) {
    open();
  }
}

// Check URL hash/query for one-tap cross-device sync token (#sync=PT2:...)
let bootSyncResult = null;
try {
  const rawLoc = `${window.location.hash || ''}&${window.location.search || ''}`;
  if (rawLoc.includes('sync=PT2')) {
    bootSyncResult = store.importSyncCode(rawLoc);
    state.watchlist = store.getWatchlist();
    state.alerts = store.getAlerts();
    state.portfolio = store.getPortfolio();
    state.settings = store.getSettings();
    document.documentElement.dataset.colorMode = state.settings.colorMode || 'tw';
    applyFontScale(state.settings.fontScale || 'xl');
    window.history.replaceState(null, '', window.location.pathname || '/');
  }
} catch (err) {
  console.warn('Boot sync import failed:', err);
}

// Bootstrap (restoring all saved workspace state!)
mountShell();
bindNativeServerModal();
if (bootSyncResult) {
  showToast(
    '✅ 已完成跨裝置同步',
    `已載入自選 ${bootSyncResult.watchlistCount} 檔、持股 ${bootSyncResult.portfolioCount} 筆、警示 ${bootSyncResult.alertsCount} 筆`,
    'info'
  );
}
if (!needsRemoteApiBase() || getApiBase()) {
  // Priority 1: instant active quote + visible tab (zero 8-request browser queue congestion!)
  fetchActiveQuoteFast(state.activeSymbol);
  ensureTabData(state.detailTab);
  // Priority 2: full watchlist quotes + lightweight news badge in background
  setTimeout(() => {
    fetchQuotes();
    if (state.detailTab !== 'news') fetchNews(state.activeSymbol);
  }, 250);
}
restartPolling();
