import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  LineStyle,
  CrosshairMode,
} from 'lightweight-charts';

function formatTaipeiTime(unixSec, mode) {
  const d = new Date((unixSec + 8 * 3600) * 1000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  if (mode === '1mo') {
    return `${d.getUTCFullYear()}-${mm}`;
  }
  if (mode === true || mode === '1d' || mode === '1wk') {
    return `${d.getUTCFullYear()}-${mm}-${dd}`;
  }
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

export class ChartPanel {
  constructor({ mainEl, rsiEl, macdEl, onCrosshair }) {
    this.mainEl = mainEl;
    this.rsiEl = rsiEl;
    this.macdEl = macdEl;
    this.onCrosshair = onCrosshair;

    this.colorMode = 'tw';
    this.overlays = { ma: true, bb: true, volume: true, rsi: true, macd: true, vwap: true, levels: true };
    this.bars = [];
    this.indicators = null;
    this.levels = null;
    this._levelLines = [];
    this.isDaily = false;
    this._syncing = false;

    this._initCharts();
    this._bindResize();
  }

  _palette() {
    const isTw = this.colorMode === 'tw';
    return {
      up: isTw ? '#EF4444' : '#10B981',
      down: isTw ? '#10B981' : '#EF4444',
      upAlpha: isTw ? 'rgba(239, 68, 68, 0.32)' : 'rgba(16, 185, 129, 0.32)',
      downAlpha: isTw ? 'rgba(16, 185, 129, 0.32)' : 'rgba(239, 68, 68, 0.32)',
    };
  }

  _baseChartOptions(height, showTimeAxis = true) {
    return {
      height,
      layout: {
        background: { color: '#0F141E' },
        textColor: '#94A3B8',
        fontFamily: "'JetBrains Mono', 'Inter', monospace",
        fontSize: 15,
      },
      grid: {
        vertLines: { color: 'rgba(148, 163, 184, 0.06)' },
        horzLines: { color: 'rgba(148, 163, 184, 0.06)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(56, 189, 248, 0.4)', width: 1, style: LineStyle.Dashed },
        horzLine: { color: 'rgba(56, 189, 248, 0.4)', width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: 'rgba(148, 163, 184, 0.14)',
        scaleMargins: { top: 0.08, bottom: 0.2 },
      },
      timeScale: {
        visible: showTimeAxis,
        borderColor: 'rgba(148, 163, 184, 0.14)',
        timeVisible: true,
        secondsVisible: false,
        tickMarkFormatter: time => formatTaipeiTime(time, this.isDaily),
      },
      localization: {
        timeFormatter: time => formatTaipeiTime(time, this.isDaily),
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
    };
  }

  _initCharts() {
    const pal = this._palette();

    // 1. Main Candlestick + Overlays + Volume Chart
    this.mainChart = createChart(this.mainEl, this._baseChartOptions(360, true));

    this.candleSeries = this.mainChart.addSeries(CandlestickSeries, {
      upColor: pal.up,
      downColor: pal.down,
      borderUpColor: pal.up,
      borderDownColor: pal.down,
      wickUpColor: pal.up,
      wickDownColor: pal.down,
    });

    this.volumeSeries = this.mainChart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });
    this.mainChart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    this.ma5Series = this.mainChart.addSeries(LineSeries, {
      color: '#F59E0B',
      lineWidth: 1.5,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    this.ma20Series = this.mainChart.addSeries(LineSeries, {
      color: '#38BDF8',
      lineWidth: 1.5,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    this.ma60Series = this.mainChart.addSeries(LineSeries, {
      color: '#E2E8F0',
      lineWidth: 1.5,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    this.vwapSeries = this.mainChart.addSeries(LineSeries, {
      color: '#C084FC',
      lineWidth: 1.75,
      lineStyle: LineStyle.Dotted,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    this.bbUpperSeries = this.mainChart.addSeries(LineSeries, {
      color: 'rgba(245, 158, 11, 0.45)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    this.bbMidSeries = this.mainChart.addSeries(LineSeries, {
      color: 'rgba(148, 163, 184, 0.4)',
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    this.bbLowerSeries = this.mainChart.addSeries(LineSeries, {
      color: 'rgba(56, 189, 248, 0.45)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    // 2. RSI Sub-Chart
    this.rsiChart = createChart(this.rsiEl, {
      ...this._baseChartOptions(110, false),
      rightPriceScale: {
        borderColor: 'rgba(148, 163, 184, 0.14)',
        scaleMargins: { top: 0.1, bottom: 0.1 },
      },
    });
    this.rsiSeries = this.rsiChart.addSeries(LineSeries, {
      color: '#38BDF8',
      lineWidth: 1.75,
      priceLineVisible: false,
    });
    this.rsiSeries.createPriceLine({
      price: 70,
      color: 'rgba(239, 68, 68, 0.45)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: '70',
    });
    this.rsiSeries.createPriceLine({
      price: 30,
      color: 'rgba(16, 185, 129, 0.45)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: '30',
    });

    // 3. MACD Sub-Chart
    this.macdChart = createChart(this.macdEl, {
      ...this._baseChartOptions(120, true),
      rightPriceScale: {
        borderColor: 'rgba(148, 163, 184, 0.14)',
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
    });
    this.macdHistSeries = this.macdChart.addSeries(HistogramSeries, {
      priceLineVisible: false,
    });
    this.macdDifSeries = this.macdChart.addSeries(LineSeries, {
      color: '#F59E0B',
      lineWidth: 1.5,
      priceLineVisible: false,
    });
    this.macdDeaSeries = this.macdChart.addSeries(LineSeries, {
      color: '#38BDF8',
      lineWidth: 1.5,
      priceLineVisible: false,
    });

    // Sync timeScale across charts
    const charts = [this.mainChart, this.rsiChart, this.macdChart];
    charts.forEach(source => {
      source.timeScale().subscribeVisibleLogicalRangeChange(range => {
        if (this._syncing || !range) return;
        this._syncing = true;
        charts.forEach(target => {
          if (target !== source) {
            try {
              target.timeScale().setVisibleLogicalRange(range);
            } catch {
              // ignore when subchart has no data
            }
          }
        });
        this._syncing = false;
      });
    });

    // Crosshair hover legend
    this.mainChart.subscribeCrosshairMove(param => {
      if (!this.onCrosshair) return;
      if (!param.time || !param.seriesData) {
        this.onCrosshair(null);
        return;
      }
      const candle = param.seriesData.get(this.candleSeries);
      const ma5 = param.seriesData.get(this.ma5Series);
      const ma20 = param.seriesData.get(this.ma20Series);
      const ma60 = param.seriesData.get(this.ma60Series);
      const vwap = param.seriesData.get(this.vwapSeries);
      const vol = param.seriesData.get(this.volumeSeries);
      if (candle) {
        this.onCrosshair({
          time: formatTaipeiTime(param.time, this.isDaily),
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: vol?.value ?? null,
          ma5: ma5?.value ?? null,
          ma20: ma20?.value ?? null,
          ma60: ma60?.value ?? null,
          vwap: vwap?.value ?? null,
        });
      }
    });
  }

  _bindResize() {
    this._ro = new ResizeObserver(() => this.resize());
    if (this.mainEl.parentElement) {
      this._ro.observe(this.mainEl.parentElement);
    }
    this._onWinResize = () => this.resize();
    window.addEventListener('resize', this._onWinResize);
    window.addEventListener('orientationchange', this._onWinResize);
  }

  resize() {
    const w = this.mainEl.clientWidth;
    if (!w) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight || 700;
    const isMobile = vw <= 960;
    const mainH = isMobile
      ? Math.max(185, Math.min(310, Math.round(vh * 0.34)))
      : Math.max(300, Math.min(420, Math.round(vh * 0.44)));
    const rsiH = isMobile ? Math.max(72, Math.min(92, Math.round(vh * 0.11))) : 110;
    const macdH = isMobile ? Math.max(78, Math.min(98, Math.round(vh * 0.12))) : 120;
    this.mainChart.applyOptions({ width: w, height: mainH });
    this.rsiChart.applyOptions({ width: w, height: rsiH });
    this.macdChart.applyOptions({ width: w, height: macdH });
  }

  setColorMode(mode) {
    this.colorMode = mode;
    const pal = this._palette();
    this.candleSeries.applyOptions({
      upColor: pal.up,
      downColor: pal.down,
      borderUpColor: pal.up,
      borderDownColor: pal.down,
      wickUpColor: pal.up,
      wickDownColor: pal.down,
    });
    if (this.bars.length && this.indicators) {
      this._renderSeriesData();
    } else {
      this._renderLevelLines();
    }
  }

  setFontScale(scale) {
    const px = scale === 'xl' ? 13 : scale === 'lg' ? 12 : 11;
    this.mainChart?.applyOptions({ layout: { fontSize: px } });
    this.rsiChart?.applyOptions({ layout: { fontSize: Math.max(10, px - 1) } });
    this.macdChart?.applyOptions({ layout: { fontSize: Math.max(10, px - 1) } });
  }

  setOverlays(next) {
    this.overlays = { ...this.overlays, ...next };
    this._applyOverlayVisibility();
  }

  setLevels(levels) {
    this.levels = levels || null;
    this._renderLevelLines();
  }

  _clearLevelLines() {
    for (const line of this._levelLines) {
      try {
        this.candleSeries.removePriceLine(line);
      } catch {
        // ignore if already removed
      }
    }
    this._levelLines = [];
  }

  _renderLevelLines() {
    this._clearLevelLines();
    if (!this.overlays.levels || !this.levels) return;
    const pal = this._palette();
    const specs = [
      { price: this.levels.resistance, color: pal.up, title: '壓力' },
      { price: this.levels.support, color: pal.down, title: '支撐' },
      { price: this.levels.stopLoss, color: '#F59E0B', title: '停損' },
    ];
    for (const s of specs) {
      if (s.price == null || !Number.isFinite(Number(s.price))) continue;
      try {
        const ln = this.candleSeries.createPriceLine({
          price: Number(s.price),
          color: s.color,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: s.title,
        });
        this._levelLines.push(ln);
      } catch {
        // ignore invalid price line
      }
    }
  }

  _applyOverlayVisibility() {
    const showMa = !!this.overlays.ma;
    const showBb = !!this.overlays.bb;
    const showVol = !!this.overlays.volume;
    const showVwap = this.overlays.vwap !== false;

    this.ma5Series.applyOptions({ visible: showMa });
    this.ma20Series.applyOptions({ visible: showMa });
    this.ma60Series.applyOptions({ visible: showMa });
    this.vwapSeries.applyOptions({ visible: showVwap });
    this.bbUpperSeries.applyOptions({ visible: showBb });
    this.bbMidSeries.applyOptions({ visible: showBb });
    this.bbLowerSeries.applyOptions({ visible: showBb });
    this.volumeSeries.applyOptions({ visible: showVol });
    this._renderLevelLines();
  }

  setData(bars, indicators, interval) {
    this.bars = bars || [];
    this.indicators = indicators;
    this.isDaily = interval === '1mo' ? '1mo' : (interval === '1d' || interval === '1wk');
    this._renderSeriesData();
    this._applyOverlayVisibility();
    this.mainChart.timeScale().fitContent();
  }

  _renderSeriesData() {
    const pal = this._palette();
    const bars = this.bars;
    const ind = this.indicators;

    this.candleSeries.setData(
      bars.map(b => ({
        time: b.time,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      }))
    );

    this.volumeSeries.setData(
      bars.map(b => ({
        time: b.time,
        value: b.volume || 0,
        color: b.close >= b.open ? pal.upAlpha : pal.downAlpha,
      }))
    );

    this.ma5Series.setData(ind?.ma5 || []);
    this.ma20Series.setData(ind?.ma20 || []);
    this.ma60Series.setData(ind?.ma60 || []);
    this.vwapSeries.setData(ind?.vwap || []);

    this.bbUpperSeries.setData(ind?.bollinger?.upper || []);
    this.bbMidSeries.setData(ind?.bollinger?.middle || []);
    this.bbLowerSeries.setData(ind?.bollinger?.lower || []);

    this.rsiSeries.setData(ind?.rsi || []);

    this.macdDifSeries.setData(ind?.macd?.dif || []);
    this.macdDeaSeries.setData(ind?.macd?.dea || []);
    this.macdHistSeries.setData(
      (ind?.macd?.hist || []).map(p => ({
        time: p.time,
        value: p.value,
        color: p.value >= 0 ? pal.up : pal.down,
      }))
    );
    this._renderLevelLines();
  }
}
