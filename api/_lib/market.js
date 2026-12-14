// Shared market data layer for Vercel Serverless Functions and Vite dev middleware
// Zero API Key: uses TWSE MIS, TAIFEX MIS (Day & Night), and Yahoo Finance public endpoints.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const TAIFEX_PRODUCTS = {
  'TXF:NIGHT': { cid: 'TXF', marketType: '1', name: '台指期夜盤', multiplier: 200 },
  'TXF:DAY':   { cid: 'TXF', marketType: '0', name: '台指期日盤', multiplier: 200 },
  'MXF:NIGHT': { cid: 'MXF', marketType: '1', name: '小台指夜盤', multiplier: 50 },
  'MXF:DAY':   { cid: 'MXF', marketType: '0', name: '小台指日盤', multiplier: 50 },
  'TMF:NIGHT': { cid: 'TMF', marketType: '1', name: '微台指夜盤', multiplier: 10 },
  'TMF:DAY':   { cid: 'TMF', marketType: '0', name: '微台指日盤', multiplier: 10 },
  'EXF:NIGHT': { cid: 'EXF', marketType: '1', name: '電子期夜盤', multiplier: 4000 },
  'EXF:DAY':   { cid: 'EXF', marketType: '0', name: '電子期日盤', multiplier: 4000 },
};

export const POPULAR_SYMBOLS = [
  // TAIFEX Futures
  { symbol: 'TXF:NIGHT', name: '台指期夜盤', market: 'FUTURES', exchange: 'TAIFEX', keywords: 'txf night 台指期 夜盤 期貨 大台' },
  { symbol: 'TXF:DAY',   name: '台指期日盤', market: 'FUTURES', exchange: 'TAIFEX', keywords: 'txf day 台指期 日盤 期貨 大台' },
  { symbol: 'MXF:NIGHT', name: '小台指夜盤', market: 'FUTURES', exchange: 'TAIFEX', keywords: 'mxf night 小台 小台指 夜盤 期貨' },
  { symbol: 'MXF:DAY',   name: '小台指日盤', market: 'FUTURES', exchange: 'TAIFEX', keywords: 'mxf day 小台 小台指 日盤 期貨' },
  { symbol: 'TMF:NIGHT', name: '微台指夜盤', market: 'FUTURES', exchange: 'TAIFEX', keywords: 'tmf night 微台 微台指 夜盤 期貨' },
  { symbol: 'TMF:DAY',   name: '微台指日盤', market: 'FUTURES', exchange: 'TAIFEX', keywords: 'tmf day 微台 微台指 日盤 期貨' },
  { symbol: 'EXF:NIGHT', name: '電子期夜盤', market: 'FUTURES', exchange: 'TAIFEX', keywords: 'exf night 電子期 夜盤' },
  // Taiwan Indices & Stocks
  { symbol: '^TWII',   name: '台灣加權指數', market: 'TW', exchange: 'TWSE', keywords: 'twii 加權 大盤 台股指數' },
  { symbol: '2330.TW', name: '台積電',     market: 'TW', exchange: 'TWSE', keywords: '2330 tsmc 台積電 護國神山' },
  { symbol: '2317.TW', name: '鴻海',       market: 'TW', exchange: 'TWSE', keywords: '2317 honhai 鴻海' },
  { symbol: '2454.TW', name: '聯發科',     market: 'TW', exchange: 'TWSE', keywords: '2454 mediatek 聯發科' },
  { symbol: '2382.TW', name: '廣達',       market: 'TW', exchange: 'TWSE', keywords: '2382 quanta 廣達 ai' },
  { symbol: '2308.TW', name: '台達電',     market: 'TW', exchange: 'TWSE', keywords: '2308 delta 台達電' },
  { symbol: '2881.TW', name: '富邦金',     market: 'TW', exchange: 'TWSE', keywords: '2881 富邦金 金融' },
  { symbol: '2882.TW', name: '國泰金',     market: 'TW', exchange: 'TWSE', keywords: '2882 國泰金 金融' },
  { symbol: '2603.TW', name: '長榮',       market: 'TW', exchange: 'TWSE', keywords: '2603 長榮 航運' },
  { symbol: '3231.TW', name: '緯創',       market: 'TW', exchange: 'TWSE', keywords: '3231 緯創 ai' },
  { symbol: '2303.TW', name: '聯電',       market: 'TW', exchange: 'TWSE', keywords: '2303 umc 聯電' },
  { symbol: '3711.TW', name: '日月光投控', market: 'TW', exchange: 'TWSE', keywords: '3711 ase 日月光 封測' },
  { symbol: '2357.TW', name: '華碩',       market: 'TW', exchange: 'TWSE', keywords: '2357 asus 華碩' },
  { symbol: '2376.TW', name: '技嘉',       market: 'TW', exchange: 'TWSE', keywords: '2376 gigabyte 技嘉 ai' },
  { symbol: '3017.TW', name: '奇鋐',       market: 'TW', exchange: 'TWSE', keywords: '3017 奇鋐 散熱 ai' },
  { symbol: '6669.TW', name: '緯穎',       market: 'TW', exchange: 'TWSE', keywords: '6669 緯穎 伺服器 ai' },
  { symbol: '2383.TW', name: '台光電',     market: 'TW', exchange: 'TWSE', keywords: '2383 台光電 pcb' },
  { symbol: '3034.TW', name: '聯詠',       market: 'TW', exchange: 'TWSE', keywords: '3034 novatek 聯詠' },
  { symbol: '2379.TW', name: '瑞昱',       market: 'TW', exchange: 'TWSE', keywords: '2379 realtek 瑞昱' },
  { symbol: '2609.TW', name: '陽明',       market: 'TW', exchange: 'TWSE', keywords: '2609 陽明 航運' },
  { symbol: '2615.TW', name: '萬海',       market: 'TW', exchange: 'TWSE', keywords: '2615 萬海 航運' },
  { symbol: '2618.TW', name: '長榮航',     market: 'TW', exchange: 'TWSE', keywords: '2618 長榮航 航空' },
  { symbol: '2610.TW', name: '華航',       market: 'TW', exchange: 'TWSE', keywords: '2610 華航 航空' },
  { symbol: '2891.TW', name: '中信金',     market: 'TW', exchange: 'TWSE', keywords: '2891 中信金 金融' },
  { symbol: '2886.TW', name: '兆豐金',     market: 'TW', exchange: 'TWSE', keywords: '2886 兆豐金 金融' },
  { symbol: '2884.TW', name: '玉山金',     market: 'TW', exchange: 'TWSE', keywords: '2884 玉山金 金融' },
  { symbol: '2885.TW', name: '元大金',     market: 'TW', exchange: 'TWSE', keywords: '2885 元大金 金融' },
  { symbol: '2412.TW', name: '中華電',     market: 'TW', exchange: 'TWSE', keywords: '2412 中華電 電信' },
  { symbol: '2002.TW', name: '中鋼',       market: 'TW', exchange: 'TWSE', keywords: '2002 中鋼 鋼鐵' },
  { symbol: '0050.TW', name: '元大台灣50', market: 'ETF', exchange: 'TWSE', keywords: '0050 etf 台灣50' },
  { symbol: '006208.TW', name: '富邦台50', market: 'ETF', exchange: 'TWSE', keywords: '006208 etf 富邦台50' },
  { symbol: '0056.TW', name: '元大高股息', market: 'ETF', exchange: 'TWSE', keywords: '0056 etf 高股息' },
  { symbol: '00878.TW', name: '國泰永續高股息', market: 'ETF', exchange: 'TWSE', keywords: '00878 etf 高股息' },
  { symbol: '00919.TW', name: '群益台灣精選高息', market: 'ETF', exchange: 'TWSE', keywords: '00919 etf 高股息' },
  { symbol: '00929.TW', name: '復華台灣科技優息', market: 'ETF', exchange: 'TWSE', keywords: '00929 etf 月配 高股息' },
  { symbol: '00713.TW', name: '元大台灣高息低波', market: 'ETF', exchange: 'TWSE', keywords: '00713 etf 高股息' },
  { symbol: '6488.TWO', name: '環球晶',    market: 'TW', exchange: 'TPEx', keywords: '6488 環球晶 上櫃' },
  { symbol: '8069.TWO', name: '元太',      market: 'TW', exchange: 'TPEx', keywords: '8069 元太 上櫃' },
  { symbol: '3324.TWO', name: '雙鴻',      market: 'TW', exchange: 'TPEx', keywords: '3324 雙鴻 散熱 上櫃' },
  // US Stocks & Indices
  { symbol: 'NVDA',  name: 'NVIDIA 輝達',   market: 'US', exchange: 'NASDAQ', keywords: 'nvda nvidia 輝達 ai gpu' },
  { symbol: 'TSM',   name: '台積電 ADR',    market: 'US', exchange: 'NYSE',   keywords: 'tsm tsmc adr 台積電美股' },
  { symbol: 'AAPL',  name: 'Apple 蘋果',    market: 'US', exchange: 'NASDAQ', keywords: 'aapl apple 蘋果' },
  { symbol: 'MSFT',  name: 'Microsoft 微軟', market: 'US', exchange: 'NASDAQ', keywords: 'msft microsoft 微軟' },
  { symbol: 'TSLA',  name: 'Tesla 特斯拉',  market: 'US', exchange: 'NASDAQ', keywords: 'tsla tesla 特斯拉' },
  { symbol: 'AMD',   name: 'AMD 超微',      market: 'US', exchange: 'NASDAQ', keywords: 'amd 超微 半導體' },
  { symbol: 'AMZN',  name: 'Amazon 亞馬遜', market: 'US', exchange: 'NASDAQ', keywords: 'amzn amazon 亞馬遜' },
  { symbol: 'GOOGL', name: 'Alphabet 谷歌', market: 'US', exchange: 'NASDAQ', keywords: 'googl google alphabet 谷歌' },
  { symbol: 'META',  name: 'Meta 臉書',     market: 'US', exchange: 'NASDAQ', keywords: 'meta facebook 臉書' },
  { symbol: 'AVGO',  name: 'Broadcom 博通', market: 'US', exchange: 'NASDAQ', keywords: 'avgo broadcom 博通' },
  { symbol: 'PLTR',  name: 'Palantir',      market: 'US', exchange: 'NASDAQ', keywords: 'pltr palantir ai' },
  { symbol: 'ARM',   name: 'Arm Holdings',  market: 'US', exchange: 'NASDAQ', keywords: 'arm 安謀 半導體' },
  { symbol: 'MU',    name: 'Micron 美光',   market: 'US', exchange: 'NASDAQ', keywords: 'mu micron 美光 記憶體' },
  { symbol: 'INTC',  name: 'Intel 英特爾',  market: 'US', exchange: 'NASDAQ', keywords: 'intc intel 英特爾' },
  { symbol: 'NFLX',  name: 'Netflix 網飛',  market: 'US', exchange: 'NASDAQ', keywords: 'nflx netflix 網飛' },
  { symbol: 'COIN',  name: 'Coinbase',      market: 'US', exchange: 'NASDAQ', keywords: 'coin coinbase 加密貨幣' },
  { symbol: 'QQQ',   name: 'Invesco QQQ',   market: 'ETF', exchange: 'NASDAQ', keywords: 'qqq nasdaq etf' },
  { symbol: 'SPY',   name: 'SPDR S&P 500',  market: 'ETF', exchange: 'NYSE',   keywords: 'spy sp500 etf' },
  { symbol: 'VOO',   name: 'Vanguard S&P 500', market: 'ETF', exchange: 'NYSE', keywords: 'voo sp500 etf' },
  { symbol: 'SOXL',  name: '費半三倍做多 ETF', market: 'ETF', exchange: 'NYSE', keywords: 'soxl 半導體 槓桿 etf' },
  { symbol: 'TQQQ',  name: '那指三倍做多 ETF', market: 'ETF', exchange: 'NASDAQ', keywords: 'tqqq 納指 槓桿 etf' },
  { symbol: '^IXIC', name: '那斯達克指數',   market: 'US', exchange: 'INDEX',  keywords: 'ixic nasdaq 那斯達克 美股' },
  { symbol: '^SOX',  name: '費城半導體指數', market: 'US', exchange: 'INDEX',  keywords: 'sox phlx 費半 費城半導體' },
  { symbol: '^GSPC', name: '標普 500 指數',  market: 'US', exchange: 'INDEX',  keywords: 'gspc sp500 標普500' },
  { symbol: 'NQ=F',  name: '小那斯達克期貨', market: 'US', exchange: 'CME',    keywords: 'nq=f nasdaq futures 小那 期貨' },
  { symbol: 'ES=F',  name: '小標普期貨',     market: 'US', exchange: 'CME',    keywords: 'es=f sp500 futures 小道 期貨' },
];

const NAME_MAP = new Map(POPULAR_SYMBOLS.map(s => [s.symbol.toUpperCase(), s.name]));

function parseNum(v) {
  if (v === null || v === undefined || v === '' || v === '-') return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

function firstPipeNum(str) {
  if (!str || typeof str !== 'string') return null;
  const parts = str.split('_').filter(Boolean);
  for (const p of parts) {
    const n = parseNum(p);
    if (n !== null && n > 0) return n;
  }
  return null;
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': UA,
        Accept: 'application/json, text/plain, */*',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function isWeekendYmd(yyyymmdd) {
  if (!yyyymmdd || String(yyyymmdd).length !== 8) return false;
  const s = String(yyyymmdd);
  const d = new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8))));
  const dow = d.getUTCDay();
  return dow === 0 || dow === 6;
}

function fmtTaipeiLabelFromUnix(unixSec) {
  if (!unixSec) return '';
  const d = new Date((unixSec + 8 * 3600) * 1000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

function fmtTaipeiLabelFromYmdTime(ymd, timeStr) {
  if (!ymd || String(ymd).length !== 8) return timeStr || '';
  const mm = String(ymd).slice(4, 6);
  const dd = String(ymd).slice(6, 8);
  const hm = timeStr ? timeStr.slice(0, 5) : '';
  return hm ? `${mm}/${dd} ${hm}` : `${mm}/${dd}`;
}

function parsePipeLevels(priceStr, volStr) {
  if (!priceStr || typeof priceStr !== 'string') return [];
  const prices = priceStr.split('_').filter(Boolean);
  const vols = (volStr || '').split('_').filter(Boolean);
  const levels = [];
  for (let i = 0; i < Math.min(5, prices.length); i++) {
    const price = parseNum(prices[i]);
    const volume = parseNum(vols[i]) ?? 0;
    if (price !== null && price > 0) {
      levels.push({ price: +price.toFixed(2), volume });
    }
  }
  return levels;
}

function buildOrderBook(bids, asks, unit, singleVol) {
  const totalBidVol = bids.reduce((s, x) => s + (x.volume || 0), 0);
  const totalAskVol = asks.reduce((s, x) => s + (x.volume || 0), 0);
  if (!bids.length && !asks.length) return null;
  return {
    unit,
    singleVol: singleVol ?? null,
    bids,
    asks,
    totalBidVol,
    totalAskVol,
  };
}

// Persistent Chinese name cache populated from TWSE MIS & TWSE/TPEx OpenAPI directory
const twseNameCache = new Map();

// 1. Fetch Taiwan Stocks from TWSE MIS
async function fetchTwseQuotes(symbols) {
  if (!symbols.length) return {};
  const results = {};
  const twseNames = {};
  const exList = symbols.map(sym => {
    const upper = sym.toUpperCase();
    if (upper.endsWith('.TWO')) {
      return `otc_${upper.replace('.TWO', '')}.tw`;
    }
    return `tse_${upper.replace('.TW', '')}.tw`;
  });

  // TWSE MIS occasionally drops cold connections with ECONNRESET; retry once quickly before falling back
  let data = null;
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const url = `https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=${encodeURIComponent(exList.join('|'))}&json=1&delay=0&_=${Date.now()}`;
      data = await fetchJsonWithTimeout(url, {
        headers: { Referer: 'https://mis.twse.com.tw/stock/fibest.jsp' },
      }, attempt === 0 ? 3200 : 3800);
      if (data?.msgArray?.length) break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (data?.msgArray?.length) {
    const rows = data.msgArray;
    for (const row of rows) {
      const code = row.c;
      if (!code) continue;
      const isOtc = row.ex === 'otc' || String(row.key || '').startsWith('otc_');
      const sym = `${code}.${isOtc ? 'TWO' : 'TW'}`;
      if (row.n) {
        twseNames[sym] = row.n;
        twseNameCache.set(sym, row.n);
      }

      // IMPORTANT: Skip TWSE weekend IT rehearsal/simulation drill data (Sat/Sun dates)
      // so we fall back to Yahoo Finance official latest trading day close.
      if (isWeekendYmd(row.d)) {
        continue;
      }

      const prevClose = parseNum(row.y);
      const lastTrade = parseNum(row.z);
      const trialPrice = parseNum(row.pz);
      const bid = firstPipeNum(row.b);
      const ask = firstPipeNum(row.a);
      const price = lastTrade ?? trialPrice ?? bid ?? ask ?? prevClose;

      if (price === null) continue;

      const change = prevClose !== null ? +(price - prevClose).toFixed(2) : 0;
      const changePct = prevClose ? +((change / prevClose) * 100).toFixed(2) : 0;

      // Determine Taiwan market session status (UTC+8)
      const nowTw = new Date(Date.now() + 8 * 3600 * 1000);
      const hm = nowTw.getUTCHours() * 100 + nowTw.getUTCMinutes();
      const dow = nowTw.getUTCDay();
      const isTradingDay = dow >= 1 && dow <= 5;
      const isOpen = isTradingDay && hm >= 900 && hm <= 1335;

      const bids = parsePipeLevels(row.b, row.g);
      const asks = parsePipeLevels(row.a, row.f);
      const singleVol = parseNum(row.tv);

      results[sym] = {
        symbol: sym,
        name: NAME_MAP.get(sym) || row.n || code,
        market: code.startsWith('00') ? 'ETF' : 'TW',
        source: 'TWSE',
        currency: 'TWD',
        price,
        prevClose: prevClose ?? price,
        change,
        changePct,
        open: parseNum(row.o) ?? price,
        high: parseNum(row.h) ?? price,
        low: parseNum(row.l) ?? price,
        volume: parseNum(row.v) ?? 0,
        singleVol,
        bid: bid ?? null,
        ask: ask ?? null,
        orderBook: buildOrderBook(bids, asks, '張', singleVol),
        session: isOpen ? 'REGULAR' : 'CLOSED',
        sessionLabel: isOpen ? '盤中' : '收盤',
        updatedAt: row.d && row.t ? `${row.d} ${row.t}` : new Date().toISOString(),
        updatedAtLabel: fmtTaipeiLabelFromYmdTime(row.d, row.t),
      };
    }
  } else if (lastErr) {
    console.warn('[TWSE] fetch failed, falling back to Yahoo:', lastErr.message);
  }

  // Fallback to Yahoo for any TW symbol TWSE missed or skipped (e.g. cold-start reset or weekend drills)
  const missing = symbols.filter(s => !results[s.toUpperCase()]);
  if (missing.length) {
    const needsDir = missing.some(s => {
      const u = s.toUpperCase();
      return !NAME_MAP.has(u) && !twseNames[u] && !twseNameCache.has(u) && !twDirCache.bySymbol.has(u);
    });
    const [yahooFallback] = await Promise.all([
      fetchYahooQuotes(missing),
      needsDir ? loadTaiwanStockDirectory().catch(() => []) : Promise.resolve([]),
    ]);
    for (const [sym, q] of Object.entries(yahooFallback)) {
      const upper = sym.toUpperCase();
      const zhName = NAME_MAP.get(upper) || twseNames[upper] || twseNameCache.get(upper) || twDirCache.bySymbol.get(upper);
      if (zhName) {
        q.name = zhName;
      }
      results[sym] = q;
    }
  }

  return results;
}

// 2. Fetch TAIFEX Futures (Day & Night Sessions + Full 5-Level Order Book)
const taifexContractCache = new Map();
const TAIFEX_CONTRACT_TTL_MS = 15 * 60 * 1000;

async function fetchTaifexProduct(symbolKey) {
  const spec = TAIFEX_PRODUCTS[symbolKey];
  if (!spec) return null;

  const taifexHeaders = {
    'Content-Type': 'application/json',
    Referer: 'https://mis.taifex.com.tw/futures/RegularSession/EquityIndices/FuturesDomestic/',
  };

  let primary = null;
  let detail = null;

  // Fast path: if front-month SymbolID is cached, hit getQuoteDetail directly (1 round-trip instead of 2!)
  const cachedId = taifexContractCache.get(symbolKey);
  if (cachedId && Date.now() - cachedId.at < TAIFEX_CONTRACT_TTL_MS) {
    try {
      const detData = await fetchJsonWithTimeout('https://mis.taifex.com.tw/futures/api/getQuoteDetail', {
        method: 'POST',
        headers: taifexHeaders,
        body: JSON.stringify({ SymbolID: [cachedId.symbolId] }),
      }, 3200);
      const row = detData?.RtData?.QuoteList?.[0];
      if (row && (parseNum(row.CLastPrice) !== null || parseNum(row.CRefPrice) !== null)) {
        detail = row;
        primary = row;
      }
    } catch {
      // Fall through to full getQuoteList discovery
    }
  }

  if (!primary) {
    const data = await fetchJsonWithTimeout('https://mis.taifex.com.tw/futures/api/getQuoteList', {
      method: 'POST',
      headers: taifexHeaders,
      body: JSON.stringify({
        MarketType: spec.marketType,
        SymbolType: 'F',
        KindID: '1',
        CID: spec.cid,
        ExpireMonth: '',
        RowSize: '全部',
        PageNo: '',
        SortColumn: '',
        AscDesc: 'A',
      }),
    }, 4500);

    const list = data?.RtData?.QuoteList || [];
    const contracts = list.filter(
      q =>
        q.SymbolID &&
        !q.SymbolID.endsWith('-P') &&
        !q.SymbolID.endsWith('-S') &&
        !q.SymbolID.includes('/')
    );

    if (!contracts.length) return null;

    primary = contracts.find(q => parseNum(q.CLastPrice) !== null) || contracts[0];
    if (contracts.length > 1) {
      const v0 = parseNum(contracts[0].CTotalVolume) || 0;
      const v1 = parseNum(contracts[1].CTotalVolume) || 0;
      if (v1 > v0 * 1.5 && parseNum(contracts[1].CLastPrice) !== null) {
        primary = contracts[1];
      }
    }

    taifexContractCache.set(symbolKey, { symbolId: primary.SymbolID, at: Date.now() });

    try {
      const detData = await fetchJsonWithTimeout('https://mis.taifex.com.tw/futures/api/getQuoteDetail', {
        method: 'POST',
        headers: taifexHeaders,
        body: JSON.stringify({ SymbolID: [primary.SymbolID] }),
      }, 3200);
      detail = detData?.RtData?.QuoteList?.[0] || null;
    } catch {
      // Non-fatal: still return level-1 quote
    }
  }

  const src = detail || primary;
  const refPrice = parseNum(src.CRefPrice) ?? parseNum(primary.CRefPrice);
  const lastPrice = parseNum(src.CLastPrice) ?? parseNum(primary.CLastPrice) ?? parseNum(src.CBidPrice1) ?? refPrice;
  if (lastPrice === null) return null;

  const diff = parseNum(primary.CDiff) ?? (refPrice !== null ? +(lastPrice - refPrice).toFixed(2) : 0);
  const diffRate = parseNum(primary.CDiffRate) ?? (refPrice ? +((diff / refPrice) * 100).toFixed(2) : 0);

  const bids = [];
  const asks = [];
  for (let i = 1; i <= 5; i++) {
    const bp = parseNum(src[`CBidPrice${i}`]);
    const bv = parseNum(src[`CBidSize${i}`]) ?? 0;
    if (bp !== null && bp > 0) bids.push({ price: +bp.toFixed(2), volume: bv });

    const ap = parseNum(src[`CAskPrice${i}`]);
    const av = parseNum(src[`CAskSize${i}`]) ?? 0;
    if (ap !== null && ap > 0) asks.push({ price: +ap.toFixed(2), volume: av });
  }
  const singleVol = parseNum(src.CSingleVolume);

  // Accurate weekday-aware TAIFEX live session check (Taipei UTC+8)
  const nowTw = new Date(Date.now() + 8 * 3600 * 1000);
  const hm = nowTw.getUTCHours() * 100 + nowTw.getUTCMinutes();
  const dow = nowTw.getUTCDay(); // 0 Sun .. 6 Sat
  const isNightSpec = spec.marketType === '1';
  const isDayLive = dow >= 1 && dow <= 5 && hm >= 845 && hm <= 1345;
  const isNightLive =
    (dow >= 1 && dow <= 5 && hm >= 1500) ||
    (dow >= 2 && dow <= 6 && hm <= 500);
  const isLive = isNightSpec ? isNightLive : isDayLive;

  const timeStr = (src.CTime || primary.CTime)
    ? `${(src.CTime || primary.CTime).slice(0, 2)}:${(src.CTime || primary.CTime).slice(2, 4)}:${(src.CTime || primary.CTime).slice(4, 6)}`
    : '';
  const cDate = src.CDate || primary.CDate;

  return {
    symbol: symbolKey,
    taifexSymbolId: primary.SymbolID,
    contractName: primary.DispCName || primary.DispEName || spec.name,
    name: `${spec.name}`,
    market: 'FUTURES',
    source: 'TAIFEX',
    currency: 'PTS',
    multiplier: spec.multiplier,
    price: lastPrice,
    prevClose: refPrice ?? lastPrice,
    change: diff,
    changePct: diffRate,
    open: parseNum(src.COpenPrice) ?? parseNum(primary.COpenPrice) ?? lastPrice,
    high: parseNum(src.CHighPrice) ?? parseNum(primary.CHighPrice) ?? lastPrice,
    low: parseNum(src.CLowPrice) ?? parseNum(primary.CLowPrice) ?? lastPrice,
    volume: parseNum(src.CTotalVolume) ?? parseNum(primary.CTotalVolume) ?? 0,
    singleVol,
    bid: bids[0]?.price ?? parseNum(primary.CBidPrice1),
    ask: asks[0]?.price ?? parseNum(primary.CAskPrice1),
    orderBook: buildOrderBook(bids, asks, '口', singleVol),
    session: isNightSpec ? (isLive ? 'NIGHT' : 'CLOSED') : (isLive ? 'REGULAR' : 'CLOSED'),
    sessionLabel: isNightSpec ? (isLive ? '夜盤中' : '夜盤收盤') : (isLive ? '日盤中' : '日盤收盤'),
    updatedAt: cDate && timeStr ? `${cDate} ${timeStr}` : new Date().toISOString(),
    updatedAtLabel: fmtTaipeiLabelFromYmdTime(cDate, timeStr),
  };
}

async function fetchTaifexQuotes(symbols) {
  const results = {};
  await Promise.all(
    symbols.map(async sym => {
      try {
        const q = await fetchTaifexProduct(sym);
        if (q) results[sym] = q;
      } catch (err) {
        console.warn(`[TAIFEX] ${sym} failed:`, err.message);
      }
    })
  );
  return results;
}

// Resolve accurate session, price, and reference previous close for Yahoo Finance chart data.
// Fixes Yahoo v8 chart quirk: during US pre-market (before 09:30 ET regular open),
// meta.chartPreviousClose still points to TWO trading days ago, whereas meta.regularMarketPrice
// IS the true previous trading day's official close.
function resolveYahooSessionAndBase(meta, timestamps, closes) {
  const regularPrice = parseNum(meta?.regularMarketPrice);
  const regularTime = parseNum(meta?.regularMarketTime) || 0;
  const chartPrevClose = parseNum(meta?.chartPreviousClose) ?? parseNum(meta?.previousClose);
  const cp = meta?.currentTradingPeriod || {};

  let latestBarClose = null;
  let latestBarTs = null;
  for (let i = closes.length - 1; i >= 0; i--) {
    if (closes[i] !== null && closes[i] !== undefined && Number.isFinite(Number(closes[i]))) {
      latestBarClose = Number(closes[i]);
      latestBarTs = timestamps[i] || null;
      break;
    }
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const inPreWindow = Boolean(cp.pre && nowSec >= cp.pre.start && nowSec < cp.pre.end);
  const inRegWindow = Boolean(cp.regular && nowSec >= cp.regular.start && nowSec <= cp.regular.end);
  const inPostWindow = Boolean(cp.post && nowSec >= cp.post.start && nowSec <= cp.post.end);

  const regularOpenedToday = Boolean(cp.regular && regularTime >= cp.regular.start);
  const hasTodayPreBar = Boolean(
    cp.pre &&
    latestBarClose !== null &&
    latestBarTs !== null &&
    latestBarTs >= cp.pre.start &&
    (!cp.regular || latestBarTs < cp.regular.start)
  );
  const hasTodayPostBar = Boolean(
    cp.post &&
    latestBarClose !== null &&
    latestBarTs !== null &&
    latestBarTs >= cp.post.start
  );

  let session = 'CLOSED';
  let sessionLabel = '收盤';
  let price = regularPrice ?? latestBarClose ?? chartPrevClose;
  let prevClose = chartPrevClose ?? regularPrice;
  let useExtended = false;

  if (inRegWindow && regularOpenedToday) {
    session = 'REGULAR';
    sessionLabel = '盤中';
    price = regularPrice ?? latestBarClose ?? chartPrevClose;
    prevClose = chartPrevClose ?? regularPrice;
  } else if ((inPreWindow || (inRegWindow && !regularOpenedToday)) && hasTodayPreBar && !regularOpenedToday) {
    session = 'PRE';
    sessionLabel = '盤前';
    useExtended = true;
    price = +latestBarClose.toFixed(2);
    prevClose = regularPrice ?? chartPrevClose;
  } else if (inPostWindow && hasTodayPostBar) {
    session = 'POST';
    sessionLabel = '盤後';
    useExtended = true;
    price = +latestBarClose.toFixed(2);
    prevClose = regularPrice ?? chartPrevClose;
  } else {
    session = 'CLOSED';
    sessionLabel = '收盤';
    price = regularPrice ?? latestBarClose ?? chartPrevClose;
    prevClose = chartPrevClose ?? regularPrice;
  }

  return {
    session,
    sessionLabel,
    price: price !== null ? +Number(price).toFixed(2) : null,
    regularPrice: regularPrice !== null ? +Number(regularPrice).toFixed(2) : null,
    prevClose: prevClose !== null ? +Number(prevClose).toFixed(2) : null,
    useExtended,
    latestBarTs,
    hasTodayPreBar,
    regularOpenedToday,
  };
}

// DST-aware US Eastern Time schedule for the 23/5 US Equities Trading regime
// (Effective Dec 6, 2026: Nasdaq / NYSE Arca / Cboe EDGX / MEMX / 24X)
// - Overnight (Night): Sun–Thu 21:00 – next day 04:00 ET (Taiwan winter 10:00–17:00)
// - Pre-Market:        Mon–Fri 04:00 – 09:30 ET          (Taiwan winter 17:00–22:30)
// - Regular:           Mon–Fri 09:30 – 16:00 ET          (Taiwan winter 22:30–05:00)
// - Post-Market:       Mon–Fri 16:00 – 20:00 ET          (Taiwan winter 05:00–09:00)
// - Daily Pause:       Mon–Thu 20:00 – 21:00 ET          (Taiwan winter 09:00–10:00)
function getUsEasternSchedule(nowMs = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(nowMs));
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  const dowMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dow = dowMap[map.weekday] ?? 0;
  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute) || 0;
  const hm = hour * 100 + minute;

  const isOvernightWindow =
    (dow === 0 && hm >= 2100) ||
    (dow >= 1 && dow <= 4 && (hm >= 2100 || hm < 400)) ||
    (dow === 5 && hm < 400);
  const isDailyMaintWindow = dow >= 1 && dow <= 4 && hm >= 2000 && hm < 2100;

  return { dow, hm, isOvernightWindow, isDailyMaintWindow };
}

async function fetchNasdaqExtendedQuote(symbol, isEtf = false) {
  const cls = isEtf ? 'etf' : 'stocks';
  const url = `https://api.nasdaq.com/api/quote/${encodeURIComponent(symbol)}/info?assetclass=${cls}`;
  const data = await fetchJsonWithTimeout(
    url,
    { headers: { Accept: 'application/json' } },
    3500
  );
  const d = data?.data;
  if (!d?.primaryData) return null;

  const status = String(d.marketStatus || '');
  const p = d.primaryData;
  const isLiveExtended = (Boolean(p.isRealTime) || /global|overnight|extended|pre|after|open|gt/i.test(status)) && !/^closed$/i.test(status);
  const price = parseNum(String(p.lastSalePrice || '').replace(/[$,]/g, ''));
  const change = parseNum(String(p.netChange || '').replace(/[$,+]/g, ''));
  const changePct = parseNum(String(p.percentageChange || '').replace(/[%,+]/g, ''));
  const bid = parseNum(String(p.bidPrice || '').replace(/[$,]/g, ''));
  const ask = parseNum(String(p.askPrice || '').replace(/[$,]/g, ''));

  return {
    marketStatus: status,
    isLiveExtended,
    price: price !== null ? +price.toFixed(2) : null,
    change: change !== null ? +change.toFixed(2) : null,
    changePct: changePct !== null ? +changePct.toFixed(2) : null,
    bid: bid !== null ? +bid.toFixed(2) : null,
    ask: ask !== null ? +ask.toFixed(2) : null,
    tsSec: Math.floor(Date.now() / 1000),
  };
}

const US_ETF_HINTS = new Set(['SPY', 'QQQ', 'SOXX', 'SMH', 'VOO', 'VTI', 'IWM', 'DIA', 'TLT', 'GLD', 'SLV', 'TQQQ', 'SQQQ', 'SOXL', 'SOXS', 'NVDU', 'NVDL', 'TSLL']);
const yahooOvernightBaseCache = new Map();
const YAHOO_OVERNIGHT_BASE_TTL_MS = 5 * 60 * 1000;
const lastGoodOvernightCache = new Map();
const LAST_GOOD_OVERNIGHT_TTL_MS = 90 * 1000;

// Fetch ALL US equities & ETFs in 1 single synchronized Nasdaq Watchlist request (avoids Akamai burst throttling & keeps all rows synced)
async function fetchNasdaqBatchQuotes(symbols) {
  const clean = [...new Set(symbols.map(s => String(s || '').trim().toUpperCase()).filter(s => s && !s.startsWith('^') && !s.includes('=') && !s.endsWith('.TW') && !s.endsWith('.TWO')))];
  if (!clean.length) return {};

  const params = [];
  for (const sym of clean) {
    const lower = sym.toLowerCase();
    if (US_ETF_HINTS.has(sym)) {
      params.push(`symbol=${encodeURIComponent(`${lower}|etf`)}`);
    } else {
      // Query both stocks & etf so any user-added US ETF (e.g. VOO, QQQM) resolves in the same single request
      params.push(`symbol=${encodeURIComponent(`${lower}|stocks`)}`);
      params.push(`symbol=${encodeURIComponent(`${lower}|etf`)}`);
    }
  }
  const url = `https://api.nasdaq.com/api/quote/watchlist?${params.join('&')}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const data = await fetchJsonWithTimeout(
        url,
        { headers: { Accept: 'application/json' } },
        attempt === 0 ? 3500 : 4200
      );
      const rows = Array.isArray(data?.data) ? data.data : [];
      if (!rows.length) continue;

      const out = {};
      for (const row of rows) {
        const sym = String(row.symbol || '').toUpperCase();
        if (!sym) continue;
        const status = String(row.marketStatus || '');
        const price = parseNum(String(row.lastSalePrice || '').replace(/[$,]/g, ''));
        if (price === null) continue;
        const change = parseNum(String(row.netChange || '').replace(/[$,+]/g, ''));
        const changePct = parseNum(String(row.percentageChange || '').replace(/[%,+]/g, ''));
        const vol = parseNum(String(row.volume || '').replace(/,/g, ''));
        const isLiveExtended = Boolean(status && !/^closed$/i.test(status));
        const parsedMs = row.lastTradeTimestampDateTime ? Date.parse(row.lastTradeTimestampDateTime) : NaN;
        const tsSec = Number.isFinite(parsedMs) ? Math.floor(parsedMs / 1000) : Math.floor(Date.now() / 1000);

        out[sym] = {
          marketStatus: status,
          isLiveExtended,
          isEtf: String(row.assetClass || '').toUpperCase() === 'ETF',
          price: +price.toFixed(2),
          change: change !== null ? +change.toFixed(2) : null,
          changePct: changePct !== null ? +changePct.toFixed(2) : null,
          volume: vol !== null && vol > 0 ? Math.round(vol) : null,
          bid: null,
          ask: null,
          tsSec,
        };
      }
      if (Object.keys(out).length) return out;
    } catch {
      // Retry once on transient timeout/reset
    }
  }
  return {};
}

function buildOvernightQuote(upper, baseQ, nq) {
  const prevClose = baseQ.regularPrice ?? (nq.change !== null ? +(nq.price - nq.change).toFixed(2) : baseQ.prevClose);
  const change = nq.change !== null ? nq.change : (prevClose !== null ? +(nq.price - prevClose).toFixed(2) : 0);
  const changePct = nq.changePct !== null ? nq.changePct : (prevClose ? +((change / prevClose) * 100).toFixed(2) : 0);
  const tsSec = nq.tsSec || Math.floor(Date.now() / 1000);
  const quote = {
    ...baseQ,
    market: nq.isEtf ? 'ETF' : baseQ.market,
    source: 'NASDAQ/YAHOO',
    price: nq.price,
    prevClose: prevClose ?? nq.price,
    change,
    changePct,
    volume: nq.volume && nq.volume > (baseQ.volume || 0) ? nq.volume : baseQ.volume,
    bid: nq.bid ?? baseQ.bid ?? null,
    ask: nq.ask ?? baseQ.ask ?? null,
    session: 'NIGHT',
    sessionLabel: '夜盤中',
    updatedAt: new Date(tsSec * 1000).toISOString(),
    updatedAtLabel: fmtTaipeiLabelFromUnix(tsSec),
  };
  lastGoodOvernightCache.set(upper, { quote, at: Date.now() });
  return quote;
}

// 3. Fetch US Stocks / Indices / Fallback via Yahoo Finance v8 Chart endpoint (+ Synchronized Nasdaq 23/5 Overnight)
async function fetchSingleYahooQuote(symbol, sharedBatchNqPromise = null) {
  const upper = symbol.toUpperCase();
  const isTw = upper.endsWith('.TW') || upper.endsWith('.TWO') || upper === '^TWII';
  const isIndex = upper.startsWith('^') || upper.includes('=');
  const usSched = (!isTw && !isIndex) ? getUsEasternSchedule() : null;

  const resolveNq = async () => {
    if (!usSched?.isOvernightWindow) return null;
    if (sharedBatchNqPromise) {
      const batch = await sharedBatchNqPromise;
      if (batch?.[upper]) return batch[upper];
      return null;
    }
    return fetchNasdaqExtendedQuote(upper, US_ETF_HINTS.has(upper)).catch(() => null);
  };

  // Fast path during US Overnight: regular-session OHLC is frozen from 4:00 PM ET, reuse 5m base cache!
  if (usSched?.isOvernightWindow) {
    const cachedBase = yahooOvernightBaseCache.get(upper);
    if (cachedBase && Date.now() - cachedBase.at < YAHOO_OVERNIGHT_BASE_TTL_MS) {
      const nq = await resolveNq();
      if (nq?.isLiveExtended && nq.price !== null) {
        return buildOvernightQuote(upper, cachedBase.quote, nq);
      }
      const sticky = lastGoodOvernightCache.get(upper);
      if (sticky && Date.now() - sticky.at < LAST_GOOD_OVERNIGHT_TTL_MS) {
        return sticky.quote;
      }
      return cachedBase.quote;
    }
  }

  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  let lastErr;

  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=5m&includePrePost=true&_=${Date.now()}`;
      const data = await fetchJsonWithTimeout(url, {}, 4500);
      const result = data?.chart?.result?.[0];
      if (!result?.meta) throw new Error('Empty Yahoo chart result');

      const meta = result.meta;
      const timestamps = result.timestamp || [];
      const quote0 = result.indicators?.quote?.[0] || {};
      const closes = quote0.close || [];
      const opens = quote0.open || [];
      const resolved = resolveYahooSessionAndBase(meta, timestamps, closes);
      let { session, sessionLabel, price, regularPrice, prevClose, useExtended, latestBarTs, regularOpenedToday } = resolved;

      if (price === null) throw new Error('No price available');

      // Yahoo v8 chart meta does not include regularMarketOpen; derive the true regular-session open
      // from the first valid regular bar (timestamp >= cp.regular.start) so open != current price.
      const regStart = meta.currentTradingPeriod?.regular?.start || 0;
      let sessionOpen = parseNum(meta.regularMarketOpen);
      if (sessionOpen === null) {
        for (let i = 0; i < timestamps.length; i++) {
          const ov = parseNum(opens[i]);
          if (ov === null) continue;
          if (!regularOpenedToday || !regStart || timestamps[i] >= regStart) {
            sessionOpen = ov;
            break;
          }
        }
      }
      if (sessionOpen === null) {
        const firstValidOpen = opens.map(parseNum).find(v => v !== null);
        sessionOpen = firstValidOpen ?? price;
      }

      const dayHigh = parseNum(meta.regularMarketDayHigh) ?? price;
      const dayLow = parseNum(meta.regularMarketDayLow) ?? price;
      const isEtf = meta.instrumentType === 'ETF' || /^00\d{2,4}[A-Z]?\.TWO?$/.test(upper);

      let source = 'YAHOO';
      let bid = null;
      let ask = null;
      let change = prevClose !== null ? +(price - prevClose).toFixed(2) : 0;
      let changePct = prevClose ? +((change / prevClose) * 100).toFixed(2) : 0;
      let dataTs = (useExtended ? latestBarTs : meta.regularMarketTime) || latestBarTs || Math.floor(Date.now() / 1000);

      const rawVol = parseNum(meta.regularMarketVolume) ?? 0;
      const normalizedVol = isTw ? Math.round(rawVol / 1000) : rawVol;

      const week52High = parseNum(meta.fiftyTwoWeekHigh);
      const week52Low = parseNum(meta.fiftyTwoWeekLow);

      const baseQuoteObj = {
        symbol,
        name: NAME_MAP.get(upper) || twseNameCache.get(upper) || twDirCache.bySymbol.get(upper) || meta.shortName || meta.longName || symbol,
        market: isEtf ? 'ETF' : (isTw ? 'TW' : 'US'),
        source,
        currency: meta.currency || (isTw ? 'TWD' : 'USD'),
        price,
        regularPrice: regularPrice ?? price,
        prevClose: prevClose ?? price,
        change,
        changePct,
        open: +Number(sessionOpen).toFixed(2),
        high: +Number(dayHigh).toFixed(2),
        low: +Number(dayLow).toFixed(2),
        week52High: week52High !== null ? +Number(week52High).toFixed(2) : null,
        week52Low: week52Low !== null ? +Number(week52Low).toFixed(2) : null,
        volume: normalizedVol,
        bid,
        ask,
        session,
        sessionLabel,
        updatedAt: new Date(dataTs * 1000).toISOString(),
        updatedAtLabel: fmtTaipeiLabelFromUnix(dataTs),
      };

      // 23/5 US Equities Overnight & Daily Maintenance handling (Nasdaq / NYSE Arca / Cboe EDGX)
      if (usSched) {
        if (usSched.isOvernightWindow && session === 'CLOSED') {
          yahooOvernightBaseCache.set(upper, { quote: baseQuoteObj, at: Date.now() });
          let nq = await resolveNq();
          if (!nq && !sharedBatchNqPromise && isEtf && !US_ETF_HINTS.has(upper)) {
            nq = await fetchNasdaqExtendedQuote(upper, true).catch(() => null);
          }
          if (nq?.isLiveExtended && nq.price !== null) {
            return buildOvernightQuote(upper, baseQuoteObj, nq);
          }
          const sticky = lastGoodOvernightCache.get(upper);
          if (sticky && Date.now() - sticky.at < LAST_GOOD_OVERNIGHT_TTL_MS) {
            return sticky.quote;
          }
        } else if (usSched.isDailyMaintWindow && session === 'CLOSED') {
          baseQuoteObj.sessionLabel = '休市維護';
        }
      }

      return baseQuoteObj;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(`Failed Yahoo quote for ${symbol}`);
}

async function fetchYahooQuotes(symbols) {
  const results = {};
  const usSched = getUsEasternSchedule();
  const usOvernightSyms = usSched.isOvernightWindow
    ? symbols.filter(s => {
        const u = String(s || '').toUpperCase();
        return u && !u.endsWith('.TW') && !u.endsWith('.TWO') && !u.startsWith('^') && !u.includes('=');
      })
    : [];

  // Single synchronized Nasdaq batch request for ALL US stocks/ETFs during 23/5 overnight
  const sharedBatchNqPromise = usOvernightSyms.length
    ? fetchNasdaqBatchQuotes(usOvernightSyms).catch(() => ({}))
    : null;

  await Promise.all(
    symbols.map(async sym => {
      try {
        const q = await fetchSingleYahooQuote(sym, sharedBatchNqPromise);
        if (q) results[sym] = q;
      } catch (err) {
        console.warn(`[YAHOO] ${sym} failed:`, err.message);
      }
    })
  );
  return results;
}

// 2-second in-memory dedup cache so simultaneous quote/perf/financials requests share 1 upstream call
const quoteMemCache = new Map();
const QUOTE_MEM_TTL_MS = 2000;

// Unified multi-symbol quote fetcher
export async function getQuotes(rawSymbols) {
  const unique = [...new Set(rawSymbols.map(s => s.trim()).filter(Boolean))];
  const now = Date.now();
  const cachedRes = {};
  const taifexSyms = [];
  const twseSyms = [];
  const yahooSyms = [];

  for (const s of unique) {
    const upper = s.toUpperCase();
    const hit = quoteMemCache.get(upper);
    if (hit && now - hit.at < QUOTE_MEM_TTL_MS) {
      cachedRes[upper] = hit.quote;
      continue;
    }
    if (TAIFEX_PRODUCTS[upper]) {
      taifexSyms.push(upper);
    } else if (upper.endsWith('.TW') || upper.endsWith('.TWO')) {
      twseSyms.push(upper);
    } else {
      yahooSyms.push(upper);
    }
  }

  const [taifexRes, twseRes, yahooRes] = await Promise.all([
    taifexSyms.length ? fetchTaifexQuotes(taifexSyms) : Promise.resolve({}),
    twseSyms.length ? fetchTwseQuotes(twseSyms) : Promise.resolve({}),
    yahooSyms.length ? fetchYahooQuotes(yahooSyms) : Promise.resolve({}),
  ]);

  const fresh = { ...yahooRes, ...twseRes, ...taifexRes };
  const stampedAt = Date.now();
  for (const [k, q] of Object.entries(fresh)) {
    if (q) quoteMemCache.set(k.toUpperCase(), { quote: q, at: stampedAt });
  }

  return { ...cachedRes, ...fresh };
}

// Convert TAIFEX 1-minute ticks to OHLCV bars and aggregate to requested interval
function aggregateBars(bars, intervalMinutes) {
  if (intervalMinutes <= 1) return bars;
  const bucketSec = intervalMinutes * 60;
  const map = new Map();

  for (const bar of bars) {
    const bucket = Math.floor(bar.time / bucketSec) * bucketSec;
    const existing = map.get(bucket);
    if (!existing) {
      map.set(bucket, {
        time: bucket,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        volume: bar.volume,
      });
    } else {
      existing.high = Math.max(existing.high, bar.high);
      existing.low = Math.min(existing.low, bar.low);
      existing.close = bar.close;
      existing.volume += bar.volume;
    }
  }
  return Array.from(map.values()).sort((a, b) => a.time - b.time);
}

function parseTaifexTickTime(cDate, hhmmss, isNight) {
  const y = Number(cDate.slice(0, 4));
  const m = Number(cDate.slice(4, 6)) - 1;
  const d = Number(cDate.slice(6, 8));
  const hh = Number(hhmmss.slice(0, 2));
  const mm = Number(hhmmss.slice(2, 4));
  const ss = Number(hhmmss.slice(4, 6));

  // Taipei is UTC+8; night session ticks after midnight (00:00..05:30) roll to next calendar day
  const dayOffset = isNight && hh < 12 ? 1 : 0;
  const utcMs = Date.UTC(y, m, d + dayOffset, hh - 8, mm, ss);
  return Math.floor(utcMs / 1000);
}

async function fetchTaifexHistory(symbolKey, interval) {
  const spec = TAIFEX_PRODUCTS[symbolKey];
  if (!spec) throw new Error(`Unknown TAIFEX product: ${symbolKey}`);

  // For daily/weekly/monthly K-lines, use ^TWII from Yahoo Finance as long-term reference
  if (interval === '1d' || interval === '1wk' || interval === '1mo') {
    const refRange = interval === '1d' ? '2y' : interval === '1wk' ? '5y' : '10y';
    const ref = await fetchYahooHistory('^TWII', interval, refRange);
    return {
      ...ref,
      symbol: symbolKey,
      name: spec.name,
      referenceNote: '日線 / 週線 / 月線以台灣加權指數 (^TWII) 作為中長期趨勢參考',
    };
  }

  const quote = await fetchTaifexProduct(symbolKey);
  if (!quote?.taifexSymbolId) {
    throw new Error(`No active TAIFEX contract for ${symbolKey}`);
  }

  const data = await fetchJsonWithTimeout('https://mis.taifex.com.tw/futures/api/getChartData1M', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Referer: 'https://mis.taifex.com.tw/futures/RegularSession/EquityIndices/FuturesDomestic/',
    },
    body: JSON.stringify({ SymbolID: quote.taifexSymbolId }),
  });

  const ticks = data?.RtData?.Ticks || [];
  const cDate = data?.RtData?.Quote?.CDate || quote.updatedAt.slice(0, 8).replace(/\D/g, '') || new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const isNight = spec.marketType === '1';

  const rawBars = [];
  const seen = new Set();
  for (const row of ticks) {
    // Field order: [ 'T', 'O', 'H', 'L', 'C', 'V' ]
    const [t, o, h, l, c, v] = row;
    const open = parseNum(o);
    const high = parseNum(h);
    const low = parseNum(l);
    const close = parseNum(c);
    if (open === null || high === null || low === null || close === null) continue;

    const time = parseTaifexTickTime(cDate, String(t).padStart(6, '0'), isNight);
    if (seen.has(time)) continue;
    seen.add(time);

    rawBars.push({
      time,
      open,
      high,
      low,
      close,
      volume: parseNum(v) ?? 0,
    });
  }

  rawBars.sort((a, b) => a.time - b.time);

  const minutesMap = { '1m': 1, '5m': 5, '15m': 15, '30m': 30, '60m': 60 };
  const bars = aggregateBars(rawBars, minutesMap[interval] || 1);

  return {
    symbol: symbolKey,
    name: `${spec.name} (${quote.contractName})`,
    source: 'TAIFEX',
    interval,
    bars,
    quote,
  };
}

async function fetchYahooHistory(symbol, interval = '15m', range) {
  const defaultRangeMap = {
    '1m': '1d',
    '5m': '5d',
    '15m': '5d',
    '30m': '1mo',
    '60m': '3mo',
    '1d': '2y',
    '1wk': '5y',
    '1mo': '10y',
  };
  const effectiveRange = range || defaultRangeMap[interval] || '5d';
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  let lastErr;

  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${effectiveRange}&interval=${interval}&includePrePost=true`;
      const data = await fetchJsonWithTimeout(url);
      const result = data?.chart?.result?.[0];
      if (!result) throw new Error('Empty chart response');

      const timestamps = result.timestamp || [];
      const q = result.indicators?.quote?.[0] || {};
      const opens = q.open || [];
      const highs = q.high || [];
      const lows = q.low || [];
      const closes = q.close || [];
      const volumes = q.volume || [];

      const bars = [];
      const seen = new Set();
      for (let i = 0; i < timestamps.length; i++) {
        const time = timestamps[i];
        const open = opens[i];
        const high = highs[i];
        const low = lows[i];
        const close = closes[i];
        if (
          time == null ||
          open == null ||
          high == null ||
          low == null ||
          close == null ||
          !Number.isFinite(open) ||
          !Number.isFinite(close)
        ) {
          continue;
        }
        if (seen.has(time)) continue;
        seen.add(time);

        bars.push({
          time,
          open: +Number(open).toFixed(2),
          high: +Number(high).toFixed(2),
          low: +Number(low).toFixed(2),
          close: +Number(close).toFixed(2),
          volume: Number(volumes[i] || 0),
        });
      }

      bars.sort((a, b) => a.time - b.time);

      const w52High = parseNum(result.meta?.fiftyTwoWeekHigh);
      const w52Low = parseNum(result.meta?.fiftyTwoWeekLow);

      return {
        symbol,
        name: NAME_MAP.get(symbol.toUpperCase()) || result.meta?.shortName || symbol,
        source: 'YAHOO',
        interval,
        range: effectiveRange,
        week52High: w52High !== null ? +Number(w52High).toFixed(2) : null,
        week52Low: w52Low !== null ? +Number(w52Low).toFixed(2) : null,
        bars,
      };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(`Failed to fetch history for ${symbol}`);
}

export async function getHistory(symbol, interval = '15m', range) {
  const upper = symbol.trim().toUpperCase();
  if (TAIFEX_PRODUCTS[upper]) {
    return fetchTaifexHistory(upper, interval);
  }
  return fetchYahooHistory(upper, interval, range);
}

// Cached full Taiwan stock & ETF directory (~2,400 TWSE + TPEx stocks) for Chinese name search
let twDirCache = { items: [], bySymbol: new Map(), loadedAt: 0 };
const TW_DIR_TTL_MS = 12 * 3600 * 1000;

async function loadTaiwanStockDirectory() {
  if (twDirCache.items.length && Date.now() - twDirCache.loadedAt < TW_DIR_TTL_MS) {
    return twDirCache.items;
  }

  const items = [];
  const bySymbol = new Map();
  const [twseRes, tpexRes] = await Promise.allSettled([
    fetchJsonWithTimeout('https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL', {}, 6000),
    fetchJsonWithTimeout('https://www.tpex.org.tw/openapi/v1/tpex_mainboard_quotes', {}, 6000),
  ]);

  if (twseRes.status === 'fulfilled' && Array.isArray(twseRes.value)) {
    for (const row of twseRes.value) {
      const code = String(row.Code || '').trim();
      const name = String(row.Name || '').trim();
      if (!code || !name) continue;
      const isEtf = code.startsWith('00');
      const symbol = `${code}.TW`;
      bySymbol.set(symbol, name);
      items.push({
        symbol,
        code,
        name,
        market: isEtf ? 'ETF' : 'TW',
        exchange: isEtf ? 'TWSE ETF' : 'TWSE 上市',
      });
    }
  }

  if (tpexRes.status === 'fulfilled' && Array.isArray(tpexRes.value)) {
    for (const row of tpexRes.value) {
      const code = String(row.SecuritiesCompanyCode || '').trim();
      const name = String(row.CompanyName || '').trim();
      if (!code || !name) continue;
      const isEtf = code.startsWith('00');
      const symbol = `${code}.TWO`;
      bySymbol.set(symbol, name);
      items.push({
        symbol,
        code,
        name,
        market: isEtf ? 'ETF' : 'TW',
        exchange: isEtf ? 'TPEx ETF' : 'TPEx 上櫃',
      });
    }
  }

  if (items.length) {
    twDirCache = { items, bySymbol, loadedAt: Date.now() };
  }
  return twDirCache.items;
}

export async function searchSymbols(query, category = 'ALL') {
  const q = (query || '').trim();
  const filterCat = list =>
    !category || category === 'ALL' ? list : list.filter(x => x.market === category);

  if (!q) return filterCat(POPULAR_SYMBOLS).slice(0, 20);

  const lower = q.toLowerCase();
  const localMatches = POPULAR_SYMBOLS.filter(item =>
    item.symbol.toLowerCase().includes(lower) ||
    item.name.toLowerCase().includes(lower) ||
    item.keywords.toLowerCase().includes(lower)
  );

  // Full Taiwan stock & ETF directory search (supports ANY Chinese stock name or code!)
  let twDirMatches = [];
  const hasCjk = /[\u4e00-\u9fff]/.test(q);
  const isTwCode = /^\d{2,6}[A-Za-z]?$/.test(q);
  if (hasCjk || isTwCode) {
    try {
      const dir = await loadTaiwanStockDirectory();
      const exact = [];
      const partial = [];
      for (const item of dir) {
        if (item.code === q.toUpperCase() || item.name === q) {
          exact.push(item);
        } else if (
          item.name.toLowerCase().includes(lower) ||
          item.code.toLowerCase().startsWith(lower)
        ) {
          partial.push(item);
        }
      }
      twDirMatches = [...exact, ...partial].slice(0, 16);
    } catch {
      // Directory unavailable, fall through to live TWSE MIS / Yahoo
    }
  }

  // If user typed a 4-6 digit Taiwan stock/ETF code and directory missed it, resolve live via TWSE MIS
  const twLiveMatches = [];
  if (/^\d{4,6}[A-Za-z]?$/.test(q) && !twDirMatches.some(m => m.code === q.toUpperCase())) {
    const code = q.toUpperCase();
    try {
      const twseUrl = `https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=${encodeURIComponent(`tse_${code}.tw|otc_${code}.tw`)}&json=1&delay=0`;
      const twseData = await fetchJsonWithTimeout(twseUrl, {
        headers: { Referer: 'https://mis.twse.com.tw/stock/fibest.jsp' },
      }, 4500);
      for (const row of twseData?.msgArray || []) {
        if (!row.c) continue;
        const isOtc = row.ex === 'otc' || String(row.key || '').startsWith('otc_');
        const isEtf = String(row.c).startsWith('00');
        twLiveMatches.push({
          symbol: `${row.c}.${isOtc ? 'TWO' : 'TW'}`,
          name: row.n || row.nf || code,
          market: isEtf ? 'ETF' : 'TW',
          exchange: isOtc ? 'TPEx 上櫃' : 'TWSE 上市',
        });
      }
    } catch {
      // Ignore
    }
  }

  let remoteMatches = [];
  if (!hasCjk) {
    try {
      const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0`;
      const data = await fetchJsonWithTimeout(url, {}, 5000);
      remoteMatches = (data?.quotes || [])
        .filter(item => item.symbol && ['EQUITY', 'ETF', 'INDEX', 'FUTURE'].includes(item.quoteType))
        .map(item => {
          const sym = item.symbol.toUpperCase();
          const isTw = sym.endsWith('.TW') || sym.endsWith('.TWO') || sym === '^TWII';
          const isEtf = item.quoteType === 'ETF';
          return {
            symbol: sym,
            name: NAME_MAP.get(sym) || item.shortname || item.longname || sym,
            market: isEtf ? 'ETF' : (isTw ? 'TW' : 'US'),
            exchange: item.exchDisp || item.exchange || '',
          };
        });
    } catch {
      // Local + TW directory still work
    }
  }

  const merged = [];
  const seen = new Set();
  for (const item of [...localMatches, ...twDirMatches, ...twLiveMatches, ...remoteMatches]) {
    if (!seen.has(item.symbol)) {
      seen.add(item.symbol);
      merged.push(item);
    }
  }
  return filterCat(merged).slice(0, 20);
}

// 4. Live Financial News + Major Price-Impacting Event Detector (Zero API Key)
const EVENT_RULES = [
  {
    impact: 'bearish',
    impactLabel: '利空風險',
    patterns: [
      { re: /跌停|重挫|暴跌|崩跌/, tag: '急跌警示' },
      { re: /不如預期|未達標|財報失色|獲利下滑|虧損/, tag: '財報利空' },
      { re: /營收衰退|營收年減|營收月減|下修財測|下修/, tag: '展望下修' },
      { re: /關稅|禁令|制裁|出口管制|反壟斷|訴訟|罰款/, tag: '政策/法規風險' },
      { re: /降評|砍目標價|外資大賣|倒貨/, tag: '法人降評' },
      { re: /處置股|注意股|分盤交易|違約|減資|增資稀釋|停工|火災|裁員/, tag: '重大風險事件' },
      { re: /利空/, tag: '市場利空' },
    ],
  },
  {
    impact: 'bullish',
    impactLabel: '利多催化',
    patterns: [
      { re: /漲停|飆漲|大漲|強攻/, tag: '強勢大漲' },
      { re: /營收創高|創歷史新高|創同期新高|營收大增|營收暴衝/, tag: '營收創高' },
      { re: /優於預期|財報亮眼|獲利大增|法說報喜|上修財測/, tag: '財報利多' },
      { re: /大單|AI大單|擴產|新廠|新品發表|合作案|切入供應鏈/, tag: '訂單/擴產' },
      { re: /調升目標價|目標價上調|買進評等|外資大買|加碼/, tag: '法人看多' },
      { re: /庫藏股|配息創高|高殖利率|受惠|利多/, tag: '利多題材' },
    ],
  },
  {
    impact: 'catalyst',
    impactLabel: '重大日程',
    patterns: [
      { re: /除息|除權|填息|配息|股利/, tag: '除權息/配息' },
      { re: /法說會|法人說明會/, tag: '法說會' },
      { re: /財報|季報|年報|EPS/, tag: '財報事件' },
      { re: /聯準會|Fed|FOMC|升息|降息|利率|CPI|非農/, tag: '總經/利率' },
      { re: /結算日|台指期結算|MSCI|調整權重|股東會|併購|收購|分拆/, tag: '關鍵日程' },
    ],
  },
];

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .trim();
}

function classifyHeadline(title) {
  for (const group of EVENT_RULES) {
    for (const rule of group.patterns) {
      if (rule.re.test(title)) {
        return {
          impact: group.impact,
          impactLabel: group.impactLabel,
          tag: rule.tag,
        };
      }
    }
  }
  return null;
}

// Block user-forum / discussion-board / SEO spam sources that re-index old threads with fresh dates
const NOISY_NEWS_SOURCE_RE = /討論牆|股市爆料同學會|爆料同學會|Dcard|Mobile01|PTT|TOP1markets|討論區|理財寶討論/i;

const US_NEWS_ALIASES = {
  NVDA: ['nvidia', 'nvda', '輝達'],
  AAPL: ['apple', 'aapl', '蘋果'],
  TSLA: ['tesla', 'tsla', '特斯拉'],
  TSM: ['tsm', 'tsmc', '台積電', '台積adr', '台積電adr'],
  SNDK: ['sandisk', 'sndk', '聖碟', '晟碟'],
  AMD: ['amd', '超微'],
  MSFT: ['microsoft', 'msft', '微軟'],
  META: ['meta', '臉書', 'facebook'],
  AMZN: ['amazon', 'amzn', '亞馬遜'],
  GOOGL: ['google', 'alphabet', 'googl', '谷歌'],
  GOOG: ['google', 'alphabet', 'goog', '谷歌'],
  INTC: ['intel', 'intc', '英特爾'],
  AVGO: ['broadcom', 'avgo', '博通'],
  MU: ['micron', 'mu', '美光'],
  PLTR: ['palantir', 'pltr'],
  ARM: ['arm', '安謀'],
  ASML: ['asml', '艾司摩爾'],
  SPY: ['spy', 's&p', '標普', '美股'],
  QQQ: ['qqq', 'nasdaq', '那斯達克', '那指', '美股'],
  SOXX: ['soxx', '費半', '半導體', 'semiconductor'],
  SMH: ['smh', '費半', '半導體', 'semiconductor'],
};

function stripCdata(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .trim();
}

function normalizeNewsTitleKey(title) {
  return String(title || '')
    .replace(/【[^】]{1,20}】/g, '')
    .replace(/〈[^〉]{1,20}〉/g, '')
    .replace(/《[^》]{1,20}》/g, '')
    .replace(/[\s\-_|｜：:「」『』()（）\[\],，.。!！?？/]/g, '')
    .toLowerCase()
    .slice(0, 22);
}

function isNoisyNewsItem(title, source) {
  return NOISY_NEWS_SOURCE_RE.test(title || '') || NOISY_NEWS_SOURCE_RE.test(source || '');
}

function isMarketWideSymbol(upper) {
  return (
    upper.startsWith('TXF:') ||
    upper.startsWith('MXF:') ||
    upper.startsWith('TMF:') ||
    upper.startsWith('EXF:') ||
    upper.startsWith('^')
  );
}

function buildRelevanceTokens(symbol, name) {
  const upper = symbol.toUpperCase();
  const cleanCode = upper.replace(/\.TWO?$/, '');
  const tokens = new Set();
  if (cleanCode.length >= 2) tokens.add(cleanCode.toLowerCase());

  const resolvedName = (name || NAME_MAP.get(upper) || twseNameCache.get(upper) || twDirCache.bySymbol.get(upper) || '').trim();
  if (resolvedName && resolvedName.toUpperCase() !== upper) {
    // Extract Chinese name segments (e.g. "NVIDIA 輝達" -> "輝達", "台積電 ADR" -> "台積電")
    const zhMatches = resolvedName.match(/[\u4e00-\u9fff]{2,}/g) || [];
    for (const z of zhMatches) {
      if (z !== '股份有限公司' && z !== '科技' && z !== '電子') tokens.add(z.toLowerCase());
    }
    // Extract primary English brand word (e.g. "Sandisk Corporation" -> "sandisk")
    const enMatches = resolvedName.match(/[A-Za-z]{3,}/g) || [];
    for (const w of enMatches) {
      const lw = w.toLowerCase();
      if (!['corp', 'corporation', 'inc', 'ltd', 'limited', 'adr', 'company', 'holdings', 'group', 'tech', 'technologies', 'electronics', 'semiconductor', 'engineering', 'microelectronics'].includes(lw)) {
        tokens.add(lw);
      }
    }
  }

  for (const alias of US_NEWS_ALIASES[cleanCode] || []) {
    tokens.add(alias.toLowerCase());
  }
  return Array.from(tokens);
}

function titleMatchesSymbol(title, tokens) {
  if (!tokens.length) return true;
  const low = String(title || '').toLowerCase();
  return tokens.some(tok => {
    if (/^[a-z0-9]{2,4}$/.test(tok)) {
      // Short alphanumeric ticker/code: avoid matching inside unrelated words/numbers
      const re = new RegExp(`(^|[^a-z0-9])${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i');
      return re.test(low);
    }
    return low.includes(tok);
  });
}

function buildNewsQuery(symbol, name) {
  const upper = symbol.toUpperCase();
  if (upper.startsWith('TXF:') || upper.startsWith('MXF:') || upper.startsWith('TMF:')) {
    return '(台指期 OR 台股 OR 費半) (夜盤 OR 盤中 OR 開盤 OR 收盤) when:7d';
  }
  if (upper.startsWith('EXF:')) {
    return '(電子期 OR 台股電子股 OR 半導體) (盤中 OR 收盤 OR 股價) when:7d';
  }
  if (upper === '^TWII') return '(台股 OR 加權指數 OR 大盤) (盤中 OR 收盤 OR 外資) when:7d';
  if (upper === '^SOX') return '(費城半導體 OR 費半) (美股 OR 半導體 OR 指數) when:7d';
  if (upper === '^IXIC') return '(那斯達克 OR 那指) (美股 OR 科技股) when:7d';
  if (upper === '^GSPC') return '(標普500 OR S&P500) (美股 OR 聯準會) when:7d';

  const cleanCode = upper.replace(/\.TWO?$/, '');
  const cleanName = (name || NAME_MAP.get(upper) || twseNameCache.get(upper) || twDirCache.bySymbol.get(upper) || '').replace(/\s+/g, ' ').trim();
  if (upper.endsWith('.TW') || upper.endsWith('.TWO')) {
    return cleanName && cleanName !== upper && /[\u4e00-\u9fff]/.test(cleanName)
      ? `("${cleanName}" OR "${cleanCode}") (股價 OR 營收 OR 財報 OR 除息 OR 法說 OR 盤中) when:14d`
      : `"${cleanCode}" (台股 OR 營收 OR 股價 OR 財報) when:14d`;
  }
  const enBrand = cleanName.split(/\s+/).find(w => /^[A-Za-z]{3,}$/.test(w) && !/^(corp|inc|ltd|adr)$/i.test(w));
  const zhBrand = (cleanName.match(/[\u4e00-\u9fff]{2,}/) || [])[0];
  const terms = [...new Set([zhBrand, enBrand, cleanCode].filter(Boolean))];
  const subject = terms.map(t => `"${t}"`).join(' OR ');
  return `(${subject}) (股價 OR 財報 OR 營收 OR stock OR earnings) when:14d`;
}

// Authoritative Source A: 鉅亨網 Anue 官方個股 / 分類即時新聞 API (strictly chronological)
async function fetchCnyesNews(symbol) {
  const upper = symbol.toUpperCase();
  let url = '';
  if (upper.startsWith('TXF:') || upper.startsWith('MXF:') || upper.startsWith('TMF:') || upper.startsWith('EXF:') || upper === '^TWII') {
    url = 'https://api.cnyes.com/media/api/v1/newslist/category/tw_stock?limit=16';
  } else if (upper === '^SOX' || upper === '^IXIC' || upper === '^GSPC') {
    url = 'https://api.cnyes.com/media/api/v1/newslist/category/us_stock?limit=16';
  } else if (upper.endsWith('.TW') || upper.endsWith('.TWO')) {
    const code = upper.replace(/\.TWO?$/, '');
    url = `https://api.cnyes.com/media/api/v1/newslist/${encodeURIComponent(`TWS:${code}:STOCK`)}/symbolNews?limit=15`;
  } else if (!upper.startsWith('^') && !upper.includes('=')) {
    url = `https://api.cnyes.com/media/api/v1/newslist/${encodeURIComponent(`USS:${upper}:STOCK`)}/symbolNews?limit=15`;
  }
  if (!url) return [];

  const data = await fetchJsonWithTimeout(url, {}, 4200);
  const rows = data?.items?.data || [];
  const out = [];
  for (const row of rows) {
    const title = decodeXmlEntities(row.title || '');
    const pubSec = Number(row.publishAt);
    if (!title || !Number.isFinite(pubSec) || pubSec <= 0) continue;
    const ts = pubSec * 1000;
    const link = row.newsId ? `https://news.cnyes.com/news/id/${row.newsId}` : '';
    if (!link) continue;
    out.push({
      title,
      link,
      source: '鉅亨網 Anue',
      publishedAt: new Date(ts).toISOString(),
      timestamp: ts,
      trustedSymbolTagged: false, // Still verify title relevance for stock-specific feeds
    });
  }
  return out;
}

// Authoritative Source B: Yahoo 奇摩股市官方個股新聞與重大訊息 RSS (TW stocks/ETFs)
async function fetchYahooTwStockRss(symbol) {
  const upper = symbol.toUpperCase();
  if (!upper.endsWith('.TW') && !upper.endsWith('.TWO')) return [];
  const url = `https://tw.stock.yahoo.com/rss?s=${encodeURIComponent(upper)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4200);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': UA } });
    if (!res.ok) return [];
    const xml = await res.text();
    const out = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match;
    while ((match = itemRegex.exec(xml)) !== null) {
      const block = match[1];
      const title = decodeXmlEntities(stripCdata((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1]));
      const link = decodeXmlEntities(stripCdata((block.match(/<link>([\s\S]*?)<\/link>/) || [])[1]));
      const pubDate = decodeXmlEntities(stripCdata((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1]));
      if (!title || !link || !pubDate) continue;
      const ts = Date.parse(pubDate);
      if (!Number.isFinite(ts) || ts <= 0) continue;
      const isMops = title.startsWith('【公告】');
      out.push({
        title,
        link,
        source: isMops ? '公開資訊觀測站' : 'Yahoo奇摩股市',
        publishedAt: new Date(ts).toISOString(),
        timestamp: ts,
        trustedSymbolTagged: isMops,
      });
    }
    return out;
  } finally {
    clearTimeout(timer);
  }
}

// Authoritative Source C: Yahoo Finance Breaking News (US stocks/ETFs)
async function fetchYahooFinanceNews(symbol) {
  const upper = symbol.toUpperCase();
  if (upper.endsWith('.TW') || upper.endsWith('.TWO') || upper.includes(':')) return [];
  const yUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(upper)}&quotesCount=0&newsCount=10`;
  const yData = await fetchJsonWithTimeout(yUrl, {}, 4200);
  const out = [];
  for (const item of yData?.news || []) {
    if (!item.title || !item.link || !item.providerPublishTime) continue;
    const ts = Number(item.providerPublishTime) * 1000;
    if (!Number.isFinite(ts) || ts <= 0) continue;
    out.push({
      title: String(item.title).trim(),
      link: item.link,
      source: item.publisher || 'Yahoo Finance',
      publishedAt: new Date(ts).toISOString(),
      timestamp: ts,
      trustedSymbolTagged: false,
    });
  }
  return out;
}

// Supplementary Source D: Google News RSS with date window & FULL XML scan (never truncate before sorting by date!)
async function fetchGoogleNewsRss(query, timeoutMs = 4800) {
  const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(rssUrl, { signal: controller.signal, headers: { 'User-Agent': UA } });
    if (!res.ok) return [];
    const xml = await res.text();
    const out = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match;
    while ((match = itemRegex.exec(xml)) !== null) {
      const block = match[1];
      const rawTitle = decodeXmlEntities(stripCdata((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1]));
      const link = decodeXmlEntities(stripCdata((block.match(/<link>([\s\S]*?)<\/link>/) || [])[1]));
      const pubDate = decodeXmlEntities(stripCdata((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1]));
      const sourceTag = decodeXmlEntities(stripCdata((block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1]));
      if (!rawTitle || !link || !pubDate) continue;
      const ts = Date.parse(pubDate);
      // Never fake Date.now() when pubDate is missing/unparseable
      if (!Number.isFinite(ts) || ts <= 0) continue;
      const dashIdx = rawTitle.lastIndexOf(' - ');
      const title = dashIdx > 8 ? rawTitle.slice(0, dashIdx).trim() : rawTitle;
      const source = sourceTag || (dashIdx > 8 ? rawTitle.slice(dashIdx + 3).trim() : '財經新聞');
      out.push({
        title,
        link,
        source,
        publishedAt: new Date(ts).toISOString(),
        timestamp: ts,
        trustedSymbolTagged: false,
      });
    }
    return out;
  } finally {
    clearTimeout(timer);
  }
}

export async function getNewsAndEvents(symbol, name = '') {
  const upper = symbol.toUpperCase();
  const query = buildNewsQuery(symbol, name);
  const marketWide = isMarketWideSymbol(upper);
  const tokens = marketWide ? [] : buildRelevanceTokens(symbol, name);

  // Fetch all authoritative sources in parallel
  const [cnyesRes, yahooTwRes, yahooUsRes, googleRes] = await Promise.allSettled([
    fetchCnyesNews(upper),
    fetchYahooTwStockRss(upper),
    fetchYahooFinanceNews(upper),
    fetchGoogleNewsRss(query),
  ]);

  const rawPool = [
    ...(cnyesRes.status === 'fulfilled' ? cnyesRes.value : []),
    ...(yahooTwRes.status === 'fulfilled' ? yahooTwRes.value : []),
    ...(yahooUsRes.status === 'fulfilled' ? yahooUsRes.value : []),
    ...(googleRes.status === 'fulfilled' ? googleRes.value : []),
  ];

  const nowMs = Date.now();
  const MAX_FUTURE_SKEW_MS = 60 * 60 * 1000;
  const FRESH_30D_MS = 30 * 24 * 3600 * 1000;
  const FALLBACK_90D_MS = 90 * 24 * 3600 * 1000;
  const MAJOR_EVENT_72H_MS = 72 * 3600 * 1000;

  // Sort ALL candidates strictly by publish time descending BEFORE deduplicating
  rawPool.sort((a, b) => b.timestamp - a.timestamp);

  const seenKeys = new Set();
  const freshItems = [];
  const olderItems = [];

  for (const item of rawPool) {
    if (!item.title || !item.link) continue;
    if (item.timestamp > nowMs + MAX_FUTURE_SKEW_MS) continue;
    const ageMs = nowMs - item.timestamp;
    if (ageMs > FALLBACK_90D_MS) continue;
    if (isNoisyNewsItem(item.title, item.source)) continue;

    // For individual stocks, keep only articles actually about this company/ticker (or official MOPS announcements)
    if (!marketWide && !item.trustedSymbolTagged && !titleMatchesSymbol(item.title, tokens)) {
      continue;
    }

    const key = normalizeNewsTitleKey(item.title);
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);

    const enriched = {
      title: item.title,
      link: item.link,
      source: item.source,
      publishedAt: item.publishedAt,
      timestamp: item.timestamp,
      event: classifyHeadline(item.title),
    };

    if (ageMs <= FRESH_30D_MS) {
      freshItems.push(enriched);
    } else {
      olderItems.push(enriched);
    }
  }

  // Prefer news within the last 30 days; only pad with 31-90d items if fewer than 4 recent stories exist
  const finalNews = freshItems.length >= 4
    ? freshItems.slice(0, 16)
    : [...freshItems, ...olderItems].slice(0, 16);

  // Only surface articles from the last 72 hours as breaking "Major Price-Impacting Events"
  const majorEvents = finalNews
    .filter(n => n.event !== null && (nowMs - n.timestamp) <= MAJOR_EVENT_72H_MS)
    .slice(0, 8);

  return {
    symbol,
    query,
    news: finalNews,
    majorEvents,
    timestamp: nowMs,
  };
}

// 5. Earnings Call / Investor Conference Summary (法說會重點整理)
const EARNINGS_TOPICS = [
  { id: 'guidance', label: '營收與營運展望', icon: '📈', re: /營收|財測|展望|指引|季增|年增|全年|下季|明年|成長/ },
  { id: 'margin',   label: '獲利與毛利率',   icon: '💰', re: /毛利率|毛利|EPS|獲利|淨利|營益率|稀釋|本益比|每股/ },
  { id: 'capex',    label: '資本支出與擴產', icon: '🏭', re: /資本支出|擴產|設廠|新廠|產能|製程|奈米|CoWoS|先進封裝|海外/ },
  { id: 'orders',   label: '訂單與產品動能', icon: '🚀', re: /AI|訂單|漲價|客戶|需求|出貨|市占|伺服器|新品|晶片|供應鏈/ },
  { id: 'summary',  label: '法說重點總覽',   icon: '📋', re: /重點|整理包|懶人包|一次看|全說了|法說|財報會議|股利|配息/ },
];

function classifyEarningsTopic(title) {
  for (const topic of EARNINGS_TOPICS) {
    if (topic.re.test(title)) {
      return { id: topic.id, label: topic.label, icon: topic.icon };
    }
  }
  return { id: 'summary', label: '法說重點總覽', icon: '📋' };
}

function buildEarningsQuery(symbol, name) {
  const upper = symbol.toUpperCase();
  if (upper.startsWith('TXF:') || upper.startsWith('MXF:') || upper.startsWith('TMF:') || upper.startsWith('EXF:') || upper === '^TWII') {
    return '(台股 法說會 重點整理) OR (台積電 聯發科 鴻海 法說) when:60d';
  }
  if (upper === '^SOX' || upper === '^IXIC' || upper === '^GSPC') {
    return '(美股 科技股 財報 法說會 展望) when:60d';
  }
  const cleanCode = upper.replace(/\.TWO?$/, '');
  const cleanName = (name || NAME_MAP.get(upper) || twseNameCache.get(upper) || twDirCache.bySymbol.get(upper) || '').replace(/\s+/g, ' ').trim();
  if (upper.endsWith('.TW') || upper.endsWith('.TWO')) {
    return cleanName && cleanName !== upper && /[\u4e00-\u9fff]/.test(cleanName)
      ? `("${cleanName}" OR "${cleanCode}") (法說會 OR 法說 OR 財報 OR 展望 OR 毛利率 OR EPS) when:120d`
      : `"${cleanCode}" (法說會 OR 財報 OR 展望) when:120d`;
  }
  const enBrand = cleanName.split(/\s+/).find(w => /^[A-Za-z]{3,}$/.test(w) && !/^(corp|inc|ltd|adr)$/i.test(w));
  const zhBrand = (cleanName.match(/[\u4e00-\u9fff]{2,}/) || [])[0];
  const terms = [...new Set([zhBrand, enBrand, cleanCode].filter(Boolean))];
  const subject = terms.map(t => `"${t}"`).join(' OR ');
  return `(${subject}) (法說會 OR 財報 OR 展望 OR 毛利率 OR earnings) when:120d`;
}

export async function getEarningsSummary(symbol, name = '') {
  const upper = symbol.toUpperCase();
  const query = buildEarningsQuery(symbol, name);
  const marketWide = isMarketWideSymbol(upper);
  const tokens = marketWide ? [] : buildRelevanceTokens(symbol, name);
  const nowMs = Date.now();
  const MAX_AGE_MS = 180 * 24 * 3600 * 1000;

  const rawItems = await fetchGoogleNewsRss(query, 6500).catch(() => []);
  rawItems.sort((a, b) => b.timestamp - a.timestamp);

  const items = [];
  const seen = new Set();

  for (const row of rawItems) {
    if (nowMs - row.timestamp > MAX_AGE_MS) continue;
    if (isNoisyNewsItem(row.title, row.source)) continue;
    if (!marketWide && !titleMatchesSymbol(row.title, tokens)) continue;
    const key = normalizeNewsTitleKey(row.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    items.push({
      title: row.title,
      link: row.link,
      source: row.source,
      topic: classifyEarningsTopic(row.title),
      sentiment: classifyHeadline(row.title),
      publishedAt: row.publishedAt,
      timestamp: row.timestamp,
    });
    if (items.length >= 16) break;
  }

  // Group key highlights by topic (up to 3 per topic)
  const grouped = [];
  for (const topic of EARNINGS_TOPICS) {
    const matched = items.filter(i => i.topic.id === topic.id).slice(0, 3);
    if (matched.length) {
      grouped.push({
        id: topic.id,
        label: topic.label,
        icon: topic.icon,
        items: matched,
      });
    }
  }

  return {
    symbol,
    query,
    grouped,
    briefings: items.slice(0, 14),
    timestamp: nowMs,
  };
}

// 6. Multi-Period Percentage Return Line Series (當日 / 5日 / 10日 / 30日 股價漲幅線圖 + 買進/賣出成交量)
async function fetchYahooRawSeries(symbol, range, interval, includePrePost = false) {
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  const isTwStock = symbol.toUpperCase().endsWith('.TW') || symbol.toUpperCase().endsWith('.TWO');
  let lastErr;
  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&includePrePost=${includePrePost ? 'true' : 'false'}&_=${Date.now()}`;
      const data = await fetchJsonWithTimeout(url);
      const res = data?.chart?.result?.[0];
      if (!res) throw new Error('Empty Yahoo chart result');

      const timestamps = res.timestamp || [];
      const quote0 = res.indicators?.quote?.[0] || {};
      const opens = quote0.open || [];
      const closes = quote0.close || [];
      const volumes = quote0.volume || [];
      const points = [];
      const seen = new Set();
      let prevPx = parseNum(res.meta?.chartPreviousClose) ?? parseNum(res.meta?.previousClose) ?? null;

      for (let i = 0; i < timestamps.length; i++) {
        const t = timestamps[i];
        const c = closes[i];
        if (t == null || c == null || !Number.isFinite(c) || seen.has(t)) continue;
        seen.add(t);
        const o = opens[i] != null && Number.isFinite(opens[i]) ? Number(opens[i]) : (prevPx ?? Number(c));
        const rawV = Number(volumes[i] || 0);
        const vol = Number.isFinite(rawV) && rawV > 0
          ? (isTwStock ? Math.round(rawV / 1000) : Math.round(rawV))
          : 0;
        const side = Number(c) > o ? 'buy' : (Number(c) < o ? 'sell' : (prevPx != null && Number(c) < prevPx ? 'sell' : 'buy'));
        prevPx = Number(c);
        points.push({ time: t, price: +Number(c).toFixed(2), volume: vol, side });
      }
      points.sort((a, b) => a.time - b.time);

      // Yahoo Finance occasionally injects cumulative daily volume into individual US intraday bars (e.g. 150M-240M in a 1m bar).
      // Detect and replace extreme cumulative-volume glitch spikes with the median bar volume.
      if (interval !== '1d' && points.length >= 10) {
        const posVols = points.map(p => p.volume).filter(v => v > 0).sort((a, b) => a - b);
        if (posVols.length >= 10) {
          const med = posVols[Math.floor(posVols.length / 2)];
          const p95 = posVols[Math.floor(posVols.length * 0.95)];
          const metaVolRaw = parseNum(res.meta?.regularMarketVolume) || 0;
          const metaVol = isTwStock ? Math.round(metaVolRaw / 1000) : Math.round(metaVolRaw);
          const rawSum = posVols.reduce((acc, v) => acc + v, 0);

          let cap = Infinity;
          if (interval === '1m' && metaVol > 0 && rawSum > metaVol * 1.15) {
            cap = Math.max(med * 40, Math.round(metaVol * 0.12));
          } else if (interval === '15m' || interval === '60m') {
            cap = Math.max(med * 15, p95 * 4);
          }

          if (Number.isFinite(cap) && cap > 0) {
            for (const p of points) {
              if (p.volume > cap) p.volume = med;
            }
          }
        }
      }

      let prevClose = parseNum(res.meta?.chartPreviousClose) ?? parseNum(res.meta?.previousClose) ?? points[0]?.price ?? null;
      if (range === '1d' && includePrePost && points.length) {
        const resolved = resolveYahooSessionAndBase(res.meta, timestamps, closes);
        if (resolved.hasTodayPreBar && !resolved.regularOpenedToday && resolved.regularPrice) {
          prevClose = resolved.regularPrice;
        }
      }
      return { points, prevClose, meta: res.meta || {} };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(`Failed to fetch ${range}/${interval} for ${symbol}`);
}

function buildReturnPeriod(label, rawPoints, basePrice, isDaily = false, volUnit = '股') {
  if (!rawPoints || !rawPoints.length || !basePrice || basePrice <= 0) {
    return {
      label,
      basePrice: basePrice ?? null,
      lastPrice: null,
      change: null,
      changePct: null,
      highPct: null,
      lowPct: null,
      buyVol: 0,
      sellVol: 0,
      totalVol: 0,
      netVol: 0,
      buyPct: 50,
      sellPct: 50,
      volUnit,
      isDaily,
      points: [],
    };
  }

  let highPct = -Infinity;
  let lowPct = Infinity;
  let buyVol = 0;
  let sellVol = 0;
  let prevPrice = basePrice;

  const points = rawPoints.map(p => {
    const pct = +(((p.price - basePrice) / basePrice) * 100).toFixed(2);
    if (pct > highPct) highPct = pct;
    if (pct < lowPct) lowPct = pct;
    const v = Math.max(0, Math.round(Number(p.volume || 0)));
    const side = p.side || (p.price >= prevPrice ? 'buy' : 'sell');
    if (side === 'buy') buyVol += v;
    else sellVol += v;
    prevPrice = p.price;
    return { time: p.time, value: pct, price: p.price, volume: v, side };
  });

  const totalVol = buyVol + sellVol;
  const buyPct = totalVol > 0 ? +((buyVol / totalVol) * 100).toFixed(1) : 50;
  const sellPct = totalVol > 0 ? +(100 - buyPct).toFixed(1) : 50;
  const last = points[points.length - 1];

  return {
    label,
    basePrice: +Number(basePrice).toFixed(2),
    lastPrice: last.price,
    change: +(last.price - basePrice).toFixed(2),
    changePct: last.value,
    highPct: Number.isFinite(highPct) ? highPct : 0,
    lowPct: Number.isFinite(lowPct) ? lowPct : 0,
    buyVol,
    sellVol,
    totalVol,
    netVol: buyVol - sellVol,
    buyPct,
    sellPct,
    volUnit,
    isDaily,
    points,
  };
}

function sliceLastNTradingDays(points, nDays, fallbackPrevClose) {
  if (!points.length) return { sliced: [], basePrice: fallbackPrevClose };

  const dayOf = unixSec => new Date((unixSec + 8 * 3600) * 1000).toISOString().slice(0, 10);
  const uniqueDays = [];
  const daySet = new Set();
  for (const p of points) {
    const d = dayOf(p.time);
    if (!daySet.has(d)) {
      daySet.add(d);
      uniqueDays.push(d);
    }
  }

  if (uniqueDays.length <= nDays) {
    return { sliced: points, basePrice: fallbackPrevClose || points[0].price };
  }

  const startDay = uniqueDays[uniqueDays.length - nDays];
  const startIdx = points.findIndex(p => dayOf(p.time) >= startDay);
  if (startIdx <= 0) {
    return { sliced: points, basePrice: fallbackPrevClose || points[0].price };
  }

  return {
    sliced: points.slice(startIdx),
    basePrice: points[startIdx - 1].price,
  };
}

export async function getPerformanceSeries(symbol) {
  const upper = symbol.trim().toUpperCase();
  const isTaifex = !!TAIFEX_PRODUCTS[upper];
  const isTwStock = upper.endsWith('.TW') || upper.endsWith('.TWO');
  const yahooSym = isTaifex ? '^TWII' : upper;
  const dayVolUnit = isTaifex ? '口' : (isTwStock ? '張' : '股');
  const multiVolUnit = isTwStock ? '張' : (isTaifex ? '口' : '股');

  const [dayRes, fiveRes, twoMoRes, liveQRes] = await Promise.allSettled([
    isTaifex ? fetchTaifexHistory(upper, '1m') : fetchYahooRawSeries(yahooSym, '1d', '1m', true),
    fetchYahooRawSeries(yahooSym, '5d', '15m', false),
    fetchYahooRawSeries(yahooSym, '2mo', '60m', false),
    isTaifex ? Promise.resolve({}) : getQuotes([upper]),
  ]);

  const liveQ = liveQRes.status === 'fulfilled' ? liveQRes.value?.[upper] : null;

  let p1d;
  if (isTaifex && dayRes.status === 'fulfilled') {
    const bars = dayRes.value.bars || [];
    const base = dayRes.value.quote?.prevClose ?? bars[0]?.open ?? null;
    let prevPx = base;
    p1d = buildReturnPeriod(
      '當日即時',
      bars.map(b => {
        const side = b.close > b.open ? 'buy' : (b.close < b.open ? 'sell' : (prevPx != null && b.close < prevPx ? 'sell' : 'buy'));
        prevPx = b.close;
        return { time: b.time, price: b.close, volume: Math.max(0, Math.round(b.volume || 0)), side };
      }),
      base,
      false,
      dayVolUnit
    );
  } else if (!isTaifex) {
    let rawPts = dayRes.status === 'fulfilled' ? [...(dayRes.value.points || [])] : [];
    let base = dayRes.status === 'fulfilled' ? dayRes.value.prevClose : null;

    if (!rawPts.length) {
      try {
        const fb = await fetchYahooRawSeries(yahooSym, '1d', '5m', true);
        rawPts = [...(fb.points || [])];
        base = fb.prevClose ?? base;
      } catch {
        // Fallback to live quote below
      }
    }

    // Real-time sync: backfill during Taiwan opening 09:00–09:20 when Yahoo 1m/5m is empty,
    // and append latest live TWSE/Nasdaq tick so the 1d chart matches live price with zero lag!
    if (liveQ && liveQ.price != null && liveQ.prevClose != null) {
      const nowSec = Math.floor(Date.now() / 1000);
      const isTwLive = liveQ.source === 'TWSE' && liveQ.session === 'REGULAR';
      const isUsNightLive = liveQ.session === 'NIGHT' && liveQ.source === 'NASDAQ/YAHOO';

      if (!rawPts.length) {
        base = liveQ.prevClose;
        const openPx = liveQ.open ?? liveQ.price;
        const side = liveQ.price >= openPx ? 'buy' : 'sell';
        rawPts = [
          { time: nowSec - 60, price: +Number(openPx).toFixed(2), volume: 0, side: 'buy' },
          { time: nowSec, price: +Number(liveQ.price).toFixed(2), volume: Math.max(0, Math.round(liveQ.volume || 0)), side },
        ];
      } else if (isTwLive || isUsNightLive) {
        if (isTwLive) base = liveQ.prevClose;
        const lastPt = rawPts[rawPts.length - 1];
        const tickSide = liveQ.price >= lastPt.price ? 'buy' : 'sell';
        if (nowSec > lastPt.time + 30) {
          rawPts.push({ time: nowSec, price: +Number(liveQ.price).toFixed(2), volume: 0, side: tickSide });
        } else if (Math.abs(lastPt.price - liveQ.price) > 0.001) {
          rawPts[rawPts.length - 1] = { ...lastPt, price: +Number(liveQ.price).toFixed(2), side: tickSide };
        }
      }
    }

    p1d = buildReturnPeriod('當日即時', rawPts, base, false, dayVolUnit);
  } else {
    p1d = buildReturnPeriod('當日即時', [], null, false, dayVolUnit);
  }

  const p5d =
    fiveRes.status === 'fulfilled'
      ? buildReturnPeriod('5日', fiveRes.value.points, fiveRes.value.prevClose, false, multiVolUnit)
      : buildReturnPeriod('5日', [], null, false, multiVolUnit);

  let p10d = buildReturnPeriod('10日', [], null, false, multiVolUnit);
  let p30d = buildReturnPeriod('30日', [], null, false, multiVolUnit);

  if (twoMoRes.status === 'fulfilled' && twoMoRes.value.points.length) {
    const raw60 = twoMoRes.value.points;
    const s10 = sliceLastNTradingDays(raw60, 10, twoMoRes.value.prevClose);
    const s30 = sliceLastNTradingDays(raw60, 30, twoMoRes.value.prevClose);
    p10d = buildReturnPeriod('10日', s10.sliced, s10.basePrice, false, multiVolUnit);
    p30d = buildReturnPeriod('30日', s30.sliced, s30.basePrice, false, multiVolUnit);
  } else {
    // Fallback to daily bars if 2mo/60m unavailable
    try {
      const daily = await fetchYahooRawSeries(yahooSym, '3mo', '1d');
      const s10 = sliceLastNTradingDays(daily.points, 10, daily.prevClose);
      const s30 = sliceLastNTradingDays(daily.points, 30, daily.prevClose);
      p10d = buildReturnPeriod('10日', s10.sliced, s10.basePrice, true, multiVolUnit);
      p30d = buildReturnPeriod('30日', s30.sliced, s30.basePrice, true, multiVolUnit);
    } catch {
      // keep empty
    }
  }

  return {
    symbol: upper,
    periods: {
      '1d': p1d,
      '5d': p5d,
      '10d': p10d,
      '30d': p30d,
    },
    referenceNote: isTaifex
      ? '當日為期交所即時逐分走勢；5日 / 10日 / 30日以台灣加權指數 (^TWII) 作為區間參考'
      : '',
    timestamp: Date.now(),
  };
}

// 7. Taiwan Broker-Branch Buy/Sell Flow (券商分點進出排行 + 主力平均成本 + 三大法人)
const BROKER_HOSTS = [
  'fubon-ebrokerdj.fbs.com.tw',
  'djinfo.cathaysec.com.tw',
  'kgieworld.moneydj.com',
  'justdata.yuanta.com.tw',
];

const BROKER_PERIOD_LABEL = {
  '1': '近 1 日',
  '2': '近 5 日',
  '3': '近 10 日',
  '4': '近 20 日',
};

function tagBrokerType(name) {
  const n = String(name || '');
  if (/摩根|高盛|美林|花旗|瑞銀|野村|大和|法銀巴黎|匯豐|麥格理|德意志|美商|港商|新加坡商|台灣匯立|法商/.test(n)) {
    return { label: '外資', cls: 'foreign' };
  }
  if (/凱基-台北|凱基-松山|凱基-信義|富邦-建國|富邦-嘉義|元大-土城|元大-嘉義|群益-大安|永豐金-松山/.test(n)) {
    return { label: '隔日沖常客', cls: 'daytrade' };
  }
  if (/臺銀|台銀|土銀|合庫|第一金|華南永昌|兆豐|彰銀|臺企銀|台企銀/.test(n)) {
    return { label: '官股', cls: 'gov' };
  }
  return null;
}

// // Cached TWSE T86 & TPEx 3-Institutional daily tables (refreshed every 10 min)
let t86Cache = { date: '', map: new Map(), loadedAt: 0 };
let tpex3iCache = { date: '', map: new Map(), loadedAt: 0 };
const instHistCache = new Map();
const T86_TTL_MS = 10 * 60 * 1000;

async function getInstitutionalRow(code, isOtc = false) {
  if (!isOtc) {
    if (t86Cache.map.size && Date.now() - t86Cache.loadedAt < T86_TTL_MS) {
      return { date: t86Cache.date, row: t86Cache.map.get(code) || null };
    }
    try {
      const data = await fetchJsonWithTimeout(
        'https://www.twse.com.tw/rwd/zh/fund/T86?response=json&selectType=ALLBUT0999',
        {},
        7500
      );
      if (Array.isArray(data?.data) && data.data.length) {
        const map = new Map();
        for (const r of data.data) {
          const c = String(r[0] || '').trim();
          if (!c) continue;
          const foreignBuy = Math.round(((parseNum(r[2]) || 0) + (parseNum(r[5]) || 0)) / 1000);
          const foreignSell = Math.round(((parseNum(r[3]) || 0) + (parseNum(r[6]) || 0)) / 1000);
          const foreignNet = Math.round(((parseNum(r[4]) || 0) + (parseNum(r[7]) || 0)) / 1000);

          const trustBuy = Math.round((parseNum(r[8]) || 0) / 1000);
          const trustSell = Math.round((parseNum(r[9]) || 0) / 1000);
          const trustNet = Math.round((parseNum(r[10]) || 0) / 1000);

          const dealerBuy = Math.round(((parseNum(r[12]) || 0) + (parseNum(r[15]) || 0)) / 1000);
          const dealerSell = Math.round(((parseNum(r[13]) || 0) + (parseNum(r[16]) || 0)) / 1000);
          const dealerNet = Math.round((parseNum(r[11]) || 0) / 1000);

          const totalBuy = foreignBuy + trustBuy + dealerBuy;
          const totalSell = foreignSell + trustSell + dealerSell;
          const totalNet = Math.round(
            (parseNum(r[18]) ?? ((parseNum(r[4]) || 0) + (parseNum(r[7]) || 0) + (parseNum(r[10]) || 0) + (parseNum(r[11]) || 0))) / 1000
          );

          map.set(c, {
            foreignBuy, foreignSell, foreignNet,
            trustBuy, trustSell, trustNet,
            dealerBuy, dealerSell, dealerNet,
            totalBuy, totalSell, totalNet,
          });
        }
        t86Cache = { date: data.date || '', map, loadedAt: Date.now() };
        return { date: t86Cache.date, row: map.get(code) || null };
      }
    } catch (err) {
      console.warn('[T86] institutional fetch failed:', err.message);
    }
    return { date: t86Cache.date, row: t86Cache.map.get(code) || null };
  }

  // TPEx OTC official 3-institutional daily buy/sell/net shares (OpenAPI primary, legacy fallback)
  if (tpex3iCache.map.size && Date.now() - tpex3iCache.loadedAt < T86_TTL_MS) {
    return { date: tpex3iCache.date, row: tpex3iCache.map.get(code) || null };
  }

  const pickKeyVal = (obj, candidates) => {
    for (const k of candidates) {
      if (obj[k] !== undefined && obj[k] !== '') return obj[k];
    }
    const normTargets = candidates.map(c => c.replace(/\s+/g, '').toLowerCase());
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined || v === '') continue;
      if (normTargets.includes(k.replace(/\s+/g, '').toLowerCase())) return v;
    }
    return null;
  };

  try {
    const list = await fetchJsonWithTimeout(
      'https://www.tpex.org.tw/openapi/v1/tpex_3insti_daily_trading',
      {},
      4800
    );
    if (Array.isArray(list) && list.length) {
      const map = new Map();
      let rawDate = '';
      for (const r of list) {
        const c = String(r.SecuritiesCompanyCode || '').trim();
        if (!c) continue;
        if (!rawDate && r.Date) {
          const digits = String(r.Date).replace(/\D/g, '');
          if (digits.length === 7) {
            rawDate = String(Number(digits.slice(0, 3)) + 1911) + digits.slice(3);
          } else if (digits.length >= 8) {
            rawDate = digits.slice(0, 8);
          }
        }
        const foreignBuy = Math.round((parseNum(pickKeyVal(r, ['ForeignInvestorsIncludeMainlandAreaInvestors-TotalBuy', 'Foreign Investors include Mainland Area Investors (Foreign Dealers excluded)-Total Buy'])) || 0) / 1000);
        const foreignSell = Math.round((parseNum(pickKeyVal(r, ['ForeignInvestorsIncludeMainlandAreaInvestors-TotalSell', 'Foreign Investors include Mainland Area Investors (Foreign Dealers excluded)-Total Sell'])) || 0) / 1000);
        const foreignDiffRaw = parseNum(pickKeyVal(r, ['ForeignInvestorsIncludeMainlandAreaInvestors-Difference', 'ForeignInvestorsInclude MainlandAreaInvestors-Difference', 'Foreign Investors include Mainland Area Investors (Foreign Dealers excluded)-Difference']));
        const foreignNet = foreignDiffRaw != null ? Math.round(foreignDiffRaw / 1000) : (foreignBuy - foreignSell);

        const trustBuy = Math.round((parseNum(pickKeyVal(r, ['SecuritiesInvestmentTrustCompanies-TotalBuy'])) || 0) / 1000);
        const trustSell = Math.round((parseNum(pickKeyVal(r, ['SecuritiesInvestmentTrustCompanies-TotalSell'])) || 0) / 1000);
        const trustDiffRaw = parseNum(pickKeyVal(r, ['SecuritiesInvestmentTrustCompanies-Difference']));
        const trustNet = trustDiffRaw != null ? Math.round(trustDiffRaw / 1000) : (trustBuy - trustSell);

        const dealerBuy = Math.round((parseNum(pickKeyVal(r, ['Dealers-TotalBuy'])) || 0) / 1000);
        const dealerSell = Math.round((parseNum(pickKeyVal(r, ['Dealers-TotalSell'])) || 0) / 1000);
        const dealerDiffRaw = parseNum(pickKeyVal(r, ['Dealers-Difference']));
        const dealerNet = dealerDiffRaw != null ? Math.round(dealerDiffRaw / 1000) : (dealerBuy - dealerSell);

        const totalBuy = foreignBuy + trustBuy + dealerBuy;
        const totalSell = foreignSell + trustSell + dealerSell;
        const totalDiffRaw = parseNum(pickKeyVal(r, ['TotalDifference']));
        const totalNet = totalDiffRaw != null ? Math.round(totalDiffRaw / 1000) : (foreignNet + trustNet + dealerNet);

        map.set(c, {
          foreignBuy, foreignSell, foreignNet,
          trustBuy, trustSell, trustNet,
          dealerBuy, dealerSell, dealerNet,
          totalBuy, totalSell, totalNet,
        });
      }
      if (map.size) {
        tpex3iCache = { date: rawDate, map, loadedAt: Date.now() };
        return { date: tpex3iCache.date, row: map.get(code) || null };
      }
    }
  } catch (err) {
    console.warn('[TPEx 3insti OpenAPI] fetch failed:', err.message);
  }

  // Legacy TPEx fallback with tight 3s timeout
  try {
    const data = await fetchJsonWithTimeout(
      'https://www.tpex.org.tw/web/stock/3insti/daily_trade/3itrade_hedge_result.php?l=zh-tw&o=json&se=EW&t=D',
      {},
      3000
    );
    const list = data?.tables?.[0]?.data || data?.aaData || [];
    if (Array.isArray(list) && list.length) {
      const map = new Map();
      for (const r of list) {
        const c = String(r[0] || '').trim();
        if (!c) continue;
        const foreignBuy = Math.round((parseNum(r[8]) || 0) / 1000);
        const foreignSell = Math.round((parseNum(r[9]) || 0) / 1000);
        const foreignNet = Math.round((parseNum(r[10]) || 0) / 1000);

        const trustBuy = Math.round((parseNum(r[11]) || 0) / 1000);
        const trustSell = Math.round((parseNum(r[12]) || 0) / 1000);
        const trustNet = Math.round((parseNum(r[13]) || 0) / 1000);

        const dealerBuy = Math.round((parseNum(r[20]) || 0) / 1000);
        const dealerSell = Math.round((parseNum(r[21]) || 0) / 1000);
        const dealerNet = Math.round((parseNum(r[22]) || 0) / 1000);

        const totalBuy = foreignBuy + trustBuy + dealerBuy;
        const totalSell = foreignSell + trustSell + dealerSell;
        const totalNet = Math.round((parseNum(r[23]) ?? (foreignNet + trustNet + dealerNet) * 1000) / 1000);

        map.set(c, {
          foreignBuy, foreignSell, foreignNet,
          trustBuy, trustSell, trustNet,
          dealerBuy, dealerSell, dealerNet,
          totalBuy, totalSell, totalNet,
        });
      }
      const rawDate = String(data?.date || data?.reportDate || '').replace(/\D/g, '');
      tpex3iCache = { date: rawDate, map, loadedAt: Date.now() };
      return { date: tpex3iCache.date, row: map.get(code) || null };
    }
  } catch (err) {
    console.warn('[TPEx 3insti] fallback failed:', err.message);
  }
  return { date: tpex3iCache.date, row: tpex3iCache.map.get(code) || null };
}

async function fetchInstitutionalHistory(code) {
  const hit = instHistCache.get(code);
  if (hit && Date.now() - hit.at < T86_TTL_MS) return hit.data;

  const end = new Date(Date.now() + 8 * 3600 * 1000);
  const start = new Date(end.getTime() - 45 * 86400 * 1000);
  const fmtYmd = d => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  const cStr = fmtYmd(start);
  const dStr = fmtYmd(end);

  for (const host of BROKER_HOSTS) {
    try {
      const url = `https://${host}/z/zc/zcl/zcl.djhtm?a=${encodeURIComponent(code)}&c=${cStr}&d=${dStr}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': UA, Accept: 'text/html,*/*' },
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const html = new TextDecoder('big5').decode(await res.arrayBuffer());
      const trs = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
      const rows = [];
      for (const m of trs) {
        const cells = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(c =>
          c[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ').trim()
        );
        if (cells.length >= 6 && /^\d{2,3}\/\d{2}\/\d{2}$/.test(cells[0])) {
          const [ry, rm, rd] = cells[0].split('/');
          const adYear = Number(ry) + 1911;
          rows.push({
            date: `${adYear}/${rm}/${rd}`,
            shortDate: `${rm}/${rd}`,
            foreignNet: Math.round(parseNum(cells[1]) || 0),
            trustNet: Math.round(parseNum(cells[2]) || 0),
            dealerNet: Math.round(parseNum(cells[3]) || 0),
            totalNet: Math.round(parseNum(cells[4]) || 0),
            foreignHoldPct: parseNum(String(cells[9] || '').replace('%', '')),
            totalHoldPct: parseNum(String(cells[10] || '').replace('%', '')),
          });
        }
      }
      if (rows.length) {
        const sliced = rows.slice(0, 15);
        instHistCache.set(code, { data: sliced, at: Date.now() });
        return sliced;
      }
    } catch {
      // Try next mirror
    }
  }
  return hit?.data || [];
}

function calcStreak(list, key) {
  if (!list.length) return 0;
  const first = list[0][key] || 0;
  if (first === 0) return 0;
  const sign = first > 0 ? 1 : -1;
  let count = 0;
  for (const row of list) {
    const v = row[key] || 0;
    if ((sign > 0 && v > 0) || (sign < 0 && v < 0)) count += 1;
    else break;
  }
  return sign * count;
}

function buildInstitutionalTrend(todayRow, history, dateLabel) {
  const hist = Array.isArray(history) ? history : [];
  const latest = todayRow || (hist[0] ? {
    foreignBuy: null, foreignSell: null, foreignNet: hist[0].foreignNet,
    trustBuy: null, trustSell: null, trustNet: hist[0].trustNet,
    dealerBuy: null, dealerSell: null, dealerNet: hist[0].dealerNet,
    totalBuy: null, totalSell: null, totalNet: hist[0].totalNet,
  } : null);

  if (!latest && !hist.length) return null;

  const effDate = dateLabel || hist[0]?.date || '';
  const sumN = (n, key) => hist.slice(0, n).reduce((s, r) => s + (r[key] || 0), 0);

  const sum5 = {
    foreign: sumN(5, 'foreignNet'),
    trust: sumN(5, 'trustNet'),
    dealer: sumN(5, 'dealerNet'),
    total: sumN(5, 'totalNet'),
  };
  const sum10 = {
    foreign: sumN(10, 'foreignNet'),
    trust: sumN(10, 'trustNet'),
    dealer: sumN(10, 'dealerNet'),
    total: sumN(10, 'totalNet'),
  };

  const streaks = {
    foreign: calcStreak(hist, 'foreignNet'),
    trust: calcStreak(hist, 'trustNet'),
    dealer: calcStreak(hist, 'dealerNet'),
    total: calcStreak(hist, 'totalNet'),
  };

  const foreignHoldPct = hist[0]?.foreignHoldPct ?? null;
  const totalHoldPct = hist[0]?.totalHoldPct ?? null;
  const holdRefIdx = Math.min(4, hist.length - 1);
  const foreignHoldDelta5d =
    foreignHoldPct != null && hist[holdRefIdx]?.foreignHoldPct != null
      ? +(foreignHoldPct - hist[holdRefIdx].foreignHoldPct).toFixed(2)
      : null;
  const totalHoldDelta5d =
    totalHoldPct != null && hist[holdRefIdx]?.totalHoldPct != null
      ? +(totalHoldPct - hist[holdRefIdx].totalHoldPct).toFixed(2)
      : null;

  // Trend classification & actionable narrative
  const f = latest.foreignNet || 0;
  const t = latest.trustNet || 0;
  const d = latest.dealerNet || 0;
  const tot = latest.totalNet || 0;
  const f5 = sum5.foreign;
  const t5 = sum5.trust;
  const tot5 = sum5.total;

  let verdict = '籌碼多空觀望';
  let tone = 'neutral';
  let summary = '三大法人進出幅度平緩，短期以區間震盪整理為主。';

  if (f > 0 && t > 0 && d > 0) {
    verdict = '三法同步買超';
    tone = 'bull';
    summary = `外資、投信與自營商同站買方，合計淨買超 +${tot.toLocaleString()} 張，籌碼集中度強勁，有利多頭波段延續。`;
  } else if (f > 0 && t > 0) {
    verdict = '土洋齊買吸籌';
    tone = 'bull';
    summary = `外資（+${f.toLocaleString()} 張）與投信（+${t.toLocaleString()} 張）聯手買超，屬中長線最穩健的法人共振多頭訊號。`;
  } else if (f < 0 && t < 0 && d < 0) {
    verdict = '三法同步賣超';
    tone = 'bear';
    summary = `外資、投信與自營商全面調節，合計淨賣超 ${tot.toLocaleString()} 張，短線籌碼承壓，宜待法人賣壓收斂再行介入。`;
  } else if (f < 0 && t < 0) {
    verdict = '土洋齊賣調節';
    tone = 'bear';
    summary = `外資（${f.toLocaleString()} 張）與投信（${t.toLocaleString()} 張）同步站在賣方，上檔套牢壓力加重，需防範籌碼鬆動。`;
  } else if (t > 0 && f < 0) {
    verdict = '土洋對作（投信撐盤）';
    tone = tot5 >= 0 ? 'bull' : 'neutral';
    summary = `外資逢高調節 ${f.toLocaleString()} 張，但投信逆勢承接 +${t.toLocaleString()} 張護盤，屬典型土洋對作格局，觀察投信是否延續買超。`;
  } else if (f > 0 && t < 0) {
    verdict = '土洋對作（外資回補）';
    tone = tot >= 0 ? 'bull' : 'neutral';
    summary = `外資積極回補 +${f.toLocaleString()} 張，投信則順勢結帳 ${t.toLocaleString()} 張，外資主導盤面方向。`;
  } else if (tot > 0 && tot5 > 0) {
    verdict = '法人偏多吸籌';
    tone = 'bull';
    summary = `三大法人近 5 日累計淨買超 +${tot5.toLocaleString()} 張，籌碼流向偏多。`;
  } else if (tot < 0 && tot5 < 0) {
    verdict = '法人偏空調節';
    tone = 'bear';
    summary = `三大法人近 5 日累計淨賣超 ${tot5.toLocaleString()} 張，籌碼偏空整理。`;
  }

  const fmtStreakTxt = (who, s) =>
    s >= 2 ? `${who}連買 ${s} 日` : s <= -2 ? `${who}連賣 ${Math.abs(s)} 日` : null;

  const signals = [];
  const streakParts = [
    fmtStreakTxt('外資', streaks.foreign),
    fmtStreakTxt('投信', streaks.trust),
    fmtStreakTxt('自營商', streaks.dealer),
  ].filter(Boolean);
  if (streakParts.length) {
    signals.push(`連續動向：${streakParts.join(' · ')}。`);
  }

  if (hist.length >= 2) {
    const prevTot = hist[1].totalNet || 0;
    if (tot > 0 && prevTot < 0) {
      signals.push(`轉折訊號：三大法人由賣轉買（昨日 ${prevTot.toLocaleString()} → 今日 +${tot.toLocaleString()} 張），留意低檔止跌契機。`);
    } else if (tot < 0 && prevTot > 0) {
      signals.push(`轉折訊號：三大法人由買轉賣（昨日 +${prevTot.toLocaleString()} → 今日 ${tot.toLocaleString()} 張），留意短線獲利了結賣壓。`);
    }
  }

  if (hist.length >= 5) {
    signals.push(
      `波段累積：近 5 日三大法人合計 ${tot5 >= 0 ? '+' : ''}${tot5.toLocaleString()} 張（外資 ${f5 >= 0 ? '+' : ''}${f5.toLocaleString()} / 投信 ${t5 >= 0 ? '+' : ''}${t5.toLocaleString()}）${hist.length >= 10 ? `；近 10 日合計 ${sum10.total >= 0 ? '+' : ''}${sum10.total.toLocaleString()} 張` : ''}。`
    );
  }

  if (foreignHoldPct != null) {
    const deltaTxt =
      foreignHoldDelta5d != null
        ? `（近 5 日 ${foreignHoldDelta5d > 0 ? '+' : ''}${foreignHoldDelta5d}%）`
        : '';
    signals.push(`持股水位：外資持股比 ${foreignHoldPct}%${deltaTxt}${totalHoldPct != null ? `，三大法人總持股比 ${totalHoldPct}%` : ''}。`);
  }

  return {
    date: effDate,
    ...latest,
    streaks,
    sum5,
    sum10,
    foreignHoldPct,
    totalHoldPct,
    foreignHoldDelta5d,
    totalHoldDelta5d,
    trend: { verdict, tone, summary, signals },
    history: hist.slice(0, 10),
  };
}

const marginCodeCache = new Map();
let twseMarginCache = { map: new Map(), loadedAt: 0 };
const MARGIN_TTL_MS = 10 * 60 * 1000;

async function fetchMoneyDjMarginRow(code) {
  const hit = marginCodeCache.get(code);
  if (hit && Date.now() - hit.at < MARGIN_TTL_MS) {
    return { date: hit.date, row: hit.row };
  }

  for (const host of BROKER_HOSTS) {
    try {
      const url = `https://${host}/z/zc/zcn/zcn_${encodeURIComponent(code)}.djhtm`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': UA, Accept: 'text/html,*/*' },
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const html = new TextDecoder('big5').decode(await res.arrayBuffer());
      const trs = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
      for (const m of trs) {
        const cells = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(c =>
          c[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ').trim()
        );
        if (cells.length >= 15 && /^\d{2,3}\/\d{2}\/\d{2}$/.test(cells[0])) {
          const [ry, rm, rd] = cells[0].split('/');
          const dateStr = `${Number(ry) + 1911}/${rm}/${rd}`;
          const mBuy = Math.round(parseNum(cells[1]) || 0);
          const mSell = Math.round(parseNum(cells[2]) || 0);
          const mBal = Math.round(parseNum(cells[4]) || 0);
          const mChg = Math.round(parseNum(cells[5]) || 0);
          const mLimit = Math.round(parseNum(cells[6]) || 0);
          const mUse = parseNum(String(cells[7] || '').replace('%', ''));
          const sSell = Math.round(parseNum(cells[8]) || 0);
          const sBuy = Math.round(parseNum(cells[9]) || 0);
          const sBal = Math.round(parseNum(cells[11]) || 0);
          const sChg = Math.round(parseNum(cells[12]) || 0);
          const offset = Math.round(parseNum(cells[14]) || 0);
          const row = {
            marginBuy: mBuy,
            marginSell: mSell,
            marginPrev: mBal - mChg,
            marginBalance: mBal,
            marginChange: mChg,
            marginLimit: mLimit,
            marginUsePct: mUse != null ? +Number(mUse).toFixed(2) : (mLimit > 0 ? +((mBal / mLimit) * 100).toFixed(2) : null),
            shortBuy: sBuy,
            shortSell: sSell,
            shortPrev: sBal - sChg,
            shortBalance: sBal,
            shortChange: sChg,
            offsetting: offset,
          };
          marginCodeCache.set(code, { date: dateStr, row, at: Date.now() });
          return { date: dateStr, row };
        }
      }
    } catch {
      // Try next MoneyDJ mirror
    }
  }
  return hit ? { date: hit.date, row: hit.row } : { date: '', row: null };
}

async function getMarginRow(code, isTwOtc) {
  const mdj = await fetchMoneyDjMarginRow(code);
  if (mdj?.row) return mdj;

  // Fallback for TWSE stocks via MI_MARGN OpenAPI
  if (!isTwOtc) {
    if (twseMarginCache.map.size && Date.now() - twseMarginCache.loadedAt < MARGIN_TTL_MS) {
      return { date: '', row: twseMarginCache.map.get(code) || null };
    }
    try {
      const list = await fetchJsonWithTimeout('https://openapi.twse.com.tw/v1/exchangeReport/MI_MARGN', {}, 6500);
      if (Array.isArray(list) && list.length) {
        const map = new Map();
        for (const r of list) {
          const c = String(r['股票代號'] || '').trim();
          if (!c) continue;
          const mBuy = Math.round(parseNum(r['融資買進']) || 0);
          const mSell = Math.round(parseNum(r['融資賣出']) || 0);
          const mPrev = Math.round(parseNum(r['融資前日餘額']) || 0);
          const mBal = Math.round(parseNum(r['融資今日餘額']) || 0);
          const mLimit = Math.round(parseNum(r['融資限額']) || 0);
          const sBuy = Math.round(parseNum(r['融券買進']) || 0);
          const sSell = Math.round(parseNum(r['融券賣出']) || 0);
          const sPrev = Math.round(parseNum(r['融券前日餘額']) || 0);
          const sBal = Math.round(parseNum(r['融券今日餘額']) || 0);
          const offset = Math.round(parseNum(r['資券互抵']) || 0);
          map.set(c, {
            marginBuy: mBuy,
            marginSell: mSell,
            marginPrev: mPrev,
            marginBalance: mBal,
            marginChange: mBal - mPrev,
            marginLimit: mLimit,
            marginUsePct: mLimit > 0 ? +((mBal / mLimit) * 100).toFixed(2) : null,
            shortBuy: sBuy,
            shortSell: sSell,
            shortPrev: sPrev,
            shortBalance: sBal,
            shortChange: sBal - sPrev,
            offsetting: offset,
          });
        }
        twseMarginCache = { map, loadedAt: Date.now() };
        return { date: '', row: map.get(code) || null };
      }
    } catch (err) {
      console.warn('[MARGIN TWSE] fetch failed:', err.message);
    }
    return { date: '', row: twseMarginCache.map.get(code) || null };
  }

  return { date: '', row: null };
}

function buildMarginAnalysis(row, institutional, dateLabel) {
  if (!row) return null;
  const shortMarginRatio = row.marginBalance > 0
    ? +((row.shortBalance / row.marginBalance) * 100).toFixed(2)
    : 0;
  const instNet = institutional?.totalNet ?? null;
  const mc = row.marginChange;
  const sc = row.shortChange;

  let verdict = '資券結構平穩';
  let tone = 'neutral';
  let summary = `融資${mc >= 0 ? '增加' : '減少'} ${Math.abs(mc).toLocaleString()} 張、融券${sc >= 0 ? '增加' : '回補'} ${Math.abs(sc).toLocaleString()} 張，散戶與放空籌碼變化溫和。`;

  if (shortMarginRatio >= 20 && sc > 0) {
    verdict = '高券資比軋空警戒';
    tone = 'bull';
    summary = `券資比達 ${shortMarginRatio}% 且空單續增 +${sc.toLocaleString()} 張，若法人回補買進易觸發軋空行情。`;
  } else if (instNet !== null && instNet > 0 && mc < 0) {
    verdict = '法人買＋融資減（籌碼沉澱）';
    tone = 'bull';
    summary = `三大法人買超 +${instNet.toLocaleString()} 張，同時散戶融資減少 ${Math.abs(mc).toLocaleString()} 張，浮額有效清洗轉入大戶手中，籌碼結構強健。`;
  } else if (instNet !== null && instNet < 0 && mc > 0) {
    verdict = '法人賣＋融資增（籌碼凌亂）';
    tone = 'bear';
    summary = `三大法人賣超 ${instNet.toLocaleString()} 張，但散戶融資逆勢進場 +${mc.toLocaleString()} 張接盤，需提防融資多殺多壓力。`;
  } else if (mc < 0 && sc <= 0) {
    verdict = '融資退場洗盤';
    tone = 'neutral';
    summary = `融資水位下降 ${Math.abs(mc).toLocaleString()} 張（餘額 ${row.marginBalance.toLocaleString()} 張），市場槓桿降溫，籌碼趨於安定。`;
  } else if (mc > 0 && (row.marginUsePct || 0) >= 25) {
    verdict = '高融資水位留意震盪';
    tone = 'bear';
    summary = `融資單日大增 +${mc.toLocaleString()} 張、使用率達 ${row.marginUsePct}%，高槓桿籌碼偏多容易放大盤中震盪。`;
  }

  return {
    ...row,
    date: dateLabel || '',
    shortMarginRatio,
    verdict,
    tone,
    summary,
  };
}

const usInsightsCache = new Map();
const US_INSIGHTS_TTL_MS = 10 * 60 * 1000;

function isUsEquitySymbol(upper) {
  return (
    !upper.endsWith('.TW') &&
    !upper.endsWith('.TWO') &&
    !upper.includes(':') &&
    !upper.startsWith('^') &&
    !upper.includes('=') &&
    /^[A-Z][A-Z0-9.-]{0,6}$/.test(upper)
  );
}

const US_RATING_ZH = {
  'Strong Buy': '強力買進',
  Buy: '買進',
  Hold: '持有觀望',
  Underperform: '偏空減碼',
  Sell: '賣出',
  'Strong Sell': '強力賣出',
};

const MONTH_ABBR = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

async function fetchNasdaqJson(path) {
  return fetchJsonWithTimeout(
    `https://api.nasdaq.com${path}`,
    {
      headers: {
        Origin: 'https://www.nasdaq.com',
        Referer: 'https://www.nasdaq.com/',
      },
    },
    4500
  );
}

async function fetchUsEquityInsights(symbol) {
  const upper = String(symbol || '').trim().toUpperCase();
  const hit = usInsightsCache.get(upper);
  if (hit && Date.now() - hit.at < US_INSIGHTS_TTL_MS) {
    return hit.data;
  }

  const enc = encodeURIComponent(upper);
  const [targetRes, ratingRes, earnRes, shortRes, instRes] = await Promise.all([
    fetchNasdaqJson(`/api/analyst/${enc}/targetprice`).catch(() => null),
    fetchNasdaqJson(`/api/analyst/${enc}/ratings`).catch(() => null),
    fetchNasdaqJson(`/api/analyst/${enc}/earnings-date`).catch(() => null),
    fetchNasdaqJson(`/api/quote/${enc}/short-interest?assetclass=stocks`).catch(() => null),
    fetchNasdaqJson(`/api/company/${enc}/institutional-holdings?limit=5&type=TOTAL&sortColumn=marketValue`).catch(() => null),
  ]);

  // 1. Analyst Targets & Consensus Rating
  const co = targetRes?.data?.consensusOverview;
  const ratingType = String(ratingRes?.data?.meanRatingType || '').trim();
  let analyst = null;
  if (co && (co.priceTarget != null || co.buy != null || co.hold != null || co.sell != null)) {
    const buy = Number(co.buy) || 0;
    const hold = Number(co.hold) || 0;
    const sell = Number(co.sell) || 0;
    const totalAnalysts = buy + hold + sell;
    if (co.priceTarget > 0 || totalAnalysts > 0 || ratingType) {
      analyst = {
        targetMean: co.priceTarget != null ? +Number(co.priceTarget).toFixed(2) : null,
        targetLow: co.lowPriceTarget != null ? +Number(co.lowPriceTarget).toFixed(2) : null,
        targetHigh: co.highPriceTarget != null ? +Number(co.highPriceTarget).toFixed(2) : null,
        buy,
        hold,
        sell,
        totalAnalysts,
        rating: ratingType || null,
        ratingZh: US_RATING_ZH[ratingType] || ratingType || null,
        summary: ratingRes?.data?.ratingsSummary || '',
      };
    }
  } else if (ratingType) {
    analyst = {
      targetMean: null,
      targetLow: null,
      targetHigh: null,
      buy: 0,
      hold: 0,
      sell: 0,
      totalAnalysts: 0,
      rating: ratingType,
      ratingZh: US_RATING_ZH[ratingType] || ratingType,
      summary: ratingRes?.data?.ratingsSummary || '',
    };
  }

  // 2. Upcoming Earnings Date & Consensus EPS
  let earnings = null;
  const ed = earnRes?.data;
  if (ed) {
    const reportText = String(ed.reportText || '');
    const announcement = String(ed.announcement || '');
    let yr = null;
    let mo = null;
    let dy = null;

    const mSlash = reportText.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
    if (mSlash) {
      mo = Number(mSlash[1]);
      dy = Number(mSlash[2]);
      yr = Number(mSlash[3]);
    } else {
      const mMonth = announcement.match(/([A-Za-z]{3})\s+(\d{1,2}),\s*(\d{4})/);
      if (mMonth) {
        mo = MONTH_ABBR[mMonth[1].toLowerCase()] || null;
        dy = Number(mMonth[2]);
        yr = Number(mMonth[3]);
      }
    }

    if (yr && mo && dy) {
      const targetUtcMs = Date.UTC(yr, mo - 1, dy);
      const now = new Date();
      const todayUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
      const daysUntil = Math.round((targetUtcMs - todayUtcMs) / 86400000);
      if (daysUntil >= -1 && daysUntil <= 365) {
        const epsMatch = reportText.match(/consensus EPS forecast[^$]*\$(-?[\d.]+)/i);
        const lyMatch = reportText.match(/same quarter last year[^$]*\$(-?[\d.]+)/i);
        earnings = {
          dateIso: `${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}`,
          dateLabel: `${yr}/${String(mo).padStart(2, '0')}/${String(dy).padStart(2, '0')}`,
          daysUntil,
          epsForecast: epsMatch ? +Number(epsMatch[1]).toFixed(2) : null,
          lastYearEps: lyMatch ? +Number(lyMatch[1]).toFixed(2) : null,
        };
      }
    }
  }

  // 3. Institutional Holdings (13F)
  let institutional = null;
  const instData = instRes?.data;
  if (instData?.ownershipSummary) {
    const sum = instData.ownershipSummary;
    const ownershipPct = parseNum(String(sum.SharesOutstandingPCT?.value || '').replace('%', ''));
    const totalSharesMillions = parseNum(sum.ShareoutstandingTotal?.value);
    const totalHoldingsValueM = String(sum.TotalHoldingsValue?.value || '').trim();
    const activeRows = instData.activePositions?.rows || [];
    const nsRows = instData.newSoldOutPositions?.rows || [];

    const findPos = (rows, label) => rows.find(r => String(r.positions || '').toLowerCase().includes(label));
    const incRow = findPos(activeRows, 'increased');
    const decRow = findPos(activeRows, 'decreased');
    const newRow = findPos(nsRows, 'new');
    const soldRow = findPos(nsRows, 'sold out');

    const increasedHolders = parseNum(incRow?.holders);
    const increasedShares = parseNum(incRow?.shares);
    const decreasedHolders = parseNum(decRow?.holders);
    const decreasedShares = parseNum(decRow?.shares);
    const newHolders = parseNum(newRow?.holders);
    const soldOutHolders = parseNum(soldRow?.holders);
    const netSharesChange =
      increasedShares != null && decreasedShares != null ? increasedShares - decreasedShares : null;

    let verdict = '機構部位均衡';
    let tone = 'neutral';
    if (increasedShares != null && decreasedShares != null) {
      if (increasedShares > decreasedShares * 1.1) {
        verdict = '13F 機構淨加碼';
        tone = 'bull';
      } else if (decreasedShares > increasedShares * 1.1) {
        verdict = '13F 機構淨減碼';
        tone = 'bear';
      }
    }

    const topHolders = (instData.holdingsTransactions?.table?.rows || []).slice(0, 5).map(r => ({
      ownerName: r.ownerName || '--',
      date: r.date || '--',
      sharesHeld: parseNum(r.sharesHeld),
      sharesChange: parseNum(r.sharesChange),
      sharesChangePct: r.sharesChangePCT || '',
      marketValue: r.marketValue || '',
    }));

    if (ownershipPct != null || topHolders.length) {
      institutional = {
        ownershipPct,
        totalSharesMillions,
        totalHoldingsValueM,
        increasedHolders,
        increasedShares,
        decreasedHolders,
        decreasedShares,
        newHolders,
        soldOutHolders,
        netSharesChange,
        verdict,
        tone,
        topHolders,
      };
    }
  }

  // 4. Short Interest
  let shortInterest = null;
  const sRows = shortRes?.data?.shortInterestTable?.rows;
  if (Array.isArray(sRows) && sRows.length) {
    const r0 = sRows[0];
    const r1 = sRows[1];
    const shares = parseNum(r0.interest);
    const avgDailyVol = parseNum(r0.avgDailyShareVolume);
    const dtcRaw = parseNum(r0.daysToCover);
    const daysToCover = dtcRaw != null ? +Number(dtcRaw).toFixed(2) : null;
    const prevShares = r1 ? parseNum(r1.interest) : null;
    const changePct =
      shares != null && prevShares > 0 ? +(((shares - prevShares) / prevShares) * 100).toFixed(2) : null;
    const shortPctOfShares =
      shares > 0 && institutional?.totalSharesMillions > 0
        ? +((shares / (institutional.totalSharesMillions * 1e6)) * 100).toFixed(2)
        : null;

    if (shares != null || daysToCover != null) {
      shortInterest = {
        settlementDate: r0.settlementDate || '',
        shares,
        avgDailyVol,
        daysToCover,
        changePct,
        shortPctOfShares,
      };
    }
  }

  if (!analyst && !earnings && !shortInterest && !institutional) {
    return null;
  }

  const result = { analyst, earnings, shortInterest, institutional };
  usInsightsCache.set(upper, { data: result, at: Date.now() });
  return result;
}

export async function getBrokerFlow(symbol, period = '1') {
  const upper = symbol.trim().toUpperCase();
  const safePeriod = BROKER_PERIOD_LABEL[period] ? period : '1';
  const isTwListed = upper.endsWith('.TW');
  const isTwOtc = upper.endsWith('.TWO');
  const isTwEquity = isTwListed || isTwOtc;

  if (!isTwEquity) {
    if (isUsEquitySymbol(upper)) {
      const usInsights = await fetchUsEquityInsights(upper);
      if (usInsights) {
        return {
          symbol: upper,
          supported: true,
          marketType: 'US',
          period: safePeriod,
          periodLabel: BROKER_PERIOD_LABEL[safePeriod],
          buyers: [],
          sellers: [],
          summary: null,
          institutional: null,
          margin: null,
          usInsights,
          timestamp: Date.now(),
        };
      }
    }

    return {
      symbol: upper,
      supported: false,
      period: safePeriod,
      periodLabel: BROKER_PERIOD_LABEL[safePeriod],
      reason: 'ETF、指數與期貨不提供個股券商分點、三大法人或 13F 機構分析師目標價明細。',
      buyers: [],
      sellers: [],
      summary: null,
      institutional: null,
      margin: null,
      usInsights: null,
      timestamp: Date.now(),
    };
  }

  const code = upper.replace(/\.TWO?$/, '');

  // Fetch official TWSE/TPEx daily buy/sell/net lots + history + margin balance in parallel with broker HTML
  const instPromise = getInstitutionalRow(code, isTwOtc);
  const instHistPromise = fetchInstitutionalHistory(code);
  const marginPromise = getMarginRow(code, isTwOtc);

  let html = '';
  let usedHost = '';
  let lastErr;

  for (const host of BROKER_HOSTS) {
    try {
      const url = `https://${host}/z/zc/zco/zco_${encodeURIComponent(code)}_${safePeriod}.djhtm`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': UA, Accept: 'text/html,*/*' },
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      const decoded = new TextDecoder('big5').decode(buf);
      if (!decoded.includes('買超券商')) throw new Error('No broker table in response');
      html = decoded;
      usedHost = host;
      break;
    } catch (err) {
      lastErr = err;
    }
  }

  const [instRes, instHist, marginRes] = await Promise.all([instPromise, instHistPromise, marginPromise]);
  const instDate = instRes.date && instRes.date.length >= 8
    ? `${instRes.date.slice(0, 4)}/${instRes.date.slice(4, 6)}/${instRes.date.slice(6, 8)}`
    : '';
  const institutional = buildInstitutionalTrend(instRes.row, instHist, instDate);
  const margin = buildMarginAnalysis(marginRes?.row, institutional, marginRes?.date || instDate);

  if (!html) {
    return {
      symbol: upper,
      supported: true,
      period: safePeriod,
      periodLabel: BROKER_PERIOD_LABEL[safePeriod],
      error: lastErr?.message || '暫時無法取得券商分點資料',
      buyers: [],
      sellers: [],
      summary: null,
      institutional,
      margin,
      timestamp: Date.now(),
    };
  }

  const dateMatch =
    html.match(/資料日期[:：]\s*([0-9/]+(?:\s*~\s*[0-9/]+)?)/) ||
    html.match(/(\d{4}\/\d{2}\/\d{2})/);
  const dataDate = dateMatch ? dateMatch[1].trim() : '';

  const buyers = [];
  const sellers = [];
  let totalBuyNet = null;
  let totalSellNet = null;
  let avgBuyCost = null;
  let avgSellCost = null;

  const trMatches = [...html.matchAll(/<TR[^>]*>([\s\S]*?)<\/TR>/gi)];
  for (const m of trMatches) {
    const cells = [...m[1].matchAll(/<TD[^>]*>([\s\S]*?)<\/TD>/gi)].map(c =>
      c[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ').trim()
    );

    if (cells.length === 4 && cells[0].includes('合計買超張數')) {
      totalBuyNet = parseNum(cells[1]);
      totalSellNet = parseNum(cells[3]);
      continue;
    }
    if (cells.length === 4 && cells[0].includes('平均買超成本')) {
      avgBuyCost = parseNum(cells[1]);
      avgSellCost = parseNum(cells[3]);
      continue;
    }

    if (cells.length === 10 && cells[0] !== '買超券商' && !cells[0].includes('合計')) {
      const bName = cells[0];
      const bBuy = parseNum(cells[1]) ?? 0;
      const bSell = parseNum(cells[2]) ?? 0;
      const bNet = parseNum(cells[3]) ?? 0;
      const bPct = cells[4] || '';
      if (bName && (bBuy > 0 || bNet > 0)) {
        buyers.push({
          rank: buyers.length + 1,
          broker: bName,
          tag: tagBrokerType(bName),
          buy: bBuy,
          sell: bSell,
          net: bNet,
          ratio: bPct,
        });
      }

      const sName = cells[5];
      const sBuy = parseNum(cells[6]) ?? 0;
      const sSell = parseNum(cells[7]) ?? 0;
      const sNet = parseNum(cells[8]) ?? 0;
      const sPct = cells[9] || '';
      if (sName && (sSell > 0 || sNet > 0)) {
        sellers.push({
          rank: sellers.length + 1,
          broker: sName,
          tag: tagBrokerType(sName),
          buy: sBuy,
          sell: sSell,
          net: sNet,
          ratio: sPct,
        });
      }
    }
  }

  if (totalBuyNet === null) totalBuyNet = buyers.reduce((s, x) => s + x.net, 0);
  if (totalSellNet === null) totalSellNet = sellers.reduce((s, x) => s + x.net, 0);

  const majorNet = totalBuyNet - totalSellNet;
  const maxBuyNet = Math.max(1, ...buyers.map(b => b.net));
  const maxSellNet = Math.max(1, ...sellers.map(s => s.net));
  buyers.forEach(b => { b.barPct = Math.min(100, Math.round((b.net / maxBuyNet) * 100)); });
  sellers.forEach(s => { s.barPct = Math.min(100, Math.round((s.net / maxSellNet) * 100)); });

  const foreignBuyCount = buyers.filter(b => b.tag?.cls === 'foreign').length;
  const foreignSellCount = sellers.filter(b => b.tag?.cls === 'foreign').length;

  return {
    symbol: upper,
    code,
    supported: true,
    source: usedHost,
    period: safePeriod,
    periodLabel: BROKER_PERIOD_LABEL[safePeriod],
    dataDate,
    buyers,
    sellers,
    summary: {
      totalBuyNet,
      totalSellNet,
      majorNet,
      avgBuyCost,
      avgSellCost,
      foreignBuyCount,
      foreignSellCount,
      bias: majorNet > 0 ? '主力偏多吃貨' : (majorNet < 0 ? '主力偏空調節' : '主力多空平衡'),
    },
    institutional,
    margin,
    timestamp: Date.now(),
  };
}





