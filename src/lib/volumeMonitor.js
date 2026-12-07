// Volume Anomaly & 5-Level Order Book Imbalance Detector
// Detects:
// 1) Bar volume spikes (latest bar volume vs 20-period moving average)
// 2) Live tick / polling delta volume surges across all tracked symbols
// 3) 5-level order book extreme bid/ask imbalance & large wall ("大單") detection

export function analyzeOrderBook(quote) {
  const ob = quote?.orderBook;
  if (!ob || (!ob.bids?.length && !ob.asks?.length)) {
    return null;
  }

  const bids = ob.bids || [];
  const asks = ob.asks || [];
  const totalBid = ob.totalBidVol || bids.reduce((s, x) => s + (x.volume || 0), 0);
  const totalAsk = ob.totalAskVol || asks.reduce((s, x) => s + (x.volume || 0), 0);
  const total = totalBid + totalAsk;
  const bidPct = total > 0 ? +((totalBid / total) * 100).toFixed(1) : 50;
  const askPct = total > 0 ? +(100 - bidPct).toFixed(1) : 50;
  const bidAskRatio = totalAsk > 0 ? +(totalBid / totalAsk).toFixed(2) : (totalBid > 0 ? 9.9 : 1);

  const maxBidVol = Math.max(1, ...bids.map(b => b.volume || 0));
  const maxAskVol = Math.max(1, ...asks.map(a => a.volume || 0));
  const maxSideVol = Math.max(maxBidVol, maxAskVol, 1);

  const isFut = quote.market === 'FUTURES';
  const bigThreshold = isFut ? 25 : 80; // >= 25 口 or >= 80 張 AND >= 42% of that side

  const enrichedBids = bids.map((b, idx) => ({
    level: idx + 1,
    price: b.price,
    volume: b.volume,
    barPct: Math.min(100, Math.round((b.volume / maxSideVol) * 100)),
    isBig: b.volume >= bigThreshold && totalBid > 0 && b.volume / totalBid >= 0.42,
  }));

  const enrichedAsks = asks.map((a, idx) => ({
    level: idx + 1,
    price: a.price,
    volume: a.volume,
    barPct: Math.min(100, Math.round((a.volume / maxSideVol) * 100)),
    isBig: a.volume >= bigThreshold && totalAsk > 0 && a.volume / totalAsk >= 0.42,
  }));

  const bestBid = bids[0]?.price ?? quote.bid ?? null;
  const bestAsk = asks[0]?.price ?? quote.ask ?? null;
  const spread = bestBid != null && bestAsk != null ? +(bestAsk - bestBid).toFixed(2) : null;

  // Inner vs Outer trade classification (內外盤)
  let tapeSide = '中盤';
  let tapeTone = 'flat';
  if (bestBid != null && bestAsk != null && quote.price != null) {
    if (quote.price >= bestAsk) {
      tapeSide = '外盤成交（買方積極）';
      tapeTone = 'up';
    } else if (quote.price <= bestBid) {
      tapeSide = '內盤成交（賣方積極）';
      tapeTone = 'down';
    }
  }

  // Order book anomalies
  const anomalies = [];
  if (total >= (isFut ? 30 : 120)) {
    if (bidAskRatio >= 2.8) {
      anomalies.push({
        type: 'book_imbalance_bid',
        severity: 'warning',
        tone: 'bullish',
        tag: `五檔買盤強勢 ${bidAskRatio}x`,
        title: `委買總量 (${totalBid}${ob.unit}) 遠高於委賣 (${totalAsk}${ob.unit})`,
        detail: `買盤佔比達 ${bidPct}%，下方承接力道顯著大於上方賣壓。`,
      });
    } else if (bidAskRatio <= 0.36) {
      const askRatio = totalBid > 0 ? +(totalAsk / totalBid).toFixed(2) : 9.9;
      anomalies.push({
        type: 'book_imbalance_ask',
        severity: 'warning',
        tone: 'bearish',
        tag: `五檔賣壓沉重 ${askRatio}x`,
        title: `委賣總量 (${totalAsk}${ob.unit}) 遠高於委買 (${totalBid}${ob.unit})`,
        detail: `賣盤佔比達 ${askPct}%，上方掛單賣壓沉重，留意突破難度。`,
      });
    }
  }

  const bigBid = enrichedBids.find(b => b.isBig);
  if (bigBid) {
    anomalies.push({
      type: 'big_bid_wall',
      severity: 'info',
      tone: 'bullish',
      tag: `買${bigBid.level} 巨量護盤`,
      title: `${bigBid.price} 掛出 ${bigBid.volume.toLocaleString()}${ob.unit} 大單委買`,
      detail: `單一價位佔五檔委買總量 ${Math.round((bigBid.volume / totalBid) * 100)}%，具短線支撐意涵。`,
    });
  }

  const bigAsk = enrichedAsks.find(a => a.isBig);
  if (bigAsk) {
    anomalies.push({
      type: 'big_ask_wall',
      severity: 'info',
      tone: 'bearish',
      tag: `賣${bigAsk.level} 巨量壓單`,
      title: `${bigAsk.price} 掛出 ${bigAsk.volume.toLocaleString()}${ob.unit} 大單委賣`,
      detail: `單一價位佔五檔委賣總量 ${Math.round((bigAsk.volume / totalAsk) * 100)}%，留意上攻解套或壓盤賣壓。`,
    });
  }

  return {
    unit: ob.unit || '張',
    singleVol: ob.singleVol ?? quote.singleVol ?? null,
    bids: enrichedBids,
    asks: enrichedAsks,
    totalBid,
    totalAsk,
    bidPct,
    askPct,
    bidAskRatio,
    spread,
    tapeSide,
    tapeTone,
    anomalies,
  };
}

export function analyzeVolumeAnomalies({ quote, bars, threshold = 2.0, deltaVol = 0 }) {
  const anomalies = [];
  let volRatio = null;
  let avgVol = null;
  let latestBarVol = null;

  // 1. K-line bar volume spike vs 20-bar moving average
  if (bars && bars.length >= 10) {
    // Yahoo's latest still-forming intraday bar sometimes reports volume=0; fall back to previous completed bar
    let targetIdx = bars.length - 1;
    if ((bars[targetIdx].volume || 0) === 0 && (bars[targetIdx - 1]?.volume || 0) > 0) {
      targetIdx = bars.length - 2;
    }
    const last = bars[targetIdx];
    const prev = bars[targetIdx - 1];
    const historySlice = bars
      .slice(Math.max(0, targetIdx - 20), targetIdx)
      .map(b => b.volume || 0)
      .filter(v => v > 0);
    latestBarVol = last.volume || 0;

    if (historySlice.length >= 5) {
      avgVol = Math.round(historySlice.reduce((a, b) => a + b, 0) / historySlice.length);
      if (avgVol > 0 && latestBarVol > 0) {
        volRatio = +(latestBarVol / avgVol).toFixed(2);
        const isUp = last.close >= (prev?.close ?? last.open);
        const extremeCut = +(threshold * 1.75).toFixed(1);

        if (volRatio >= extremeCut) {
          anomalies.push({
            type: 'bar_extreme_volume',
            severity: 'critical',
            tone: isUp ? 'bullish' : 'bearish',
            tag: `🚨 極端巨量 ${volRatio}x`,
            title: `成交量暴增至 20 期均量 ${volRatio} 倍（${isUp ? '帶量急拉' : '帶量下殺'}）`,
            detail: `最新 K 棒成交量 ${latestBarVol.toLocaleString()}，遠超 20 期均量 ${avgVol.toLocaleString()}，請高度警戒劇烈波動。`,
          });
        } else if (volRatio >= threshold) {
          anomalies.push({
            type: 'bar_volume_spike',
            severity: 'warning',
            tone: isUp ? 'bullish' : 'bearish',
            tag: `⚡ 爆量異常 ${volRatio}x`,
            title: `成交量達 20 期均量 ${volRatio} 倍（${isUp ? '量增上攻' : '量增承壓'}）`,
            detail: `最新 K 棒成交量 ${latestBarVol.toLocaleString()} vs 均量 ${avgVol.toLocaleString()}（警戒門檻 ${threshold}x）。`,
          });
        }
      }
    }
  }

  // 2. Live single-tick or inter-poll sudden volume surge
  if (quote) {
    const isFut = quote.market === 'FUTURES';
    const unit = isFut ? '口' : (quote.market === 'US' ? '股' : '張');
    const single = quote.singleVol || 0;
    const singleThreshold = isFut ? 40 : 120;
    const deltaThreshold = isFut ? 80 : (quote.market === 'US' ? 500000 : 150);

    if (single >= singleThreshold) {
      const isUp = (quote.change ?? 0) >= 0;
      anomalies.push({
        type: 'single_tick_burst',
        severity: 'warning',
        tone: isUp ? 'bullish' : 'bearish',
        tag: `⚡ 單筆大單 ${single.toLocaleString()}${unit}`,
        title: `偵測到單筆大額成交 ${single.toLocaleString()} ${unit}（現價 ${quote.price}）`,
        detail: `盤中出現單筆大單敲進，顯示主力或法人正在積極換手。`,
      });
    } else if (deltaVol >= deltaThreshold && quote.volume > 0 && deltaVol / quote.volume >= 0.015) {
      const isUp = (quote.change ?? 0) >= 0;
      anomalies.push({
        type: 'poll_volume_surge',
        severity: 'warning',
        tone: isUp ? 'bullish' : 'bearish',
        tag: `🔥 瞬間出量 +${deltaVol.toLocaleString()}${unit}`,
        title: `短時間成交量急增 ${deltaVol.toLocaleString()} ${unit}（佔全日 ${((deltaVol / quote.volume) * 100).toFixed(1)}%）`,
        detail: `即時總量跳升至 ${quote.volume.toLocaleString()} ${unit}，留意盤中急拉或急殺行情。`,
      });
    }
  }

  // 3. Include 5-level order book anomalies
  const book = analyzeOrderBook(quote);
  if (book?.anomalies?.length) {
    anomalies.push(...book.anomalies);
  }

  const level = anomalies.some(a => a.severity === 'critical')
    ? 'critical'
    : anomalies.some(a => a.severity === 'warning')
      ? 'warning'
      : anomalies.length
        ? 'info'
        : 'normal';

  return {
    level,
    volRatio,
    avgVol,
    latestBarVol,
    deltaVol,
    book,
    anomalies,
  };
}
