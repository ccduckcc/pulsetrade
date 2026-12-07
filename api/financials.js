import { getQuotes, getNewsAndEvents } from './_lib/market.js';

const CACHE_TTL_MS = 10 * 60 * 1000;
const tableCache = {};

async function fetchJsonSafe(url, timeoutMs = 6500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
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
    const data = await fetchJsonSafe(url, 7000);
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
  if (v === null || v === undefined || v === '' || v === '-' || v === '--') return null;
  const n = Number(String(v).replace(/,/g, '').trim());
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
    if (Math.abs(val) >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
    if (Math.abs(val) >= 1e6) return `$${(val / 1e6).toFixed(1)}M`;
    return `$${Math.round(val).toLocaleString()}`;
  }
  if (Math.abs(val) >= 1e8) return `${(val / 1e8).toFixed(2)} 億`;
  if (Math.abs(val) >= 1e4) return `${(val / 1e4).toFixed(0)} 萬`;
  return Math.round(val).toLocaleString();
}

async function fetchYahooQuarterlyFundamentals(symbol) {
  const types = [
    'quarterlyTotalRevenue',
    'quarterlyGrossProfit',
    'quarterlyOperatingIncome',
    'quarterlyNetIncome',
    'quarterlyBasicEPS',
  ].join(',');
  const nowSec = Math.floor(Date.now() / 1000) + 86400 * 30;
  const fromSec = nowSec - 86400 * 365 * 2.5;
  const url = `https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(symbol)}?type=${types}&period1=${Math.floor(fromSec)}&period2=${nowSec}`;

  try {
    const data = await fetchJsonSafe(url, 6000);
    const results = data?.timeseries?.result || [];
    const byDate = new Map();
    let currency = symbol.endsWith('.TW') || symbol.endsWith('.TWO') ? 'TWD' : 'USD';

    for (const block of results) {
      const typeName = block?.meta?.type?.[0];
      const entries = block?.[typeName];
      if (!Array.isArray(entries)) continue;
      for (const item of entries) {
        const dt = item?.asOfDate;
        const val = item?.reportedValue?.raw;
        if (!dt || val == null || !Number.isFinite(val)) continue;
        if (item.currencyCode) currency = item.currencyCode;
        if (!byDate.has(dt)) byDate.set(dt, { date: dt });
        byDate.get(dt)[typeName] = val;
      }
    }

    const sorted = Array.from(byDate.values())
      .filter(r => r.quarterlyTotalRevenue != null || r.quarterlyNetIncome != null || r.quarterlyBasicEPS != null)
      .sort((a, b) => a.date.localeCompare(b.date));

    const quarters = sorted.map((q, idx) => {
      const rev = q.quarterlyTotalRevenue ?? null;
      const gp = q.quarterlyGrossProfit ?? null;
      const op = q.quarterlyOperatingIncome ?? null;
      const ni = q.quarterlyNetIncome ?? null;
      const eps = q.quarterlyBasicEPS ?? null;

      // Find YoY same quarter (~4 quarters back) and QoQ previous quarter
      const prevQ = idx > 0 ? sorted[idx - 1] : null;
      const yoyQ = idx >= 4 ? sorted[idx - 4] : null;
      const revQoQPct = rev != null && prevQ?.quarterlyTotalRevenue
        ? round2(((rev - prevQ.quarterlyTotalRevenue) / Math.abs(prevQ.quarterlyTotalRevenue)) * 100)
        : null;
      const revYoYPct = rev != null && yoyQ?.quarterlyTotalRevenue
        ? round2(((rev - yoyQ.quarterlyTotalRevenue) / Math.abs(yoyQ.quarterlyTotalRevenue)) * 100)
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
      };
    });

    return { currency, quarters: quarters.slice(-5) };
  } catch {
    return { currency: symbol.endsWith('.TW') || symbol.endsWith('.TWO') ? 'TWD' : 'USD', quarters: [] };
  }
}

// Curated Bellwether Profiles + Industry-Level Market Importance Knowledge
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
  'NVDA': {
    tier: '全球 AI 算力核心龍頭（美股七巨頭風向球）',
    summary: 'NVIDIA 主導全球資料中心 AI GPU 與 CUDA 生態系，其季報與下季財測是全球股市（納斯達克、費半、台股 AI 供應鏈）最重要的總體事件。',
    indexImpact: '財報公布常引發那斯達克、費城半導體指數與台指期夜盤劇烈波動，左右全球風險資產偏好。',
    chainImpact: '直接決定台積電先進製程/CoWoS、鴻海/廣達/緯創 AI 伺服器、散熱、PCB 與記憶體（HBM）全年訂單動能。',
    watchPoints: '資料中心營收年增率、次世代晶片（Blackwell/Rubin）量產毛利率與下季營收財測是否擊敗市場高標。',
  },
  'TSM': {
    tier: '全球晶圓代工霸主（台股 ADR 領先風向球）',
    summary: '台積電 ADR 為國際資金交易台灣半導體龍頭的主要管道，美股盤後/夜盤走勢常直接領先隔日台股開盤與台指期夜盤方向。',
    indexImpact: '牽動費城半導體指數與台股開盤跳空幅度，ADR 溢價率是觀察外資籌碼熱度的重要指標。',
    chainImpact: '其財報與美廠/海外擴產進度影響蘋果、輝達、AMD、高通等全球科技巨頭的供應鏈成本與毛利。',
    watchPoints: 'ADR 相對台股溢價幅度、法說會美元營收財測與先進封裝產能擴張進度。',
  },
  'AAPL': {
    tier: '全球消費電子生態系霸主',
    summary: 'Apple 為美股核心權值與全球高階手機/筆電生態龍頭，其出貨量與服務毛利率代表全球高階消費動能。',
    indexImpact: '佔標普 500 與那斯達克極高權重，財報穩定度是美股大盤防禦與多頭延續的重要支柱。',
    chainImpact: '台灣蘋概股（台積電、鴻海、大立光、玉晶光、臻鼎等）的旺季拉貨強度高度依賴其新機銷售指引。',
    watchPoints: 'iPhone 換機週期與大中華區銷售、高毛利 Services 營收成長及 Apple Intelligence 滲透率。',
  },
  'TSLA': {
    tier: '全球電動車與自駕機器人指標股',
    summary: 'Tesla 引領全球電動車定價、儲能系統與自駕 FSD 商業化進度，是高波動成長股與新能源供應鏈的情緒指標。',
    indexImpact: '美股高成交值與選擇權熱門標的，財報毛利率變化常牽動那斯達克成長股風險情緒。',
    chainImpact: '牽動車用電子、功率半導體（SiC）、電池材料、充電樁與台灣車電/機器人概念股評價。',
    watchPoints: '汽車毛利率（不含碳權）、交車量成長、能源儲能業務爆發力與 FSD/Robotaxi 進展。',
  },
};

function buildMarketImportance(symbol, name, industry, market, valuation, monthlyRev, quarters) {
  const upper = symbol.toUpperCase();
  if (BELLWETHER_MAP[upper]) {
    return BELLWETHER_MAP[upper];
  }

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
  } else if (/電腦|週邊|伺服器|電子零組件|光電|通信/.test(ind)) {
    chainImpact = '深度嵌合全球科技與 AI 硬體供應鏈，月營收轉折常領先揭露歐美雲端大廠（CSP）或品牌廠的備貨週期。';
    watchPoints = '高毛利 AI/車用產品組合比重、季營收年增率、匯率波動對營業利益率之影響。';
  } else if (/金融|保險/.test(ind)) {
    chainImpact = '金融業掌握市場流動性與景氣循環，獲利表現與配息政策對高股息資金與大盤防禦支撐具高度影響力。';
    watchPoints = '淨利差（NIM）、手續費收入成長、投資評價損益（OCI）與現金股利發放率。';
  } else if (/航運/.test(ind)) {
    chainImpact = '航運運價與載貨量是全球貿易與庫存回補的即時晴雨表，高度牽動原物料與景氣循環股市場情緒。';
    watchPoints = 'SCFI/BDI 運價指數趨勢、單位成本控管、長約換約價格與高現金殖利率配息政策。';
  }

  const isLarge = monthlyRev?.revenue >= 5000000 || (quarters[quarters.length - 1]?.revenue ?? 0) >= 1e10;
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

  if (quarters.length >= 2) {
    const latest = quarters[quarters.length - 1];
    const prev = quarters[quarters.length - 2];
    const revDelta = latest.revYoYPct ?? latest.revQoQPct;
    const marginTrend =
      latest.grossMarginPct != null && prev.grossMarginPct != null
        ? +(latest.grossMarginPct - prev.grossMarginPct).toFixed(2)
        : null;
    const tone = revDelta != null && revDelta > 10 ? 'bullish' : revDelta != null && revDelta < -8 ? 'bearish' : 'neutral';
    highlights.push({
      tag: '季度趨勢',
      tone,
      title: `近季（${latest.label}）營收 ${latest.revenueLabel}${latest.eps != null ? `、單季 EPS ${latest.eps} ${currency}` : ''}`,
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
      detail: valComment,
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
  const latestQ = quarters[quarters.length - 1];
  const firstQ = quarters.length >= 2 ? quarters[0] : null;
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
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');

  const symbol = String(req.query?.symbol || '').trim().toUpperCase();
  const nameParam = String(req.query?.name || '').trim();
  if (!symbol) {
    return res.status(400).json({ error: 'Missing symbol parameter' });
  }

  const isTwListed = symbol.endsWith('.TW') && !/^00\d/.test(symbol);
  const isTwOtc = symbol.endsWith('.TWO') && !/^00\d/.test(symbol);
  const isTwEtf = /^00\d{2,4}[A-Z]?\.TWO?$/.test(symbol);
  const isFutures = symbol.includes(':NIGHT') || symbol.includes(':DAY') || symbol === '^TWII';
  const code = symbol.replace(/\.TWO?$/, '');
  const market = isFutures ? 'FUTURES' : isTwEtf ? 'ETF' : (isTwListed || isTwOtc) ? 'TW' : 'US';

  try {
    const tasks = [
      getQuotes([symbol]).catch(() => ({})),
      (!isFutures && !isTwEtf) ? fetchYahooQuarterlyFundamentals(symbol) : Promise.resolve({ currency: 'TWD', quarters: [] }),
      getNewsAndEvents(symbol, nameParam ? `${nameParam} 財報 營收` : `${symbol} 財報`).catch(() => ({ news: [] })),
    ];

    if (isTwListed) {
      tasks.push(
        getCachedTable('twse_rev', 'https://openapi.twse.com.tw/v1/opendata/t187ap05_L'),
        getCachedTable('twse_inc', 'https://openapi.twse.com.tw/v1/opendata/t187ap14_L'),
        getCachedTable('twse_pe', 'https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL')
      );
    } else if (isTwOtc) {
      tasks.push(
        getCachedTable('tpex_rev', 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap05_O'),
        getCachedTable('tpex_inc', 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap14_O'),
        getCachedTable('tpex_pe', 'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_peratio_analysis')
      );
    }

    const [quotesMap, yhFund, newsRes, revTable = [], incTable = [], peTable = []] = await Promise.all(tasks);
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
        };
      }
    }

    const quarters = yhFund?.quarters || [];
    const currency = yhFund?.currency || (market === 'US' ? 'USD' : 'TWD');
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
      industry: industry || (market === 'US' ? '美股上市企業' : market === 'ETF' ? '指數股票型基金 (ETF)' : market === 'FUTURES' ? '指數期貨' : '台股上市櫃'),
      currency,
      price: quote?.price ?? null,
      trendVerdict,
      valuation,
      monthlyRevenue,
      twIncome,
      quarters,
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
