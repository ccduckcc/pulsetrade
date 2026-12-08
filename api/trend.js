import { getHistory } from './_lib/market.js';

const TREND_TIMEFRAMES = [
  { id: '1m',  label: '1分' },
  { id: '5m',  label: '5分' },
  { id: '15m', label: '15分' },
  { id: '30m', label: '30分' },
  { id: '60m', label: '60分' },
  { id: '1d',  label: '日' },
  { id: '1wk', label: '週' },
  { id: '1mo', label: '月' },
];

function round2(v) {
  return v == null || !Number.isFinite(v) ? null : +Number(v).toFixed(2);
}

function fmtBarLabel(unixSec, tf) {
  const d = new Date((unixSec + 8 * 3600) * 1000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  if (tf === '1mo') return `${d.getUTCFullYear()}/${mm}`;
  if (tf === '1d' || tf === '1wk') return `${mm}/${dd}`;
  return `${hh}:${mi}`;
}

function fmtFullTime(unixSec) {
  if (!unixSec) return '--';
  const d = new Date((unixSec + 8 * 3600) * 1000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

function calcSmaAt(closes, idx, period) {
  if (idx < period - 1) return null;
  let sum = 0;
  for (let i = idx - period + 1; i <= idx; i++) sum += closes[i];
  return sum / period;
}

function calcEmaSeries(closes, period) {
  const out = new Array(closes.length).fill(null);
  if (closes.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += closes[i];
  let ema = sum / period;
  out[period - 1] = ema;
  const k = 2 / (period + 1);
  for (let i = period; i < closes.length; i++) {
    ema = closes[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

function calcRsiSeries(closes, period = 14) {
  const out = new Array(closes.length).fill(null);
  if (closes.length <= period) return out;
  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum -= diff;
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function calcKdSeries(bars, period = 9) {
  const kArr = new Array(bars.length).fill(null);
  const dArr = new Array(bars.length).fill(null);
  if (bars.length < period) return { kArr, dArr };
  let k = 50;
  let d = 50;
  for (let i = period - 1; i < bars.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      if (bars[j].high > hi) hi = bars[j].high;
      if (bars[j].low < lo) lo = bars[j].low;
    }
    const rsv = hi === lo ? 50 : ((bars[i].close - lo) / (hi - lo)) * 100;
    k = (2 / 3) * k + (1 / 3) * rsv;
    d = (2 / 3) * d + (1 / 3) * k;
    kArr[i] = k;
    dArr[i] = d;
  }
  return { kArr, dArr };
}

function calcMacdSeries(closes) {
  const ema12 = calcEmaSeries(closes, 12);
  const ema26 = calcEmaSeries(closes, 26);
  const dif = closes.map((_, i) =>
    ema12[i] != null && ema26[i] != null ? ema12[i] - ema26[i] : null
  );
  const validDif = [];
  const validIdx = [];
  for (let i = 0; i < dif.length; i++) {
    if (dif[i] != null) {
      validDif.push(dif[i]);
      validIdx.push(i);
    }
  }
  const deaRaw = calcEmaSeries(validDif, 9);
  const dea = new Array(closes.length).fill(null);
  const osc = new Array(closes.length).fill(null);
  for (let i = 0; i < deaRaw.length; i++) {
    if (deaRaw[i] != null) {
      const idx = validIdx[i];
      dea[idx] = deaRaw[i];
      osc[idx] = dif[idx] - deaRaw[i];
    }
  }
  return { dif, dea, osc };
}

function calcDmiSeries(bars, period = 14) {
  const adxArr = new Array(bars.length).fill(null);
  const pdiArr = new Array(bars.length).fill(null);
  const mdiArr = new Array(bars.length).fill(null);
  if (bars.length <= period * 2) return { adxArr, pdiArr, mdiArr };

  const tr = new Array(bars.length).fill(0);
  const pdm = new Array(bars.length).fill(0);
  const mdm = new Array(bars.length).fill(0);

  for (let i = 1; i < bars.length; i++) {
    const up = bars[i].high - bars[i - 1].high;
    const dn = bars[i - 1].low - bars[i].low;
    pdm[i] = up > dn && up > 0 ? up : 0;
    mdm[i] = dn > up && dn > 0 ? dn : 0;
    tr[i] = Math.max(
      bars[i].high - bars[i].low,
      Math.abs(bars[i].high - bars[i - 1].close),
      Math.abs(bars[i].low - bars[i - 1].close)
    );
  }

  let sTr = 0, sPdm = 0, sMdm = 0;
  for (let i = 1; i <= period; i++) {
    sTr += tr[i];
    sPdm += pdm[i];
    sMdm += mdm[i];
  }

  const dxList = new Array(bars.length).fill(null);
  for (let i = period; i < bars.length; i++) {
    if (i > period) {
      sTr = sTr - sTr / period + tr[i];
      sPdm = sPdm - sPdm / period + pdm[i];
      sMdm = sMdm - sMdm / period + mdm[i];
    }
    const pdi = sTr > 0 ? (sPdm / sTr) * 100 : 0;
    const mdi = sTr > 0 ? (sMdm / sTr) * 100 : 0;
    pdiArr[i] = pdi;
    mdiArr[i] = mdi;
    const denom = pdi + mdi;
    dxList[i] = denom > 0 ? (Math.abs(pdi - mdi) / denom) * 100 : 0;
  }

  // Smooth DX -> ADX
  let adxSum = 0;
  let start = period * 2 - 1;
  for (let i = period; i <= start && i < bars.length; i++) {
    adxSum += dxList[i] || 0;
  }
  if (start < bars.length) {
    let adx = adxSum / period;
    adxArr[start] = adx;
    for (let i = start + 1; i < bars.length; i++) {
      adx = (adx * (period - 1) + (dxList[i] || 0)) / period;
      adxArr[i] = adx;
    }
  }
  return { adxArr, pdiArr, mdiArr };
}

function calcWilliamsAt(bars, idx, period = 14) {
  if (idx < period - 1) return null;
  let hi = -Infinity;
  let lo = Infinity;
  for (let i = idx - period + 1; i <= idx; i++) {
    if (bars[i].high > hi) hi = bars[i].high;
    if (bars[i].low < lo) lo = bars[i].low;
  }
  if (hi === lo) return -50;
  return ((hi - bars[idx].close) / (hi - lo)) * -100;
}

function calcBollingerAt(closes, idx, period = 20) {
  const mid = calcSmaAt(closes, idx, period);
  if (mid == null) return null;
  let sq = 0;
  for (let i = idx - period + 1; i <= idx; i++) {
    const d = closes[i] - mid;
    sq += d * d;
  }
  const sd = Math.sqrt(sq / period);
  return { mid, upper: mid + 2 * sd, lower: mid - 2 * sd };
}

function verdictFromRatio(bull, bear) {
  const total = bull + bear;
  if (!total) return { label: '中性', tone: 'neutral' };
  const diff = (bull - bear) / total;
  if (diff >= 0.55) return { label: '強', tone: 'bull' };
  if (diff >= 0.15) return { label: '微強', tone: 'bull' };
  if (diff <= -0.55) return { label: '弱', tone: 'bear' };
  if (diff <= -0.15) return { label: '微弱', tone: 'bear' };
  return { label: '中性', tone: 'neutral' };
}

function evaluateSnapshotAt(bars, closes, pre, idx) {
  const close = closes[idx];
  const prevClose = idx > 0 ? closes[idx - 1] : close;

  // 1. 6 Moving Averages (MA5, MA10, MA20月線, MA60季線, MA120半年線, MA240年線)
  const maSpecs = [
    { key: 'MA5',   label: 'MA5',   sub: '週線',   period: 5 },
    { key: 'MA10',  label: 'MA10',  sub: '雙週',   period: 10 },
    { key: 'MA20',  label: 'MA20',  sub: '月線',   period: 20 },
    { key: 'MA60',  label: 'MA60',  sub: '季線',   period: 60 },
    { key: 'MA120', label: 'MA120', sub: '半年線', period: 120 },
    { key: 'MA240', label: 'MA240', sub: '年線',   period: 240 },
  ];

  let maBull = 0;
  let maBear = 0;
  const maCards = maSpecs.map(spec => {
    const val = calcSmaAt(closes, idx, spec.period);
    const prevVal = idx > 0 ? calcSmaAt(closes, idx - 1, spec.period) : null;
    if (val == null) {
      return {
        key: spec.key,
        label: spec.label,
        sub: spec.sub,
        value: null,
        slope: 'flat',
        status: '資料不足',
        tone: 'neutral',
      };
    }
    const slope = prevVal == null ? 'flat' : (val > prevVal ? 'up' : val < prevVal ? 'down' : 'flat');
    const aboveNow = close >= val;
    const abovePrev = prevVal != null ? prevClose >= prevVal : aboveNow;
    let status = '弱';
    let tone = 'bear';
    if (aboveNow && !abovePrev) {
      status = '弱轉強';
      tone = 'bull';
      maBull++;
    } else if (!aboveNow && abovePrev) {
      status = '強轉弱';
      tone = 'bear';
      maBear++;
    } else if (aboveNow) {
      status = '強';
      tone = 'bull';
      maBull++;
    } else {
      status = '弱';
      tone = 'bear';
      maBear++;
    }
    return {
      key: spec.key,
      label: spec.label,
      sub: spec.sub,
      value: round2(val),
      slope,
      status,
      tone,
    };
  });

  // 2. 6 Technical Indicators (軌道 / KD(9) / MACD / RSI / DMI / 威廉)
  let techBull = 0;
  let techBear = 0;
  const techCards = [];

  // 2a. 軌道 (Bollinger Channel)
  const bb = calcBollingerAt(closes, idx, 20);
  const prevBb = idx > 0 ? calcBollingerAt(closes, idx - 1, 20) : null;
  if (bb) {
    const midRising = prevBb ? bb.mid >= prevBb.mid : true;
    let status = '盤整型態';
    let tone = 'neutral';
    let refLabel = '支撐';
    let refPrice = bb.lower;
    if (close > bb.upper) {
      status = '強勢突破';
      tone = 'bull';
      refLabel = '壓力';
      refPrice = bb.upper;
      techBull++;
    } else if (close >= bb.mid && midRising) {
      status = '上漲型態';
      tone = 'bull';
      refLabel = '壓力';
      refPrice = bb.upper;
      techBull++;
    } else if (close < bb.lower) {
      status = '超跌破軌';
      tone = 'bear';
      refLabel = '支撐';
      refPrice = bb.lower;
      techBear++;
    } else if (close < bb.mid) {
      status = '下跌型態';
      tone = 'bear';
      refLabel = '支撐';
      refPrice = bb.lower;
      techBear++;
    }
    techCards.push({
      key: 'BOLL',
      label: '軌道',
      value: round2(refPrice),
      suffix: refLabel,
      slope: midRising ? 'up' : 'down',
      status,
      tone,
    });
  } else {
    techCards.push({ key: 'BOLL', label: '軌道', value: null, slope: 'flat', status: '資料不足', tone: 'neutral' });
  }

  // 2b. KD(9)
  const kNow = pre.kd.kArr[idx];
  const dNow = pre.kd.dArr[idx];
  const kPrev = idx > 0 ? pre.kd.kArr[idx - 1] : null;
  const dPrev = idx > 0 ? pre.kd.dArr[idx - 1] : null;
  if (kNow != null && dNow != null) {
    const slope = kPrev != null ? (kNow >= kPrev ? 'up' : 'down') : 'flat';
    let status = '中性';
    let tone = 'neutral';
    if (kPrev != null && dPrev != null && kPrev <= dPrev && kNow > dNow) {
      status = '黃金交叉';
      tone = 'bull';
      techBull++;
    } else if (kPrev != null && dPrev != null && kPrev >= dPrev && kNow < dNow) {
      status = '死亡交叉';
      tone = 'bear';
      techBear++;
    } else if (kNow >= 80 && kNow >= dNow) {
      status = '高檔強勢';
      tone = 'bull';
      techBull++;
    } else if (kNow <= 20 && kNow < dNow) {
      status = '低檔弱勢';
      tone = 'bear';
      techBear++;
    } else if (kNow >= dNow) {
      status = '強';
      tone = 'bull';
      techBull++;
    } else {
      status = '弱';
      tone = 'bear';
      techBear++;
    }
    techCards.push({
      key: 'KD',
      label: 'KD(9)',
      value: round2(kNow),
      slope,
      status,
      tone,
    });
  } else {
    techCards.push({ key: 'KD', label: 'KD(9)', value: null, slope: 'flat', status: '資料不足', tone: 'neutral' });
  }

  // 2c. MACD(12,26)
  const difNow = pre.macd.dif[idx];
  const deaNow = pre.macd.dea[idx];
  const oscNow = pre.macd.osc[idx];
  const oscPrev = idx > 0 ? pre.macd.osc[idx - 1] : null;
  if (difNow != null && deaNow != null) {
    const slope = oscPrev != null ? (oscNow >= oscPrev ? 'up' : 'down') : 'flat';
    let status = '中性';
    let tone = 'neutral';
    if (oscPrev != null && oscPrev <= 0 && oscNow > 0) {
      status = '黃金交叉';
      tone = 'bull';
      techBull++;
    } else if (oscPrev != null && oscPrev >= 0 && oscNow < 0) {
      status = '死亡交叉';
      tone = 'bear';
      techBear++;
    } else if (difNow > 0 && oscNow >= 0) {
      status = '強';
      tone = 'bull';
      techBull++;
    } else if (difNow <= 0 && oscNow > 0) {
      status = '弱轉強';
      tone = 'bull';
      techBull++;
    } else if (difNow > 0 && oscNow < 0) {
      status = '強轉弱';
      tone = 'bear';
      techBear++;
    } else {
      status = '弱';
      tone = 'bear';
      techBear++;
    }
    techCards.push({
      key: 'MACD',
      label: 'MACD(12,26)',
      value: round2(difNow),
      slope,
      status,
      tone,
    });
  } else {
    techCards.push({ key: 'MACD', label: 'MACD(12,26)', value: null, slope: 'flat', status: '資料不足', tone: 'neutral' });
  }

  // 2d. RSI(14)
  const rsiNow = pre.rsi[idx];
  const rsiPrev = idx > 0 ? pre.rsi[idx - 1] : null;
  if (rsiNow != null) {
    const slope = rsiPrev != null ? (rsiNow >= rsiPrev ? 'up' : 'down') : 'flat';
    let status = '中性';
    let tone = 'neutral';
    if (rsiNow >= 70) {
      status = '超買強勢';
      tone = 'bull';
      techBull++;
    } else if (rsiNow >= 52) {
      status = '強';
      tone = 'bull';
      techBull++;
    } else if (rsiNow <= 30) {
      status = '超賣弱勢';
      tone = 'bear';
      techBear++;
    } else if (rsiNow <= 48) {
      status = '弱';
      tone = 'bear';
      techBear++;
    }
    techCards.push({
      key: 'RSI',
      label: 'RSI(14)',
      value: round2(rsiNow),
      slope,
      status,
      tone,
    });
  } else {
    techCards.push({ key: 'RSI', label: 'RSI(14)', value: null, slope: 'flat', status: '資料不足', tone: 'neutral' });
  }

  // 2e. DMI(14)
  const adxNow = pre.dmi.adxArr[idx];
  const pdiNow = pre.dmi.pdiArr[idx];
  const mdiNow = pre.dmi.mdiArr[idx];
  const adxPrev = idx > 0 ? pre.dmi.adxArr[idx - 1] : null;
  if (adxNow != null && pdiNow != null && mdiNow != null) {
    const slope = adxPrev != null ? (adxNow >= adxPrev ? 'up' : 'down') : 'flat';
    let status = '盤整';
    let tone = 'neutral';
    if (adxNow >= 22 && pdiNow > mdiNow) {
      status = '多頭趨勢';
      tone = 'bull';
      techBull++;
    } else if (adxNow >= 22 && mdiNow > pdiNow) {
      status = '空頭趨勢';
      tone = 'bear';
      techBear++;
    } else if (pdiNow > mdiNow) {
      status = '微強';
      tone = 'bull';
      techBull++;
    } else {
      status = '微弱';
      tone = 'bear';
      techBear++;
    }
    techCards.push({
      key: 'DMI',
      label: 'DMI(14)',
      value: round2(adxNow),
      slope,
      status,
      tone,
    });
  } else {
    techCards.push({ key: 'DMI', label: 'DMI(14)', value: null, slope: 'flat', status: '資料不足', tone: 'neutral' });
  }

  // 2f. 威廉 W%R(14)
  const wrNow = calcWilliamsAt(bars, idx, 14);
  const wrPrev = idx > 0 ? calcWilliamsAt(bars, idx - 1, 14) : null;
  if (wrNow != null) {
    const slope = wrPrev != null ? (wrNow >= wrPrev ? 'up' : 'down') : 'flat';
    let status = '中性';
    let tone = 'neutral';
    if (wrNow >= -20) {
      status = '強勢高檔';
      tone = 'bull';
      techBull++;
    } else if (wrNow > -50) {
      status = '強';
      tone = 'bull';
      techBull++;
    } else if (wrNow <= -80) {
      status = '超賣弱勢';
      tone = 'bear';
      techBear++;
    } else {
      status = '弱';
      tone = 'bear';
      techBear++;
    }
    techCards.push({
      key: 'WR',
      label: '威廉(14)',
      value: round2(wrNow),
      slope,
      status,
      tone,
    });
  } else {
    techCards.push({ key: 'WR', label: '威廉(14)', value: null, slope: 'flat', status: '資料不足', tone: 'neutral' });
  }

  const maVerdict = verdictFromRatio(maBull, maBear);
  const techVerdict = verdictFromRatio(techBull, techBear);
  const overall = verdictFromRatio(maBull + techBull, maBear + techBear);

  return {
    overall,
    maSummary: { ...maVerdict, bull: maBull, bear: maBear },
    techSummary: { ...techVerdict, bull: techBull, bear: techBear },
    maCards,
    techCards,
  };
}

function analyzeTimeframe(tf, hist) {
  const bars = hist?.bars || [];
  if (bars.length < 6) {
    return {
      id: tf.id,
      label: tf.label,
      ready: false,
      overall: { label: '--', tone: 'neutral' },
      history5: [],
      maSummary: { label: '--', tone: 'neutral', bull: 0, bear: 0 },
      techSummary: { label: '--', tone: 'neutral', bull: 0, bear: 0 },
      maCards: [],
      techCards: [],
      updatedAt: '--',
    };
  }

  const closes = bars.map(b => b.close);
  const pre = {
    kd: calcKdSeries(bars, 9),
    macd: calcMacdSeries(closes),
    rsi: calcRsiSeries(closes, 14),
    dmi: calcDmiSeries(bars, 14),
  };

  const lastIdx = bars.length - 1;
  const latest = evaluateSnapshotAt(bars, closes, pre, lastIdx);

  // Recent 5 bars trend history strip (e.g. 12/01 微強 -> 12/07 微弱)
  const history5 = [];
  const startIdx = Math.max(0, lastIdx - 4);
  for (let i = startIdx; i <= lastIdx; i++) {
    const snap = i === lastIdx ? latest : evaluateSnapshotAt(bars, closes, pre, i);
    history5.push({
      dateLabel: fmtBarLabel(bars[i].time, tf.id),
      label: snap.overall.label,
      tone: snap.overall.tone,
      close: bars[i].close,
      isLatest: i === lastIdx,
    });
  }

  return {
    id: tf.id,
    label: tf.label,
    ready: true,
    barCount: bars.length,
    updatedAt: fmtFullTime(bars[lastIdx].time),
    lastClose: bars[lastIdx].close,
    ...latest,
    history5,
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=45');

  const symbol = String(req.query?.symbol || '').trim();
  if (!symbol) {
    return res.status(400).json({ error: 'Missing symbol parameter' });
  }

  try {
    const results = await Promise.allSettled(
      TREND_TIMEFRAMES.map(tf => getHistory(symbol, tf.id))
    );

    const timeframes = {};
    const matrix = [];
    for (let i = 0; i < TREND_TIMEFRAMES.length; i++) {
      const tf = TREND_TIMEFRAMES[i];
      const hist = results[i].status === 'fulfilled' ? results[i].value : null;
      const analyzed = analyzeTimeframe(tf, hist);
      timeframes[tf.id] = analyzed;
      matrix.push({
        id: tf.id,
        label: tf.label,
        ready: analyzed.ready,
        verdict: analyzed.overall.label,
        tone: analyzed.overall.tone,
      });
    }

    const defaultTf = timeframes['1d']?.ready
      ? '1d'
      : (matrix.find(m => m.ready)?.id || '1d');

    return res.status(200).json({
      symbol: symbol.toUpperCase(),
      defaultTf,
      matrix,
      timeframes,
      timestamp: Date.now(),
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Failed to compute trend analysis',
      symbol,
      matrix: [],
      timeframes: {},
      timestamp: Date.now(),
    });
  }
}
