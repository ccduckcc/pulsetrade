import { getQuotes, getNewsAndEvents } from './_lib/market.js';

const CACHE_TTL_MS = 10 * 60 * 1000;
const PROFILE_TTL_MS = 6 * 3600 * 1000;
const tableCache = {};
const profileCache = new Map();

const DJ_HOSTS = [
  'fubon-ebrokerdj.fbs.com.tw',
  'djinfo.cathaysec.com.tw',
  'kgieworld.moneydj.com',
  'justdata.yuanta.com.tw',
];

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';

async function fetchJsonSafe(url, timeoutMs = 6500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': UA,
        Accept: 'application/json,text/plain,*/*',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function getCachedTable(key, url) {
  const hit = tableCache[key];
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data;
  try {
    const data = await fetchJsonSafe(url, 9000);
    if (Array.isArray(data) && data.length) {
      tableCache[key] = { data, at: Date.now() };
      return data;
    }
  } catch {
    if (hit) return hit.data;
  }
  return [];
}

function toNum(v) {
  if (v === null || v === undefined || v === '' || v === '-' || v === '--' || v === 'N/A') return null;
  const n = Number(String(v).replace(/[$,%\s,]/g, '').trim());
  return Number.isFinite(n) ? n : null;
}

function round2(v) {
  return v == null || !Number.isFinite(v) ? null : +Number(v).toFixed(2);
}

function rocYmToLabel(ym) {
  const s = String(ym || '').trim();
  if (/^\d{5}$/.test(s)) {
    const y = Number(s.slice(0, 3)) + 1911;
    const m = s.slice(3, 5);
    return `${y}/${m}`;
  }
  return s || '--';
}

function fmtMoneyTw(thousands) {
  if (thousands == null) return '--';
  const twd = thousands * 1000;
  if (Math.abs(twd) >= 1e8) return `${(twd / 1e8).toFixed(2)} 億元`;
  if (Math.abs(twd) >= 1e4) return `${(twd / 1e4).toFixed(0)} 萬元`;
  return `${Math.round(twd).toLocaleString()} 元`;
}

function fmtMoneyRaw(val, currency = 'TWD') {
  if (val == null) return '--';
  if (currency === 'USD') {
    if (Math.abs(val) >= 1e12) return `$${(val / 1e12).toFixed(2)}T`;
    if (Math.abs(val) >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
    if (Math.abs(val) >= 1e6) return `$${(val / 1e6).toFixed(1)}M`;
    return `$${Math.round(val).toLocaleString()}`;
  }
  if (Math.abs(val) >= 1e8) return `${(val / 1e8).toFixed(2)} 億`;
  if (Math.abs(val) >= 1e4) return `${(val / 1e4).toFixed(0)} 萬`;
  return Math.round(val).toLocaleString();
}

// =========================================================================
// 1. Yahoo Finance Fundamentals Timeseries (Quarters + Shares + US Valuation)
// =========================================================================
async function fetchYahooQuarterlyFundamentals(symbol) {
  const types = [
    'quarterlyTotalRevenue',
    'quarterlyOperatingRevenue',
    'quarterlyCostOfRevenue',
    'quarterlyGrossProfit',
    'quarterlyOperatingIncome',
    'quarterlyNetIncome',
    'quarterlyBasicEPS',
    'quarterlyDilutedEPS',
    'quarterlyOrdinarySharesNumber',
    'quarterlyStockholdersEquity',
  ].join(',');
  const nowSec = Math.floor(Date.now() / 1000);
  const fromSec = nowSec - 86400 * 365 * 2.5;
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];

  for (const host of hosts) {
    try {
      const url = `https://${host}/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(symbol)}?type=${types}&period1=${Math.floor(fromSec)}&period2=${nowSec}`;
      const data = await fetchJsonSafe(url, 6000);
      const results = data?.timeseries?.result || [];
      const byDate = new Map();
      let currency = symbol.endsWith('.TW') || symbol.endsWith('.TWO') ? 'TWD' : 'USD';

      for (const block of results) {
        const typeName = block?.meta?.type?.[0];
        const entries = block?.[typeName];
        if (!Array.isArray(entries) || !entries.length) continue;

        for (const item of entries) {
          const dt = item?.asOfDate;
          const val = item?.reportedValue?.raw;
          if (!dt || val == null || !Number.isFinite(val)) continue;
          if (item.currencyCode) currency = item.currencyCode;
          if (!byDate.has(dt)) byDate.set(dt, { date: dt });
          byDate.get(dt)[typeName] = val;
        }
      }

      const resolveRev = q => {
        if (q.quarterlyTotalRevenue != null) return q.quarterlyTotalRevenue;
        if (q.quarterlyOperatingRevenue != null) return q.quarterlyOperatingRevenue;
        if (q.quarterlyGrossProfit != null && q.quarterlyCostOfRevenue != null) {
          return q.quarterlyGrossProfit + q.quarterlyCostOfRevenue;
        }
        return null;
      };

      const sorted = Array.from(byDate.values())
        .filter(r => resolveRev(r) != null || r.quarterlyNetIncome != null || r.quarterlyBasicEPS != null || r.quarterlyDilutedEPS != null)
        .sort((a, b) => a.date.localeCompare(b.date));

      let lastKnownShares = null;
      let latestEquity = null;
      for (const q of sorted) {
        if (q.quarterlyOrdinarySharesNumber > 0) lastKnownShares = q.quarterlyOrdinarySharesNumber;
        if (q.quarterlyStockholdersEquity > 0) latestEquity = q.quarterlyStockholdersEquity;
      }

      const quarters = sorted.map((q, idx) => {
        const rev = resolveRev(q);
        const gp = q.quarterlyGrossProfit ?? null;
        const op = q.quarterlyOperatingIncome ?? null;
        const ni = q.quarterlyNetIncome ?? null;
        const shares = q.quarterlyOrdinarySharesNumber || lastKnownShares;
        let eps = q.quarterlyBasicEPS ?? q.quarterlyDilutedEPS ?? null;
        if (eps == null && ni != null && shares && shares > 0) {
          eps = ni / shares;
        }

        const prevQ = idx > 0 ? sorted[idx - 1] : null;
        const prevRev = prevQ ? resolveRev(prevQ) : null;
        const yoyQ = idx >= 4 ? sorted[idx - 4] : null;
        const yoyRev = yoyQ ? resolveRev(yoyQ) : null;
        const revQoQPct = rev != null && prevRev
          ? round2(((rev - prevRev) / Math.abs(prevRev)) * 100)
          : null;
        const revYoYPct = rev != null && yoyRev
          ? round2(((rev - yoyRev) / Math.abs(yoyRev)) * 100)
          : null;

        const grossMarginPct = rev && gp != null ? round2((gp / rev) * 100) : null;
        const opMarginPct = rev && op != null ? round2((op / rev) * 100) : null;
        const netMarginPct = rev && ni != null ? round2((ni / rev) * 100) : null;

        const ym = q.date.slice(0, 7);
        const y = q.date.slice(0, 4);
        const m = Number(q.date.slice(5, 7));
        const qNum = Math.ceil(m / 3);

        return {
          date: q.date,
          label: `${y} Q${qNum}`,
          ym,
          revenue: rev,
          revenueLabel: fmtMoneyRaw(rev, currency),
          netIncome: ni,
          netIncomeLabel: fmtMoneyRaw(ni, currency),
          eps: round2(eps),
          grossMarginPct,
          opMarginPct,
          netMarginPct,
          revQoQPct,
          revYoYPct,
          isPreliminary: rev == null && eps != null,
        };
      });

      // Compute real-time TTM EPS & Book Value Per Share so US PE/PB never return null
      const epsValid = quarters.filter(q => q.eps != null).slice(-4);
      const ttmEps = epsValid.length === 4 ? round2(epsValid.reduce((s, q) => s + q.eps, 0)) : null;
      const bvps = latestEquity && lastKnownShares ? latestEquity / lastKnownShares : null;

      return { currency, quarters: quarters.slice(-5), ttmEps, bvps };
    } catch {
      // Try backup Yahoo host
    }
  }

  return {
    currency: symbol.endsWith('.TW') || symbol.endsWith('.TWO') ? 'TWD' : 'USD',
    quarters: [],
    ttmEps: null,
    bvps: null,
  };
}

// =========================================================================
// 2. Live Taiwan Revenue Mix (營收比重 %) via MoneyDJ Broker Mirrors
// =========================================================================
async function fetchTwRevenueMix(code) {
  const cacheKey = `tw_mix_${code}`;
  const hit = profileCache.get(cacheKey);
  if (hit && Date.now() - hit.at < PROFILE_TTL_MS) return hit.data;

  for (const host of DJ_HOSTS) {
    try {
      const url = `https://${host}/z/zc/zca/zca_${encodeURIComponent(code)}.djhtm`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': UA, Accept: 'text/html,*/*' },
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      const html = new TextDecoder('big5').decode(buf);

      const idx = html.indexOf('營收比重');
      if (idx < 0) continue;

      // Extract the table cell immediately following 營收比重
      const slice = html.slice(idx, idx + 1500);
      const tdMatch = slice.match(/營收比重[\s\S]*?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/i);
      const rawText = (tdMatch ? tdMatch[1] : slice.slice(4, 500))
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (!rawText) continue;

      const yearMatch = rawText.match(/\((\d{4}年[^)]*)\)/);
      const yearLabel = yearMatch ? yearMatch[1].trim() : '';
      const cleanBody = rawText.replace(/\(\d{4}年[^)]*\)/g, '').trim();

      // Parse entries like "晶圓-5奈米30.98%、晶圓-3奈米20.85%、其他14.08%"
      const parts = cleanBody.split(/[、,，;；]/).map(s => s.trim()).filter(Boolean);
      const segments = [];
      for (const part of parts) {
        const m = part.match(/^(.+?)\s*(-?\d+(?:\.\d+)?)\s*%$/);
        if (!m) continue;
        const name = m[1].replace(/[:：]+$/, '').trim();
        const pct = round2(Number(m[2]));
        if (name && pct != null && pct > 0) {
          segments.push({ name, pct });
        }
      }

      if (segments.length) {
        segments.sort((a, b) => b.pct - a.pct);
        const result = {
          yearLabel,
          source: '券商財報資料庫（公開資訊觀測站）',
          segments,
        };
        profileCache.set(cacheKey, { data: result, at: Date.now() });
        return result;
      }
    } catch {
      // Try next redundant mirror
    }
  }
  return null;
}

// =========================================================================
// 3. Live US Nasdaq Summary & Company Profile (Sector, Industry, Yield, Desc)
// =========================================================================
const US_INDUSTRY_ZH = {
  Semiconductors: '半導體業',
  'Computer Manufacturing': '電腦與消費電子',
  'Computer Software: Prepackaged Software': '軟體與雲端服務',
  'Computer Software: Programming, Data Processing': '雲端與數位平台',
  'EDP Services': '雲端與資訊服務',
  'Auto Manufacturing': '電動車與汽車製造',
  'Catalog/Specialty Distribution': '電商與雲端零售',
  'Internet and Information Services': '網路與 AI 平台',
  'Industrial Machinery/Components': '工業設備與半導體機台',
  'Telecommunications Equipment': '網通與通訊設備',
  'Radio And Television Broadcasting And Communications Equipment': '晶片與通訊設備',
  'Consumer Electronics/Video Chains': '消費電子與影音串流',
  'Major Banks': '大型商業銀行',
  'Investment Bankers/Brokers/Service': '投資銀行與金融服務',
  'Major Pharmaceuticals': '大型製藥生技',
  'Department/Specialty Retail Stores': '零售通路',
};

const US_SECTOR_ZH = {
  Technology: '科技業',
  'Consumer Discretionary': '非必需消費',
  'Consumer Staples': '必需消費',
  Finance: '金融業',
  'Health Care': '醫療生技',
  Industrials: '工業製造',
  Energy: '能源業',
  Telecommunications: '電信通訊',
  Utilities: '公用事業',
};

async function fetchNasdaqUsMeta(symbol) {
  const cacheKey = `us_meta_${symbol}`;
  const hit = profileCache.get(cacheKey);
  if (hit && Date.now() - hit.at < PROFILE_TTL_MS) return hit.data;

  const [sumRes, profRes] = await Promise.allSettled([
    fetchJsonSafe(`https://api.nasdaq.com/api/quote/${encodeURIComponent(symbol)}/summary?assetclass=stocks`, 5000),
    fetchJsonSafe(`https://api.nasdaq.com/api/company/${encodeURIComponent(symbol)}/company-profile`, 5000),
  ]);

  const sd = sumRes.status === 'fulfilled' ? sumRes.value?.data?.summaryData : null;
  const pd = profRes.status === 'fulfilled' ? profRes.value?.data : null;

  const rawIndustry = sd?.Industry?.value || pd?.Industry?.value || '';
  const rawSector = sd?.Sector?.value || pd?.Sector?.value || '';
  const industryZh = US_INDUSTRY_ZH[rawIndustry] || US_SECTOR_ZH[rawSector] || rawIndustry || rawSector || '';

  const result = {
    industryZh,
    rawIndustry,
    rawSector,
    dividendYield: toNum(sd?.Yield?.value),
    marketCap: toNum(sd?.MarketCap?.value),
    description: pd?.CompanyDescription?.value || '',
  };

  if (industryZh || result.marketCap || result.description) {
    profileCache.set(cacheKey, { data: result, at: Date.now() });
  }
  return result;
}

// =========================================================================
// 4. Core Business Products & US SEC 10-K/10-Q Segment Revenue Mix Library
// =========================================================================
const TW_CORE_PRODUCTS = {
  '2330': {
    summary: '全球晶圓代工絕對龍頭，核心成長動能來自 3nm / 5nm 先進製程與 CoWoS 先進封裝，為 AI GPU 與旗艦手機晶片唯一首選代工廠。',
    coreProducts: [
      '3nm / 5nm / 2nm 先進邏輯晶圓代工（AI GPU、蘋果 A/M 系列晶片）',
      'CoWoS / SoIC 先進封裝產能（輝達、AMD、CSP 自研 AI ASIC 關鍵瓶頸）',
      '高效能運算（HPC）平台代工（佔整體營收逾 5 成）',
      '智慧型手機與車用電子特殊製程晶圓',
    ],
  },
  '2317': {
    summary: '由消費電子代工成功轉型為全球 AI 伺服器機櫃最大供應商，雲端網路業務已正式超越消費智能成為第一大營收引擎。',
    coreProducts: [
      'AI 伺服器與液冷機櫃整機（NVIDIA GB200 / GB300 NVL72 主力供應商）',
      '智慧型手機與消費電子組裝（Apple iPhone 全球最大製造夥伴）',
      '雲端網路交換器與資料中心伺服器',
      '電動車平台（MIH）與關鍵電子零組件',
    ],
  },
  '2454': {
    summary: '全球智慧型手機系統單晶片（SoC）市佔第一，同步擴展雲端資料中心 AI ASIC、Wi-Fi 7 與車用智慧座艙晶片。',
    coreProducts: [
      '天璣（Dimensity）旗艦 5G 邊緣 AI 手機晶片',
      '雲端資料中心客製化 AI ASIC 加速器專案',
      'Wi-Fi 7 網通晶片、智慧電視與物聯網（IoT）晶片',
      '電源管理 IC（PMIC）與車用智慧座艙平台（Dimensity Auto）',
    ],
  },
  '2449': {
    summary: '全球半導體專業測試龍頭，受惠 AI 晶片算力複雜度倍增與測試時間拉長，高階成品測試（FT）與晶圓測試（CP）需求滿載。',
    coreProducts: [
      'AI GPU / AI ASIC 高階積體電路成品測試（Final Test）',
      '晶圓針測（Wafer Probing / CP）與預燒老化測試（Burn-in）',
      '高速運算、車用電子與 5G 網通晶片專業測試服務',
    ],
  },
  '2382': {
    summary: '全球筆電與雲端 AI 伺服器雙料代工大廠，深度綁定美系四大雲端巨頭（CSP）AI 伺服器訂單。',
    coreProducts: [
      '雲端資料中心 AI GPU 伺服器與通用伺服器（佔比逾半）',
      '筆記型電腦代工（MacBook 與各大品牌主力代工廠）',
      '車用先進駕駛輔助系統（ADAS）車載電腦',
    ],
  },
  '2308': {
    summary: '全球電源管理與散熱解決方案領導者，受惠 AI 資料中心高瓦數電源供應器與液冷散熱系統單價倍增。',
    coreProducts: [
      'AI 伺服器高瓦數電源供應器（PSU）與機櫃電源系統',
      '資料中心液冷（Liquid Cooling）與高階風扇散熱解決方案',
      '工業自動化、樓宇自動化與電動車動力系統',
    ],
  },
  '3231': {
    summary: '輝達 AI 伺服器 GPU 基板（UBB）與計算板核心製造夥伴，已從傳統筆電廠轉型為純度極高的 AI 硬體指標廠。',
    coreProducts: [
      'AI 伺服器 GPU 基板（Baseboard / UBB）與計算模組',
      '企業級伺服器與網路儲存設備（搭配旗下緯穎）',
      '商用筆電與工業電腦製造',
    ],
  },
  '3008': {
    summary: '全球高階手機光學鏡頭絕對技術領先者，主導潛望式長焦鏡頭與高階塑膠鏡片供應。',
    coreProducts: [
      '智慧型手機高階多片數光學鏡頭（10MP/20MP 以上與潛望式長焦鏡頭）',
      '車用光學鏡頭與機器視覺／AR 鏡片模組',
    ],
  },
  '3293': {
    summary: '台灣博弈與休閒遊戲高毛利軟體股王，近年透過東南亞、歐美海外線上遊戲授權帶動毛利率衝破 95%。',
    coreProducts: [
      '海外線上博弈與休閒遊戲平台授權（營收佔比近 7 成，高毛利核心）',
      '行動網路遊戲 App（明星三缺一、金猴爺等自營平台）',
      '大型商用電子遊戲機台軟硬體',
    ],
  },
  '2603': {
    summary: '全球前十大貨櫃航運巨頭，擁有高度現代化節能船隊與長程歐美航線優勢。',
    coreProducts: [
      '遠洋貨櫃海運服務（亞洲－美洲、亞洲－歐洲主力航線）',
      '近洋亞洲區間航運與全球貨櫃碼頭物流營運',
    ],
  },
};

const US_BUSINESS_MIX = {
  NVDA: {
    yearLabel: 'SEC 最新財報',
    source: 'SEC 10-K / 10-Q 財報分部揭露',
    summary: '全球 AI 算力基礎設施霸主，資料中心 AI GPU 與高速網路互連已佔總營收約 88%，CUDA 軟體生態系構築極深護城河。',
    segments: [
      { name: '資料中心 (AI GPU / 網路)', pct: 88.0 },
      { name: '遊戲顯示卡 (GeForce RTX)', pct: 8.8 },
      { name: '專業視覺化 (Omniverse)', pct: 1.5 },
      { name: '車用與機器人 (DRIVE)', pct: 1.3 },
      { name: 'OEM 與其他', pct: 0.4 },
    ],
    coreProducts: [
      '資料中心 AI 加速器（Blackwell / Hopper GPU 與 GB200 NVL72 整機架構）',
      'InfiniBand / Spectrum-X AI 高速網路交換器與 CUDA 軟體平台',
      '消費級 GeForce RTX 顯示卡與邊緣 AI 機器人平台（Jetson）',
    ],
  },
  AAPL: {
    yearLabel: 'SEC 最新財報',
    source: 'SEC 10-K / 10-Q 財報分部揭露',
    summary: '以 iPhone 為硬體生態入口，搭配超高毛利（逾 70%）的 Services 服務訂閱業務，打造全球最穩健的軟硬整合現金牛。',
    segments: [
      { name: 'iPhone 智慧手機', pct: 51.4 },
      { name: 'Services 軟體與雲端服務', pct: 24.6 },
      { name: '穿戴裝置 / 家居 / 配件', pct: 9.5 },
      { name: 'Mac 個人電腦', pct: 7.7 },
      { name: 'iPad 平板電腦', pct: 6.8 },
    ],
    coreProducts: [
      'iPhone 旗艦智慧型手機與 Apple Intelligence 終端 AI 生態',
      'Services 高毛利服務（App Store、iCloud、Apple Pay、Apple Music）',
      'Mac（自研 M 系列晶片）、iPad、Apple Watch 與 AirPods',
    ],
  },
  MSFT: {
    yearLabel: 'SEC 最新財報',
    source: 'SEC 10-K / 10-Q 財報分部揭露',
    summary: '企業雲端與生成式 AI 商業化領航者，Azure 雲端平台與 Microsoft 365 Copilot 雙引擎驅動穩健高毛利成長。',
    segments: [
      { name: '智慧雲端 (Azure / Server)', pct: 43.0 },
      { name: '生產力與商務 (M365 / LinkedIn)', pct: 32.5 },
      { name: '更多個人運算 (Windows / Xbox)', pct: 24.5 },
    ],
    coreProducts: [
      'Azure 企業公有雲與 OpenAI 模型託管 AI 雲端基礎設施',
      'Microsoft 365 企業訂閱、Copilot AI 助理、Dynamics 與 LinkedIn',
      'Windows 作業系統、Xbox 遊戲生態（含動視暴雪）與 Surface',
    ],
  },
  TSLA: {
    yearLabel: 'SEC 最新財報',
    source: 'SEC 10-K / 10-Q 財報分部揭露',
    summary: '全球電動車龍頭並高速擴張大型儲能（Megapack）業務，中長期估值核心聚焦 FSD 全自動駕駛與 Optimus 人形機器人。',
    segments: [
      { name: '電動車銷售與碳權', pct: 78.8 },
      { name: '能源發電與儲能 (Megapack)', pct: 10.4 },
      { name: '服務、超充與其他', pct: 10.8 },
    ],
    coreProducts: [
      'Model Y / Model 3 / Cybertruck 電動車與全球超級充電網路',
      'Megapack 公用事業級大型儲能系統與 Powerwall 家用儲能',
      'FSD 全自動駕駛訂閱軟體、Robotaxi 與 Optimus 人形機器人',
    ],
  },
  AMZN: {
    yearLabel: 'SEC 最新財報',
    source: 'SEC 10-K / 10-Q 財報分部揭露',
    summary: '北美電商霸主與全球最大公有雲（AWS）龍頭；AWS 雲端與高毛利站內廣告貢獻公司絕大部分營業利益。',
    segments: [
      { name: '線上商店與自營電商', pct: 38.7 },
      { name: '第三方賣家抽成與物流', pct: 24.5 },
      { name: 'AWS 雲端運算服務', pct: 17.0 },
      { name: '數位廣告服務', pct: 8.8 },
      { name: 'Prime 訂閱 / 實體門市', pct: 11.0 },
    ],
    coreProducts: [
      'AWS 全球第一大雲端基礎設施與自研 Trainium / Graviton AI 晶片',
      'Amazon 全球電商平台、FBA 倉儲物流網路與 Prime 會員訂閱',
      '高成長數位廣告與 Prime Video 串流影音服務',
    ],
  },
  META: {
    yearLabel: 'SEC 最新財報',
    source: 'SEC 10-K / 10-Q 財報分部揭露',
    summary: '坐擁逾 32 億日活躍用戶的全球社群廣告霸主，AI 推薦演算法大幅提升 Reels 變現與廣告精準轉換率。',
    segments: [
      { name: '社群應用程式廣告 (FB/IG/WA)', pct: 97.8 },
      { name: '應用程式其他收入', pct: 0.9 },
      { name: 'Reality Labs (VR / AI 眼鏡)', pct: 1.3 },
    ],
    coreProducts: [
      'Facebook / Instagram / WhatsApp / Threads 精準數位廣告系統',
      'Llama 開源大型語言模型與 AI 廣告投放引擎（Advantage+）',
      'Meta Quest 混合實境頭戴裝置與 Ray-Ban Meta AI 智慧眼鏡',
    ],
  },
  GOOGL: {
    yearLabel: 'SEC 最新財報',
    source: 'SEC 10-K / 10-Q 財報分部揭露',
    summary: '全球搜尋與影音廣告領導者，Google Cloud 雲端獲利率加速放大，自研 TPU 晶片與 Gemini 模型驅動全線 AI 升級。',
    segments: [
      { name: 'Google 搜尋與其他廣告', pct: 56.6 },
      { name: 'Google Cloud 雲端與 AI', pct: 12.4 },
      { name: 'YouTube 影音廣告', pct: 10.3 },
      { name: '訂閱、Android 商店與裝置', pct: 11.5 },
      { name: '聯播網廣告與其他', pct: 9.2 },
    ],
    coreProducts: [
      'Google Search 搜尋引擎、YouTube 與全球數位廣告生態',
      'Google Cloud 企業雲端、Gemini AI 模型與自研 TPU 算力晶片',
      'Android 作業系統、Google Workspace 與 Waymo 自駕車',
    ],
  },
  AMD: {
    yearLabel: 'SEC 最新財報',
    source: 'SEC 10-K / 10-Q 財報分部揭露',
    summary: '輝達以外最關鍵的資料中心 AI GPU（MI300/MI350）與伺服器 CPU（EPYC）大廠，資料中心佔比已躍升為過半主力。',
    segments: [
      { name: '資料中心 (EPYC / Instinct AI)', pct: 50.5 },
      { name: '客戶端 PC 處理器 (Ryzen)', pct: 27.5 },
      { name: '嵌入式系統 (Xilinx FPGA)', pct: 13.5 },
      { name: '遊戲機與獨立顯卡', pct: 8.5 },
    ],
    coreProducts: [
      'Instinct MI300 / MI350 系列資料中心 AI 加速器與 ROCm 軟體',
      'EPYC 伺服器中央處理器（持續搶佔 x86 雲端市佔）',
      'Ryzen AI 筆電／桌機處理器與 Xilinx 自適應運算 FPGA',
    ],
  },
  AVGO: {
    yearLabel: 'SEC 最新財報',
    source: 'SEC 10-K / 10-Q 財報分部揭露',
    summary: '全球客製化 AI ASIC 晶片與資料中心高速網通晶片龍頭，併購 VMware 後形成「AI 半導體＋企業基礎軟體」雙高毛利引擎。',
    segments: [
      { name: '半導體解決方案 (AI ASIC / 網通)', pct: 58.0 },
      { name: '基礎設施軟體 (VMware 訂閱)', pct: 42.0 },
    ],
    coreProducts: [
      '雲端巨頭（Google/Meta 等）客製化 AI 加速器晶片（XPU / ASIC）',
      'Tomahawk / Jericho 資料中心高速乙太網路交換晶片與光通訊元件',
      'VMware Cloud Foundation 企業私有雲與資安基礎軟體',
    ],
  },
  TSM: {
    yearLabel: '財報年報揭露',
    source: 'TSMC 20-F / 公開資訊觀測站',
    summary: '台積電美股 ADR 代表全球最先進晶圓代工產能，3nm 與 5nm 先進製程合計佔晶圓營收逾半，主導全球 AI 與旗艦晶片製造。',
    segments: [
      { name: '高效能運算 (AI / 伺服器 HPC)', pct: 51.0 },
      { name: '智慧型手機平台', pct: 35.0 },
      { name: '物聯網 (IoT)', pct: 6.0 },
      { name: '車用電子', pct: 5.0 },
      { name: '消費電子與其他', pct: 3.0 },
    ],
    coreProducts: [
      '3nm / 5nm / 2nm 先進邏輯晶圓代工（蘋果、輝達、AMD、高通主力代工）',
      'CoWoS / SoIC 先進封裝產能（全球 AI GPU 核心產能）',
      '車用與特殊製程晶圓製造服務',
    ],
  },
  MU: {
    yearLabel: 'SEC 最新財報',
    source: 'SEC 10-K / 10-Q 財報分部揭露',
    summary: '美國記憶體巨頭，高頻寬記憶體（HBM3E）切入輝達 AI GPU 供應鏈，帶動高毛利資料中心 DRAM 比重強勢攀升。',
    segments: [
      { name: 'DRAM 動態隨機存取記憶體 (含 HBM)', pct: 73.0 },
      { name: 'NAND Flash 企業級固態儲存', pct: 26.0 },
      { name: 'NOR 與其他記憶體', pct: 1.0 },
    ],
    coreProducts: [
      'HBM3E / HBM4 AI 伺服器專屬高頻寬記憶體',
      '資料中心 DDR5 伺服器記憶體模組與企業級 NVMe SSD',
      '行動裝置 LPDDR5X 與車用記憶體解決方案',
    ],
  },
};
US_BUSINESS_MIX.GOOG = US_BUSINESS_MIX.GOOGL;

function buildBusinessMix({ symbol, code, name, market, industry, twMix, usMeta }) {
  const upper = symbol.toUpperCase();

  // 1. Taiwan Listed/OTC: Live MoneyDJ exact revenue mix % + flagship products
  if (market === 'TW') {
    const curated = TW_CORE_PRODUCTS[code] || null;
    const rawSegs = twMix?.segments || [];
    // Consolidate tiny tail items if > 7 so mobile & desktop charts stay super clean
    let segments = rawSegs;
    if (rawSegs.length > 7) {
      const top6 = rawSegs.slice(0, 6);
      const restPct = round2(rawSegs.slice(6).reduce((s, x) => s + x.pct, 0));
      segments = restPct > 0 ? [...top6, { name: `其餘 ${rawSegs.length - 6} 項產品合計`, pct: restPct }] : top6;
    }

    const top1 = rawSegs[0];
    const top2 = rawSegs[1];
    let autoSummary = `${name} 隸屬「${industry || '台股上市櫃'}」`;
    if (top1) {
      const structureNote =
        top1.pct >= 60
          ? `屬於單一主力業務高度聚焦型企業，「${top1.name}」單項即貢獻 ${top1.pct}% 營收`
          : top2
          ? `屬於雙主軸／多角化營運結構，前兩大項目「${top1.name}（${top1.pct}%）」與「${top2.name}（${top2.pct}%）」合計佔比達 ${round2(top1.pct + top2.pct)}%`
          : `核心營收來自「${top1.name}（${top1.pct}%）」`;
      autoSummary += `，${structureNote}。`;
    } else {
      autoSummary += '，主要營運收入來自所屬核心產業之本業產品與服務。';
    }

    const coreProducts = curated?.coreProducts?.length
      ? curated.coreProducts
      : rawSegs.slice(0, 4).map(s => `${s.name}（營收佔比 ${s.pct}%）`);

    if (!segments.length && !coreProducts.length) return null;

    return {
      yearLabel: twMix?.yearLabel || '最新年度',
      source: twMix?.source || '公開資訊觀測站',
      summary: curated?.summary || autoSummary,
      segments,
      coreProducts,
    };
  }

  // 2. US Stocks: Curated SEC 10-K/10-Q segment mix OR live Nasdaq company profile
  if (market === 'US') {
    if (US_BUSINESS_MIX[upper]) {
      return US_BUSINESS_MIX[upper];
    }
    if (usMeta?.description) {
      return {
        yearLabel: 'Nasdaq 官方資料',
        source: 'Nasdaq Company Profile',
        summary: usMeta.description,
        segments: [],
        coreProducts: [
          usMeta.industryZh ? `主力產業賽道：${usMeta.industryZh}` : null,
          usMeta.rawIndustry ? `細分業務領域：${usMeta.rawIndustry}` : null,
        ].filter(Boolean),
      };
    }
    return null;
  }

  // 3. ETF / Futures
  if (market === 'ETF') {
    return {
      yearLabel: 'ETF 結構',
      source: '成分股追蹤機制',
      summary: `${name} 為指數股票型基金（ETF），營運績效並非來自單一商品，而是由一籃子成分股之股價成長與配息共同組成。`,
      segments: [],
      coreProducts: [
        '追蹤特定大盤市值、半導體主題或高股息成分股指數',
        '透過定期審核與換股機制維持投資組合代表性與股息收益',
      ],
    };
  }

  return null;
}

// =========================================================================
// 5. Market Importance, Highlights & Trend Verdict
// =========================================================================
const BELLWETHER_MAP = {
  '2330.TW': {
    tier: '全球核心權值龍頭（台股護國神山）',
    summary: '台積電佔台灣加權指數權重逾 30%，同時掌握全球先進製程（3nm/2nm）與 AI 晶片（CoWoS）核心產能，是台股與全球半導體景氣的最重要風向球。',
    indexImpact: '股價每波動 1% 約牽動台股加權指數 70–85 點，其法說與財報結果直接決定外資對台股的資金進出方向。',
    chainImpact: '資本支出與產能擴張直接牽動台灣設備耗材廠、CoWoS 封測鏈（日月光/京元電）、IP 矽智財與散熱/AI 伺服器供應鏈。',
    watchPoints: '先進製程營收佔比、毛利率是否守穩 53%+、美元財測與年度資本支出（CapEx）指引。',
  },
  '2317.TW': {
    tier: '台股核心權值・全球 AI 伺服器與電子代工龍頭',
    summary: '鴻海為全球最大電子製造服務（EMS）與輝達 AI 伺服器主要供應商，其營收與毛利率反映全球消費電子與雲端資料中心拉貨力道。',
    indexImpact: '台股前三大權值股之一，財報表現與 AI 伺服器出貨進度對大盤多空信心具高度指標意義。',
    chainImpact: '連動蘋果供應鏈、AI 機櫃/液冷散熱/電源管理與台灣伺服器零組件廠接單能見度。',
    watchPoints: '雲端網路（AI 伺服器）營收佔比提升速度、三率三升進度與季底出貨動能。',
  },
  '2454.TW': {
    tier: '台灣 IC 設計龍頭・邊緣 AI 指標股',
    summary: '聯發科為全球手機晶片市佔龍頭並積極切入雲端 ASIC 與車用晶片，其財報代表非蘋手機需求與邊緣 AI 換機週期強弱。',
    indexImpact: '台股重要權值股，財報與毛利率表現常引領高價 IC 設計與千金股族群評價。',
    chainImpact: '上下游牽動台積電先進製程投片、封測廠產能利用率及高階手機/網通零組件需求。',
    watchPoints: '旗艦天璣晶片出貨量、毛利率維持 47%+ 水準及 AI ASIC 專案量產時程。',
  },
  '2449.TW': {
    tier: 'AI 晶片測試關鍵龍頭（半導體封測指標）',
    summary: '京元電子為全球半導體測試大廠，深度切入輝達等 AI GPU 高階測試供應鏈，其月營收與產能利用率是觀察 AI 晶片實際出貨的領先指標。',
    indexImpact: '屬半導體封測與 AI 測試族群核心領頭羊，財報優劣常引發封測、探針卡與測試介面股連動。',
    chainImpact: '直接對應晶圓代工後段封測瓶頸，連動探針卡、測試座、CoWoS 供應鏈與 AI 伺服器交貨節奏。',
    watchPoints: 'AI 測試營收佔比、資本支出擴充幅度與毛利率/營益率跳升趨勢。',
  },
  NVDA: {
    tier: '全球 AI 算力核心龍頭（美股七巨頭風向球）',
    summary: 'NVIDIA 主導全球資料中心 AI GPU 與 CUDA 生態系，其季報與下季財測是全球股市（納斯達克、費半、台股 AI 供應鏈）最重要的總體事件。',
    indexImpact: '財報公布常引發那斯達克、費城半導體指數與台指期夜盤劇烈波動，左右全球風險資產偏好。',
    chainImpact: '直接決定台積電先進製程/CoWoS、鴻海/廣達/緯創 AI 伺服器、散熱、PCB 與記憶體（HBM）全年訂單動能。',
    watchPoints: '資料中心營收年增率、次世代晶片（Blackwell/Rubin）量產毛利率與下季營收財測是否擊敗市場高標。',
  },
  TSM: {
    tier: '全球晶圓代工霸主（台股 ADR 領先風向球）',
    summary: '台積電 ADR 為國際資金交易台灣半導體龍頭的主要管道，美股盤後/夜盤走勢常直接領先隔日台股開盤與台指期夜盤方向。',
    indexImpact: '牽動費城半導體指數與台股開盤跳空幅度，ADR 溢價率是觀察外資籌碼熱度的重要指標。',
    chainImpact: '其財報與美廠/海外擴產進度影響蘋果、輝達、AMD、高通等全球科技巨頭的供應鏈成本與毛利。',
    watchPoints: 'ADR 相對台股溢價幅度、法說會美元營收財測與先進封裝產能擴張進度。',
  },
  AAPL: {
    tier: '全球消費電子生態系霸主',
    summary: 'Apple 為美股核心權值與全球高階手機/筆電生態龍頭，其出貨量與服務毛利率代表全球高階消費動能。',
    indexImpact: '佔標普 500 與那斯達克極高權重，財報穩定度是美股大盤防禦與多頭延續的重要支柱。',
    chainImpact: '台灣蘋概股（台積電、鴻海、大立光、玉晶光、臻鼎等）的旺季拉貨強度高度依賴其新機銷售指引。',
    watchPoints: 'iPhone 換機週期與大中華區銷售、高毛利 Services 營收成長及 Apple Intelligence 滲透率。',
  },
  TSLA: {
    tier: '全球電動車與自駕機器人指標股',
    summary: 'Tesla 引領全球電動車定價、儲能系統與自駕 FSD 商業化進度，是高波動成長股與新能源供應鏈的情緒指標。',
    indexImpact: '美股高成交值與選擇權熱門標的，財報毛利率變化常牽動那斯達克成長股風險情緒。',
    chainImpact: '牽動車用電子、功率半導體（SiC）、電池材料、充電樁與台灣車電/機器人概念股評價。',
    watchPoints: '汽車毛利率（不含碳權）、交車量成長、能源儲能業務爆發力與 FSD/Robotaxi 進展。',
  },
};

function buildMarketImportance(symbol, name, industry, market, valuation, monthlyRev, quarters) {
  const upper = symbol.toUpperCase();
  if (BELLWETHER_MAP[upper]) return BELLWETHER_MAP[upper];

  if (market === 'FUTURES' || upper === '^TWII') {
    return {
      tier: '台灣整體股市宏觀風向球',
      summary: `${name} 代表台灣整體上市企業市值與總體景氣預期，夜盤更即時反映美股科技股與國際總經數據衝擊。`,
      indexImpact: '為外資與法人進行現貨避險、方向性押注的核心工具，價量變化領先反映市場資金風險偏好。',
      chainImpact: '受半導體權值（台積電/聯發科/鴻海）、金融股與美股費半/那斯達克走勢高度聯動。',
      watchPoints: '外資期貨未平倉淨空/多單變化、夜盤相對現貨正逆價差與台積電 ADR 走勢。',
    };
  }

  if (market === 'ETF') {
    const isHighDiv = /高股息|高息|00878|0056|00919|00929|00940/.test(`${name} ${upper}`);
    return {
      tier: isHighDiv ? '台股高股息資金風向球（ETF）' : '大盤市值型核心配置標的（ETF）',
      summary: isHighDiv
        ? `${name} 匯聚台股高配息成分股，其規模消長與換股調整直接影響中大型高息股的被動買盤與籌碼穩定度。`
        : `${name} 追蹤一籃子核心權值成分股，反映整體市場企業獲利成長與資金輪動趨勢，具分散單一公司財報風險優勢。`,
      indexImpact: 'ETF 申購與定期定額資金已成為台股內資重要買盤，大幅降低市場在外資賣超時的震盪幅度。',
      chainImpact: '每次成分股定期審核（換股）期間，納入與剔除個股常出現顯著成交量放大與籌碼換手。',
      watchPoints: isHighDiv
        ? '年化配息率、填息速度、收益平準金結構與成分股基本面獲利能力。'
        : '前十大成分股財報成長性、內扣費用率與折溢價幅度。',
    };
  }

  const ind = industry || (market === 'US' ? '美股科技 / 產業領先企業' : '台灣上市櫃企業');
  let chainImpact = `所屬「${ind}」族群內具營運代表性，其營收與毛利率變化可作為同業景氣循環與接單溫度的對照指標。`;
  let watchPoints = '月營收年增率延續性、毛利率與營益率（三率）變化、EPS 成長是否匹配目前本益比水位。';

  if (/半導體|IC|晶圓|封測/.test(ind)) {
    chainImpact = '半導體位於台灣出口與加權指數核心，其營收與存貨天數變化會向上傳導至晶圓代工/設備材料，向下反映終端 AI、手機與車電拉貨力道。';
    watchPoints = '產能利用率、AI/先進製程接單佔比、毛利率趨勢與庫存水位變化。';
  } else if (/電腦|週邊|伺服器|電子零組件|光電|通信|軟體|雲端/.test(ind)) {
    chainImpact = '深度嵌合全球科技與 AI 硬體／雲端供應鏈，營收轉折常領先揭露雲端巨頭（CSP）或品牌廠的備貨與資本支出週期。';
    watchPoints = '高毛利 AI/雲端產品組合比重、季營收年增率與營業利益率趨勢。';
  } else if (/金融|保險|銀行/.test(ind)) {
    chainImpact = '金融業掌握市場流動性與景氣循環，獲利表現與配息政策對高股息資金與大盤防禦支撐具高度影響力。';
    watchPoints = '淨利差（NIM）、手續費收入成長、投資評價損益（OCI）與現金股利發放率。';
  } else if (/航運/.test(ind)) {
    chainImpact = '航運運價與載貨量是全球貿易與庫存回補的即時晴雨表，高度牽動原物料與景氣循環股市場情緒。';
    watchPoints = 'SCFI/BDI 運價指數趨勢、單位成本控管、長約換約價格與高現金殖利率配息政策。';
  }

  const completeQtrs = quarters.filter(q => q.revenue != null);
  const latestRev = completeQtrs.length ? completeQtrs[completeQtrs.length - 1].revenue : 0;
  const isLarge = monthlyRev?.revenue >= 5000000 || latestRev >= 1e10;
  const tier = isLarge ? `大型權值・${ind}核心指標` : `${ind}產業關鍵股`;
  const peNote = valuation?.pe ? `目前本益比約 ${valuation.pe} 倍，` : '';
  const summary = `${name} 屬於「${ind}」，${peNote}其財報成長性與獲利品質不僅決定自身估值重評空間，亦是法人檢視整個「${ind}」景氣週期的重要依據。`;

  return {
    tier,
    summary,
    indexImpact: isLarge
      ? `具顯著市值與成交熱度，財報驚喜或失準容易牽動「${ind}」類股指數與外資/投信板塊輪動。`
      : `屬於「${ind}」細分賽道代表，營收創高或財報亮眼時常帶動同族群比價效應與資金聚焦。`,
    chainImpact,
    watchPoints,
  };
}

function buildFinancialHighlights({ name, monthlyRev, twIncome, quarters, valuation, currency }) {
  const highlights = [];

  if (monthlyRev) {
    const yoy = monthlyRev.yoyPct;
    const mom = monthlyRev.momPct;
    const cumYoy = monthlyRev.cumYoyPct;
    const tone = yoy != null && yoy >= 15 ? 'bullish' : yoy != null && yoy <= -10 ? 'bearish' : 'neutral';
    highlights.push({
      tag: '營收動能',
      tone,
      title: `${monthlyRev.monthLabel} 單月營收 ${monthlyRev.revenueLabel}（月增 ${mom != null ? `${mom > 0 ? '+' : ''}${mom}%` : '--'}、年增 ${yoy != null ? `${yoy > 0 ? '+' : ''}${yoy}%` : '--'}）`,
      detail: `今年累計營收 ${monthlyRev.cumRevenueLabel}${cumYoy != null ? `，累計年增 ${cumYoy > 0 ? '+' : ''}${cumYoy}%` : ''}。${monthlyRev.officialNote ? `公司說明：${monthlyRev.officialNote}` : ''}`,
    });
  }

  if (twIncome) {
    const opM = twIncome.opMarginPct;
    const netM = twIncome.netMarginPct;
    const tone = twIncome.eps > 0 && (opM == null || opM >= 10) ? 'bullish' : twIncome.eps < 0 ? 'bearish' : 'neutral';
    highlights.push({
      tag: '官方季報獲利',
      tone,
      title: `${twIncome.periodLabel} 累計基本 EPS ${twIncome.eps != null ? `${twIncome.eps} 元` : '--'}，稅後淨利 ${twIncome.netIncomeLabel}`,
      detail: `累計營業收入 ${twIncome.revenueLabel}、營業利益 ${twIncome.opIncomeLabel}${opM != null ? `（營益率 ${opM}%` : ''}${netM != null ? `、淨利率 ${netM}%）` : opM != null ? '）' : ''}。`,
    });
  }

  // Always analyze the latest COMPLETE quarter (ignore EPS-only preliminary rows without revenue)
  const completeQtrs = quarters.filter(q => q.revenue != null);
  if (completeQtrs.length >= 2) {
    const latest = completeQtrs[completeQtrs.length - 1];
    const prev = completeQtrs[completeQtrs.length - 2];
    const revDelta = latest.revYoYPct ?? latest.revQoQPct;
    const marginTrend =
      latest.grossMarginPct != null && prev.grossMarginPct != null
        ? +(latest.grossMarginPct - prev.grossMarginPct).toFixed(2)
        : null;
    const tone = revDelta != null && revDelta > 10 ? 'bullish' : revDelta != null && revDelta < -8 ? 'bearish' : 'neutral';
    highlights.push({
      tag: '季度趨勢',
      tone,
      title: `最新完整季報（${latest.label}）營收 ${latest.revenueLabel}${latest.eps != null ? `、單季 EPS ${latest.eps} ${currency}` : ''}`,
      detail: [
        latest.revYoYPct != null ? `年增 ${latest.revYoYPct > 0 ? '+' : ''}${latest.revYoYPct}%` : null,
        latest.revQoQPct != null ? `季增 ${latest.revQoQPct > 0 ? '+' : ''}${latest.revQoQPct}%` : null,
        latest.grossMarginPct != null
          ? `毛利率 ${latest.grossMarginPct}%${marginTrend != null ? `（較上季 ${marginTrend > 0 ? '+' : ''}${marginTrend} 個百分點）` : ''}`
          : null,
        latest.opMarginPct != null ? `營益率 ${latest.opMarginPct}%` : null,
      ]
        .filter(Boolean)
        .join(' · ') || '持續追蹤下季營收與毛利率變化。',
    });
  }

  if (valuation && (valuation.pe != null || valuation.dividendYield != null || valuation.pb != null)) {
    let valTone = 'neutral';
    let valComment = '估值處於合理區間，需搭配後續獲利成長率評估。';
    if (valuation.pe != null && valuation.pe > 0 && valuation.pe <= 15) {
      valTone = 'bullish';
      valComment = '本益比偏低，具備價值防禦或低基期評價修復空間。';
    } else if (valuation.pe != null && valuation.pe >= 35) {
      valComment = '屬高成長溢價估值，市場對未來營收與獲利爆發高度期待，留意財報不如預期之震盪。';
    }
    highlights.push({
      tag: '估值與殖利率',
      tone: valTone,
      title: `本益比 ${valuation.pe != null ? `${valuation.pe}x` : '--'} · 股價淨值比 ${valuation.pb != null ? `${valuation.pb}x` : '--'} · 殖利率 ${valuation.dividendYield != null ? `${valuation.dividendYield}%` : '--'}`,
      detail: `${valuation.marketCapLabel ? `總市值約 ${valuation.marketCapLabel}。` : ''}${valComment}`,
    });
  }

  if (!highlights.length) {
    highlights.push({
      tag: '基本面提示',
      tone: 'neutral',
      title: `${name} 屬於指數型 / 期貨或海外標的，無單一公司季報`,
      detail: '建議搭配下方市場重要性分析、成分股龍頭財報與總經事件綜合判斷趨勢。',
    });
  }

  return highlights;
}

function computeTrendVerdict(monthlyRev, quarters, twIncome) {
  let score = 0;
  if (monthlyRev?.yoyPct != null) {
    if (monthlyRev.yoyPct >= 20) score += 2;
    else if (monthlyRev.yoyPct >= 5) score += 1;
    else if (monthlyRev.yoyPct <= -15) score -= 2;
    else if (monthlyRev.yoyPct < 0) score -= 1;
  }
  if (monthlyRev?.cumYoyPct != null) {
    if (monthlyRev.cumYoyPct >= 15) score += 1;
    else if (monthlyRev.cumYoyPct <= -10) score -= 1;
  }
  const completeQtrs = quarters.filter(q => q.revenue != null);
  const latestQ = completeQtrs.length ? completeQtrs[completeQtrs.length - 1] : null;
  const firstQ = completeQtrs.length >= 2 ? completeQtrs[0] : null;
  if (latestQ?.revYoYPct != null) {
    if (latestQ.revYoYPct >= 20) score += 3;
    else if (latestQ.revYoYPct >= 8) score += 2;
    else if (latestQ.revYoYPct >= 0) score += 1;
    else score -= 2;
  } else if (latestQ?.revenue && firstQ?.revenue && firstQ.revenue > 0) {
    const spanPct = ((latestQ.revenue - firstQ.revenue) / firstQ.revenue) * 100;
    if (spanPct >= 25) score += 3;
    else if (spanPct >= 8) score += 2;
    else if (spanPct <= -12) score -= 2;
  }
  if (latestQ?.revQoQPct != null) {
    if (latestQ.revQoQPct >= 5) score += 1;
    else if (latestQ.revQoQPct <= -10) score -= 1;
  }
  if (latestQ?.netMarginPct != null) {
    if (latestQ.netMarginPct >= 20) score += 1;
    else if (latestQ.netMarginPct < 0) score -= 2;
  }
  if (twIncome?.eps != null) {
    if (twIncome.eps > 0) score += 1;
    else score -= 2;
  }
  if (score >= 4) return { label: '高速成長趨勢', tone: 'bull' };
  if (score >= 2) return { label: '穩健成長趨勢', tone: 'bull' };
  if (score <= -2) return { label: '營運修正承壓', tone: 'bear' };
  if (score < 0) return { label: '成長趨緩觀察', tone: 'bear' };
  return { label: '平穩盤整趨勢', tone: 'neutral' };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');

  const symbol = String(req.query?.symbol || '').trim().toUpperCase();
  const nameParam = String(req.query?.name || '').trim();
  if (!symbol) {
    return res.status(400).json({ error: 'Missing symbol parameter' });
  }

  const isTwListed = symbol.endsWith('.TW') && !/^00\d/.test(symbol);
  const isTwOtc = symbol.endsWith('.TWO') && !/^00\d/.test(symbol);
  const isTwEtf = /^00\d{2,4}[A-Z]?\.TWO?$/.test(symbol);
  const isFutures = symbol.includes(':NIGHT') || symbol.includes(':DAY') || symbol === '^TWII' || symbol.startsWith('^');
  const code = symbol.replace(/\.TWO?$/, '');
  const market = isFutures ? 'FUTURES' : isTwEtf ? 'ETF' : (isTwListed || isTwOtc) ? 'TW' : 'US';

  try {
    const tasks = [
      getQuotes([symbol]).catch(() => ({})),
      (!isFutures && !isTwEtf)
        ? fetchYahooQuarterlyFundamentals(symbol)
        : Promise.resolve({ currency: 'TWD', quarters: [], trailing: {} }),
      getNewsAndEvents(symbol, nameParam ? `${nameParam} 財報 營收` : `${symbol} 財報`).catch(() => ({ news: [] })),
    ];

    if (isTwListed) {
      tasks.push(
        getCachedTable('twse_rev', 'https://openapi.twse.com.tw/v1/opendata/t187ap05_L'),
        getCachedTable('twse_inc', 'https://openapi.twse.com.tw/v1/opendata/t187ap14_L'),
        getCachedTable('twse_pe', 'https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL'),
        fetchTwRevenueMix(code).catch(() => null)
      );
    } else if (isTwOtc) {
      tasks.push(
        getCachedTable('tpex_rev', 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap05_O'),
        getCachedTable('tpex_inc', 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap14_O'),
        getCachedTable('tpex_pe', 'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_peratio_analysis'),
        fetchTwRevenueMix(code).catch(() => null)
      );
    } else if (market === 'US') {
      tasks.push(
        Promise.resolve([]),
        Promise.resolve([]),
        Promise.resolve([]),
        fetchNasdaqUsMeta(symbol).catch(() => null)
      );
    }

    const [quotesMap, yhFund, newsRes, revTable = [], incTable = [], peTable = [], extraProfile = null] =
      await Promise.all(tasks);
    const quote = quotesMap?.[symbol] || null;
    const companyName = nameParam || quote?.name || symbol;

    let industry = '';
    let monthlyRevenue = null;
    let twIncome = null;
    let valuation = null;

    if (isTwListed || isTwOtc) {
      const revRow = revTable.find(r => String(r['公司代號'] || '').trim() === code);
      if (revRow) {
        industry = String(revRow['產業別'] || '').trim();
        const revNum = toNum(revRow['營業收入-當月營收']);
        const cumNum = toNum(revRow['累計營業收入-當月累計營收']);
        monthlyRevenue = {
          monthLabel: rocYmToLabel(revRow['資料年月']),
          revenue: revNum,
          revenueLabel: fmtMoneyTw(revNum),
          momPct: round2(toNum(revRow['營業收入-上月比較增減(%)'])),
          yoyPct: round2(toNum(revRow['營業收入-去年同月增減(%)'])),
          cumRevenue: cumNum,
          cumRevenueLabel: fmtMoneyTw(cumNum),
          cumYoyPct: round2(toNum(revRow['累計營業收入-前期比較增減(%)'])),
          officialNote: String(revRow['備註'] || '').replace(/^-$/, '').trim(),
        };
      }

      const incRow = incTable.find(
        r => String(r['公司代號'] || r['SecuritiesCompanyCode'] || '').trim() === code
      );
      if (incRow) {
        if (!industry) industry = String(incRow['產業別'] || '').trim();
        const yearRoc = toNum(incRow['年度'] || incRow['Year']);
        const qtr = String(incRow['季別'] || '').trim();
        const rev = toNum(incRow['營業收入']);
        const op = toNum(incRow['營業利益']);
        const ni = toNum(incRow['稅後淨利']);
        const eps = toNum(incRow['基本每股盈餘(元)'] ?? incRow['基本每股盈餘']);
        twIncome = {
          periodLabel: yearRoc ? `${yearRoc + 1911} 累計 Q${qtr}` : `累計 Q${qtr}`,
          revenue: rev,
          revenueLabel: fmtMoneyTw(rev),
          opIncome: op,
          opIncomeLabel: fmtMoneyTw(op),
          netIncome: ni,
          netIncomeLabel: fmtMoneyTw(ni),
          eps: round2(eps),
          opMarginPct: rev && op != null ? round2((op / rev) * 100) : null,
          netMarginPct: rev && ni != null ? round2((ni / rev) * 100) : null,
        };
      }

      const peRow = peTable.find(
        r => String(r['Code'] || r['SecuritiesCompanyCode'] || '').trim() === code
      );
      if (peRow) {
        valuation = {
          pe: round2(toNum(peRow['PEratio'] ?? peRow['PriceEarningRatio'])),
          pb: round2(toNum(peRow['PBratio'] ?? peRow['PriceBookRatio'])),
          dividendYield: round2(toNum(peRow['DividendYield'] ?? peRow['YieldRatio'])),
          marketCapLabel: null,
        };
      }
    } else if (market === 'US') {
      const usMeta = extraProfile || {};
      industry = usMeta.industryZh || '';
      const mcap = usMeta.marketCap ?? null;
      const livePx = quote?.price ?? null;
      const pe = livePx && yhFund?.ttmEps && yhFund.ttmEps > 0 ? round2(livePx / yhFund.ttmEps) : null;
      const pb = livePx && yhFund?.bvps && yhFund.bvps > 0 ? round2(livePx / yhFund.bvps) : null;
      if (pe != null || pb != null || usMeta.dividendYield != null || mcap != null) {
        valuation = {
          pe,
          pb,
          dividendYield: round2(usMeta.dividendYield),
          marketCapLabel: mcap ? fmtMoneyRaw(mcap, 'USD') : null,
        };
      }
    }

    const quarters = yhFund?.quarters || [];
    const currency = yhFund?.currency || (market === 'US' ? 'USD' : 'TWD');
    const businessMix = buildBusinessMix({
      symbol,
      code,
      name: companyName,
      market,
      industry,
      twMix: (isTwListed || isTwOtc) ? extraProfile : null,
      usMeta: market === 'US' ? extraProfile : null,
    });
    const trendVerdict = computeTrendVerdict(monthlyRevenue, quarters, twIncome);
    const highlights = buildFinancialHighlights({
      name: companyName,
      monthlyRev: monthlyRevenue,
      twIncome,
      quarters,
      valuation,
      currency,
    });
    const marketImportance = buildMarketImportance(
      symbol,
      companyName,
      industry,
      market,
      valuation,
      monthlyRevenue,
      quarters
    );

    const reportNews = (newsRes?.news || []).slice(0, 6);

    return res.status(200).json({
      symbol,
      name: companyName,
      market,
      industry: industry || (market === 'US' ? '美股上市企業' : market === 'ETF' ? '指數股票型基金 (ETF)' : market === 'FUTURES' ? '指數 / 期貨' : '台股上市櫃'),
      currency,
      price: quote?.price ?? null,
      trendVerdict,
      valuation,
      monthlyRevenue,
      twIncome,
      quarters,
      businessMix,
      highlights,
      marketImportance,
      reportNews,
      timestamp: Date.now(),
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Failed to fetch financial analysis',
      symbol,
      timestamp: Date.now(),
    });
  }
}
