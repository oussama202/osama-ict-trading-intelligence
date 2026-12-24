import { useState } from 'react';
import { Download } from 'lucide-react';
import { EquityCurveChart } from '../components/SubCharts';
import { useLanguage } from '../context/LanguageContext';
import { STRATEGY_META, runBacktest } from '../lib/backtest';
import { runIctStrategyBacktest, type IctBacktestConfig, type IctBacktestResult } from '../lib/ictBacktest';
import { ICT_STRATEGY_LIBRARY, type IctStrategyId } from '../lib/ictStrategies';
import type {
  BacktestConfig,
  BacktestResult,
  BacktestStrategyId,
  Candle,
  Timeframe,
} from '../lib/types';

interface Props {
  candles: Candle[];
  timeframe: Timeframe;
  defaultSpread: number;
  defaultCommission: number;
  initialCapital: number;
  precision: number;
}

export function BacktestPage({
  candles,
  timeframe,
  defaultSpread,
  defaultCommission,
  initialCapital,
  precision,
}: Props) {
  const { t, term } = useLanguage();
  const [mode, setMode] = useState<'ict' | 'classic'>('ict');

  // 12 ICT Strategy backtest state
  const [ictCfg, setIctCfg] = useState<IctBacktestConfig>({
    strategyId: 'silver_bullet',
    timeframe,
    initialCapital,
    riskPerTradePct: 1.0,
    stopAtrMultiplier: 1.5,
    takeProfitR: 2.0,
    spreadDollars: defaultSpread,
    commissionPerLot: defaultCommission,
    slippageDollars: 0.1,
  });
  const [ictResult, setIctResult] = useState<IctBacktestResult>(() =>
    runIctStrategyBacktest(candles, {
      strategyId: 'silver_bullet',
      timeframe,
      initialCapital,
      riskPerTradePct: 1.0,
      stopAtrMultiplier: 1.5,
      takeProfitR: 2.0,
      spreadDollars: defaultSpread,
      commissionPerLot: defaultCommission,
      slippageDollars: 0.1,
    }),
  );
  const [ictComparison, setIctComparison] = useState<IctBacktestResult[]>([]);

  // Classic 4 strategy backtest state
  const [config, setConfig] = useState<BacktestConfig>({
    strategy: 'ema_rsi_trend',
    timeframe,
    initialCapital,
    riskPerTradePct: 1.0,
    stopAtrMultiplier: 1.5,
    takeProfitR: 2.0,
    spreadDollars: defaultSpread,
    commissionPerLot: defaultCommission,
    slippageDollars: 0.1,
  });
  const [result, setResult] = useState<BacktestResult>(() => runBacktest(candles, config));
  const [comparison, setComparison] = useState<BacktestResult[]>([]);

  const handleRunIct = () => {
    setIctResult(runIctStrategyBacktest(candles, { ...ictCfg, timeframe }));
  };

  const handleCompareAllIct = () => {
    const rows = ICT_STRATEGY_LIBRARY.map((m) =>
      runIctStrategyBacktest(candles, { ...ictCfg, strategyId: m.id, timeframe }),
    );
    setIctComparison(rows);
  };

  const handleRunClassic = () => {
    setResult(runBacktest(candles, { ...config, timeframe }));
  };

  const handleCompareAllClassic = () => {
    const ids = Object.keys(STRATEGY_META) as BacktestStrategyId[];
    setComparison(ids.map((id) => runBacktest(candles, { ...config, strategy: id, timeframe })));
  };

  const exportCsv = (trades: BacktestResult['trades'], label: string) => {
    const header = 'ID,Direction,Entry,Exit,SL,TP,Lots,GrossPnL,Costs,NetPnL,R,Reason\n';
    const body = trades
      .map(
        (tr) =>
          `${tr.id},${tr.direction},${tr.entryPrice},${tr.exitPrice},${tr.stopLoss},${tr.takeProfit},${tr.lots},${tr.grossPnl},${tr.costs},${tr.netPnl},${tr.rMultiple},${tr.reason}`,
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `osama-backtest-${label}-${timeframe}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeIctName = ICT_STRATEGY_LIBRARY.find((m) => m.id === ictResult.config.strategyId)?.name ?? ictResult.config.strategyId;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#06070A] rounded-lg border border-[#1E2633]">
          <button
            type="button"
            onClick={() => setMode('ict')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              mode === 'ict' ? 'bg-[#D4A843] text-[#06070A]' : 'text-[#8C99AC] hover:text-[#E6EDF3]'
            }`}
          >
            12 ICT Strategies (No Look-Ahead)
          </button>
          <button
            type="button"
            onClick={() => setMode('classic')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              mode === 'classic' ? 'bg-[#D4A843] text-[#06070A]' : 'text-[#8C99AC] hover:text-[#E6EDF3]'
            }`}
          >
            Classic 4 Quantitative
          </button>
        </div>
      </div>

      {mode === 'ict' ? (
        <>
          <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-base font-semibold text-[#F5E6B8]">
                  OSAMA ICT Strategy Backtester (<span dir="ltr">{timeframe}</span>)
                </h1>
                <p className="text-xs text-[#8C99AC] mt-0.5">
                  Strict closed-bar execution at next open ± spread/slippage/commission. Zero look-ahead bias.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCompareAllIct}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[#131720] text-[#E6EDF3] border border-[#232936] hover:bg-[#1C2332]"
                >
                  Compare All 12
                </button>
                <button
                  type="button"
                  onClick={handleRunIct}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#D4A843] text-[#06070A] hover:bg-[#E1B95A]"
                >
                  {t('bt.runBtn')}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 text-xs">
              <label className="col-span-2 block space-y-1">
                <span className="text-[#8C99AC]">ICT Strategy</span>
                <select
                  value={ictCfg.strategyId}
                  onChange={(e) => setIctCfg({ ...ictCfg, strategyId: e.target.value as IctStrategyId })}
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] text-[#E6EDF3]"
                >
                  {ICT_STRATEGY_LIBRARY.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">{t('bt.riskPerTrade')}</span>
                <input
                  type="number"
                  dir="ltr"
                  step={0.1}
                  value={ictCfg.riskPerTradePct}
                  onChange={(e) => setIctCfg({ ...ictCfg, riskPerTradePct: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">{t('bt.stopAtr')}</span>
                <input
                  type="number"
                  dir="ltr"
                  step={0.1}
                  value={ictCfg.stopAtrMultiplier}
                  onChange={(e) => setIctCfg({ ...ictCfg, stopAtrMultiplier: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">{t('bt.tpR')}</span>
                <input
                  type="number"
                  dir="ltr"
                  step={0.1}
                  value={ictCfg.takeProfitR}
                  onChange={(e) => setIctCfg({ ...ictCfg, takeProfitR: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">Spread ($)</span>
                <input
                  type="number"
                  dir="ltr"
                  step={0.05}
                  value={ictCfg.spreadDollars}
                  onChange={(e) => setIctCfg({ ...ictCfg, spreadDollars: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">Slippage ($)</span>
                <input
                  type="number"
                  dir="ltr"
                  step={0.05}
                  value={ictCfg.slippageDollars}
                  onChange={(e) => setIctCfg({ ...ictCfg, slippageDollars: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
                />
              </label>
            </div>
          </section>

          <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {[
              { label: t('bt.netProfit'), value: `$${ictResult.netProfit.toFixed(2)}`, sub: `${ictResult.netReturnPct >= 0 ? '+' : ''}${ictResult.netReturnPct.toFixed(2)}%`, cls: ictResult.netProfit >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]' },
              { label: t('bt.winRate'), value: `${ictResult.winRatePct.toFixed(1)}%`, sub: `${ictResult.wins}W / ${ictResult.losses}L`, cls: 'text-[#E6EDF3]' },
              { label: t('bt.profitFactor'), value: ictResult.profitFactor.toFixed(2), sub: `Exp $${ictResult.expectancy.toFixed(2)}`, cls: ictResult.profitFactor >= 1 ? 'text-[#10B981]' : 'text-[#EF4444]' },
              { label: t('bt.maxDd'), value: `${ictResult.maxDrawdownPct.toFixed(2)}%`, sub: `$${ictResult.maxDrawdownDollars.toFixed(2)}`, cls: 'text-[#F59E0B]' },
              { label: 'Max Streaks', sub: `${ictResult.consecutiveWins}W / ${ictResult.consecutiveLosses}L`, value: `${ictResult.averageR.toFixed(2)}R`, cls: 'text-[#D4A843]' },
              { label: 'Trades / Costs', value: `${ictResult.totalTrades}`, sub: `$${ictResult.totalCosts.toFixed(2)}`, cls: 'text-[#E6EDF3]' },
            ].map((m) => (
              <div key={m.label} className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
                <div className="text-[11px] text-[#64748B]">{m.label}</div>
                <div className={`text-lg font-mono font-semibold tabular-nums mt-1 ${m.cls}`} dir="ltr">{m.value}</div>
                <div className="text-[11px] text-[#8C99AC] font-mono tabular-nums mt-0.5" dir="ltr">{m.sub}</div>
              </div>
            ))}
          </section>

          <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[#E6EDF3]">
              {t('bt.equityCurve')} · {activeIctName}
            </h2>
            <div className="rounded-lg overflow-hidden border border-[#1E2633]" dir="ltr">
              <EquityCurveChart data={ictResult.equityCurve} initialCapital={ictResult.config.initialCapital} height={240} />
            </div>
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5">
              <h2 className="text-sm font-semibold text-[#E6EDF3] mb-3">Session Performance</h2>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#1E2633] text-[#64748B]">
                    <th className="py-2 text-start font-medium">Session</th>
                    <th className="py-2 text-end font-medium">Trades</th>
                    <th className="py-2 text-end font-medium">Win Rate</th>
                    <th className="py-2 text-end font-medium">Net PnL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A202C]">
                  {ictResult.sessionPerformance.map((s) => (
                    <tr key={s.session}>
                      <td className="py-2 font-medium text-[#E6EDF3]">{s.session}</td>
                      <td className="py-2 text-end font-mono text-[#94A3B8]">{s.trades}</td>
                      <td className="py-2 text-end font-mono text-[#D4A843]" dir="ltr">{s.winRatePct.toFixed(1)}%</td>
                      <td className={`py-2 text-end font-mono ${s.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`} dir="ltr">
                        ${s.netPnl.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5">
              <h2 className="text-sm font-semibold text-[#E6EDF3] mb-3">Monthly Performance</h2>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#1E2633] text-[#64748B]">
                    <th className="py-2 text-start font-medium">Month</th>
                    <th className="py-2 text-end font-medium">Trades</th>
                    <th className="py-2 text-end font-medium">Win Rate</th>
                    <th className="py-2 text-end font-medium">Net PnL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A202C]">
                  {ictResult.monthlyPerformance.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-5 text-center text-[#64748B]">No closed trades in range.</td>
                    </tr>
                  ) : (
                    ictResult.monthlyPerformance.map((m) => (
                      <tr key={m.month}>
                        <td className="py-2 font-mono text-[#E6EDF3]">{m.month}</td>
                        <td className="py-2 text-end font-mono text-[#94A3B8]">{m.trades}</td>
                        <td className="py-2 text-end font-mono text-[#D4A843]" dir="ltr">{m.winRatePct.toFixed(1)}%</td>
                        <td className={`py-2 text-end font-mono ${m.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`} dir="ltr">
                          ${m.netPnl.toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </section>
          </div>

          {ictComparison.length > 0 && (
            <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5">
              <h2 className="text-sm font-semibold text-[#E6EDF3] mb-3">All 12 ICT Strategies Comparison</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#1E2633] text-[#64748B]">
                      <th className="py-2 pe-3 text-start font-medium">Strategy</th>
                      <th className="py-2 px-3 text-end font-medium">Trades</th>
                      <th className="py-2 px-3 text-end font-medium">Win Rate</th>
                      <th className="py-2 px-3 text-end font-medium">PF</th>
                      <th className="py-2 px-3 text-end font-medium">Max DD</th>
                      <th className="py-2 px-3 text-end font-medium">Streak W/L</th>
                      <th className="py-2 ps-3 text-end font-medium">Net PnL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A202C]">
                    {ictComparison.map((row) => (
                      <tr key={row.config.strategyId}>
                        <td className="py-2 pe-3 font-medium text-[#E6EDF3]">
                          {ICT_STRATEGY_LIBRARY.find((m) => m.id === row.config.strategyId)?.name ?? row.config.strategyId}
                        </td>
                        <td className="py-2 px-3 text-end font-mono text-[#CBD5E1]">{row.totalTrades}</td>
                        <td className="py-2 px-3 text-end font-mono text-[#CBD5E1]" dir="ltr">{row.winRatePct.toFixed(1)}%</td>
                        <td className="py-2 px-3 text-end font-mono text-[#D4A843]" dir="ltr">{row.profitFactor.toFixed(2)}</td>
                        <td className="py-2 px-3 text-end font-mono text-[#F59E0B]" dir="ltr">{row.maxDrawdownPct.toFixed(2)}%</td>
                        <td className="py-2 px-3 text-end font-mono text-[#94A3B8]" dir="ltr">{row.consecutiveWins}W/{row.consecutiveLosses}L</td>
                        <td className={`py-2 ps-3 text-end font-mono font-medium ${row.netProfit >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`} dir="ltr">
                          ${row.netProfit.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#E6EDF3]">
                {t('bt.ledger')} ({ictResult.trades.length})
              </h2>
              {ictResult.trades.length > 0 && (
                <button
                  type="button"
                  onClick={() => exportCsv(ictResult.trades, ictResult.config.strategyId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#131720] text-[#E6EDF3] border border-[#232936] hover:bg-[#1C2332]"
                >
                  <Download className="h-3.5 w-3.5" /> CSV Report
                </button>
              )}
            </div>
            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#1E2633] text-[#64748B]">
                    <th className="py-2 pe-2 text-start font-medium">#</th>
                    <th className="py-2 px-2 text-start font-medium">Side</th>
                    <th className="py-2 px-2 text-end font-medium">Entry</th>
                    <th className="py-2 px-2 text-end font-medium">Exit</th>
                    <th className="py-2 px-2 text-end font-medium">Lots</th>
                    <th className="py-2 px-2 text-end font-medium">R</th>
                    <th className="py-2 px-2 text-end font-medium">Reason</th>
                    <th className="py-2 ps-2 text-end font-medium">Net PnL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A202C]">
                  {ictResult.trades.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-[#64748B]">{t('bt.noTrades')}</td>
                    </tr>
                  ) : (
                    [...ictResult.trades].reverse().map((tr) => (
                      <tr key={tr.id}>
                        <td className="py-2 pe-2 font-mono text-[#64748B]">{tr.id}</td>
                        <td className={`py-2 px-2 font-medium ${tr.direction === 'LONG' ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>{term(tr.direction)}</td>
                        <td className="py-2 px-2 text-end font-mono tabular-nums text-[#CBD5E1]" dir="ltr">{tr.entryPrice.toFixed(precision)}</td>
                        <td className="py-2 px-2 text-end font-mono tabular-nums text-[#CBD5E1]" dir="ltr">{tr.exitPrice.toFixed(precision)}</td>
                        <td className="py-2 px-2 text-end font-mono tabular-nums text-[#94A3B8]" dir="ltr">{tr.lots.toFixed(2)}</td>
                        <td className="py-2 px-2 text-end font-mono tabular-nums text-[#D4A843]" dir="ltr">{tr.rMultiple.toFixed(2)}R</td>
                        <td className="py-2 px-2 text-end text-[#94A3B8]">{tr.reason}</td>
                        <td className={`py-2 ps-2 text-end font-mono tabular-nums font-medium ${tr.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`} dir="ltr">
                          ${tr.netPnl.toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <>
          <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-base font-semibold text-[#E6EDF3]">
                  {t('bt.title')} (<span dir="ltr">{timeframe}</span>)
                </h1>
                <p className="text-xs text-[#94A3B8] mt-0.5">{t('bt.subtitle')}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCompareAllClassic}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[#131720] text-[#E6EDF3] border border-[#232936]"
                >
                  {t('bt.compareAll')}
                </button>
                <button
                  type="button"
                  onClick={handleRunClassic}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#D4A843] text-[#06070A]"
                >
                  {t('bt.runBtn')}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              <label className="col-span-2 block space-y-1">
                <span className="text-[#94A3B8]">{t('bt.strategy')}</span>
                <select
                  value={config.strategy}
                  onChange={(e) => setConfig({ ...config, strategy: e.target.value as BacktestStrategyId })}
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] text-[#E6EDF3]"
                >
                  {(Object.keys(STRATEGY_META) as BacktestStrategyId[]).map((id) => (
                    <option key={id} value={id}>{STRATEGY_META[id].name}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[#94A3B8]">{t('bt.riskPerTrade')}</span>
                <input
                  type="number"
                  dir="ltr"
                  step={0.1}
                  value={config.riskPerTradePct}
                  onChange={(e) => setConfig({ ...config, riskPerTradePct: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#94A3B8]">{t('bt.stopAtr')}</span>
                <input
                  type="number"
                  dir="ltr"
                  step={0.1}
                  value={config.stopAtrMultiplier}
                  onChange={(e) => setConfig({ ...config, stopAtrMultiplier: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#94A3B8]">{t('bt.tpR')}</span>
                <input
                  type="number"
                  dir="ltr"
                  step={0.1}
                  value={config.takeProfitR}
                  onChange={(e) => setConfig({ ...config, takeProfitR: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#94A3B8]">{t('bt.spread')}</span>
                <input
                  type="number"
                  dir="ltr"
                  step={0.05}
                  value={config.spreadDollars}
                  onChange={(e) => setConfig({ ...config, spreadDollars: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
                />
              </label>
            </div>
          </section>

          <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {[
              { label: t('bt.netProfit'), value: `$${result.netProfit.toFixed(2)}`, sub: `${result.netReturnPct.toFixed(2)}%`, cls: result.netProfit >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]' },
              { label: t('bt.winRate'), value: `${result.winRatePct.toFixed(1)}%`, sub: `${result.wins}W / ${result.losses}L`, cls: 'text-[#E6EDF3]' },
              { label: t('bt.profitFactor'), value: result.profitFactor.toFixed(2), sub: `Exp $${result.expectancy.toFixed(2)}`, cls: result.profitFactor >= 1 ? 'text-[#10B981]' : 'text-[#EF4444]' },
              { label: t('bt.maxDd'), value: `${result.maxDrawdownPct.toFixed(2)}%`, sub: `$${result.maxDrawdownDollars.toFixed(2)}`, cls: 'text-[#F59E0B]' },
              { label: t('bt.avgR'), value: `${result.averageRR.toFixed(2)}R`, sub: `Sharpe ${result.sharpeEstimate.toFixed(2)}`, cls: 'text-[#D4A843]' },
              { label: t('bt.tradesCosts'), value: `${result.totalTrades}`, sub: `$${result.totalCosts.toFixed(2)}`, cls: 'text-[#E6EDF3]' },
            ].map((m) => (
              <div key={m.label} className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
                <div className="text-[11px] text-[#64748B]">{m.label}</div>
                <div className={`text-lg font-mono font-semibold tabular-nums mt-1 ${m.cls}`} dir="ltr">{m.value}</div>
                <div className="text-[11px] text-[#8C99AC] font-mono tabular-nums mt-0.5" dir="ltr">{m.sub}</div>
              </div>
            ))}
          </section>

          <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#E6EDF3]">
                {t('bt.equityCurve')} · {STRATEGY_META[result.config.strategy].name}
              </h2>
              {result.trades.length > 0 && (
                <button
                  type="button"
                  onClick={() => exportCsv(result.trades, result.config.strategy)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#131720] text-[#E6EDF3] border border-[#232936]"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
              )}
            </div>
            <div className="rounded-lg overflow-hidden border border-[#1E2633]" dir="ltr">
              <EquityCurveChart data={result.equityCurve} initialCapital={result.config.initialCapital} height={240} />
            </div>
          </section>

          {comparison.length > 0 && (
            <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#1E2633] text-[#64748B]">
                    <th className="py-2 pe-3 text-start font-medium">{t('bt.strategy')}</th>
                    <th className="py-2 px-3 text-end font-medium">Trades</th>
                    <th className="py-2 px-3 text-end font-medium">Win Rate</th>
                    <th className="py-2 px-3 text-end font-medium">PF</th>
                    <th className="py-2 ps-3 text-end font-medium">Net Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A202C]">
                  {comparison.map((row) => (
                    <tr key={row.config.strategy}>
                      <td className="py-2 pe-3 text-[#E6EDF3]">{STRATEGY_META[row.config.strategy].name}</td>
                      <td className="py-2 px-3 text-end font-mono text-[#CBD5E1]">{row.totalTrades}</td>
                      <td className="py-2 px-3 text-end font-mono text-[#CBD5E1]">{row.winRatePct.toFixed(1)}%</td>
                      <td className="py-2 px-3 text-end font-mono text-[#D4A843]">{row.profitFactor.toFixed(2)}</td>
                      <td className={`py-2 ps-3 text-end font-mono ${row.netProfit >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
                        ${row.netProfit.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
    </div>
  );
}
