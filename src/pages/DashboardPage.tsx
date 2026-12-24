import { AlertTriangle, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Clock } from 'lucide-react';
import { CandlestickChart } from '../components/CandlestickChart';
import { ProvenanceText } from '../components/ProvenanceText';
import { useLanguage } from '../context/LanguageContext';
import type { TranslationKey } from '../i18n/translations';
import type { AdvancedIctAnalysis } from '../lib/ictAdvanced';
import type { IctSessionStatus } from '../lib/ictSessions';
import type { IctStrategyScanResult } from '../lib/ictStrategies';
import type { TickDirection } from '../lib/liveCandle';
import { calculatePositionRisk } from '../lib/risk';
import type {
  AppSettings,
  Candle,
  DataProvenance,
  EconomicEvent,
  MacroTicker,
  MarketQuote,
  MtfRow,
  PageId,
  SmcAnalysis,
  TechnicalSummary,
  Timeframe,
  TradingSignal,
} from '../lib/types';

interface Props {
  quote: MarketQuote | null;
  candles: Candle[];
  provenance: DataProvenance | null;
  timeframe: Timeframe;
  onChangeTimeframe: (tf: Timeframe) => void;
  technical: TechnicalSummary;
  smc: SmcAnalysis;
  adv: AdvancedIctAnalysis;
  sessionClock: string;
  sessionTzLabel: string;
  ictSessions: IctSessionStatus[];
  activeKillZoneName: string | null;
  scanResults: IctStrategyScanResult[];
  signal: TradingSignal;
  mtfRows: MtfRow[];
  macroTickers: MacroTicker[];
  calendarEvents: EconomicEvent[];
  newsBlocked: boolean;
  watchlistCount: number;
  settings: AppSettings;
  precision: number;
  loading: boolean;
  liveActive: boolean;
  tickDirection: TickDirection;
  tickCount: number;
  chartResetKey: number;
  onNavigate: (page: PageId) => void;
}

const TIMEFRAMES: Timeframe[] = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1'];

export function DashboardPage({
  quote,
  candles,
  provenance,
  timeframe,
  onChangeTimeframe,
  technical,
  smc,
  adv,
  sessionClock,
  sessionTzLabel,
  ictSessions,
  activeKillZoneName,
  scanResults,
  signal,
  mtfRows,
  macroTickers,
  calendarEvents,
  newsBlocked,
  watchlistCount,
  settings,
  precision,
  loading,
  liveActive,
  tickDirection,
  tickCount,
  chartResetKey,
  onNavigate,
}: Props) {
  const { t, term, isRtl } = useLanguage();
  const isUp = (quote?.dailyChange ?? 0) >= 0;
  const NavArrow = isRtl ? ArrowLeft : ArrowRight;

  // Deterministic central market bias synthesis from closed technical + SMC + ICT engines
  const votes = [
    technical.latest.trendBias === 'Bullish' ? 1 : technical.latest.trendBias === 'Bearish' ? -1 : 0,
    adv.externalStructureBias === 'Bullish' ? 1 : adv.externalStructureBias === 'Bearish' ? -1 : 0,
    adv.internalStructureBias === 'Bullish' ? 1 : adv.internalStructureBias === 'Bearish' ? -1 : 0,
  ];
  const voteSum = votes.reduce((s, v) => s + v, 0);
  const centralBias: 'BULLISH' | 'BEARISH' | 'NEUTRAL' =
    voteSum >= 2 ? 'BULLISH' : voteSum <= -2 ? 'BEARISH' : 'NEUTRAL';
  const biasReason = `External structure is ${adv.externalStructureBias}, internal structure is ${adv.internalStructureBias}, EMA/momentum trend reads ${technical.latest.trendBias}, and price sits in ${adv.dealingRange.zone} (${adv.dealingRange.positionPct}%).`;

  const actionableSetups = scanResults.filter((r) => r.action === 'BUY' || r.action === 'SELL');
  const pendingSetups = scanResults.filter((r) => r.action === 'WAIT');
  const topSetups = [...scanResults].sort((a, b) => b.score - a.score).slice(0, 4);
  const highImpactEvent = calendarEvents.find((e) => e.impact === 'High' && !e.actual);

  const quickRisk = calculatePositionRisk({
    accountBalance: settings.accountBalance,
    accountCurrency: settings.accountCurrency,
    riskPct: settings.defaultRiskPct,
    entryPrice: signal.action === 'WAIT / NO TRADE' ? (quote?.price ?? 2650) : (signal.entryLow + signal.entryHigh) / 2,
    stopLoss: signal.stopLoss,
    takeProfit: signal.tp2,
    contractSize: settings.contractSize,
    tickSize: settings.tickSize,
    tickValue: settings.tickValue,
    leverage: settings.leverage,
    commissionPerLot: settings.commissionPerLot,
    maxDailyLossPct: settings.maxDailyLossPct,
    maxDrawdownPct: settings.maxDrawdownPct,
  });

  const flashClass =
    tickDirection === 'up'
      ? 'tick-flash-up'
      : tickDirection === 'down'
        ? 'tick-flash-down'
        : '';

  return (
    <div className="space-y-6">
      {provenance?.status === 'simulated' && (
        <div className="rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/8 px-4 py-3 text-xs text-[#FCD34D]">
          {t('dash.simWarning')}
        </div>
      )}

      {newsBlocked && highImpactEvent && (
        <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#FCA5A5] flex items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            High-impact news caution: <strong>{highImpactEvent.title}</strong> ({highImpactEvent.dateUtc} {highImpactEvent.timeUtc} UTC). Actionable ICT signals are gated during the {settings.newsBlockMinutes}m protection window.
          </span>
        </div>
      )}

      {/* Primary Quote Hero Strip */}
      <section className="glass-panel rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#8C99AC]">
              <span className="font-medium text-[#F5E6B8]" dir="ltr">
                {quote?.displayName ?? 'Gold Spot / USD'}
              </span>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <ProvenanceText provenance={quote?.provenance ?? provenance} />
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono text-[#D4A843]" dir="ltr" data-testid="casablanca-clock">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {sessionClock} {sessionTzLabel.includes('Casablanca') ? 'Casablanca' : sessionTzLabel.split(' ')[0]}
              </span>
              {activeKillZoneName && (
                <span className="text-[11px] font-medium text-[#10B981]">
                  · {activeKillZoneName} Active
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-baseline gap-4">
              <div
                key={`${quote?.price ?? 0}-${tickCount}`}
                dir="ltr"
                data-testid="hero-price"
                className={`font-mono text-3xl sm:text-4xl font-semibold tabular-nums text-[#E6EDF3] tracking-tight ${flashClass}`}
              >
                {loading && !quote ? '—' : quote ? quote.price.toFixed(precision) : '—'}
              </div>
              {quote && (
                <div
                  dir="ltr"
                  className={`inline-flex items-center gap-1 font-mono text-sm font-medium tabular-nums ${
                    isUp ? 'text-[#10B981]' : 'text-[#EF4444]'
                  }`}
                >
                  {isUp ? (
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {isUp ? '+' : ''}
                    {quote.dailyChange.toFixed(precision)} ({isUp ? '+' : ''}
                    {quote.dailyChangePct.toFixed(2)}%)
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-x-4 xl:gap-x-6 gap-y-2.5 font-mono tabular-nums text-xs shrink-0">
            <div className="whitespace-nowrap">
              <div className="text-[#64748B] font-sans mb-0.5">{t('dash.bid')}</div>
              <div className="text-[#E6EDF3] font-medium text-sm" dir="ltr">
                {quote ? quote.bid.toFixed(precision) : '—'}
              </div>
            </div>
            <div className="whitespace-nowrap">
              <div className="text-[#64748B] font-sans mb-0.5">{t('dash.ask')}</div>
              <div className="text-[#E6EDF3] font-medium text-sm" dir="ltr">
                {quote ? quote.ask.toFixed(precision) : '—'}
              </div>
            </div>
            <div className="whitespace-nowrap">
              <div className="text-[#64748B] font-sans mb-0.5">{t('dash.spread')}</div>
              <div className="text-[#D4A843] font-medium text-sm" dir="ltr">
                {quote ? `$${quote.spread.toFixed(2)}` : '—'}
              </div>
            </div>
            <div className="whitespace-nowrap">
              <div className="text-[#64748B] font-sans mb-0.5">{t('dash.dailyHL')}</div>
              <div className="text-[#E6EDF3] font-medium text-sm" dir="ltr">
                {quote ? `${quote.dailyHigh.toFixed(precision)} / ${quote.dailyLow.toFixed(precision)}` : '—'}
              </div>
            </div>
            <div className="whitespace-nowrap">
              <div className="text-[#64748B] font-sans mb-0.5">Volatility (ATR)</div>
              <div className="text-[#E6EDF3] font-medium text-sm" dir="ltr">
                {technical.latest.atr !== null ? `$${technical.latest.atr.toFixed(2)}` : '—'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Central OSAMA Market Bias Overview */}
      <section
        className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
        data-testid="market-bias-banner"
      >
        <div className="space-y-1 max-w-3xl">
          <div className="text-[11px] uppercase tracking-[0.08em] text-[#64748B] font-semibold">
            OSAMA Central Market Overview · {timeframe}
          </div>
          <div className="flex flex-wrap items-baseline gap-3">
            <h2
              className={`text-2xl font-semibold tracking-tight ${
                centralBias === 'BULLISH'
                  ? 'text-[#10B981]'
                  : centralBias === 'BEARISH'
                    ? 'text-[#EF4444]'
                    : 'text-[#D4A843]'
              }`}
            >
              {centralBias}
            </h2>
            <span className="text-xs text-[#94A3B8] leading-relaxed" dir="ltr">{biasReason}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-5 font-mono tabular-nums text-xs shrink-0">
          <div>
            <div className="text-[#64748B] font-sans">Active Setups</div>
            <div className="text-lg font-semibold text-[#10B981]">{actionableSetups.length}</div>
          </div>
          <div>
            <div className="text-[#64748B] font-sans">Pending</div>
            <div className="text-lg font-semibold text-[#D4A843]">{pendingSetups.length}</div>
          </div>
          <div>
            <div className="text-[#64748B] font-sans">Watchlist</div>
            <div className="text-lg font-semibold text-[#E6EDF3]">{watchlistCount}</div>
          </div>
        </div>
      </section>

      {/* Macro Cross-Asset Strip */}
      {settings.widgets.showMacroStrip && macroTickers.length > 0 && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {macroTickers.map((tk) => {
            const up = (tk.changePct ?? 0) >= 0;
            return (
              <div
                key={tk.symbol}
                className="bg-[#0D1017] border border-[#1E2633] rounded-xl px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs text-[#8C99AC] truncate" dir="ltr">{tk.label}</div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-[#E6EDF3] mt-0.5" dir="ltr">
                    {tk.price !== null ? tk.price.toFixed(tk.symbol === '^TNX' ? 3 : 2) : t('dash.unavailable')}
                  </div>
                </div>
                {tk.changePct !== null ? (
                  <span
                    dir="ltr"
                    className={`font-mono text-xs tabular-nums shrink-0 ${
                      up ? 'text-[#10B981]' : 'text-[#EF4444]'
                    }`}
                  >
                    {up ? '+' : ''}
                    {tk.changePct.toFixed(2)}%
                  </span>
                ) : (
                  <span className="text-[11px] text-[#64748B] shrink-0">{t('dash.noFeed')}</span>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* Main Split: Live Chart + Active Signal */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <section className="xl:col-span-8 bg-[#0D1017] border border-[#1E2633] rounded-xl p-4 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F5E6B8]">
                <span dir="ltr">{quote?.symbol ?? 'XAUUSD'}</span> {t('dash.marketStructure')}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">{t('dash.chartSubtitle')}</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#06070A] rounded-lg border border-[#1E2633] overflow-x-auto max-w-full" dir="ltr">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => onChangeTimeframe(tf)}
                  className={`px-2 py-1 text-[11px] font-mono font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    timeframe === tf
                      ? 'bg-[#D4A843] text-[#06070A]'
                      : 'text-[#8C99AC] hover:text-[#E6EDF3]'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-[380px] rounded-lg overflow-hidden border border-[#1E2633]">
            {candles.length > 0 ? (
              <CandlestickChart
                candles={candles}
                height={380}
                technical={technical}
                smc={smc}
                overlays={{ ema20: true, ema50: true, vwap: true, smcStructure: true, smcOrderBlocks: true }}
                precision={precision}
                liveActive={liveActive}
                tickDirection={tickDirection}
                tickCount={tickCount}
                resetKey={chartResetKey}
              />
            ) : (
              <div className="h-[380px] flex items-center justify-center text-sm text-[#64748B]">
                {t('chart.loading')}
              </div>
            )}
          </div>
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => onNavigate('live-chart')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D4A843] hover:text-[#E1B95A] transition-colors"
            >
              <span>{t('chart.openFull')}</span>
              <NavArrow className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>

        {settings.widgets.showActiveSignal && (
          <section className="xl:col-span-4 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-[#64748B]">
                    {t('dash.algoSignal')} · <span dir="ltr">{timeframe}</span>
                  </div>
                  <h2
                    className={`mt-1 text-xl font-semibold tracking-tight ${
                      signal.action === 'BUY'
                        ? 'text-[#10B981]'
                        : signal.action === 'SELL'
                          ? 'text-[#EF4444]'
                          : 'text-[#D4A843]'
                    }`}
                  >
                    {term(signal.action)}
                  </h2>
                </div>
                <div className="text-end font-mono tabular-nums">
                  <div className="text-xs text-[#64748B] font-sans">{t('dash.confluence')}</div>
                  <div className="text-lg font-semibold text-[#F5E6B8]" dir="ltr">{signal.confidence}%</div>
                </div>
              </div>

              <p className="text-xs text-[#8C99AC] leading-relaxed" dir="ltr">{signal.rationale}</p>

              <div className="divide-y divide-[#1A202C] border-y border-[#1E2633] text-xs font-mono tabular-nums">
                <div className="py-2 flex justify-between gap-2">
                  <span className="font-sans text-[#64748B]">{t('dash.refZone')}</span>
                  <span className="text-[#E6EDF3]" dir="ltr">
                    {signal.entryLow.toFixed(precision)} – {signal.entryHigh.toFixed(precision)}
                  </span>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <span className="font-sans text-[#64748B]">{t('dash.stopLoss')}</span>
                  <span className="text-[#EF4444]" dir="ltr">{signal.stopLoss.toFixed(precision)}</span>
                </div>
                <div className="py-2 flex items-center justify-between gap-3">
                  <span className="font-sans text-[#64748B] whitespace-nowrap shrink-0">{t('dash.tpLevels')}</span>
                  <span className="text-[#10B981] text-end" dir="ltr">
                    {signal.tp1.toFixed(precision)} / {signal.tp2.toFixed(precision)} / {signal.tp3.toFixed(precision)}
                  </span>
                </div>
                <div className="py-2 flex items-center justify-between gap-3">
                  <span className="font-sans text-[#64748B] whitespace-nowrap shrink-0">OTE (70.5%)</span>
                  <span className="text-[#D4A843]" dir="ltr">
                    {adv.ote.fib705.toFixed(precision)} {adv.ote.inOteZone ? '(IN)' : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onNavigate('scanner')}
                className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg bg-[#D4A843] text-[#06070A] hover:bg-[#E1B95A] transition-colors"
              >
                Open 12-Strategy ICT Scanner
              </button>
              <button
                type="button"
                onClick={() => onNavigate('ai-analyst')}
                className="w-full py-2 px-4 text-xs font-medium rounded-lg bg-[#131720] text-[#E6EDF3] hover:bg-[#1C2332] border border-[#232936] transition-colors"
              >
                {t('dash.runAiBrief')}
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Top Scanned ICT Setups Strip */}
      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#F5E6B8]">Top ICT Strategy Signals ({timeframe})</h2>
          <button
            type="button"
            onClick={() => onNavigate('signals')}
            className="text-xs text-[#D4A843] hover:text-[#E1B95A]"
          >
            View Trade Cards
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {topSetups.map((res) => (
            <button
              key={res.strategyId}
              type="button"
              onClick={() => onNavigate('signals')}
              className="text-start bg-[#06070A] border border-[#1E2633] hover:border-[#D4A843]/40 rounded-lg p-3.5 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#E6EDF3] truncate">{res.strategyName}</span>
                <span className="font-mono text-[#D4A843] shrink-0" dir="ltr">{res.score}</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span
                  className={
                    res.action === 'BUY'
                      ? 'text-[#10B981] font-semibold'
                      : res.action === 'SELL'
                        ? 'text-[#EF4444] font-semibold'
                        : 'text-[#8C99AC]'
                  }
                >
                  {res.action}
                </span>
                <span className="text-[#64748B] truncate">{res.lifecycle}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* DST-Aware Sessions (Casablanca default) & Multi-Timeframe Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {settings.widgets.showSessions && (
          <section className="xl:col-span-5 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-[#F5E6B8]">ICT Sessions ({sessionTzLabel})</h2>
              <button
                type="button"
                onClick={() => onNavigate('liquidity')}
                className="text-xs text-[#D4A843] hover:text-[#E1B95A]"
              >
                Liquidity Map
              </button>
            </div>
            <div className="divide-y divide-[#1A202C]">
              {ictSessions.map((s) => (
                <div key={s.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-medium text-[#E6EDF3]">{s.name}</span>
                      <span className="text-[#475569]">·</span>
                      <span className="font-mono text-[#D4A843]" dir="ltr">{s.localRangeLabel}</span>
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">
                      {s.high !== null && s.low !== null ? `H ${s.high.toFixed(precision)} / L ${s.low.toFixed(precision)} · Sweep: ${s.liquiditySwept}` : s.description}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${
                      s.active ? 'text-[#10B981]' : 'text-[#64748B]'
                    }`}
                  >
                    {s.active ? `${t('dash.active')} · ${s.volatility}` : t('dash.closed')}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {settings.widgets.showMtfMatrix && (
          <section className="xl:col-span-7 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 overflow-hidden">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-[#E6EDF3]">{t('dash.mtfTitle')}</h2>
              <span className="text-xs text-[#64748B]">{t('dash.mtfSubtitle')}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#1E2633] text-[#64748B]">
                    <th className="py-2 pe-3 font-medium text-start">{t('dash.colTf')}</th>
                    <th className="py-2 px-3 font-medium text-start">{t('dash.colRole')}</th>
                    <th className="py-2 px-3 font-medium text-start">{t('dash.colTrend')}</th>
                    <th className="py-2 px-3 font-medium text-start">{t('dash.colStructure')}</th>
                    <th className="py-2 px-3 font-medium text-end">RSI(14)</th>
                    <th className="py-2 ps-3 font-medium text-end">{t('dash.colSignal')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A202C]">
                  {mtfRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-[#64748B]">
                        {t('dash.computingMtf')}
                      </td>
                    </tr>
                  ) : (
                    mtfRows.map((row) => (
                      <tr
                        key={row.timeframe}
                        onClick={() => onChangeTimeframe(row.timeframe)}
                        className="hover:bg-[#131720] cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 pe-3 font-mono font-semibold text-[#E6EDF3]" dir="ltr">
                          {row.timeframe}
                        </td>
                        <td className="py-2.5 px-3 text-[#8C99AC] whitespace-nowrap">
                          {t(`role.${row.role}` as TranslationKey)}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-medium ${
                            row.bias === 'Bullish'
                              ? 'text-[#10B981]'
                              : row.bias === 'Bearish'
                                ? 'text-[#EF4444]'
                                : 'text-[#8C99AC]'
                          }`}
                        >
                          {term(row.bias)}
                        </td>
                        <td className="py-2.5 px-3 text-[#CBD5E1]">{term(row.structure)}</td>
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#E6EDF3]" dir="ltr">
                          {row.rsi !== null ? row.rsi.toFixed(1) : '—'}
                        </td>
                        <td
                          className={`py-2.5 ps-3 text-end font-mono font-medium whitespace-nowrap ${
                            row.signal === 'BUY'
                              ? 'text-[#10B981]'
                              : row.signal === 'SELL'
                                ? 'text-[#EF4444]'
                                : 'text-[#D4A843]'
                          }`}
                        >
                          {row.signal === 'WAIT / NO TRADE' ? term('WAIT') : term(row.signal)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {/* Bottom Row: Quick Risk + Macro Calendar Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {settings.widgets.showQuickRisk && (
          <section className="xl:col-span-5 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-[#E6EDF3]">{t('dash.quickRiskTitle')}</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('risk')}
                  className="text-xs text-[#D4A843] hover:text-[#E1B95A]"
                >
                  {t('dash.openCalc')}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-4 text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[#64748B] font-sans">{t('dash.accountBalance')}</div>
                  <div className="text-base font-semibold text-[#E6EDF3] mt-0.5" dir="ltr">
                    {settings.accountCurrency} {settings.accountBalance.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B] font-sans">{t('dash.riskAlloc')}</div>
                  <div className="text-base font-semibold text-[#D4A843] mt-0.5" dir="ltr">
                    {settings.defaultRiskPct}% ({settings.accountCurrency} {quickRisk.maxFinancialRisk.toFixed(2)})
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B] font-sans">
                    {t('dash.suggestedLots')} (<span dir="ltr">{timeframe}</span>)
                  </div>
                  <div className="text-base font-semibold text-[#E6EDF3] mt-0.5" dir="ltr">
                    {quickRisk.recommendedLots.toFixed(2)} {t('risk.lots')}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B] font-sans">{t('dash.estRR')}</div>
                  <div className="text-base font-semibold text-[#10B981] mt-0.5" dir="ltr">
                    1:{quickRisk.riskRewardRatio.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-[#64748B] mt-4">
              {t('dash.contractFoot', { size: settings.contractSize, pct: settings.maxDailyLossPct })}
            </p>
          </section>
        )}

        {settings.widgets.showMacroCalendar && (
          <section className="xl:col-span-7 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-[#E6EDF3]">{t('dash.catalystsTitle')}</h2>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs text-[#D4A843] hover:text-[#E1B95A]"
              >
                {t('dash.fullCalendar')}
              </button>
            </div>
            <div className="divide-y divide-[#1A202C]">
              {calendarEvents.slice(0, 4).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <div className="text-[#E6EDF3] font-medium truncate">{ev.title}</div>
                    <div className="text-[11px] text-[#64748B] mt-0.5">
                      <span dir="ltr">{ev.dateUtc} · {ev.timeUtc}</span> · {ev.goldImpactBias}
                    </div>
                  </div>
                  <div className="text-end font-mono tabular-nums shrink-0">
                    <div className="text-[#94A3B8]">
                      {t('dash.forecast')} <span dir="ltr">{ev.forecast}</span>
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {t('dash.prior')} <span dir="ltr">{ev.previous}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
