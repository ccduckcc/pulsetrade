import './styles/index.css';
import { computeAllIndicators } from './lib/indicators.js';
import { evaluateSignals } from './lib/signals.js';
import { store, inferMarketCategory } from './lib/storage.js';
import { playAlertChime, requestNotificationPermission, sendBrowserNotification } from './lib/sound.js';
import { ChartPanel } from './components/ChartPanel.js';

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

// Application State
const state = {
  view: 'terminal',       // 'terminal' | 'alerts' | 'portfolio'
  detailTab: 'chart',     // 'chart' | 'advisor' | 'news'
  mobileTab: 'chart',     // 'chart' | 'watchlist' | 'alerts' | 'portfolio'
  activeSymbol: 'TXF:NIGHT',
  interval: '1m',
  marketFilter: 'ALL',
  modalCategory: 'ALL',
  watchlist: store.getWatchlist(),
  alerts: store.getAlerts(),
  alertLogs: store.getAlertLogs(),
  portfolio: store.getPortfolio(),
  settings: store.getSettings(),
  overlays: { ma: true, bb: true, volume: true, rsi: true, macd: true },
  quotes: {},
  history: null,
  indicators: null,
  signal: null,
  newsData: null,
  loadingQuotes: false,
  loadingChart: false,
  loadingNews: false,
  lastUpdated: null,
  deferredInstallPrompt: null,
};

let chartPanel = null;
let refreshTimer = null;
let searchDebounce = null;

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
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return '剛剛';
  if (diffMin < 60) return `${diffMin} 分鐘前`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} 小時前`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} 天前`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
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

function showToast(title, body, type = 'alert') {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<div class="toast-title">${escHtml(title)}</div><div class="toast-body">${escHtml(body)}</div>`;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s';
    setTimeout(() => el.remove(), 260);
  }, 5500);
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

    const bbUpper = ind?.bollinger?.upper?.at(-1)?.value;
    const bbLower = ind?.bollinger?.lower?.at(-1)?.value;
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
  state.watchlist.forEach(w => set.add(w.symbol));
  state.alerts.forEach(a => set.add(a.symbol));
  state.portfolio.forEach(p => set.add(p.symbol));
  set.add(state.activeSymbol);
  return Array.from(set);
}

// API calls
async function fetchQuotes() {
  const symbols = getAllTrackedSymbols();
  if (!symbols.length) return;
  state.loadingQuotes = true;
  updateLiveIndicator();

  try {
    const res = await fetch(`/api/quote?symbols=${encodeURIComponent(symbols.join(','))}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data?.quotes) {
      state.quotes = { ...state.quotes, ...data.quotes };
      state.lastUpdated = new Date();
      evaluatePriceAlerts();
    }
  } catch (err) {
    console.warn('fetchQuotes error:', err);
  } finally {
    state.loadingQuotes = false;
    updateLiveIndicator();
    renderTickerStrip();
    renderWatchlist();
    renderQuoteHero();
    renderEventBanner();
    if (state.view === 'alerts') renderAlertsView();
    if (state.view === 'portfolio') renderPortfolioView();
    if (state.view === 'terminal' && state.detailTab === 'news') renderNewsPanel();
  }
}

async function fetchHistory(symbol = state.activeSymbol, interval = state.interval) {
  state.loadingChart = true;
  renderChartStatus('載入 K 線與技術指標中...');

  try {
    const res = await fetch(`/api/history?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}`);
    const data = await res.json();
    if (symbol !== state.activeSymbol || interval !== state.interval) return;

    state.history = data;
    const bars = data.bars || [];
    state.indicators = computeAllIndicators(bars);
    state.signal = evaluateSignals(bars, state.indicators);

    if (data.quote) {
      state.quotes[symbol] = data.quote;
      renderQuoteHero();
      renderWatchlist();
      renderTickerStrip();
    }

    if (chartPanel) {
      chartPanel.setData(bars, state.indicators, interval);
    }

    renderChartLegend(null);
    renderChartNote(data.referenceNote || (bars.length ? '' : `暫無 ${symbol} (${interval}) K 線資料，請切換週期或稍後重試。`));
    renderDetailTabBadges();
    renderAdvisorPanel();
    renderEventBanner();
    if (state.detailTab === 'news') renderNewsPanel();
  } catch (err) {
    console.warn('fetchHistory error:', err);
    renderChartNote(`無法取得 ${symbol} K 線資料：${err.message}`);
  } finally {
    state.loadingChart = false;
  }
}

async function fetchNews(symbol = state.activeSymbol) {
  state.loadingNews = true;
  state.newsData = null;
  if (state.detailTab === 'news') renderNewsPanel();

  const q = state.quotes[symbol];
  const watchMeta = state.watchlist.find(w => w.symbol === symbol);
  const name = q?.name || watchMeta?.name || '';

  try {
    const res = await fetch(`/api/news?symbol=${encodeURIComponent(symbol)}&name=${encodeURIComponent(name)}`);
    const data = await res.json();
    if (symbol !== state.activeSymbol) return;
    state.newsData = data;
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
  }
}

function evaluatePriceAlerts() {
  let changed = false;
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

      const title = `到價警示：${q.name} (${alert.symbol})`;
      const body = alert.note ? `${reason} — ${alert.note}` : reason;
      state.alertLogs.unshift({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        symbol: alert.symbol,
        name: q.name,
        message: body,
        time: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
      });

      showToast(title, body, 'alert');
      if (state.settings.soundEnabled) playAlertChime();
      sendBrowserNotification(title, body);
    }
  }

  if (changed) {
    store.saveAlerts(state.alerts);
    store.saveAlertLogs(state.alertLogs);
    updateAlertBadge();
  }
}

function restartPolling() {
  if (refreshTimer) clearInterval(refreshTimer);
  const sec = Number(state.settings.refreshSec);
  if (sec > 0) {
    refreshTimer = setInterval(() => {
      fetchQuotes();
      if (state.view === 'terminal' && state.detailTab === 'chart' && ['1m', '5m', '15m'].includes(state.interval)) {
        fetchHistory();
      }
    }, sec * 1000);
  }
}

// Initial Shell Skeleton
function mountShell() {
  document.documentElement.dataset.colorMode = state.settings.colorMode;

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
            <button class="nav-tab active" data-nav="terminal" id="nav-terminal">行情看盤</button>
            <button class="nav-tab" data-nav="alerts" id="nav-alerts">到價警示 <span class="badge-count" id="alert-badge">0</span></button>
            <button class="nav-tab" data-nav="portfolio" id="nav-portfolio">持股損益</button>
          </nav>

          <div class="topbar-actions">
            <button class="ctrl-btn primary" id="btn-open-search" title="支援中文搜尋全市場台美股與期貨 (快捷鍵 /)">
              🔍 搜尋個股
            </button>
            <button class="ctrl-btn" id="btn-color-mode" title="切換台股紅漲綠跌 / 美股綠漲紅跌">
              ${state.settings.colorMode === 'tw' ? '紅漲綠跌' : '綠漲紅跌'}
            </button>
            <select class="ctrl-select" id="select-refresh" aria-label="自動更新頻率">
              <option value="5" ${state.settings.refreshSec == 5 ? 'selected' : ''}>5秒更新</option>
              <option value="10" ${state.settings.refreshSec == 10 ? 'selected' : ''}>10秒更新</option>
              <option value="30" ${state.settings.refreshSec == 30 ? 'selected' : ''}>30秒更新</option>
              <option value="0" ${state.settings.refreshSec == 0 ? 'selected' : ''}>手動更新</option>
            </select>
            <button class="ctrl-btn" id="btn-refresh" title="立即重新整理">
              <span class="live-dot" id="live-dot"></span>
              <span id="last-updated-text" class="mono">同步中</span>
            </button>
            <button class="ctrl-btn primary" id="btn-install-pwa" style="display:none">安裝 App</button>
          </div>
        </div>

        <div class="ticker-strip">
          <div class="ticker-inner" id="ticker-strip"></div>
        </div>
      </header>

      <main class="workspace">
        <!-- View 1: Terminal -->
        <section id="view-terminal" class="terminal-grid">
          <aside class="panel watchlist-panel" id="watchlist-panel">
            <div class="search-box">
              <input type="text" class="search-input" id="symbol-search" placeholder="中文股名 / 代號搜尋（如 國巨、大立光、2330、NVDA）" autocomplete="off" />
              <div class="search-dropdown" id="search-dropdown" style="display:none"></div>
            </div>
            <div class="filter-pills" id="market-filters">
              ${MARKET_CATEGORIES.map(c => `<button class="filter-pill ${c.id === state.marketFilter ? 'active' : ''}" data-filter="${c.id}">${c.label}</button>`).join('')}
            </div>
            <div class="watchlist-items" id="watchlist-items"></div>
          </aside>

          <div class="main-col" id="main-col">
            <div class="panel">
              <div class="quote-hero" id="quote-hero"></div>
              <div id="event-banner-slot"></div>

              <!-- Categorized Workspace Sub-Tabs -->
              <div class="detail-tabs" id="detail-tabs">
                <button class="detail-tab active" data-dtab="chart">📈 K 線圖表</button>
                <button class="detail-tab" data-dtab="advisor">🎯 買賣建議 <span class="badge-count" id="badge-advisor">--</span></button>
                <button class="detail-tab" data-dtab="news">📰 新聞與重大事件 <span class="badge-count" id="badge-events">0</span></button>
              </div>

              <!-- Sub-Tab 1: K-Line Chart -->
              <div id="dtab-chart">
                <div class="chart-toolbar">
                  <div class="tf-group" id="tf-group">
                    ${TIMEFRAMES.map(tf => `<button class="tf-btn ${tf.id === state.interval ? 'active' : ''}" data-tf="${tf.id}">${tf.label}</button>`).join('')}
                  </div>
                  <div class="overlay-group" id="overlay-group">
                    <button class="ind-btn active" data-ind="ma">MA 均線</button>
                    <button class="ind-btn active" data-ind="bb">布林通道</button>
                    <button class="ind-btn active" data-ind="volume">成交量</button>
                    <button class="ind-btn active" data-ind="rsi">RSI</button>
                    <button class="ind-btn active" data-ind="macd">MACD</button>
                  </div>
                </div>

                <div id="chart-note" class="chart-note" style="display:none"></div>
                <div id="chart-legend" class="chart-legend mono"></div>

                <div class="chart-stack">
                  <div id="chart-main"></div>
                  <div class="subchart-wrap" id="wrap-rsi">
                    <span class="subchart-label" id="label-rsi">RSI(14)</span>
                    <div id="chart-rsi"></div>
                  </div>
                  <div class="subchart-wrap" id="wrap-macd">
                    <span class="subchart-label" id="label-macd">MACD(12, 26, 9)</span>
                    <div id="chart-macd"></div>
                  </div>
                </div>
              </div>

              <!-- Sub-Tab 2: Buy/Sell Signal Advisor -->
              <div id="dtab-advisor" style="display:none"></div>

              <!-- Sub-Tab 3: News & Major Price-Impacting Events -->
              <div id="dtab-news" style="display:none"></div>
            </div>
          </div>
        </section>

        <!-- View 2: Alerts -->
        <section id="view-alerts" style="display:none"></section>

        <!-- View 3: Portfolio -->
        <section id="view-portfolio" style="display:none"></section>
      </main>

      <!-- Mobile Bottom Navigation -->
      <nav class="mobile-nav" aria-label="行動導覽">
        <button class="mobile-nav-btn active" data-mob="chart">📈<span>看盤</span></button>
        <button class="mobile-nav-btn" data-mob="watchlist">⭐<span>自選</span></button>
        <button class="mobile-nav-btn" data-mob="alerts">🔔<span>警示</span></button>
        <button class="mobile-nav-btn" data-mob="portfolio">💼<span>持股</span></button>
      </nav>

      <div class="toast-stack" id="toast-stack"></div>

      <!-- Global Search & Add Stock Modal -->
      <div class="modal-backdrop hidden" id="search-modal-backdrop" role="dialog" aria-modal="true" aria-label="搜尋並加入個股">
        <div class="search-modal">
          <div class="search-modal-head">
            <span style="font-size:18px">🔍</span>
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
    </div>
  `;

  chartPanel = new ChartPanel({
    mainEl: document.getElementById('chart-main'),
    rsiEl: document.getElementById('chart-rsi'),
    macdEl: document.getElementById('chart-macd'),
    onCrosshair: point => renderChartLegend(point),
  });
  chartPanel.setColorMode(state.settings.colorMode);

  bindGlobalEvents();
  updateAlertBadge();
  renderTickerStrip();
  renderWatchlist();
  renderQuoteHero();
}

function bindGlobalEvents() {
  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.nav));
  });

  document.querySelectorAll('[data-mob]').forEach(btn => {
    btn.addEventListener('click', () => switchMobileTab(btn.dataset.mob));
  });

  // Detail sub-tabs (K-Line / Advisor / News & Major Events)
  document.getElementById('detail-tabs').addEventListener('click', e => {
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
  });

  // Refresh interval
  document.getElementById('select-refresh').addEventListener('change', e => {
    state.settings.refreshSec = Number(e.target.value);
    store.saveSettings(state.settings);
    restartPolling();
  });

  // Manual refresh
  document.getElementById('btn-refresh').addEventListener('click', () => {
    fetchQuotes();
    fetchHistory();
    fetchNews();
  });

  // Watchlist category filter pills
  document.getElementById('market-filters').addEventListener('click', e => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    state.marketFilter = btn.dataset.filter;
    document.querySelectorAll('#market-filters .filter-pill').forEach(b =>
      b.classList.toggle('active', b === btn)
    );
    renderWatchlist();
  });

  // Timeframe buttons
  document.getElementById('tf-group').addEventListener('click', e => {
    const btn = e.target.closest('[data-tf]');
    if (!btn) return;
    state.interval = btn.dataset.tf;
    document.querySelectorAll('#tf-group .tf-btn').forEach(b =>
      b.classList.toggle('active', b === btn)
    );
    fetchHistory();
  });

  // Indicator toggles
  document.getElementById('overlay-group').addEventListener('click', e => {
    const btn = e.target.closest('[data-ind]');
    if (!btn) return;
    const key = btn.dataset.ind;
    state.overlays[key] = !state.overlays[key];
    btn.classList.toggle('active', state.overlays[key]);
    chartPanel?.setOverlays(state.overlays);
    document.getElementById('wrap-rsi').classList.toggle('hidden', !state.overlays.rsi);
    document.getElementById('wrap-macd').classList.toggle('hidden', !state.overlays.macd);
    chartPanel?.resize();
  });

  // Sidebar quick search
  const searchInput = document.getElementById('symbol-search');
  const dropdown = document.getElementById('search-dropdown');

  searchInput.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    const q = searchInput.value.trim();
    searchDebounce = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        const data = await res.json();
        renderSearchDropdown(data.results || []);
      } catch {
        dropdown.style.display = 'none';
      }
    }, 220);
  });

  searchInput.addEventListener('focus', () => {
    if (!searchInput.value.trim()) {
      fetch('/api/search?q=').then(r => r.json()).then(d => renderSearchDropdown(d.results || [])).catch(() => {});
    } else if (dropdown.innerHTML) {
      dropdown.style.display = 'block';
    }
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('.search-box')) {
      dropdown.style.display = 'none';
    }
  });

  // PWA Install
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    const btn = document.getElementById('btn-install-pwa');
    if (btn) btn.style.display = 'inline-flex';
  });

  document.getElementById('btn-install-pwa').addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    document.getElementById('btn-install-pwa').style.display = 'none';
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

function switchDetailTab(tab) {
  state.detailTab = tab;
  document.querySelectorAll('#detail-tabs .detail-tab').forEach(b =>
    b.classList.toggle('active', b.dataset.dtab === tab)
  );
  document.getElementById('dtab-chart').style.display = tab === 'chart' ? '' : 'none';
  document.getElementById('dtab-advisor').style.display = tab === 'advisor' ? '' : 'none';
  document.getElementById('dtab-news').style.display = tab === 'news' ? '' : 'none';

  if (tab === 'chart') {
    setTimeout(() => chartPanel?.resize(), 20);
  } else if (tab === 'advisor') {
    renderAdvisorPanel();
  } else if (tab === 'news') {
    renderNewsPanel();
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
    const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&category=${encodeURIComponent(state.modalCategory)}`);
    const data = await res.json();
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

function switchView(view) {
  state.view = view;
  document.querySelectorAll('[data-nav]').forEach(b =>
    b.classList.toggle('active', b.dataset.nav === view)
  );
  document.getElementById('view-terminal').style.display = view === 'terminal' ? '' : 'none';
  document.getElementById('view-alerts').style.display = view === 'alerts' ? '' : 'none';
  document.getElementById('view-portfolio').style.display = view === 'portfolio' ? '' : 'none';

  if (view === 'terminal' && state.detailTab === 'chart') {
    setTimeout(() => chartPanel?.resize(), 20);
  } else if (view === 'alerts') {
    renderAlertsView();
  } else if (view === 'portfolio') {
    renderPortfolioView();
  }
}

function switchMobileTab(tab) {
  state.mobileTab = tab;
  document.querySelectorAll('[data-mob]').forEach(b =>
    b.classList.toggle('active', b.dataset.mob === tab)
  );
  const watchEl = document.getElementById('watchlist-panel');
  const mainEl = document.getElementById('main-col');

  if (tab === 'chart') {
    switchView('terminal');
    watchEl.classList.add('mobile-hidden');
    mainEl.classList.remove('mobile-hidden');
    if (state.detailTab === 'chart') setTimeout(() => chartPanel?.resize(), 20);
  } else if (tab === 'watchlist') {
    switchView('terminal');
    watchEl.classList.remove('mobile-hidden');
    mainEl.classList.add('mobile-hidden');
  } else if (tab === 'alerts') {
    switchView('alerts');
  } else if (tab === 'portfolio') {
    switchView('portfolio');
  }
}

function selectSymbol(symbol, meta) {
  state.activeSymbol = symbol;
  if (meta && !state.watchlist.some(w => w.symbol === symbol)) {
    const cat = meta.market === 'ETF' ? 'ETF' : inferMarketCategory(symbol, meta.market);
    state.watchlist.unshift({ symbol, name: meta.name || symbol, market: cat });
    store.saveWatchlist(state.watchlist);
  }

  const isTaifex = symbol.includes(':NIGHT') || symbol.includes(':DAY');
  if (isTaifex && (state.interval === '1d' || state.interval === '1wk')) {
    state.interval = '1m';
  } else if (!isTaifex && state.interval === '1m') {
    state.interval = '15m';
  }
  document.querySelectorAll('#tf-group .tf-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.tf === state.interval)
  );

  if (window.innerWidth <= 960) {
    switchMobileTab('chart');
  } else {
    switchView('terminal');
  }

  renderTickerStrip();
  renderWatchlist();
  renderQuoteHero();
  fetchHistory(symbol, state.interval);
  fetchNews(symbol);
  fetchQuotes();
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

function renderDetailTabBadges() {
  const advBadge = document.getElementById('badge-advisor');
  if (advBadge) {
    advBadge.textContent = state.signal?.ready ? state.signal.rating : '--';
  }
  const marketEvents = detectMarketEvents();
  const newsEvents = state.newsData?.majorEvents || [];
  const totalEvents = marketEvents.length + newsEvents.length;
  const evBadge = document.getElementById('badge-events');
  if (evBadge) {
    evBadge.textContent = String(totalEvents);
  }
}

// Renderers
function renderTickerStrip() {
  const el = document.getElementById('ticker-strip');
  if (!el) return;
  el.innerHTML = TICKER_BAR_SYMBOLS.map(item => {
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

function renderWatchRowHtml(item) {
  const q = state.quotes[item.symbol];
  const d = q ? dirClass(q.change) : 'flat';
  const active = state.activeSymbol === item.symbol ? 'active' : '';
  const sessClass = q?.session === 'NIGHT' ? 'night' : (q?.session === 'REGULAR' ? 'live' : '');
  const sessLabel = q?.sessionLabel || item.market;

  return `
    <div class="watch-row ${active}" data-watch-sym="${escHtml(item.symbol)}">
      <div style="min-width:0">
        <div class="watch-name">${escHtml(q?.name || item.name)}</div>
        <div class="watch-sym mono">
          <span>${escHtml(item.symbol)}</span>
          <span class="session-tag ${sessClass}">${escHtml(sessLabel)}</span>
        </div>
      </div>
      <div class="watch-price-col mono">
        <div class="watch-price text-${d}">${q ? fmtPrice(q.price) : '--'}</div>
        <div class="watch-chg text-${d}">${q ? fmtSigned(q.changePct, '%') : '--'}</div>
      </div>
      <button class="watch-remove" data-del-sym="${escHtml(item.symbol)}" title="移出自選">✕</button>
    </div>
  `;
}

function renderWatchlist() {
  const el = document.getElementById('watchlist-items');
  if (!el) return;
  const filtered = state.watchlist.filter(item =>
    state.marketFilter === 'ALL' ? true : item.market === state.marketFilter
  );

  if (!filtered.length) {
    el.innerHTML = `<div class="empty-state">此分類尚無自選標的，可點擊上方「🔍 搜尋個股」輸入中文股名加入。</div>`;
    return;
  }

  if (state.marketFilter === 'ALL') {
    const order = ['FUTURES', 'TW', 'ETF', 'US'];
    let html = '';
    for (const grp of order) {
      const groupItems = filtered.filter(i => i.market === grp);
      if (!groupItems.length) continue;
      html += `<div class="watch-group-header">${CATEGORY_GROUP_LABEL[grp]}（${groupItems.length}）</div>`;
      html += groupItems.map(renderWatchRowHtml).join('');
    }
    el.innerHTML = html;
  } else {
    el.innerHTML = filtered.map(renderWatchRowHtml).join('');
  }

  el.querySelectorAll('[data-watch-sym]').forEach(row => {
    row.addEventListener('click', e => {
      if (e.target.closest('[data-del-sym]')) return;
      selectSymbol(row.dataset.watchSym);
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

function renderQuoteHero() {
  const el = document.getElementById('quote-hero');
  if (!el) return;
  const q = state.quotes[state.activeSymbol];
  const watchMeta = state.watchlist.find(w => w.symbol === state.activeSymbol);
  const name = q?.name || watchMeta?.name || state.activeSymbol;
  const d = q ? dirClass(q.change) : 'flat';
  const sessClass = q?.session === 'NIGHT' ? 'night' : (q?.session === 'REGULAR' ? 'live' : '');

  el.innerHTML = `
    <div class="quote-identity">
      <div class="quote-title-row">
        <h1>${escHtml(name)}</h1>
        <span class="mono text-secondary" style="font-size:14px">${escHtml(state.activeSymbol)}</span>
        ${q?.contractName ? `<span class="source-badge">${escHtml(q.contractName)}</span>` : ''}
        ${q?.source ? `<span class="source-badge">${escHtml(q.source)}</span>` : ''}
        ${q?.sessionLabel ? `<span class="session-tag ${sessClass}">${escHtml(q.sessionLabel)}</span>` : ''}
      </div>
      <div class="quote-price-row">
        <span class="quote-big-price mono text-${d}">${q ? fmtPrice(q.price) : '--'}</span>
        <span class="quote-change-pill mono ${d}">
          ${q ? `${fmtSigned(q.change)} (${fmtSigned(q.changePct, '%')})` : '--'}
        </span>
      </div>
      <div class="quote-actions-row">
        <button class="btn-watch-toggle ${watchMeta ? 'added' : ''}" id="btn-toggle-watch">
          ${watchMeta ? '✓ 已在自選' : '+ 加入自選'}
        </button>
        <button class="btn-ghost" id="btn-quick-alert">+ 設定到價警示</button>
      </div>
    </div>

    <div class="quote-stats mono">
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

  document.getElementById('btn-toggle-watch')?.addEventListener('click', () => {
    toggleWatchlist(state.activeSymbol, name, q?.market);
  });

  document.getElementById('btn-quick-alert')?.addEventListener('click', () => {
    switchView('alerts');
    const symInput = document.getElementById('alert-symbol');
    const targetInput = document.getElementById('alert-target');
    if (symInput) symInput.value = state.activeSymbol;
    if (targetInput && q?.price) targetInput.value = q.price;
  });
}

// Prominent Major Price-Impacting Event Alert Banner
function renderEventBanner() {
  const slot = document.getElementById('event-banner-slot');
  if (!slot) return;

  const marketEvents = detectMarketEvents();
  const newsEvents = state.newsData?.majorEvents || [];
  const total = marketEvents.length + newsEvents.length;

  if (!total) {
    slot.innerHTML = '';
    return;
  }

  // Pick the most urgent event to highlight in the top banner
  const topMarket = marketEvents[0];
  const topNews = newsEvents[0];
  const highlight = topMarket || {
    impact: topNews.event.impact,
    impactLabel: topNews.event.impactLabel,
    tag: topNews.event.tag,
    title: topNews.title,
  };

  slot.innerHTML = `
    <div class="event-banner ${highlight.impact}">
      <div class="event-banner-left">
        <span class="impact-chip ${highlight.impact}">⚡ ${escHtml(highlight.impactLabel)} · ${escHtml(highlight.tag)}</span>
        <span style="font-weight:600">${escHtml(highlight.title)}</span>
      </div>
      <button type="button" class="btn-ghost" id="btn-jump-events">
        查看全部 ${total} 則重大事件與新聞 →
      </button>
    </div>
  `;

  document.getElementById('btn-jump-events')?.addEventListener('click', () => {
    switchDetailTab('news');
  });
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
  };

  el.innerHTML = `
    <span class="text-muted">${escHtml(p.time)}</span>
    <span>開 <b>${fmtPrice(p.open)}</b></span>
    <span>高 <b class="text-up">${fmtPrice(p.high)}</b></span>
    <span>低 <b class="text-down">${fmtPrice(p.low)}</b></span>
    <span>收 <b>${fmtPrice(p.close)}</b></span>
    <span>量 <b>${fmtVol(p.volume)}</b></span>
    ${p.ma5 != null ? `<span style="color:#F59E0B">MA5 ${fmtPrice(p.ma5)}</span>` : ''}
    ${p.ma20 != null ? `<span style="color:#38BDF8">MA20 ${fmtPrice(p.ma20)}</span>` : ''}
    ${p.ma60 != null ? `<span style="color:#E2E8F0">MA60 ${fmtPrice(p.ma60)}</span>` : ''}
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

function renderAdvisorPanel() {
  const el = document.getElementById('dtab-advisor');
  if (!el) return;
  const sig = state.signal;

  if (!sig || !sig.ready) {
    el.innerHTML = `<div class="empty-state">${escHtml(sig?.summary || '載入技術指標分析中...')}</div>`;
    return;
  }

  const pct = Math.max(2, Math.min(98, ((sig.score + 100) / 200) * 100));

  el.innerHTML = `
    <div class="advisor-grid">
      <div class="advisor-summary-box">
        <div class="rating-row">
          <span class="rating-badge ${sig.tone}">${escHtml(sig.rating)}</span>
          <span class="mono" style="font-size:24px;font-weight:700">${sig.score > 0 ? '+' : ''}${sig.score}</span>
        </div>
        <div class="score-bar-track" title="多空力道分數 -100 ~ +100">
          <div class="score-bar-thumb" style="left:${pct}%"></div>
        </div>
        <p style="font-size:14px;color:var(--text-secondary);line-height:1.6">${escHtml(sig.summary)}</p>
        ${sig.levels ? `
          <div class="levels-grid mono">
            <div class="level-cell">
              <div class="level-label">參考支撐</div>
              <div class="level-val text-down">${fmtPrice(sig.levels.support)}</div>
            </div>
            <div class="level-cell">
              <div class="level-label">參考壓力</div>
              <div class="level-val text-up">${fmtPrice(sig.levels.resistance)}</div>
            </div>
            <div class="level-cell">
              <div class="level-label">ATR 停損</div>
              <div class="level-val" style="color:var(--amber)">${fmtPrice(sig.levels.stopLoss)}</div>
            </div>
          </div>
        ` : ''}
      </div>

      <div class="factors-list">
        ${sig.factors.map(f => {
          const tagCls = f.status === '偏多' ? 'bull' : (f.status === '偏空' ? 'bear' : 'neutral');
          return `
            <div class="factor-card">
              <div class="factor-top">
                <span>${escHtml(f.name)}</span>
                <span class="factor-tag ${tagCls}">${escHtml(f.status)} (${f.score > 0 ? '+' : ''}${f.score})</span>
              </div>
              <div class="factor-detail">${escHtml(f.detail)}</div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
    <div class="disclaimer">免責聲明：本建議由 MA、RSI、MACD、布林通道與量能公式即時運算（目前週期：${escHtml(state.interval)}），僅供技術分析參考，不構成任何投資買賣建議。</div>
  `;
}

// Sub-Tab 3: News Links & Major Price-Impacting Events
function renderNewsPanel() {
  const el = document.getElementById('dtab-news');
  if (!el) return;

  const marketEvents = detectMarketEvents();
  const newsData = state.newsData;

  if (state.loadingNews && !newsData) {
    el.innerHTML = `<div class="empty-state">正在即時抓取相關財經新聞與重大事件分析...</div>`;
    return;
  }

  const newsEvents = newsData?.majorEvents || [];
  const allNews = newsData?.news || [];

  el.innerHTML = `
    <div class="news-section">
      <!-- 1. Major Price-Impacting Events -->
      <div>
        <div class="section-subtitle">
          ⚡ 影響股價重大事件告知
          <span class="badge-count">${marketEvents.length + newsEvents.length}</span>
        </div>
        ${(marketEvents.length || newsEvents.length) ? `
          <div class="event-cards-grid">
            ${marketEvents.map(ev => `
              <div class="event-card ${ev.impact}">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                  <span class="impact-chip ${ev.impact}">${escHtml(ev.impactLabel)} · ${escHtml(ev.tag)}</span>
                  <span class="mono text-muted" style="font-size:12px">即時盤面</span>
                </div>
                <div style="font-size:15px;font-weight:700;line-height:1.45">${escHtml(ev.title)}</div>
                <div style="font-size:13px;color:var(--text-secondary)">${escHtml(ev.detail)}</div>
              </div>
            `).join('')}

            ${newsEvents.map(item => `
              <a class="event-card ${item.event.impact}" href="${escHtml(item.link)}" target="_blank" rel="noopener noreferrer">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                  <span class="impact-chip ${item.event.impact}">${escHtml(item.event.impactLabel)} · ${escHtml(item.event.tag)}</span>
                  <span class="mono text-muted" style="font-size:12px">${escHtml(fmtRelTime(item.timestamp))}</span>
                </div>
                <div style="font-size:15px;font-weight:700;line-height:1.45">${escHtml(item.title)}</div>
                <div style="font-size:13px;color:var(--accent);display:flex;align-items:center;justify-content:space-between">
                  <span class="text-muted">${escHtml(item.source)}</span>
                  <span>閱讀來源 ↗</span>
                </div>
              </a>
            `).join('')}
          </div>
        ` : `
          <div class="empty-state" style="background:var(--bg-base);border:1px solid var(--border);border-radius:var(--radius-md)">
            目前未偵測到急漲急跌、爆量或重大利多/利空新聞事件，盤勢相對平穩。
          </div>
        `}
      </div>

      <!-- 2. Latest News Links -->
      <div>
        <div class="section-subtitle">
          📰 最新相關新聞連結（點擊開啟原文）
          <button type="button" class="btn-ghost" id="btn-reload-news" style="margin-left:auto">重新整理新聞</button>
        </div>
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
          <div class="empty-state" style="background:var(--bg-base);border:1px solid var(--border);border-radius:var(--radius-md)">
            暫無相關新聞，請點擊「重新整理新聞」再試。
          </div>
        `}
      </div>
    </div>
  `;

  document.getElementById('btn-reload-news')?.addEventListener('click', () => fetchNews());
}

// View 2: Price Alerts
function renderAlertsView() {
  const el = document.getElementById('view-alerts');
  if (!el) return;
  const notifStatus = 'Notification' in window ? Notification.permission : 'unsupported';

  el.innerHTML = `
    <div class="two-col-view">
      <div class="panel">
        <div class="panel-header">
          <div class="panel-title">新增到價警示</div>
          <button class="btn-ghost" id="btn-sound-toggle">${state.settings.soundEnabled ? '🔔 音效開' : '🔇 靜音'}</button>
        </div>
        <form class="form-body" id="alert-form">
          <div class="form-row">
            <label class="form-label" for="alert-symbol">標的代碼（支援台股 .TW、美股、TXF:NIGHT）</label>
            <input class="form-input mono" id="alert-symbol" list="tracked-symbols" value="${escHtml(state.activeSymbol)}" required />
            <datalist id="tracked-symbols">
              ${state.watchlist.map(w => `<option value="${escHtml(w.symbol)}">${escHtml(w.name)}</option>`).join('')}
            </datalist>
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
              <input class="form-input mono" id="alert-target" type="number" step="any" placeholder="例如 41000" value="${state.quotes[state.activeSymbol]?.price ?? ''}" required />
            </div>
          </div>
          <div class="form-row">
            <label class="form-label" for="alert-note">備註（選填）</label>
            <input class="form-input" id="alert-note" placeholder="例如：突破關鍵壓力、停利提醒" />
          </div>
          <button type="submit" class="btn-primary">建立監控警示</button>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:4px">
            <span class="text-muted" style="font-size:13px">瀏覽器推播通知：${notifStatus === 'granted' ? '已啟用' : notifStatus === 'denied' ? '已封鎖' : '未開啟'}</span>
            ${notifStatus !== 'granted' && notifStatus !== 'unsupported'
              ? `<button type="button" class="btn-ghost" id="btn-req-notif">開啟系統推播</button>`
              : ''}
          </div>
        </form>
      </div>

      <div style="display:flex;flex-direction:column;gap:18px">
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">警示清單（監控中 ${state.alerts.filter(a => a.active).length} 筆）</div>
          </div>
          <div class="table-wrap">
            ${state.alerts.length ? `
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
                        <td>
                          <div style="font-weight:700">${escHtml(q?.name || a.symbol)}</div>
                          <div class="mono text-muted" style="font-size:12px">${escHtml(a.symbol)}${a.note ? ` · ${escHtml(a.note)}` : ''}</div>
                        </td>
                        <td>${condLabel}</td>
                        <td class="num-col mono">${fmtPrice(a.target)}${a.condition === 'change_pct' ? '%' : ''}</td>
                        <td class="num-col mono">${q ? fmtPrice(q.price) : '--'}</td>
                        <td>
                          <span class="session-tag ${a.active ? 'live' : 'night'}">${a.active ? '監控中' : '已觸發'}</span>
                        </td>
                        <td class="num-col">
                          ${!a.active ? `<button class="btn-ghost" data-rearm="${escHtml(a.id)}">重啟</button>` : ''}
                          <button class="btn-danger-ghost" data-del-alert="${escHtml(a.id)}">刪除</button>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            ` : `<div class="empty-state">尚未設定任何到價警示。左側表單可快速建立即時監控提醒。</div>`}
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <div class="panel-title">近期觸發紀錄</div>
            ${state.alertLogs.length ? `<button class="btn-ghost" id="btn-clear-logs">清除紀錄</button>` : ''}
          </div>
          ${state.alertLogs.length ? `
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
          ` : `<div class="empty-state">目前尚無觸發紀錄。</div>`}
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-sound-toggle')?.addEventListener('click', () => {
    state.settings.soundEnabled = !state.settings.soundEnabled;
    store.saveSettings(state.settings);
    if (state.settings.soundEnabled) playAlertChime();
    renderAlertsView();
  });

  document.getElementById('btn-req-notif')?.addEventListener('click', async () => {
    await requestNotificationPermission();
    renderAlertsView();
  });

  document.getElementById('alert-form')?.addEventListener('submit', e => {
    e.preventDefault();
    const symbol = document.getElementById('alert-symbol').value.trim().toUpperCase();
    const condition = document.getElementById('alert-condition').value;
    const target = Number(document.getElementById('alert-target').value);
    const note = document.getElementById('alert-note').value.trim();
    if (!symbol || !Number.isFinite(target)) return;

    state.alerts.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      symbol,
      condition,
      target,
      note,
      active: true,
      createdAt: new Date().toISOString(),
    });
    store.saveAlerts(state.alerts);
    updateAlertBadge();
    showToast('已建立警示', `${symbol} 目標 ${target}`, 'info');
    fetchQuotes();
    renderAlertsView();
  });

  el.querySelectorAll('[data-rearm]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = state.alerts.find(a => a.id === btn.dataset.rearm);
      if (target) {
        target.active = true;
        store.saveAlerts(state.alerts);
        updateAlertBadge();
        renderAlertsView();
      }
    });
  });

  el.querySelectorAll('[data-del-alert]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.alerts = state.alerts.filter(a => a.id !== btn.dataset.delAlert);
      store.saveAlerts(state.alerts);
      updateAlertBadge();
      renderAlertsView();
    });
  });

  document.getElementById('btn-clear-logs')?.addEventListener('click', () => {
    state.alertLogs = [];
    store.saveAlertLogs([]);
    renderAlertsView();
  });
}

// View 3: Portfolio & P&L
function renderPortfolioView() {
  const el = document.getElementById('view-portfolio');
  if (!el) return;

  const fx = Number(state.settings.usdTwd) || 32.5;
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
      name: q?.name || item.symbol,
      currency: isFut ? 'TWD' : (isUsd ? 'USD' : 'TWD'),
      currPrice,
      pnlNative,
      pnlPct,
      dayPnlNative,
      isFut,
    };
  });

  const totalPnlPct = totalCostTwd > 0 ? (totalPnlTwd / totalCostTwd) * 100 : 0;

  el.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">總資產市值（折合台幣）</div>
        <div class="kpi-value mono">NT$ ${fmtPrice(totalMarketTwd, 0)}</div>
        <div class="kpi-sub text-muted">USD/TWD 匯率 ${fx}</div>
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
    </div>

    <div class="two-col-view">
      <div class="panel">
        <div class="panel-header">
          <div class="panel-title">新增持股 / 期貨部位</div>
        </div>
        <form class="form-body" id="portfolio-form">
          <div class="form-row">
            <label class="form-label" for="pf-symbol">標的代碼（如 2330.TW、NVDA、TXF:NIGHT）</label>
            <input class="form-input mono" id="pf-symbol" list="pf-symbols" placeholder="2330.TW" required />
            <datalist id="pf-symbols">
              ${state.watchlist.map(w => `<option value="${escHtml(w.symbol)}">${escHtml(w.name)}</option>`).join('')}
            </datalist>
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
              <input class="form-input mono" id="pf-qty" type="number" step="any" placeholder="1000 或 1" required />
            </div>
          </div>
          <div class="form-row">
            <label class="form-label" for="pf-cost">平均成交均價</label>
            <input class="form-input mono" id="pf-cost" type="number" step="any" placeholder="例如 1050" required />
          </div>
          <button type="submit" class="btn-primary">加入部位</button>
          <div style="border-top:1px solid var(--border);padding-top:14px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <label style="font-size:13px;color:var(--text-secondary);display:flex;align-items:center;gap:6px">
              USD/TWD 匯率
              <input id="input-fx" class="form-input mono" type="number" step="0.05" value="${fx}" style="width:82px;padding:6px 8px" />
            </label>
            <div style="display:flex;gap:8px">
              <button type="button" class="btn-ghost" id="btn-export-backup">匯出備份</button>
              <label class="btn-ghost" style="cursor:pointer">
                匯入備份
                <input type="file" id="input-import-backup" accept=".json" style="display:none" />
              </label>
            </div>
          </div>
        </form>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div class="panel-title">持股損益明細</div>
        </div>
        <div class="table-wrap">
          ${rows.length ? `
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
                      <td>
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
                        <button class="btn-danger-ghost" data-del-pf="${escHtml(r.id)}">刪除</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          ` : `<div class="empty-state">尚未建立持股或期貨部位。新增後將自動依即時報價計算未實現與當日損益（資料安全儲存於本機瀏覽器）。</div>`}
        </div>
      </div>
    </div>
  `;

  document.getElementById('portfolio-form')?.addEventListener('submit', e => {
    e.preventDefault();
    const symbol = document.getElementById('pf-symbol').value.trim().toUpperCase();
    const side = document.getElementById('pf-side').value;
    const qty = Number(document.getElementById('pf-qty').value);
    const avgCost = Number(document.getElementById('pf-cost').value);
    if (!symbol || qty <= 0 || avgCost <= 0) return;

    state.portfolio.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      symbol,
      side,
      qty,
      avgCost,
    });
    store.savePortfolio(state.portfolio);
    fetchQuotes();
    renderPortfolioView();
  });

  document.getElementById('input-fx')?.addEventListener('change', e => {
    const val = Number(e.target.value);
    if (val > 10 && val < 60) {
      state.settings.usdTwd = val;
      store.saveSettings(state.settings);
      renderPortfolioView();
    }
  });

  document.getElementById('btn-export-backup')?.addEventListener('click', () => {
    const blob = new Blob([store.exportBackup()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulsetrade-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('input-import-backup')?.addEventListener('change', async e => {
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
      showToast('匯入成功', '自選股、警示與持股資料已還原', 'info');
      renderWatchlist();
      renderPortfolioView();
      fetchQuotes();
    } catch (err) {
      showToast('匯入失敗', err.message, 'alert');
    }
  });

  el.querySelectorAll('[data-del-pf]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.portfolio = state.portfolio.filter(p => p.id !== btn.dataset.delPf);
      store.savePortfolio(state.portfolio);
      renderPortfolioView();
    });
  });
}

// Register PWA Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// Bootstrap
mountShell();
fetchQuotes();
fetchHistory(state.activeSymbol, state.interval);
fetchNews(state.activeSymbol);
restartPolling();
