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
  { symbol: '0050.TW', name: '元大台灣50', market: 'TW', exchange: 'TWSE', keywords: '0050 etf 台灣50' },
  { symbol: '006208.TW', name: '富邦台50', market: 'TW', exchange: 'TWSE', keywords: '006208 etf 富邦台50' },
  { symbol: '0056.TW', name: '元大高股息', market: 'TW', exchange: 'TWSE', keywords: '0056 etf 高股息' },
  { symbol: '00878.TW', name: '國泰永續高股息', market: 'TW', exchange: 'TWSE', keywords: '00878 etf 高股息' },
  { symbol: '00919.TW', name: '群益台灣精選高息', market: 'TW', exchange: 'TWSE', keywords: '00919 etf 高股息' },
  { symbol: '00929.TW', name: '復華台灣科技優息', market: 'TW', exchange: 'TWSE', keywords: '00929 etf 月配 高股息' },
  { symbol: '00713.TW', name: '元大台灣高息低波', market: 'TW', exchange: 'TWSE', keywords: '00713 etf 高股息' },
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
  { symbol: 'QQQ',   name: 'Invesco QQQ',   market: 'US', exchange: 'NASDAQ', keywords: 'qqq nasdaq etf' },
  { symbol: 'SPY',   name: 'SPDR S&P 500',  market: 'US', exchange: 'NYSE',   keywords: 'spy sp500 etf' },
  { symbol: 'VOO',   name: 'Vanguard S&P 500', market: 'US', exchange: 'NYSE', keywords: 'voo sp500 etf' },
  { symbol: 'SOXL',  name: '費半三倍做多 ETF', market: 'US', exchange: 'NYSE', keywords: 'soxl 半導體 槓桿 etf' },
  { symbol: 'TQQQ',  name: '那指三倍做多 ETF', market: 'US', exchange: 'NASDAQ', keywords: 'tqqq 納指 槓桿 etf' },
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

// 1. Fetch Taiwan Stocks from TWSE MIS
async function fetchTwseQuotes(symbols) {
  if (!symbols.length) return {};
  const results = {};
  const exList = symbols.map(sym => {
    const upper = sym.toUpperCase();
    if (upper.endsWith('.TWO')) {
      return `otc_${upper.replace('.TWO', '')}.tw`;
    }
    return `tse_${upper.replace('.TW', '')}.tw`;
  });

  try {
    const url = `https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=${encodeURIComponent(exList.join('|'))}&json=1&delay=0`;
    const data = await fetchJsonWithTimeout(url, {
      headers: { Referer: 'https://mis.twse.com.tw/stock/fibest.jsp' },
    });

    const rows = data?.msgArray || [];
    for (const row of rows) {
      const code = row.c;
      if (!code) continue;
      const isOtc = row.ex === 'otc' || String(row.key || '').startsWith('otc_');
      const sym = `${code}.${isOtc ? 'TWO' : 'TW'}`;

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

      results[sym] = {
        symbol: sym,
        name: NAME_MAP.get(sym) || row.n || code,
        market: 'TW',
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
        bid: bid ?? null,
        ask: ask ?? null,
        session: isOpen ? 'REGULAR' : 'CLOSED',
        sessionLabel: isOpen ? '盤中' : '收盤',
        updatedAt: row.d && row.t ? `${row.d} ${row.t}` : new Date().toISOString(),
      };
    }
  } catch (err) {
    // Fall through to Yahoo fallback for missing symbols
    console.warn('[TWSE] fetch failed, falling back to Yahoo:', err.message);
  }

  // Fallback to Yahoo for any TW symbol that TWSE missed
  const missing = symbols.filter(s => !results[s.toUpperCase()]);
  if (missing.length) {
    const yahooFallback = await fetchYahooQuotes(missing);
    Object.assign(results, yahooFallback);
  }

  return results;
}

// 2. Fetch TAIFEX Futures (Day & Night Sessions)
async function fetchTaifexProduct(symbolKey) {
  const spec = TAIFEX_PRODUCTS[symbolKey];
  if (!spec) return null;

  const data = await fetchJsonWithTimeout('https://mis.taifex.com.tw/futures/api/getQuoteList', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Referer: 'https://mis.taifex.com.tw/futures/RegularSession/EquityIndices/FuturesDomestic/',
    },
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
  });

  const list = data?.RtData?.QuoteList || [];
  // Filter out spot (-P) and calendar spreads (containing /)
  const contracts = list.filter(
    q => q.SymbolID && !q.SymbolID.endsWith('-P') && !q.SymbolID.includes('/')
  );

  if (!contracts.length) return null;

  // Prefer the front-month contract (first contract with a valid price or highest volume)
  let primary = contracts.find(q => parseNum(q.CLastPrice) !== null) || contracts[0];
  // Check if second contract has substantially higher volume (near expiration rollover)
  if (contracts.length > 1) {
    const v0 = parseNum(contracts[0].CTotalVolume) || 0;
    const v1 = parseNum(contracts[1].CTotalVolume) || 0;
    if (v1 > v0 * 1.5 && parseNum(contracts[1].CLastPrice) !== null) {
      primary = contracts[1];
    }
  }

  const refPrice = parseNum(primary.CRefPrice);
  const lastPrice = parseNum(primary.CLastPrice) ?? parseNum(primary.CBidPrice1) ?? refPrice;
  if (lastPrice === null) return null;

  const diff = parseNum(primary.CDiff) ?? (refPrice !== null ? +(lastPrice - refPrice).toFixed(2) : 0);
  const diffRate = parseNum(primary.CDiffRate) ?? (refPrice ? +((diff / refPrice) * 100).toFixed(2) : 0);

  // Determine live session state in Taipei time (UTC+8)
  const nowTw = new Date(Date.now() + 8 * 3600 * 1000);
  const hm = nowTw.getUTCHours() * 100 + nowTw.getUTCMinutes();
  const isNightSpec = spec.marketType === '1';
  const isNightLive = hm >= 1500 || hm <= 500;
  const isDayLive = hm >= 845 && hm <= 1345;
  const isLive = isNightSpec ? isNightLive : isDayLive;

  const timeStr = primary.CTime
    ? `${primary.CTime.slice(0, 2)}:${primary.CTime.slice(2, 4)}:${primary.CTime.slice(4, 6)}`
    : '';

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
    open: parseNum(primary.COpenPrice) ?? lastPrice,
    high: parseNum(primary.CHighPrice) ?? lastPrice,
    low: parseNum(primary.CLowPrice) ?? lastPrice,
    volume: parseNum(primary.CTotalVolume) ?? 0,
    bid: parseNum(primary.CBidPrice1),
    ask: parseNum(primary.CAskPrice1),
    session: isNightSpec ? (isLive ? 'NIGHT' : 'CLOSED') : (isLive ? 'REGULAR' : 'CLOSED'),
    sessionLabel: isNightSpec ? (isLive ? '夜盤中' : '夜盤收盤') : (isLive ? '日盤中' : '日盤收盤'),
    updatedAt: primary.CDate && timeStr ? `${primary.CDate} ${timeStr}` : new Date().toISOString(),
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

// 3. Fetch US Stocks / Indices / Fallback via Yahoo Finance v8 Chart endpoint
async function fetchSingleYahooQuote(symbol) {
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  let lastErr;

  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=5m&includePrePost=true`;
      const data = await fetchJsonWithTimeout(url);
      const result = data?.chart?.result?.[0];
      if (!result?.meta) throw new Error('Empty Yahoo chart result');

      const meta = result.meta;
      const regularPrice = parseNum(meta.regularMarketPrice);
      const prevClose = parseNum(meta.chartPreviousClose) ?? parseNum(meta.previousClose) ?? regularPrice;

      // Check if we have a newer pre/post-market trade in the latest 5m bar
      const closes = result.indicators?.quote?.[0]?.close || [];
      let latestBarClose = null;
      for (let i = closes.length - 1; i >= 0; i--) {
        if (closes[i] !== null && closes[i] !== undefined) {
          latestBarClose = Number(closes[i]);
          break;
        }
      }

      // Determine US/Global session
      const nowSec = Math.floor(Date.now() / 1000);
      const cp = meta.currentTradingPeriod || {};
      let session = 'CLOSED';
      let sessionLabel = '收盤';
      if (cp.regular && nowSec >= cp.regular.start && nowSec <= cp.regular.end) {
        session = 'REGULAR';
        sessionLabel = '盤中';
      } else if (cp.pre && nowSec >= cp.pre.start && nowSec <= cp.pre.end) {
        session = 'PRE';
        sessionLabel = '盤前';
      } else if (cp.post && nowSec >= cp.post.start && nowSec <= cp.post.end) {
        session = 'POST';
        sessionLabel = '盤後';
      }

      const useExtended = (session === 'PRE' || session === 'POST') && latestBarClose !== null;
      const price = useExtended ? +latestBarClose.toFixed(2) : (regularPrice ?? latestBarClose ?? prevClose);
      if (price === null) throw new Error('No price available');

      const change = prevClose !== null ? +(price - prevClose).toFixed(2) : 0;
      const changePct = prevClose ? +((change / prevClose) * 100).toFixed(2) : 0;

      const isTw = symbol.toUpperCase().endsWith('.TW') || symbol.toUpperCase().endsWith('.TWO') || symbol.toUpperCase() === '^TWII';

      return {
        symbol,
        name: NAME_MAP.get(symbol.toUpperCase()) || meta.shortName || meta.longName || symbol,
        market: isTw ? 'TW' : 'US',
        source: 'YAHOO',
        currency: meta.currency || (isTw ? 'TWD' : 'USD'),
        price,
        regularPrice: regularPrice ?? price,
        prevClose: prevClose ?? price,
        change,
        changePct,
        open: parseNum(meta.regularMarketOpen) ?? price,
        high: parseNum(meta.regularMarketDayHigh) ?? price,
        low: parseNum(meta.regularMarketDayLow) ?? price,
        volume: parseNum(meta.regularMarketVolume) ?? 0,
        bid: null,
        ask: null,
        session,
        sessionLabel,
        updatedAt: meta.regularMarketTime
          ? new Date(meta.regularMarketTime * 1000).toISOString()
          : new Date().toISOString(),
      };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(`Failed Yahoo quote for ${symbol}`);
}

async function fetchYahooQuotes(symbols) {
  const results = {};
  await Promise.all(
    symbols.map(async sym => {
      try {
        const q = await fetchSingleYahooQuote(sym);
        if (q) results[sym] = q;
      } catch (err) {
        console.warn(`[YAHOO] ${sym} failed:`, err.message);
      }
    })
  );
  return results;
}

// Unified multi-symbol quote fetcher
export async function getQuotes(rawSymbols) {
  const unique = [...new Set(rawSymbols.map(s => s.trim()).filter(Boolean))];
  const taifexSyms = [];
  const twseSyms = [];
  const yahooSyms = [];

  for (const s of unique) {
    const upper = s.toUpperCase();
    if (TAIFEX_PRODUCTS[upper]) {
      taifexSyms.push(upper);
    } else if (upper.endsWith('.TW') || upper.endsWith('.TWO')) {
      twseSyms.push(upper);
    } else {
      yahooSyms.push(upper);
    }
  }

  const [taifexRes, twseRes, yahooRes] = await Promise.all([
    fetchTaifexQuotes(taifexSyms),
    fetchTwseQuotes(twseSyms),
    fetchYahooQuotes(yahooSyms),
  ]);

  return { ...yahooRes, ...twseRes, ...taifexRes };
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

  // For daily/weekly K-lines, use ^TWII from Yahoo Finance as long-term reference
  if (interval === '1d' || interval === '1wk') {
    const ref = await fetchYahooHistory('^TWII', interval, interval === '1d' ? '1y' : '5y');
    return {
      ...ref,
      symbol: symbolKey,
      name: spec.name,
      referenceNote: '日線 / 週線以台灣加權指數 (^TWII) 作為中長期趨勢參考',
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
    '60m': '1mo',
    '1d': '1y',
    '1wk': '5y',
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

      return {
        symbol,
        name: NAME_MAP.get(symbol.toUpperCase()) || result.meta?.shortName || symbol,
        source: 'YAHOO',
        interval,
        range: effectiveRange,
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

export async function searchSymbols(query) {
  const q = (query || '').trim();
  if (!q) return POPULAR_SYMBOLS.slice(0, 14);

  const lower = q.toLowerCase();
  const localMatches = POPULAR_SYMBOLS.filter(item =>
    item.symbol.toLowerCase().includes(lower) ||
    item.name.toLowerCase().includes(lower) ||
    item.keywords.toLowerCase().includes(lower)
  );

  // If user typed a 4-6 digit Taiwan stock/ETF code (or ending with A-Z like 00679B), resolve live via TWSE MIS
  const twLiveMatches = [];
  if (/^\d{4,6}[A-Za-z]?$/.test(q)) {
    const code = q.toUpperCase();
    try {
      const twseUrl = `https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=${encodeURIComponent(`tse_${code}.tw|otc_${code}.tw`)}&json=1&delay=0`;
      const twseData = await fetchJsonWithTimeout(twseUrl, {
        headers: { Referer: 'https://mis.twse.com.tw/stock/fibest.jsp' },
      }, 4500);
      for (const row of twseData?.msgArray || []) {
        if (!row.c) continue;
        const isOtc = row.ex === 'otc' || String(row.key || '').startsWith('otc_');
        twLiveMatches.push({
          symbol: `${row.c}.${isOtc ? 'TWO' : 'TW'}`,
          name: row.n || row.nf || code,
          market: 'TW',
          exchange: isOtc ? 'TPEx 上櫃' : 'TWSE 上市',
        });
      }
    } catch {
      // Fallback to synthetic quick picks below
    }

    if (!twLiveMatches.length) {
      const twSym = `${code}.TW`;
      if (!localMatches.some(m => m.symbol === twSym)) {
        twLiveMatches.push({ symbol: twSym, name: `台股上市 ${code}`, market: 'TW', exchange: 'TWSE' });
      }
      const twoSym = `${code}.TWO`;
      if (!localMatches.some(m => m.symbol === twoSym)) {
        twLiveMatches.push({ symbol: twoSym, name: `台股上櫃 ${code}`, market: 'TW', exchange: 'TPEx' });
      }
    }
  }

  let remoteMatches = [];
  try {
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0`;
    const data = await fetchJsonWithTimeout(url, {}, 5000);
    remoteMatches = (data?.quotes || [])
      .filter(item => item.symbol && ['EQUITY', 'ETF', 'INDEX', 'FUTURE'].includes(item.quoteType))
      .map(item => {
        const sym = item.symbol.toUpperCase();
        const isTw = sym.endsWith('.TW') || sym.endsWith('.TWO') || sym === '^TWII';
        return {
          symbol: sym,
          name: NAME_MAP.get(sym) || item.shortname || item.longname || sym,
          market: isTw ? 'TW' : 'US',
          exchange: item.exchDisp || item.exchange || '',
        };
      });
  } catch {
    // Local search still works offline or if Yahoo search throttles
  }

  const merged = [];
  const seen = new Set();
  for (const item of [...twLiveMatches, ...localMatches, ...remoteMatches]) {
    if (!seen.has(item.symbol)) {
      seen.add(item.symbol);
      merged.push(item);
    }
  }
  return merged.slice(0, 18);
}
