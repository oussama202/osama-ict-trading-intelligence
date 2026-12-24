import { useEffect, useState } from 'react';
import { CandlestickChart as CandlesIcon, Maximize2, Minimize2, Target, TrendingUp } from 'lucide-react';
import {
  CandlestickChart,
  type ChartOverlays,
  type ChartTradeLines,
} from '../components/CandlestickChart';
import { ProvenanceText } from '../components/ProvenanceText';
import { useLanguage } from '../context/LanguageContext';
import type { StreamTransport } from '../hooks/useMarketData';
import type { ConnectionState, TickDirection } from '../lib/liveCandle';
import type {
  Candle,
  DataProvenance,
  ElliottWaveAnalysis,
  IctAnalysis,
  SmcAnalysis,
  SymbolId,
  TechnicalSummary,
  Timeframe,
} from '../lib/types';

interface Props {
  symbol: SymbolId;
  timeframe: Timeframe;
  onChangeTimeframe: (tf: Timeframe) => void;
  candles: Candle[];
  provenance: DataProvenance | null;
  technical: TechnicalSummary;
  smc: SmcAnalysis;
  ict: IctAnalysis;
  elliott: ElliottWaveAnalysis;
  precision: number;
  liveActive: boolean;
  streamConnected: boolean;
  connectionState?: ConnectionState;
  transport?: StreamTransport;
  lastTickAt?: string | null;
  tradeLines?: ChartTradeLines | null;
  tickDirection: TickDirection;
  tickCount: number;
  chartResetKey: number;
  onToggleLive: () => void;
}

const TIMEFRAMES: Timeframe[] = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1'];

const OVERLAY_OPTIONS: { key: keyof ChartOverlays; label: string }[] = [
  { key: 'ema20', label: 'EMA 20' },
  { key: 'ema50', label: 'EMA 50' },
  { key: 'ema100', label: 'EMA 100' },
  { key: 'ema200', label: 'EMA 200' },
  { key: 'sma', label: 'SMA' },
  { key: 'bollinger', label: 'Bollinger' },
  { key: 'ichimoku', label: 'Ichimoku' },
  { key: 'vwap', label: 'VWAP' },
  { key: 'fibs', label: 'Fibonacci' },
  { key: 'smcStructure', label: 'BOS / CHoCH' },
  { key: 'smcOrderBlocks', label: 'Order Blocks' },
  { key: 'smcFvg', label: 'FVG' },
  { key: 'smcLiquidity', label: 'BSL / SSL' },
  { key: 'smcPremiumDiscount', label: 'Prem / Disc' },
  { key: 'ictLevels', label: 'PDH / PDL' },
  { key: 'ictAsian', label: 'Asian Range' },
  { key: 'ictOte', label: 'ICT OTE' },
  { key: 'elliottPrimary', label: 'EW 1–5' },
  { key: 'elliottAlternative', label: 'EW A–B–C' },
];

export function LiveChartPage({
  symbol,
  timeframe,
  onChangeTimeframe,
  candles,
  provenance,
  technical,
  smc,
  ict,
  elliott,
  precision,
  liveActive,
  streamConnected,
  connectionState = 'RECONNECTING',
  transport = 'ws',
  lastTickAt = null,
  tradeLines = null,
  tickDirection,
  tickCount,
  chartResetKey,
  onToggleLive,
}: Props) {
  const { t, term } = useLanguage();
  const [overlays, setOverlays] = useState<ChartOverlays>({
    ema20: true,
    ema50: true,
    vwap: true,
    smcStructure: true,
    smcOrderBlocks: true,
    ictLevels: true,
  });
  const [showVolume, setShowVolume] = useState(true);
  const [chartMode, setChartMode] = useState<'candles' | 'line'>('candles');
  const [showTradeLines, setShowTradeLines] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);

  const toggleOverlay = (key: keyof ChartOverlays) => {
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && fullscreen) setFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen]);

  const statusTone =
    connectionState === 'LIVE'
      ? 'text-[#10B981]'
      : connectionState === 'DELAYED'
        ? 'text-[#F2CF7E]'
        : connectionState === 'RECONNECTING'
          ? 'text-[#FBBF24]'
          : connectionState === 'MARKET CLOSED'
            ? 'text-[#94A3B8]'
            : 'text-[#FCA5A5]';

  const chartHeight = fullscreen ? Math.max(480, window.innerHeight - 140) : 560;

  return (
    <div className={fullscreen ? 'fixed inset-0 z-50 bg-[#06070A] p-3 sm:p-4 overflow-auto space-y-3' : 'space-y-4'}>
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-[#11161F] border border-[#1E2633] rounded-xl p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="text-base font-semibold text-[#E6EDF3]">
              {t('liveChart.title', { symbol })}
            </h1>
            <span className="text-[#475569]">·</span>
            <ProvenanceText provenance={provenance} />
            <span className={`inline-flex items-center gap-1.5 text-[11px] font-mono ${statusTone}`}>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connectionState === 'LIVE'
                    ? 'bg-[#10B981] animate-pulse'
                    : connectionState === 'RECONNECTING'
                      ? 'bg-[#F59E0B] animate-pulse'
                      : connectionState === 'DELAYED'
                        ? 'bg-[#D4A843]'
                        : connectionState === 'MARKET CLOSED'
                          ? 'bg-[#64748B]'
                          : 'bg-[#EF4444]'
                }`}
                aria-hidden="true"
              />
              {connectionState}
              {transport !== 'none' ? ` · ${transport.toUpperCase()}` : ''}
              {liveActive && streamConnected ? ` · ${tickCount} ${t('chart.ticks')}` : ''}
            </span>
          </div>
          <div className="text-xs text-[#64748B] font-mono tabular-nums">
            {t('liveChart.trend')}: <span className="text-[#E6EDF3] font-sans">{term(technical.latest.trendBias)}</span> ·{' '}
            {t('liveChart.smc')}: <span className="text-[#E6EDF3] font-sans">{term(smc.bias)}</span> ·{' '}
            {t('liveChart.zone')}: <span className="text-[#D4A843] font-sans">{term(smc.dealingRange.zone)}</span> ·{' '}
            {t('liveChart.atr')}:{' '}
            <span className="text-[#E6EDF3]" dir="ltr">{technical.latest.atr?.toFixed(precision) ?? '—'}</span>
            {lastTickAt && (
              <>
                {' '}· <span className="text-[#94A3B8]">{lastTickAt.slice(11, 19)}Z</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#0B0E14] rounded-lg border border-[#1E2633]" dir="ltr">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onChangeTimeframe(tf)}
                className={`px-2.5 py-1 text-xs font-mono font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  timeframe === tf
                    ? 'bg-[#D4A843] text-[#0B0E14]'
                    : 'text-[#94A3B8] hover:text-[#E6EDF3]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Candles vs Line chart mode */}
          <div className="flex items-center gap-1 p-1 bg-[#0B0E14] rounded-lg border border-[#1E2633]" dir="ltr">
            <button
              type="button"
              data-testid="chart-mode-candles"
              onClick={() => setChartMode('candles')}
              aria-label="Candlestick mode"
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors ${
                chartMode === 'candles' ? 'bg-[#161D29] text-[#F2CF7E]' : 'text-[#8C99AC] hover:text-[#E6EDF3]'
              }`}
            >
              <CandlesIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Candles</span>
            </button>
            <button
              type="button"
              data-testid="chart-mode-line"
              onClick={() => setChartMode('line')}
              aria-label="Line mode"
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors ${
                chartMode === 'line' ? 'bg-[#161D29] text-[#F2CF7E]' : 'text-[#8C99AC] hover:text-[#E6EDF3]'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Line</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleLive}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              liveActive
                ? 'bg-[#10B981]/12 text-[#10B981] border-[#10B981]/40'
                : 'bg-[#0B0E14] text-[#94A3B8] border-[#1E2633]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                liveActive ? 'bg-[#10B981] animate-pulse' : 'bg-[#64748B]'
              }`}
              aria-hidden="true"
            />
            <span>{liveActive ? t('liveChart.liveMove') : t('liveChart.pausedMove')}</span>
          </button>

          <button
            type="button"
            data-testid="trade-lines-toggle"
            onClick={() => setShowTradeLines((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              showTradeLines
                ? 'bg-[#D4A843]/15 text-[#F2CF7E] border-[#D4A843]/45'
                : 'bg-[#0B0E14] text-[#94A3B8] border-[#1E2633]'
            }`}
          >
            <Target className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Entry / SL / TP</span>
          </button>

          <button
            type="button"
            onClick={() => setShowVolume((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              showVolume
                ? 'bg-[#161D29] text-[#E6EDF3] border-[#D4A843]/40'
                : 'bg-[#0B0E14] text-[#94A3B8] border-[#1E2633]'
            }`}
          >
            {t('chart.volume')}
          </button>

          <button
            type="button"
            data-testid="chart-fullscreen-toggle"
            onClick={() => setFullscreen((v) => !v)}
            aria-label={fullscreen ? 'Exit full screen' : 'Full screen chart'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0B0E14] hover:bg-[#161D29] text-[#E6EDF3] border border-[#1E2633] transition-colors whitespace-nowrap"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5 text-[#D4A843]" /> : <Maximize2 className="h-3.5 w-3.5 text-[#D4A843]" />}
            <span className="hidden sm:inline">{fullscreen ? 'Exit Full' : 'Full Screen'}</span>
          </button>
        </div>
      </div>

      {/* Overlay Toggles Toolbar */}
      <div className="bg-[#11161F] border border-[#1E2633] rounded-xl p-3 flex flex-wrap gap-1.5" dir="ltr">
        {OVERLAY_OPTIONS.map((opt) => {
          const active = Boolean(overlays[opt.key]);
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => toggleOverlay(opt.key)}
              className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#D4A843]/15 text-[#F2CF7E] border-[#D4A843]/45'
                  : 'bg-[#0B0E14] text-[#94A3B8] border-[#1E2633] hover:text-[#E6EDF3]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="bg-[#11161F] border border-[#1E2633] rounded-xl overflow-hidden">
        {candles.length > 0 ? (
          <CandlestickChart
            candles={candles}
            height={chartHeight}
            chartMode={chartMode}
            tradeLines={showTradeLines ? tradeLines : null}
            technical={technical}
            smc={smc}
            ict={ict}
            elliott={elliott}
            overlays={overlays}
            showVolume={showVolume}
            precision={precision}
            liveActive={liveActive && streamConnected}
            tickDirection={tickDirection}
            tickCount={tickCount}
            resetKey={chartResetKey}
          />
        ) : (
          <div className="h-[560px] flex items-center justify-center text-sm text-[#64748B]">
            {t('chart.loadingHist')}
          </div>
        )}
      </div>
    </div>
  );
}
