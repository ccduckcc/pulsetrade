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

// 5-Dimensional Multi-Factor Resonance Engine (趨勢共振・盤中買賣力道/VWAP・法人籌碼・位階強弱・事件雷達)
export function evaluateResonanceDecision({
  symbol = '',
  quote = null,
  bars = [],
  indicators = null,
  signal = null,
  trendData = null,
  perfData = null,
  brokerData = null,
  financialsData = null,
  newsData = null,
  benchmarkQuote = null,
  volumeReport = null,
} = {}) {
  const upper = String(symbol || '').toUpperCase();
  const lastBar = bars.length ? bars[bars.length - 1] : null;
  const price = quote?.price ?? lastBar?.close ?? null;
  const isTwStock = upper.endsWith('.TW') || upper.endsWith('.TWO');
  const isIndex = upper.startsWith('^');

  const lastPoint = arr => (arr && arr.length ? arr[arr.length - 1].value : null);
  const vwap = lastPoint(indicators?.vwap);
  const vwapDiffPct = price != null && vwap > 0 ? +(((price - vwap) / vwap) * 100).toFixed(2) : null;

  const dailyCards = trendData?.timeframes?.['1d']?.maCards || [];
  const dailyMa20 = dailyCards.find(c => c.key === 'MA20')?.value ?? lastPoint(indicators?.ma20);
  const dailyMa60 = dailyCards.find(c => c.key === 'MA60')?.value ?? lastPoint(indicators?.ma60);

  const ma20BiasPct = price != null && dailyMa20 > 0 ? +(((price - dailyMa20) / dailyMa20) * 100).toFixed(2) : null;
  const ma60BiasPct = price != null && dailyMa60 > 0 ? +(((price - dailyMa60) / dailyMa60) * 100).toFixed(2) : null;

  const week52High = quote?.week52High ?? null;
  const week52Low = quote?.week52Low ?? null;
  let week52PosPct = null;
  if (price != null && week52High != null && week52Low != null && week52High > week52Low) {
    week52PosPct = Math.max(0, Math.min(100, Math.round(((price - week52Low) / (week52High - week52Low)) * 100)));
  }

  let rsPct = null;
  if (!isIndex && quote?.changePct != null && benchmarkQuote?.changePct != null && benchmarkQuote.symbol !== upper) {
    rsPct = +(Number(quote.changePct) - Number(benchmarkQuote.changePct)).toFixed(2);
  }

  // Dimension 1: Multi-Timeframe Trend Resonance
  let dimTrend;
  const matrix = (trendData?.matrix || []).filter(m => m.ready);
  if (matrix.length) {
    const bullN = matrix.filter(m => m.tone === 'bull').length;
    const bearN = matrix.filter(m => m.tone === 'bear').length;
    const shortN = matrix.filter(m => ['1m', '5m', '15m', '30m'].includes(m.id));
    const longN = matrix.filter(m => ['60m', '1d', '1wk', '1mo'].includes(m.id));
    const longBull = longN.filter(m => m.tone === 'bull').length;
    const longBear = longN.filter(m => m.tone === 'bear').length;

    let status = '中性整理';
    let tone = 'neutral';
    let sc = 0;
    if (bullN >= bearN + 2) {
      status = '多頭共振';
      tone = 'bull';
      sc = Math.min(25, 12 + (bullN - bearN) * 3);
    } else if (bearN >= bullN + 2) {
      status = '空頭共振';
      tone = 'bear';
      sc = -Math.min(25, 12 + (bearN - bullN) * 3);
    } else if (bullN > bearN) {
      status = '微偏多';
      tone = 'bull';
      sc = 8;
    } else if (bearN > bullN) {
      status = '微偏空';
      tone = 'bear';
      sc = -8;
    }
    const shortBull = shortN.filter(m => m.tone === 'bull').length;
    dimTrend = {
      id: 'trend',
      icon: '🧭',
      name: '多週期趨勢',
      status,
      tone,
      score: sc,
      headline: `${bullN}多 / ${bearN}空（共${matrix.length}期）`,
      detail: `短線(1m-30m) ${shortBull}/${shortN.length} 偏多 · 中長線(60m-月) ${longBull}多/${longBear}空`,
    };
  } else {
    const sc = signal?.ready ? Math.max(-25, Math.min(25, Math.round(signal.score * 0.25))) : 0;
    const tone = sc >= 6 ? 'bull' : sc <= -6 ? 'bear' : 'neutral';
    dimTrend = {
      id: 'trend',
      icon: '🧭',
      name: '週期趨勢',
      status: signal?.ready ? signal.rating : '載入中',
      tone,
      score: sc,
      headline: signal?.ready ? `技術分數 ${signal.score > 0 ? '+' : ''}${signal.score}` : '計算中',
      detail: signal?.summary || '正在載入多週期趨勢矩陣…',
    };
  }

  // Dimension 2: Intraday Buy/Sell Volume Flow & VWAP
  const p1d = perfData?.periods?.['1d'];
  const buyPct = p1d?.totalVol > 0 ? p1d.buyPct : null;
  let flowScore = 0;
  const flowParts = [];
  if (buyPct != null) {
    if (buyPct >= 56) flowScore += 12;
    else if (buyPct >= 52) flowScore += 6;
    else if (buyPct <= 44) flowScore -= 12;
    else if (buyPct <= 48) flowScore -= 6;
    flowParts.push(`買量比 ${buyPct}%`);
  }
  if (vwapDiffPct != null) {
    if (vwapDiffPct >= 0.3) flowScore += 10;
    else if (vwapDiffPct > 0) flowScore += 5;
    else if (vwapDiffPct <= -0.3) flowScore -= 10;
    else if (vwapDiffPct < 0) flowScore -= 5;
    flowParts.push(`距均價 ${vwapDiffPct > 0 ? '+' : ''}${vwapDiffPct}%`);
  }
  const flowTone = flowScore >= 5 ? 'bull' : flowScore <= -5 ? 'bear' : 'neutral';
  const dimFlow = {
    id: 'flow',
    icon: '📊',
    name: '買賣力道/均價',
    status: flowTone === 'bull' ? '買盤主導' : flowTone === 'bear' ? '賣壓主導' : '多空均勢',
    tone: flowTone,
    score: Math.max(-22, Math.min(22, flowScore)),
    headline: flowParts.length ? flowParts.join(' · ') : '待盤中量價累積',
    detail: vwap != null
      ? `均價線 (VWAP) ${vwap}，現價${vwapDiffPct >= 0 ? '站穩均價之上（今日買方多數獲利）' : '跌破均價之下（今日買方套牢承壓）'}${p1d?.totalVol > 0 ? `；當日買進佔 ${p1d.buyPct}% vs 賣出 ${p1d.sellPct}%` : ''}`
      : '尚未取得完整盤中 VWAP 與買賣成交量分布。',
  };

  // Dimension 3: Institutional & Margin Chips (or US/Futures Volume + Book Balance)
  let dimChips;
  if (isTwStock) {
    const inst = brokerData?.institutional;
    const sum = brokerData?.summary;
    const margin = brokerData?.margin;
    if (inst || sum || margin) {
      let cScore = 0;
      const chipParts = [];
      if (inst) {
        const tot5 = inst.sum5?.total ?? inst.totalNet ?? 0;
        if (inst.totalNet > 0 && tot5 > 0) cScore += 14;
        else if (inst.totalNet > 0 || tot5 > 0) cScore += 7;
        else if (inst.totalNet < 0 && tot5 < 0) cScore -= 14;
        else if (inst.totalNet < 0 || tot5 < 0) cScore -= 7;
        if (inst.foreignNet > 0 && inst.trustNet > 0) cScore += 4;
        else if (inst.foreignNet < 0 && inst.trustNet < 0) cScore -= 4;
        chipParts.push(`三法今 ${inst.totalNet > 0 ? '+' : ''}${inst.totalNet?.toLocaleString() || 0}張`);
      }
      if (margin) {
        if ((inst?.totalNet || 0) > 0 && margin.marginChange < 0) cScore += 6;
        else if ((inst?.totalNet || 0) < 0 && margin.marginChange > 0) cScore -= 6;
        chipParts.push(`融資 ${margin.marginChange > 0 ? '+' : ''}${margin.marginChange}張`);
      }
      if (sum?.majorNet != null && !inst) {
        cScore += sum.majorNet > 0 ? 12 : sum.majorNet < 0 ? -12 : 0;
        chipParts.push(`主力 ${sum.majorNet > 0 ? '+' : ''}${sum.majorNet}張`);
      }
      const cTone = cScore >= 6 ? 'bull' : cScore <= -6 ? 'bear' : 'neutral';
      dimChips = {
        id: 'chips',
        icon: '🏛️',
        name: '法人與融資籌碼',
        status: inst?.trend?.verdict || (cTone === 'bull' ? '籌碼偏多' : cTone === 'bear' ? '籌碼偏空' : '籌碼觀望'),
        tone: cTone,
        score: Math.max(-24, Math.min(24, cScore)),
        headline: chipParts.join(' · ') || '法人籌碼均衡',
        detail: `${inst?.trend?.summary || sum?.bias || '三大法人籌碼中性整理'}${margin ? `｜${margin.summary}` : ''}`,
      };
    } else {
      dimChips = {
        id: 'chips',
        icon: '🏛️',
        name: '法人與融資籌碼',
        status: '同步中',
        tone: 'neutral',
        score: 0,
        headline: '讀取三大法人 / 融資中',
        detail: '正在抓取證交所／櫃買中心最新三大法人與融資融券明細…',
      };
    }
  } else {
    const us = brokerData?.usInsights || null;
    if (us && (us.analyst || us.institutional || us.shortInterest)) {
      let cScore = 0;
      const parts = [];
      const details = [];

      if (us.analyst?.targetMean > 0 && price > 0) {
        const upsidePct = +(((us.analyst.targetMean - price) / price) * 100).toFixed(1);
        if (upsidePct >= 15) cScore += 9;
        else if (upsidePct >= 5) cScore += 5;
        else if (upsidePct <= -10) cScore -= 9;
        else if (upsidePct <= -3) cScore -= 5;
        parts.push(`目標價 $${us.analyst.targetMean} (${upsidePct >= 0 ? '+' : ''}${upsidePct}%)`);
        details.push(
          `華爾街目標均價 $${us.analyst.targetMean}（區間 $${us.analyst.targetLow ?? '--'}~$${us.analyst.targetHigh ?? '--'}，評等 ${us.analyst.ratingZh || us.analyst.rating || '--'}）`
        );
      }

      if (us.analyst?.totalAnalysts >= 3) {
        const buyRatio = us.analyst.buy / us.analyst.totalAnalysts;
        if (buyRatio >= 0.7) cScore += 5;
        else if (buyRatio <= 0.35) cScore -= 5;
      }

      if (us.institutional?.increasedShares != null && us.institutional?.decreasedShares != null) {
        if (us.institutional.increasedShares > us.institutional.decreasedShares * 1.1) {
          cScore += 5;
          parts.push('13F機構淨加碼');
        } else if (us.institutional.decreasedShares > us.institutional.increasedShares * 1.1) {
          cScore -= 5;
          parts.push('13F機構淨減碼');
        }
        details.push(
          `機構持股 ${us.institutional.ownershipPct != null ? `${us.institutional.ownershipPct}%` : '--'}（加碼 ${us.institutional.increasedHolders?.toLocaleString() || '--'} 家 vs 減碼 ${us.institutional.decreasedHolders?.toLocaleString() || '--'} 家）`
        );
      }

      if (us.shortInterest?.daysToCover != null) {
        parts.push(`空單回補 ${us.shortInterest.daysToCover}天`);
        if (us.shortInterest.daysToCover >= 5 && (us.shortInterest.changePct || 0) > 5) {
          details.push(`空單回補天數 ${us.shortInterest.daysToCover} 天且較前期增加 +${us.shortInterest.changePct}%，空單偏高留意軋空或空方壓力`);
        }
      }

      cScore = Math.max(-24, Math.min(24, cScore));
      const cTone = cScore >= 6 ? 'bull' : cScore <= -6 ? 'bear' : 'neutral';
      dimChips = {
        id: 'chips',
        icon: '🏛️',
        name: '華爾街籌碼/目標',
        status: us.analyst?.ratingZh || (cTone === 'bull' ? '法人偏多' : cTone === 'bear' ? '法人保守' : '評價中性'),
        tone: cTone,
        score: cScore,
        headline: parts.join(' · ') || '華爾街評價中性',
        detail: details.join('；') || '已彙整華爾街分析師目標價與 13F 機構持股動向。',
      };
    } else {
      const bidPct = volumeReport?.book?.bidRatioPct;
      const p5d = perfData?.periods?.['5d'];
      let cScore = 0;
      const parts = [];
      if (bidPct != null) {
        if (bidPct >= 58) cScore += 10;
        else if (bidPct <= 42) cScore -= 10;
        parts.push(`委買佔比 ${bidPct}%`);
      }
      if (p5d?.buyPct != null && p5d.totalVol > 0) {
        if (p5d.buyPct >= 54) cScore += 8;
        else if (p5d.buyPct <= 46) cScore -= 8;
        parts.push(`5日買量 ${p5d.buyPct}%`);
      }
      const volRatio = volumeReport?.volRatio;
      if (volRatio != null) {
        parts.push(`量比 ${volRatio}x`);
      }
      const cTone = cScore >= 5 ? 'bull' : cScore <= -5 ? 'bear' : 'neutral';
      dimChips = {
        id: 'chips',
        icon: '🏛️',
        name: '盤口與量能結構',
        status: cTone === 'bull' ? '買盤承接' : cTone === 'bear' ? '賣單偏重' : '量價平衡',
        tone: cTone,
        score: Math.max(-20, Math.min(20, cScore)),
        headline: parts.join(' · ') || '量能溫和',
        detail: `${parts.length ? parts.join('，') : '目前無明顯量能失衡'}；多週期量價結構${cTone === 'bull' ? '偏多支撐' : cTone === 'bear' ? '略顯沉重' : '中性整理'}。`,
      };
    }
  }

  // Dimension 4: Valuation, MA20 Bias, 52W Positioning & Relative Strength (RS)
  let posScore = 0;
  const posWarnings = [];
  const posParts = [];
  if (ma20BiasPct != null) {
    posParts.push(`月線乖離 ${ma20BiasPct > 0 ? '+' : ''}${ma20BiasPct}%`);
    if (ma20BiasPct >= 12) {
      posScore -= 10;
      posWarnings.push(`距月線正乖離達 +${ma20BiasPct}% 偏高，慎防追高拉回`);
    } else if (ma20BiasPct <= -12) {
      posScore += 6;
      posWarnings.push(`距月線負乖離 ${ma20BiasPct}% 較深，留意超跌反彈`);
    } else if (ma20BiasPct >= 0 && ma20BiasPct <= 8) {
      posScore += 8;
    } else if (ma20BiasPct < 0 && ma20BiasPct > -8) {
      posScore -= 5;
    }
  }
  if (rsPct != null) {
    posParts.push(`RS ${rsPct > 0 ? '+' : ''}${rsPct}%`);
    if (rsPct >= 1.5) posScore += 8;
    else if (rsPct >= 0.4) posScore += 4;
    else if (rsPct <= -1.5) posScore -= 8;
    else if (rsPct <= -0.4) posScore -= 4;
  }
  if (week52PosPct != null) {
    posParts.push(`52週 ${week52PosPct}%`);
  }
  if (financialsData?.trendVerdict?.tone === 'bull') posScore += 4;
  else if (financialsData?.trendVerdict?.tone === 'bear') posScore -= 4;

  const posTone = posScore >= 5 ? 'bull' : posScore <= -5 ? 'bear' : 'neutral';
  const dimPos = {
    id: 'position',
    icon: '📐',
    name: '位階與強弱',
    status: ma20BiasPct != null && ma20BiasPct >= 12 ? '高檔過熱' : (posTone === 'bull' ? '位階健康' : posTone === 'bear' ? '弱於大盤' : '區間中軸'),
    tone: posTone,
    score: Math.max(-18, Math.min(18, posScore)),
    headline: posParts.join(' · ') || '位階正常',
    detail: posWarnings.length
      ? posWarnings.join('；')
      : `${ma20BiasPct != null ? `距月線(MA20)乖離 ${ma20BiasPct > 0 ? '+' : ''}${ma20BiasPct}%` : '均線參考正常'}${rsPct != null ? `，今日相對大盤 ${rsPct > 0 ? '領先' : '落後'} ${Math.abs(rsPct)}%` : ''}${week52PosPct != null ? `，處近52週區間 ${week52PosPct}% 位置` : ''}。`,
  };

  // Dimension 5: 72-Hour News Catalysts, Earnings Countdown & Risk Events
  const majorEvents = newsData?.majorEvents || [];
  const evBull = majorEvents.filter(n => n.event?.impact === 'bullish').length;
  const evBear = majorEvents.filter(n => n.event?.impact === 'bearish').length;
  const earnDays = brokerData?.usInsights?.earnings?.daysUntil;
  const hasEarnSoon = earnDays != null && earnDays >= 0 && earnDays <= 10;

  let evScore = 0;
  let evStatus = '消息平靜';
  let evTone = 'neutral';
  if (evBear > evBull) {
    evScore = -Math.min(15, 7 + (evBear - evBull) * 4);
    evStatus = `利空警訊 (${evBear})`;
    evTone = 'bear';
  } else if (evBull > evBear) {
    evScore = Math.min(15, 7 + (evBull - evBear) * 4);
    evStatus = `利多催化 (${evBull})`;
    evTone = 'bull';
  } else if (majorEvents.length > 0) {
    evStatus = `多空並陳 (${majorEvents.length})`;
  } else if (hasEarnSoon) {
    evStatus = `財報倒數 ${earnDays}天`;
  }

  const topHeadline = majorEvents[0]?.title || newsData?.news?.[0]?.title || '';
  const earnHeadline = hasEarnSoon ? `📅 距財報僅 ${earnDays} 天` : '';
  const baseHeadline = topHeadline ? topHeadline.slice(0, 26) + (topHeadline.length > 26 ? '…' : '') : '近72小時無重大突發';
  const evHeadline = earnHeadline
    ? (topHeadline ? `${earnHeadline} · ${baseHeadline}` : earnHeadline)
    : baseHeadline;
  const earnDetailPrefix = hasEarnSoon
    ? `📅 預計 ${brokerData.usInsights.earnings.dateLabel} 公布財報（距今 ${earnDays} 天，法說/財報前後波動易放大）；`
    : '';

  const dimEvents = {
    id: 'events',
    icon: '📰',
    name: '72h事件雷達',
    status: evStatus,
    tone: evTone,
    score: evScore,
    headline: evHeadline,
    detail: majorEvents.length
      ? `${earnDetailPrefix}近 72 小時偵測 ${evBull} 則利多、${evBear} 則利空事件；最新：「${topHeadline}」`
      : `${earnDetailPrefix}近 72 小時未出現重大財報修正、停產、除息或急漲急跌新聞。`,
  };

  const dimensions = [dimTrend, dimFlow, dimChips, dimPos, dimEvents];
  const bullCount = dimensions.filter(d => d.tone === 'bull').length;
  const bearCount = dimensions.filter(d => d.tone === 'bear').length;
  const neutralCount = dimensions.length - bullCount - bearCount;

  const rawScore = dimensions.reduce((sum, d) => sum + d.score, 0);
  const compositeScore = Math.max(-100, Math.min(100, Math.round(rawScore)));

  let rating = '多空分歧觀望';
  let tone = 'neutral';
  if (compositeScore >= 42 || (bullCount >= 4 && compositeScore >= 28)) {
    rating = '強力共振偏多';
    tone = 'strong-bull';
  } else if (compositeScore >= 16 || (bullCount >= 3 && bearCount <= 1)) {
    rating = '偏多佈局';
    tone = 'bull';
  } else if (compositeScore <= -42 || (bearCount >= 4 && compositeScore <= -28)) {
    rating = '強力共振偏空';
    tone = 'strong-bear';
  } else if (compositeScore <= -16 || (bearCount >= 3 && bullCount <= 1)) {
    rating = '偏空保守';
    tone = 'bear';
  }

  // Actionable plain-Chinese synthesis
  let actionAdvice = '多空訊號尚無明確壓倒性方向，建議耐心觀察突破方向或等待法人與量能表態。';
  if (bullCount >= 4 && ma20BiasPct != null && ma20BiasPct >= 10) {
    actionAdvice = `${bullCount}/5 維度全面偏多，但距月線乖離已達 +${ma20BiasPct}% 偏高，切忌追高，宜等回測均價線(VWAP)或月線支撐再分批承接。`;
  } else if (bullCount >= 4) {
    actionAdvice = `${bullCount}/5 維度呈現強勢多頭共振，趨勢與資金動能同步站邊買方，可沿支撐分批操作並嚴設 ATR 停損。`;
  } else if (tone === 'bull' || tone === 'strong-bull') {
    const caveat = bearCount > 0 ? `（唯留意${dimensions.filter(d => d.tone === 'bear').map(d => d.name).join('、')}偏弱）` : '';
    actionAdvice = `${bullCount}/5 維度偏多占優${caveat}，短中期格局較佳，逢拉回均價或支撐區可擇機切入。`;
  } else if (bearCount >= 4) {
    actionAdvice = `${bearCount}/5 維度同步轉弱共振，下行與籌碼壓力顯著，建議嚴格控管部位、反彈宜減碼，切勿盲目摸底接刀。`;
  } else if (tone === 'bear' || tone === 'strong-bear') {
    actionAdvice = `${bearCount}/5 維度偏空承壓，上檔壓力沉重，宜等待股價重新站回均價線(VWAP)及法人賣壓收斂再行評估。`;
  } else if (bullCount > 0 && bearCount > 0) {
    actionAdvice = `目前多方(${bullCount})與空方(${bearCount})訊號相互拉鋸，易呈區間震盪，建議以關鍵支撐／壓力價位設定警示後等待突破。`;
  }

  return {
    compositeScore,
    rating,
    tone,
    bullCount,
    bearCount,
    neutralCount,
    actionAdvice,
    dimensions,
    metrics: {
      price,
      vwap,
      vwapDiffPct,
      dailyMa20,
      dailyMa60,
      ma20BiasPct,
      ma60BiasPct,
      week52High,
      week52Low,
      week52PosPct,
      rsPct,
      benchmarkSymbol: benchmarkQuote?.symbol || null,
    },
  };
}

