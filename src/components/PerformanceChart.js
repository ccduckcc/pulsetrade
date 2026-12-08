import {
  createChart,
  BaselineSeries,
  HistogramSeries,
  LineStyle,
  CrosshairMode,
} from 'lightweight-charts';

function formatTaipeiTime(unixSec, mode) {
  const d = new Date((unixSec + 8 * 3600) * 1000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  if (mode === '1d') return `${hh}:${mi}`;
  if (mode === '30d') return `${mm}/${dd}`;
  return `${mm}/${dd} ${hh}:${mi}`;
}

export class PerformanceChart {
  constructor({ el, onCrosshair }) {
    this.el = el;
    this.onCrosshair = onCrosshair;
    this.colorMode = 'tw';
    this.rangeKey = '1d';
    this.metaByTime = new Map();
    this.lastPeriodData = null;
    this.basePrice = null;

    this._init();
    this._bindResize();
  }

  _palette() {
    const isTw = this.colorMode === 'tw';
    return {
      upLine: isTw ? '#EF4444' : '#10B981',
      upTop: isTw ? 'rgba(239, 68, 68, 0.30)' : 'rgba(16, 185, 129, 0.30)',
      upBottom: isTw ? 'rgba(239, 68, 68, 0.02)' : 'rgba(16, 185, 129, 0.02)',
      downLine: isTw ? '#10B981' : '#EF4444',
      downTop: isTw ? 'rgba(16, 185, 129, 0.02)' : 'rgba(239, 68, 68, 0.02)',
      downBottom: isTw ? 'rgba(16, 185, 129, 0.30)' : 'rgba(239, 68, 68, 0.30)',
      buyVol: isTw ? 'rgba(239, 68, 68, 0.55)' : 'rgba(16, 185, 129, 0.55)',
      sellVol: isTw ? 'rgba(16, 185, 129, 0.55)' : 'rgba(239, 68, 68, 0.55)',
    };
  }

  _init() {
    const pal = this._palette();

    this.chart = createChart(this.el, {
      height: window.innerWidth < 768 ? 300 : 380,
      layout: {
        background: { color: '#0F141E' },
        textColor: '#94A3B8',
        fontFamily: "'JetBrains Mono', 'Inter', monospace",
        fontSize: 15,
      },
      grid: {
        vertLines: { color: 'rgba(148, 163, 184, 0.07)' },
        horzLines: { color: 'rgba(148, 163, 184, 0.07)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(56, 189, 248, 0.45)', width: 1, style: LineStyle.Dashed },
        horzLine: { color: 'rgba(56, 189, 248, 0.45)', width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: 'rgba(148, 163, 184, 0.16)',
        scaleMargins: { top: 0.08, bottom: 0.26 },
      },
      timeScale: {
        borderColor: 'rgba(148, 163, 184, 0.14)',
        timeVisible: true,
        secondsVisible: false,
        fixLeftEdge: true,
        fixRightEdge: true,
        lockVisibleTimeRangeOnResize: true,
        rightOffset: 0,
        tickMarkFormatter: time => formatTaipeiTime(time, this.rangeKey),
      },
      localization: {
        timeFormatter: time => formatTaipeiTime(time, this.rangeKey === '1d' ? '1d' : '5d'),
        priceFormatter: v => `${v > 0 ? '+' : ''}${Number(v).toFixed(2)}%`,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
    });

    this.series = this.chart.addSeries(BaselineSeries, {
      baseValue: { type: 'price', price: 0 },
      topLineColor: pal.upLine,
      topFillColor1: pal.upTop,
      topFillColor2: pal.upBottom,
      bottomLineColor: pal.downLine,
      bottomFillColor1: pal.downTop,
      bottomFillColor2: pal.downBottom,
      lineWidth: 2,
      priceFormat: {
        type: 'custom',
        formatter: v => `${v > 0 ? '+' : ''}${Number(v).toFixed(2)}%`,
      },
    });

    this.series.createPriceLine({
      price: 0,
      color: 'rgba(148, 163, 184, 0.45)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: '0%',
    });

    // Bottom Buy/Sell Volume Histogram overlay (colored by TW/US mode)
    this.volSeries = this.chart.addSeries(HistogramSeries, {
      priceScaleId: 'perf_vol',
      priceFormat: { type: 'volume' },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    this.chart.priceScale('perf_vol').applyOptions({
      scaleMargins: { top: 0.78, bottom: 0 },
      visible: false,
    });

    this.chart.subscribeCrosshairMove(param => {
      if (!this.onCrosshair) return;
      if (!param.time || !param.seriesData) {
        this.onCrosshair(null);
        return;
      }
      const pt = param.seriesData.get(this.series);
      if (pt && pt.value !== undefined) {
        const meta = this.metaByTime.get(param.time) || {};
        const price = meta.price ?? null;
        this.onCrosshair({
          time: formatTaipeiTime(param.time, this.rangeKey === '1d' ? '1d' : '5d'),
          pct: pt.value,
          price,
          change: price != null && this.basePrice != null ? +(price - this.basePrice).toFixed(2) : null,
          volume: meta.volume ?? null,
          side: meta.side ?? null,
        });
      }
    });
  }

  _bindResize() {
    this._ro = new ResizeObserver(() => this.resize());
    if (this.el.parentElement) {
      this._ro.observe(this.el.parentElement);
    }
    this._onWinResize = () => this.resize();
    window.addEventListener('resize', this._onWinResize);
    window.addEventListener('orientationchange', this._onWinResize);
  }

  resize() {
    const w = this.el.clientWidth;
    if (!w) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight || 700;
    const h = vw <= 960
      ? Math.max(190, Math.min(300, Math.round(vh * 0.34)))
      : Math.max(300, Math.min(400, Math.round(vh * 0.42)));
    this.chart.applyOptions({
      width: w,
      height: h,
    });
    this.chart.timeScale().fitContent();
  }

  setFontScale(scale) {
    const px = scale === 'xl' ? 12 : scale === 'lg' ? 11 : 10;
    this.chart?.applyOptions({ layout: { fontSize: px } });
  }

  setColorMode(mode) {
    this.colorMode = mode;
    const pal = this._palette();
    this.series.applyOptions({
      topLineColor: pal.upLine,
      topFillColor1: pal.upTop,
      topFillColor2: pal.upBottom,
      bottomLineColor: pal.downLine,
      bottomFillColor1: pal.downTop,
      bottomFillColor2: pal.downBottom,
    });
    if (this.lastPeriodData) {
      this._applyVolumeSeries(this.lastPeriodData);
    }
  }

  _applyVolumeSeries(periodData) {
    const pal = this._palette();
    const volBars = (periodData?.points || []).map(p => ({
      time: p.time,
      value: Math.max(0, Number(p.volume || 0)),
      color: p.side === 'sell' ? pal.sellVol : pal.buyVol,
    }));
    this.volSeries.setData(volBars);
  }

  setPeriodData(periodData, rangeKey) {
    this.rangeKey = rangeKey;
    this.lastPeriodData = periodData;
    this.metaByTime.clear();
    this.basePrice = periodData?.basePrice ?? null;

    const points = (periodData?.points || []).map(p => {
      this.metaByTime.set(p.time, { price: p.price, volume: p.volume, side: p.side });
      return { time: p.time, value: p.value };
    });

    this.series.setData(points);
    this._applyVolumeSeries(periodData);
    this.resize();
    this.chart.timeScale().fitContent();
    requestAnimationFrame(() => this.chart.timeScale().fitContent());
  }
}
