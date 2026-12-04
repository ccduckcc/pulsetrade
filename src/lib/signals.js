// Multi-factor Technical Buy/Sell Signal Advisor Engine
// Combines MA Trend, RSI Momentum, MACD Crossover, Bollinger Position, and Volume Confirmation.

export function evaluateSignals(bars, indicators) {
  if (!bars || bars.length < 20) {
    return {
      ready: false,
      score: 0,
      rating: '資料不足',
      tone: 'neutral',
      summary: '目前 K 線筆數少於 20 根，請切換其他週期或等待更多行情資料。',
      factors: [],
      levels: null,
    };
  }

  const last = bars[bars.length - 1];
  const prev = bars[bars.length - 2];
  const price = last.close;

  const lastVal = arr => (arr && arr.length ? arr[arr.length - 1].value : null);
  const prevVal = arr => (arr && arr.length > 1 ? arr[arr.length - 2].value : null);

  const ma5 = lastVal(indicators.ma5);
  const ma20 = lastVal(indicators.ma20);
  const ma60 = lastVal(indicators.ma60);
  const prevMa5 = prevVal(indicators.ma5);
  const prevMa20 = prevVal(indicators.ma20);

  const rsi = lastVal(indicators.rsi);
  const dif = lastVal(indicators.macd.dif);
  const dea = lastVal(indicators.macd.dea);
  const hist = lastVal(indicators.macd.hist);
  const prevHist = prevVal(indicators.macd.hist);

  const bbUpper = lastVal(indicators.bollinger.upper);
  const bbMid = lastVal(indicators.bollinger.middle);
  const bbLower = lastVal(indicators.bollinger.lower);

  const factors = [];
  let totalScore = 0;

  // 1. Moving Average Trend & Crossover (weight ±30)
  if (ma5 !== null && ma20 !== null) {
    let s = 0;
    let status = '中性';
    let detail = '';

    const goldenCross = prevMa5 !== null && prevMa20 !== null && prevMa5 <= prevMa20 && ma5 > ma20;
    const deathCross = prevMa5 !== null && prevMa20 !== null && prevMa5 >= prevMa20 && ma5 < ma20;

    if (goldenCross) {
      s = 28;
      status = '偏多';
      detail = `MA5 (${ma5}) 向上突破 MA20 (${ma20}) 形成黃金交叉`;
    } else if (deathCross) {
      s = -28;
      status = '偏空';
      detail = `MA5 (${ma5}) 向下跌破 MA20 (${ma20}) 形成死亡交叉`;
    } else if (ma60 !== null && price > ma5 && ma5 > ma20 && ma20 > ma60) {
      s = 26;
      status = '偏多';
      detail = `均線多頭排列 (現價 > MA5 > MA20 > MA60)`;
    } else if (ma60 !== null && price < ma5 && ma5 < ma20 && ma20 < ma60) {
      s = -26;
      status = '偏空';
      detail = `均線空頭排列 (現價 < MA5 < MA20 < MA60)`;
    } else if (price > ma20 && ma5 >= ma20) {
      s = 15;
      status = '偏多';
      detail = `股價站穩月線/20均線 (${ma20}) 之上，短線偏多`;
    } else if (price < ma20 && ma5 <= ma20) {
      s = -15;
      status = '偏空';
      detail = `股價位於 20 均線 (${ma20}) 之下，短線承壓`;
    } else {
      s = 0;
      status = '中性';
      detail = `價格於 MA5 (${ma5}) 與 MA20 (${ma20}) 區間震盪整理`;
    }

    totalScore += s;
    factors.push({ name: '均線趨勢', score: s, status, detail });
  }

  // 2. RSI(14) Momentum (weight ±22)
  if (rsi !== null) {
    let s = 0;
    let status = '中性';
    let detail = '';

    if (rsi <= 30) {
      s = 20;
      status = '偏多';
      detail = `RSI(14) = ${rsi} 進入超賣區 (≤30)，具備反彈契機`;
    } else if (rsi >= 70) {
      s = -18;
      status = '偏空';
      detail = `RSI(14) = ${rsi} 進入超買區 (≥70)，留意高檔獲利了結`;
    } else if (rsi >= 55) {
      s = 12;
      status = '偏多';
      detail = `RSI(14) = ${rsi} 位於多方強勢區 (55~70)`;
    } else if (rsi <= 45) {
      s = -12;
      status = '偏空';
      detail = `RSI(14) = ${rsi} 位於空方弱勢區 (30~45)`;
    } else {
      s = 0;
      status = '中性';
      detail = `RSI(14) = ${rsi} 處於中軸平衡區 (45~55)`;
    }

    totalScore += s;
    factors.push({ name: 'RSI 動能', score: s, status, detail });
  }

  // 3. MACD(12, 26, 9) Trend & Momentum (weight ±25)
  if (dif !== null && dea !== null && hist !== null) {
    let s = 0;
    let status = '中性';
    let detail = '';

    const crossUp = prevHist !== null && prevHist <= 0 && hist > 0;
    const crossDown = prevHist !== null && prevHist >= 0 && hist < 0;

    if (crossUp) {
      s = 25;
      status = '偏多';
      detail = `MACD 柱狀體翻紅，DIF (${dif}) 上穿 DEA (${dea})`;
    } else if (crossDown) {
      s = -25;
      status = '偏空';
      detail = `MACD 柱狀體翻綠，DIF (${dif}) 跌破 DEA (${dea})`;
    } else if (hist > 0 && (prevHist === null || hist >= prevHist)) {
      s = 18;
      status = '偏多';
      detail = `MACD 紅柱擴大 (${hist})，多頭動能延續`;
    } else if (hist > 0) {
      s = 8;
      status = '偏多';
      detail = `MACD 維持正值 (${hist}) 但動能略為收斂`;
    } else if (hist < 0 && (prevHist === null || hist <= prevHist)) {
      s = -18;
      status = '偏空';
      detail = `MACD 綠柱擴大 (${hist})，空方動能增強`;
    } else {
      s = -8;
      status = '偏空';
      detail = `MACD 負值收斂 (${hist})，觀察是否止跌翻紅`;
    }

    totalScore += s;
    factors.push({ name: 'MACD 趨勢', score: s, status, detail });
  }

  // 4. Bollinger Bands (20, 2) Position (weight ±15)
  if (bbUpper !== null && bbLower !== null && bbUpper > bbLower) {
    const pctB = (price - bbLower) / (bbUpper - bbLower);
    let s = 0;
    let status = '中性';
    let detail = '';

    if (pctB <= 0.1) {
      s = 15;
      status = '偏多';
      detail = `價格觸及布林下軌 (${bbLower})，乖離偏大易有支撐`;
    } else if (pctB >= 0.92) {
      s = -12;
      status = '偏空';
      detail = `價格逼近或突破布林上軌 (${bbUpper})，短線追高風險增`;
    } else if (price > bbMid) {
      s = 8;
      status = '偏多';
      detail = `價格運行於布林中軌 (${bbMid}) 上半通道`;
    } else {
      s = -8;
      status = '偏空';
      detail = `價格運行於布林中軌 (${bbMid}) 下半通道`;
    }

    totalScore += s;
    factors.push({ name: '布林通道', score: s, status, detail });
  }

  // 5. Volume Confirmation (weight ±8)
  const volSlice = bars.slice(-21, -1).map(b => b.volume || 0).filter(v => v > 0);
  if (volSlice.length >= 5 && last.volume > 0) {
    const avgVol = volSlice.reduce((a, b) => a + b, 0) / volSlice.length;
    const ratio = +(last.volume / avgVol).toFixed(2);
    const isUpBar = last.close >= prev.close;
    let s = 0;
    let status = '中性';
    let detail = '';

    if (ratio >= 1.5 && isUpBar) {
      s = 8;
      status = '偏多';
      detail = `帶量上攻（量比 ${ratio}x 均量），買盤積極`;
    } else if (ratio >= 1.5 && !isUpBar) {
      s = -8;
      status = '偏空';
      detail = `帶量下殺（量比 ${ratio}x 均量），賣壓較重`;
    } else {
      s = 0;
      status = '中性';
      detail = `成交量溫和（量比 ${ratio}x 20期均量）`;
    }

    totalScore += s;
    factors.push({ name: '量能配合', score: s, status, detail });
  }

  const score = Math.max(-100, Math.min(100, Math.round(totalScore)));
  let rating = '中性觀望';
  let tone = 'neutral';
  let summary = '多空指標力道相近，建議等待均線或 MACD 明確表態再行動作。';

  if (score >= 45) {
    rating = '強力買進';
    tone = 'strong-bull';
    summary = '多項趨勢與動能指標同步翻多，可留意拉回支撐位分批佈局。';
  } else if (score >= 18) {
    rating = '偏多佈局';
    tone = 'bull';
    summary = '短中期結構偏多，建議沿均線支撐操作並嚴設停損。';
  } else if (score <= -45) {
    rating = '強力賣出';
    tone = 'strong-bear';
    summary = '均線與動能指標同步轉弱，建議嚴控部位或避開接刀風險。';
  } else if (score <= -18) {
    rating = '偏空減碼';
    tone = 'bear';
    summary = '短線格局偏弱承壓，反彈壓力區宜審慎減碼觀望。';
  }

  // Reference support / resistance / stop-loss levels
  const recent = bars.slice(-20);
  const recentLow = Math.min(...recent.map(b => b.low));
  const recentHigh = Math.max(...recent.map(b => b.high));
  const atr = indicators.atr || +(price * 0.015).toFixed(2);

  const support = +(bbLower ? Math.max(bbLower, recentLow) : recentLow).toFixed(2);
  const resistance = +(bbUpper ? Math.min(bbUpper, recentHigh) : recentHigh).toFixed(2);
  const stopLoss = score >= 0
    ? +(Math.max(price - atr * 1.8, support * 0.99)).toFixed(2)
    : +(Math.min(price + atr * 1.8, resistance * 1.01)).toFixed(2);

  return {
    ready: true,
    score,
    rating,
    tone,
    summary,
    factors,
    levels: {
      support,
      resistance,
      stopLoss,
      atr,
    },
  };
}
