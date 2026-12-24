import { useEffect, useRef, useState } from 'react';
import {
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts';
import { ArrowRightToLine } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type { TickDirection } from '../lib/liveCandle';
import type {
  Candle,
  ElliottWaveAnalysis,
  IctAnalysis,
  SmcAnalysis,
  TechnicalSummary,
} from '../lib/types';

export interface ChartOverlays {
  ema20?: boolean;
  ema50?: boolean;
  ema100?: boolean;
  ema200?: boolean;
  sma?: boolean;
  bollinger?: boolean;
  ichimoku?: boolean;
  vwap?: boolean;
  fibs?: boolean;
  smcStructure?: boolean;
  smcOrderBlocks?: boolean;
  smcFvg?: boolean;
  smcLiquidity?: boolean;
  smcPremiumDiscount?: boolean;
  ictLevels?: boolean;
  ictOte?: boolean;
  ictAsian?: boolean;
  elliottPrimary?: boolean;
  elliottAlternative?: boolean;
}

export interface ChartTradeLines {
  entry?: number;
  stopLoss?: number;
  tp1?: number;
  tp2?: number;
  tp3?: number;
  label?: string;
}

interface Props {
  candles: Candle[];
  height?: number;
  chartMode?: 'candles' | 'line';
  tradeLines?: ChartTradeLines | null;
  technical?: TechnicalSummary;
  smc?: SmcAnalysis;
  ict?: IctAnalysis;
  elliott?: ElliottWaveAnalysis;
  overlays?: ChartOverlays;
  showVolume?: boolean;
  precision?: number;
  className?: string;
  liveActive?: boolean;
  tickDirection?: TickDirection;
  tickCount?: number;
  resetKey?: number;
}

function dedupeSort(candles: Candle[]): Candle[] {
  const sorted = [...candles].sort((a, b) => a.time - b.time);
  const out: Candle[] = [];
  for (const c of sorted) {
    if (out.length === 0 || c.time > out[out.length - 1].time) {
      out.push(c);
    }
  }
  return out;
}

export function CandlestickChart({
  candles,
  height = 460,
  chartMode = 'candles',
  tradeLines = null,
  technical,
  smc,
  ict,
  elliott,
  overlays = {},
  showVolume = true,
  precision = 2,
  className = '',
  liveActive = false,
  tickDirection = 'flat',
  tickCount = 0,
  resetKey = 0,
}: Props) {
  const { t } = useLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const mainLineSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const lineSeriesRefs = useRef<Record<string, ISeriesApi<'Line'>>>({});
  const candleMapRef = useRef<Map<number, Candle>>(new Map());
  const builtSignatureRef = useRef<string>('');
  const [hovered, setHovered] = useState<Candle | null>(null);
  const [scrolledBack, setScrolledBack] = useState(false);

  // Structural signature excludes last-candle OHLC ticks so live price ticks update in place
  const overlaysKey = JSON.stringify(overlays);
  const tradeLinesKey = tradeLines ? JSON.stringify(tradeLines) : '';
  const firstTime = candles[0]?.time ?? 0;
  const secondTime = candles[1]?.time ?? 0;
  const buildSignature = `${resetKey}|${height}|${chartMode}|${showVolume}|${precision}|${firstTime}|${secondTime}|${overlaysKey}|${tradeLinesKey}`;

  // Effect 1: Build chart and static overlays only on structural/settings/dataset changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth || 800,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#0E131B' },
        textColor: '#94A3B8',
        fontFamily: 'JetBrains Mono, ui-monospace, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(30, 38, 51, 0.7)' },
        horzLines: { color: 'rgba(30, 38, 51, 0.7)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: 'rgba(212, 168, 67, 0.45)',
          style: LineStyle.Dashed,
          labelBackgroundColor: '#1E2633',
        },
        horzLine: {
          color: 'rgba(212, 168, 67, 0.45)',
          style: LineStyle.Dashed,
          labelBackgroundColor: '#1E2633',
        },
      },
      rightPriceScale: {
        borderColor: '#1E2633',
        scaleMargins: { top: 0.08, bottom: showVolume ? 0.22 : 0.08 },
      },
      timeScale: {
        borderColor: '#1E2633',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
      },
    });
    chartRef.current = chart;
    lineSeriesRefs.current = {};

    const deduped = dedupeSort(candles);
    candleMapRef.current = new Map(deduped.map((c) => [c.time, c]));

    let cSeries: ISeriesApi<'Candlestick'> | ISeriesApi<'Line'>;
    if (chartMode === 'line') {
      const lSeries = chart.addLineSeries({
        color: '#D4A843',
        lineWidth: 2,
        lastValueVisible: true,
        priceLineVisible: true,
        priceFormat: { type: 'price', precision, minMove: 1 / 10 ** precision },
      });
      lSeries.setData(deduped.map((c) => ({ time: c.time as Time, value: c.close })));
      candleSeriesRef.current = null;
      mainLineSeriesRef.current = lSeries;
      cSeries = lSeries;
    } else {
      const cs = chart.addCandlestickSeries({
        upColor: '#10B981',
        downColor: '#EF4444',
        borderVisible: false,
        wickUpColor: '#10B981',
        wickDownColor: '#EF4444',
        lastValueVisible: true,
        priceLineVisible: true,
        priceFormat: { type: 'price', precision, minMove: 1 / 10 ** precision },
      });
      cs.setData(
        deduped.map((c) => ({
          time: c.time as Time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        })),
      );
      candleSeriesRef.current = cs;
      mainLineSeriesRef.current = null;
      cSeries = cs;
    }

    // Optional active signal trade lines: Entry, SL, TP1, TP2, TP3
    if (tradeLines) {
      if (tradeLines.entry != null && Number.isFinite(tradeLines.entry)) {
        cSeries.createPriceLine({
          price: tradeLines.entry,
          color: '#D4A843',
          lineWidth: 2,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: tradeLines.label ? `Entry (${tradeLines.label})` : 'Entry',
        });
      }
      if (tradeLines.stopLoss != null && Number.isFinite(tradeLines.stopLoss)) {
        cSeries.createPriceLine({
          price: tradeLines.stopLoss,
          color: '#EF4444',
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'SL',
        });
      }
      if (tradeLines.tp1 != null && Number.isFinite(tradeLines.tp1)) {
        cSeries.createPriceLine({
          price: tradeLines.tp1,
          color: '#10B981',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'TP1',
        });
      }
      if (tradeLines.tp2 != null && Number.isFinite(tradeLines.tp2)) {
        cSeries.createPriceLine({
          price: tradeLines.tp2,
          color: '#10B981',
          lineWidth: 2,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: 'TP2',
        });
      }
      if (tradeLines.tp3 != null && Number.isFinite(tradeLines.tp3)) {
        cSeries.createPriceLine({
          price: tradeLines.tp3,
          color: '#34D399',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: 'TP3',
        });
      }
    }

    if (showVolume) {
      const volSeries = chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: '',
      });
      volSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.82, bottom: 0 },
      });
      volSeries.setData(
        deduped.map((c) => ({
          time: c.time as Time,
          value: c.volume > 0 ? c.volume : Math.max(1, (c.high - c.low) * 100),
          color: c.close >= c.open ? 'rgba(16, 185, 129, 0.28)' : 'rgba(239, 68, 68, 0.28)',
        })),
      );
      volumeSeriesRef.current = volSeries;
    } else {
      volumeSeriesRef.current = null;
    }

    const addLine = (
      id: string,
      data: { time: number; value: number }[] | undefined,
      color: string,
      width: 1 | 2 | 3 | 4 = 1,
      style: LineStyle = LineStyle.Solid,
    ) => {
      if (!data || data.length === 0) return;
      const s = chart.addLineSeries({
        color,
        lineWidth: width,
        lineStyle: style,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      s.setData(data.map((p) => ({ time: p.time as Time, value: p.value })));
      lineSeriesRefs.current[id] = s;
    };

    if (technical) {
      if (overlays.ema20) addLine('ema20', technical.ema20, '#D4A843', 2);
      if (overlays.ema50) addLine('ema50', technical.ema50, '#38BDF8', 2);
      if (overlays.ema100) addLine('ema100', technical.ema100, '#A78BFA', 1);
      if (overlays.ema200) addLine('ema200', technical.ema200, '#F472B6', 2);
      if (overlays.sma) addLine('sma', technical.sma, '#CBD5E1', 1, LineStyle.Dashed);
      if (overlays.vwap) addLine('vwap', technical.vwap, '#F59E0B', 1, LineStyle.Dotted);
      if (overlays.bollinger) {
        addLine(
          'bbUpper',
          technical.bollinger.map((b) => ({ time: b.time, value: b.upper })),
          'rgba(148,163,184,0.65)',
          1,
        );
        addLine(
          'bbMid',
          technical.bollinger.map((b) => ({ time: b.time, value: b.middle })),
          'rgba(148,163,184,0.45)',
          1,
          LineStyle.Dashed,
        );
        addLine(
          'bbLower',
          technical.bollinger.map((b) => ({ time: b.time, value: b.lower })),
          'rgba(148,163,184,0.65)',
          1,
        );
      }
      if (overlays.ichimoku) {
        addLine(
          'ichiTenkan',
          technical.ichimoku.filter((i) => i.tenkan !== null).map((i) => ({ time: i.time, value: i.tenkan! })),
          '#EF4444',
          1,
        );
        addLine(
          'ichiKijun',
          technical.ichimoku.filter((i) => i.kijun !== null).map((i) => ({ time: i.time, value: i.kijun! })),
          '#3B82F6',
          1,
        );
        addLine(
          'ichiSenkouA',
          technical.ichimoku.filter((i) => i.senkouA !== null).map((i) => ({ time: i.time, value: i.senkouA! })),
          'rgba(16,185,129,0.5)',
          1,
        );
        addLine(
          'ichiSenkouB',
          technical.ichimoku.filter((i) => i.senkouB !== null).map((i) => ({ time: i.time, value: i.senkouB! })),
          'rgba(239,68,68,0.5)',
          1,
        );
      }
      if (overlays.fibs) {
        technical.fibs.levels
          .filter((l) => l.kind === 'retracement' && [0.236, 0.382, 0.5, 0.618, 0.786].includes(l.ratio))
          .forEach((lvl) => {
            cSeries.createPriceLine({
              price: lvl.price,
              color: lvl.ratio === 0.618 ? 'rgba(212,168,67,0.8)' : 'rgba(148,163,184,0.35)',
              lineWidth: 1,
              lineStyle: LineStyle.Dotted,
              axisLabelVisible: true,
              title: `Fib ${lvl.label}`,
            });
          });
      }
    }

    const markers: SeriesMarker<Time>[] = [];
    const validTimes = new Set(deduped.map((c) => c.time));

    if (smc) {
      if (overlays.smcStructure) {
        smc.structureEvents.slice(-8).forEach((ev) => {
          if (validTimes.has(ev.time)) {
            markers.push({
              time: ev.time as Time,
              position: ev.direction === 'bullish' ? 'belowBar' : 'aboveBar',
              color: ev.direction === 'bullish' ? '#10B981' : '#EF4444',
              shape: ev.direction === 'bullish' ? 'arrowUp' : 'arrowDown',
              text: ev.type,
            });
          }
        });
      }
      if (overlays.smcOrderBlocks) {
        smc.orderBlocks
          .filter((o) => !o.mitigated)
          .slice(-3)
          .forEach((ob) => {
            cSeries.createPriceLine({
              price: ob.midpoint,
              color: ob.direction === 'bullish' ? 'rgba(16,185,129,0.75)' : 'rgba(239,68,68,0.75)',
              lineWidth: 1,
              lineStyle: LineStyle.Solid,
              axisLabelVisible: true,
              title: ob.direction === 'bullish' ? 'Bull OB' : 'Bear OB',
            });
          });
      }
      if (overlays.smcFvg) {
        smc.fairValueGaps
          .filter((f) => !f.mitigated)
          .slice(-4)
          .forEach((fvg) => {
            cSeries.createPriceLine({
              price: fvg.midpoint,
              color: fvg.direction === 'bullish' ? 'rgba(56,189,248,0.65)' : 'rgba(244,114,182,0.65)',
              lineWidth: 1,
              lineStyle: LineStyle.Dashed,
              axisLabelVisible: true,
              title: fvg.direction === 'bullish' ? 'Bull FVG' : 'Bear FVG',
            });
          });
      }
      if (overlays.smcLiquidity) {
        smc.liquidityLevels
          .filter((l) => l.type !== 'Inducement')
          .slice(-3)
          .forEach((liq) => {
            cSeries.createPriceLine({
              price: liq.price,
              color:
                liq.type === 'BSL' || liq.type === 'EQH'
                  ? 'rgba(245,158,11,0.75)'
                  : 'rgba(167,139,250,0.75)',
              lineWidth: 1,
              lineStyle: LineStyle.SparseDotted,
              axisLabelVisible: true,
              title: liq.swept ? `${liq.type} Swept` : liq.type,
            });
          });
      }
      if (overlays.smcPremiumDiscount) {
        cSeries.createPriceLine({
          price: smc.dealingRange.high,
          color: 'rgba(239,68,68,0.55)',
          lineWidth: 1,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: 'Premium High',
        });
        cSeries.createPriceLine({
          price: smc.dealingRange.equilibrium,
          color: 'rgba(212,168,67,0.75)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'EQ 50%',
        });
        cSeries.createPriceLine({
          price: smc.dealingRange.low,
          color: 'rgba(16,185,129,0.55)',
          lineWidth: 1,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: 'Discount Low',
        });
      }
    }

    if (ict) {
      if (overlays.ictLevels) {
        if (ict.pdh) {
          cSeries.createPriceLine({
            price: ict.pdh,
            color: 'rgba(212,168,67,0.8)',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: 'PDH',
          });
        }
        if (ict.pdl) {
          cSeries.createPriceLine({
            price: ict.pdl,
            color: 'rgba(212,168,67,0.8)',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: 'PDL',
          });
        }
        if (ict.pwh) {
          cSeries.createPriceLine({
            price: ict.pwh,
            color: 'rgba(148,163,184,0.65)',
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: 'PWH',
          });
        }
        if (ict.pwl) {
          cSeries.createPriceLine({
            price: ict.pwl,
            color: 'rgba(148,163,184,0.65)',
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: 'PWL',
          });
        }
      }
      if (overlays.ictAsian && ict.asianRange) {
        cSeries.createPriceLine({
          price: ict.asianRange.high,
          color: 'rgba(56,189,248,0.7)',
          lineWidth: 1,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: 'Asian High',
        });
        cSeries.createPriceLine({
          price: ict.asianRange.low,
          color: 'rgba(56,189,248,0.7)',
          lineWidth: 1,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: 'Asian Low',
        });
      }
      if (overlays.ictOte) {
        cSeries.createPriceLine({
          price: ict.oteZone.fib618,
          color: 'rgba(16,185,129,0.6)',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: 'OTE 61.8%',
        });
        cSeries.createPriceLine({
          price: ict.oteZone.fib705,
          color: 'rgba(212,168,67,0.9)',
          lineWidth: 1,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: 'OTE 70.5%',
        });
        cSeries.createPriceLine({
          price: ict.oteZone.fib786,
          color: 'rgba(16,185,129,0.6)',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: 'OTE 78.6%',
        });
      }
      if (overlays.ictLevels && ict.judasSwing.detected && ict.judasSwing.time && validTimes.has(ict.judasSwing.time)) {
        markers.push({
          time: ict.judasSwing.time as Time,
          position: ict.judasSwing.direction === 'bullish_sweep' ? 'belowBar' : 'aboveBar',
          color: '#F59E0B',
          shape: 'circle',
          text: 'Judas',
        });
      }
    }

    if (elliott) {
      const plotWave = (count: ElliottWaveAnalysis['primaryCount'], color: string, style: LineStyle) => {
        if (!count || count.legs.length === 0) return;
        const pts: { time: Time; value: number }[] = [
          { time: count.legs[0].startTime as Time, value: count.legs[0].startPrice },
        ];
        count.legs.forEach((leg, i) => {
          pts.push({ time: leg.endTime as Time, value: leg.endPrice });
          if (validTimes.has(leg.endTime)) {
            markers.push({
              time: leg.endTime as Time,
              position: leg.delta >= 0 ? 'aboveBar' : 'belowBar',
              color,
              shape: 'circle',
              text: count.kind === 'impulse' ? `${i + 1}` : ['A', 'B', 'C'][i] ?? leg.label,
            });
          }
        });
        const dedupPts: { time: Time; value: number }[] = [];
        for (const p of pts.sort((a, b) => Number(a.time) - Number(b.time))) {
          if (dedupPts.length === 0 || Number(p.time) > Number(dedupPts[dedupPts.length - 1].time)) {
            dedupPts.push(p);
          }
        }
        const ws = chart.addLineSeries({
          color,
          lineWidth: 2,
          lineStyle: style,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        ws.setData(dedupPts);
      };
      if (overlays.elliottPrimary) plotWave(elliott.primaryCount, '#D4A843', LineStyle.Solid);
      if (overlays.elliottAlternative) plotWave(elliott.alternativeCount, '#38BDF8', LineStyle.Dashed);
    }

    if (markers.length > 0) {
      markers.sort((a, b) => Number(a.time) - Number(b.time));
      cSeries.setMarkers(markers);
    }

    chart.timeScale().fitContent();
    setScrolledBack(false);

    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (!range) return;
      const total = candleMapRef.current.size;
      setScrolledBack(range.to < total - 3);
    });

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHovered(null);
        return;
      }
      setHovered(candleMapRef.current.get(Number(param.time)) ?? null);
    });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: entry.contentRect.width });
        }
      }
    });
    resizeObserver.observe(el);

    builtSignatureRef.current = buildSignature;

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      mainLineSeriesRef.current = null;
      volumeSeriesRef.current = null;
      lineSeriesRefs.current = {};
    };
    // Rebuild only when structural signature changes, NOT on every incoming live price tick
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildSignature]);

  // Effect 2: Smooth incremental live tick updates (no chart teardown, preserves pan/zoom)
  useEffect(() => {
    const cSeries = candleSeriesRef.current;
    const lSeries = mainLineSeriesRef.current;
    if ((!cSeries && !lSeries) || candles.length === 0 || builtSignatureRef.current !== buildSignature) return;

    const last = candles[candles.length - 1];
    candleMapRef.current.set(last.time, last);

    if (cSeries) {
      cSeries.update({
        time: last.time as Time,
        open: last.open,
        high: last.high,
        low: last.low,
        close: last.close,
      });
    } else if (lSeries) {
      lSeries.update({
        time: last.time as Time,
        value: last.close,
      });
    }

    if (volumeSeriesRef.current) {
      volumeSeriesRef.current.update({
        time: last.time as Time,
        value: last.volume > 0 ? last.volume : Math.max(1, (last.high - last.low) * 100),
        color: last.close >= last.open ? 'rgba(16, 185, 129, 0.28)' : 'rgba(239, 68, 68, 0.28)',
      });
    }

    // Update trailing indicator line points smoothly when available
    if (technical) {
      const updateTail = (id: string, arr: { time: number; value: number }[] | undefined) => {
        const s = lineSeriesRefs.current[id];
        if (!s || !arr || arr.length === 0) return;
        const tail = arr[arr.length - 1];
        try {
          s.update({ time: tail.time as Time, value: tail.value });
        } catch {
          // Ignore out-of-order point during bucket transitions
        }
      };
      if (overlays.ema20) updateTail('ema20', technical.ema20);
      if (overlays.ema50) updateTail('ema50', technical.ema50);
      if (overlays.ema100) updateTail('ema100', technical.ema100);
      if (overlays.ema200) updateTail('ema200', technical.ema200);
      if (overlays.sma) updateTail('sma', technical.sma);
      if (overlays.vwap) updateTail('vwap', technical.vwap);
    }
  }, [candles, technical, overlays, buildSignature]);

  const handleJumpToLive = () => {
    chartRef.current?.timeScale().scrollToRealTime();
    setScrolledBack(false);
  };

  const activeBar = hovered ?? candles[candles.length - 1] ?? null;
  const barUp = activeBar ? activeBar.close >= activeBar.open : true;

  return (
    <div
      className={`relative w-full ${className}`}
      data-testid="candlestick-chart"
      data-live={liveActive ? 'on' : 'off'}
      data-ticks={tickCount}
      dir="ltr"
    >
      {activeBar && (
        <div className="pointer-events-none absolute top-2.5 left-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums bg-[#0E131B]/88 px-2.5 py-1 rounded border border-[#1E2633]">
          {liveActive && (
            <span className="inline-flex items-center gap-1.5 pr-1 border-r border-[#2A3548]">
              <span
                className={`h-2 w-2 rounded-full animate-pulse ${
                  tickDirection === 'down' ? 'bg-[#EF4444]' : 'bg-[#10B981]'
                }`}
                aria-hidden="true"
              />
              <span className="text-[10px] font-sans font-semibold text-[#10B981]">
                {t('chart.liveBadge')}
              </span>
            </span>
          )}
          <span className="text-[#64748B]">
            O <span className="text-[#E6EDF3]">{activeBar.open.toFixed(precision)}</span>
          </span>
          <span className="text-[#64748B]">
            H <span className="text-[#E6EDF3]">{activeBar.high.toFixed(precision)}</span>
          </span>
          <span className="text-[#64748B]">
            L <span className="text-[#E6EDF3]">{activeBar.low.toFixed(precision)}</span>
          </span>
          <span className="text-[#64748B]">
            C{' '}
            <span
              className={`transition-colors duration-300 ${
                barUp ? 'text-[#10B981]' : 'text-[#EF4444]'
              }`}
            >
              {activeBar.close.toFixed(precision)}
            </span>
          </span>
          {activeBar.volume > 0 && (
            <span className="text-[#64748B]">
              Vol <span className="text-[#94A3B8]">{Math.round(activeBar.volume).toLocaleString()}</span>
            </span>
          )}
        </div>
      )}

      {scrolledBack && (
        <button
          type="button"
          onClick={handleJumpToLive}
          className="absolute bottom-9 right-20 z-10 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161D29]/95 hover:bg-[#1E2838] border border-[#D4A843]/45 text-[11px] font-medium text-[#F2CF7E] shadow-lg transition-colors"
        >
          <ArrowRightToLine className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('chart.jumpToLive')}</span>
        </button>
      )}

      <div ref={containerRef} className="w-full" style={{ height }} />
    </div>
  );
}
