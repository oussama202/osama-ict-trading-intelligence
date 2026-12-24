import { useEffect, useRef } from 'react';
import { ColorType, LineStyle, createChart, type Time } from 'lightweight-charts';
import type { MacdPoint, TimeValue } from '../lib/types';

export function RsiChart({ data, height = 160 }: { data: TimeValue[]; height?: number }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || data.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth || 600,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#0E131B' },
        textColor: '#94A3B8',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: 'rgba(30, 38, 51, 0.5)' },
        horzLines: { color: 'rgba(30, 38, 51, 0.5)' },
      },
      rightPriceScale: { borderColor: '#1E2633' },
      timeScale: { borderColor: '#1E2633', timeVisible: true },
    });

    const series = chart.addLineSeries({
      color: '#D4A843',
      lineWidth: 2,
      priceFormat: { type: 'price', precision: 1, minMove: 0.1 },
    });
    series.setData(data.map((d) => ({ time: d.time as Time, value: d.value })));
    series.createPriceLine({ price: 70, color: 'rgba(239,68,68,0.6)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'OB 70' });
    series.createPriceLine({ price: 50, color: 'rgba(148,163,184,0.35)', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: '' });
    series.createPriceLine({ price: 30, color: 'rgba(16,185,129,0.6)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'OS 30' });
    chart.timeScale().fitContent();

    const ro = new ResizeObserver((entries) => {
      for (const e of entries) if (e.contentRect.width > 0) chart.applyOptions({ width: e.contentRect.width });
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [data, height]);

  return <div ref={ref} className="w-full" style={{ height }} />;
}

export function MacdChart({ data, height = 160 }: { data: MacdPoint[]; height?: number }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || data.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth || 600,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#0E131B' },
        textColor: '#94A3B8',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: 'rgba(30, 38, 51, 0.5)' },
        horzLines: { color: 'rgba(30, 38, 51, 0.5)' },
      },
      rightPriceScale: { borderColor: '#1E2633' },
      timeScale: { borderColor: '#1E2633', timeVisible: true },
    });

    const hist = chart.addHistogramSeries({ priceLineVisible: false });
    hist.setData(
      data.map((d) => ({
        time: d.time as Time,
        value: d.histogram,
        color: d.histogram >= 0 ? 'rgba(16,185,129,0.55)' : 'rgba(239,68,68,0.55)',
      })),
    );
    const macdLine = chart.addLineSeries({ color: '#38BDF8', lineWidth: 2, priceLineVisible: false });
    macdLine.setData(data.map((d) => ({ time: d.time as Time, value: d.macd })));
    const sigLine = chart.addLineSeries({ color: '#F59E0B', lineWidth: 1, priceLineVisible: false });
    sigLine.setData(data.map((d) => ({ time: d.time as Time, value: d.signal })));
    chart.timeScale().fitContent();

    const ro = new ResizeObserver((entries) => {
      for (const e of entries) if (e.contentRect.width > 0) chart.applyOptions({ width: e.contentRect.width });
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [data, height]);

  return <div ref={ref} className="w-full" style={{ height }} />;
}

export function EquityCurveChart({
  data,
  initialCapital,
  height = 240,
}: {
  data: TimeValue[];
  initialCapital: number;
  height?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || data.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth || 600,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#0E131B' },
        textColor: '#94A3B8',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(30, 38, 51, 0.5)' },
        horzLines: { color: 'rgba(30, 38, 51, 0.5)' },
      },
      rightPriceScale: { borderColor: '#1E2633' },
      timeScale: { borderColor: '#1E2633', timeVisible: true },
    });

    const deduped: TimeValue[] = [];
    for (const p of [...data].sort((a, b) => a.time - b.time)) {
      if (deduped.length === 0 || p.time > deduped[deduped.length - 1].time) deduped.push(p);
      else deduped[deduped.length - 1] = p;
    }

    const lastVal = deduped[deduped.length - 1]?.value ?? initialCapital;
    const isProfit = lastVal >= initialCapital;

    const area = chart.addAreaSeries({
      lineColor: isProfit ? '#10B981' : '#EF4444',
      topColor: isProfit ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.25)',
      bottomColor: isProfit ? 'rgba(16, 185, 129, 0.01)' : 'rgba(239, 68, 68, 0.01)',
      lineWidth: 2,
      priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
    });
    area.setData(deduped.map((d) => ({ time: d.time as Time, value: d.value })));
    area.createPriceLine({
      price: initialCapital,
      color: 'rgba(148,163,184,0.45)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: 'Start',
    });
    chart.timeScale().fitContent();

    const ro = new ResizeObserver((entries) => {
      for (const e of entries) if (e.contentRect.width > 0) chart.applyOptions({ width: e.contentRect.width });
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [data, initialCapital, height]);

  return <div ref={ref} className="w-full" style={{ height }} />;
}
