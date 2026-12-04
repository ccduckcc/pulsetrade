// Pure Technical Analysis Indicator Engine (SMA, EMA, Bollinger Bands, RSI, MACD, ATR)

export function calcSMA(bars, period) {
  const result = [];
  if (!bars || bars.length < period) return result;
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].close;
    if (i >= period) sum -= bars[i - period].close;
    if (i >= period - 1) {
      result.push({ time: bars[i].time, value: +(sum / period).toFixed(2) });
    }
  }
  return result;
}

export function calcEMAValues(values, period) {
  const out = new Array(values.length).fill(null);
  if (values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let ema = sum / period;
  out[period - 1] = ema;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

export function calcBollinger(bars, period = 20, mult = 2) {
  const upper = [];
  const middle = [];
  const lower = [];
  if (!bars || bars.length < period) return { upper, middle, lower };

  for (let i = period - 1; i < bars.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += bars[j].close;
    const mean = sum / period;

    let sqDiff = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = bars[j].close - mean;
      sqDiff += diff * diff;
    }
    const std = Math.sqrt(sqDiff / period);
    const time = bars[i].time;

    middle.push({ time, value: +mean.toFixed(2) });
    upper.push({ time, value: +(mean + mult * std).toFixed(2) });
    lower.push({ time, value: +(mean - mult * std).toFixed(2) });
  }
  return { upper, middle, lower };
}

export function calcRSI(bars, period = 14) {
  const result = [];
  if (!bars || bars.length <= period) return result;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    if (diff >= 0) gainSum += diff;
    else lossSum += -diff;
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;

  const toRsi = (g, l) => {
    if (l === 0) return g === 0 ? 50 : 100;
    const rs = g / l;
    return +(100 - 100 / (1 + rs)).toFixed(2);
  };

  result.push({ time: bars[period].time, value: toRsi(avgGain, avgLoss) });

  for (let i = period + 1; i < bars.length; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    result.push({ time: bars[i].time, value: toRsi(avgGain, avgLoss) });
  }
  return result;
}

export function calcMACD(bars, fast = 12, slow = 26, signalPeriod = 9) {
  const dif = [];
  const dea = [];
  const hist = [];
  if (!bars || bars.length < slow + signalPeriod) return { dif, dea, hist };

  const closes = bars.map(b => b.close);
  const emaFast = calcEMAValues(closes, fast);
  const emaSlow = calcEMAValues(closes, slow);

  const rawDif = [];
  const rawDifIndices = [];
  for (let i = 0; i < bars.length; i++) {
    if (emaFast[i] !== null && emaSlow[i] !== null) {
      rawDif.push(emaFast[i] - emaSlow[i]);
      rawDifIndices.push(i);
    }
  }

  const deaValues = calcEMAValues(rawDif, signalPeriod);

  for (let k = 0; k < rawDif.length; k++) {
    const barIdx = rawDifIndices[k];
    const time = bars[barIdx].time;
    const dVal = +rawDif[k].toFixed(3);
    dif.push({ time, value: dVal });

    if (deaValues[k] !== null) {
      const sVal = +deaValues[k].toFixed(3);
      const hVal = +((rawDif[k] - deaValues[k]) * 2).toFixed(3); // Taiwan standard MACD histogram = (DIF - DEA) * 2
      dea.push({ time, value: sVal });
      hist.push({ time, value: hVal });
    }
  }

  return { dif, dea, hist };
}

export function calcATR(bars, period = 14) {
  if (!bars || bars.length <= period) return null;
  const trs = [];
  for (let i = 1; i < bars.length; i++) {
    const h = bars[i].high;
    const l = bars[i].low;
    const pc = bars[i - 1].close;
    trs.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
  }
  const slice = trs.slice(-period);
  return +(slice.reduce((a, b) => a + b, 0) / slice.length).toFixed(2);
}

export function computeAllIndicators(bars) {
  return {
    ma5: calcSMA(bars, 5),
    ma20: calcSMA(bars, 20),
    ma60: calcSMA(bars, 60),
    bollinger: calcBollinger(bars, 20, 2),
    rsi: calcRSI(bars, 14),
    macd: calcMACD(bars, 12, 26, 9),
    atr: calcATR(bars, 14),
  };
}
