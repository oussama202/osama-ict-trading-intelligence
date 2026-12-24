import { useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, Copy, Check, Eye } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type { IctStrategyScanResult } from '../lib/ictStrategies';
import { generateTradingSignal } from '../lib/signals';
import type { Candle, DataProvenance, SymbolId, Timeframe, TradingSignal } from '../lib/types';

interface Props {
  symbol: SymbolId;
  activeTimeframe: Timeframe;
  activeSignal: TradingSignal;
  scanResults: IctStrategyScanResult[];
  candlesByTf: Partial<Record<Timeframe, { candles: Candle[]; provenance: DataProvenance }>>;
  precision: number;
  watchlist: string[];
  onToggleWatchlist: (tradeId: string) => void;
  onViewOnChart: () => void;
  onSendToRisk: (signal: TradingSignal) => void;
  onLogToJournal: (signal: TradingSignal) => void;
  onSendIctToRisk: (res: IctStrategyScanResult) => void;
  onLogIctToJournal: (res: IctStrategyScanResult) => void;
}

const SIGNAL_TFS: Timeframe[] = ['M5', 'M15', 'H1', 'H4', 'D1'];

export function SignalsPage({
  symbol,
  activeTimeframe,
  activeSignal,
  scanResults,
  candlesByTf,
  precision,
  watchlist,
  onToggleWatchlist,
  onViewOnChart,
  onSendToRisk,
  onLogToJournal,
  onSendIctToRisk,
  onLogIctToJournal,
}: Props) {
  const { t, term } = useLanguage();
  const [viewMode, setViewMode] = useState<'ict' | 'mtf'>('ict');
  const [filterMode, setFilterMode] = useState<'all' | 'actionable' | 'watchlist'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const allSignals = useMemo(() => {
    const list: TradingSignal[] = [];
    for (const tf of SIGNAL_TFS) {
      if (tf === activeTimeframe) {
        list.push(activeSignal);
        continue;
      }
      const entry = candlesByTf[tf];
      if (entry && entry.candles.length >= 20) {
        list.push(generateTradingSignal(symbol, tf, entry.candles, entry.provenance));
      }
    }
    return list;
  }, [symbol, activeTimeframe, activeSignal, candlesByTf]);

  const filteredIct = useMemo(() => {
    if (filterMode === 'actionable') {
      return scanResults.filter((r) => r.score >= 75 && (r.action === 'BUY' || r.action === 'SELL'));
    }
    if (filterMode === 'watchlist') {
      return scanResults.filter((r) => watchlist.includes(r.tradeId));
    }
    return [...scanResults].sort((a, b) => b.score - a.score);
  }, [scanResults, filterMode, watchlist]);

  const copyLevels = async (res: IctStrategyScanResult) => {
    const text = [
      `OSAMA ICT Signal — ${res.tradeId}`,
      `${res.symbol} ${res.timeframe} | ${res.strategyName}`,
      `Action: ${res.action} | Score: ${res.score}/100 (${res.scoreCategory})`,
      `Session: ${res.sessionLabel}`,
      `Entry Zone: ${res.entryLow.toFixed(precision)} – ${res.entryHigh.toFixed(precision)}`,
      `Stop Loss: ${res.stopLoss.toFixed(precision)}`,
      `TP1: ${res.tp1.toFixed(precision)} | TP2: ${res.tp2.toFixed(precision)} | TP3: ${res.tp3.toFixed(precision)}`,
      `R:R: 1:${res.riskReward}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback ignored in restricted frames
    }
    setCopiedId(res.tradeId);
    window.setTimeout(() => setCopiedId((prev) => (prev === res.tradeId ? null : prev)), 2000);
  };

  const actionableCount = scanResults.filter((r) => r.score >= 75 && (r.action === 'BUY' || r.action === 'SELL')).length;

  return (
    <div className="space-y-6">
      <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-base font-semibold text-[#F5E6B8]">{t('sig.title')}</h1>
          <p className="text-xs text-[#8C99AC] mt-1">
            OSAMA institutional Trade Cards scored 0–100 on closed candles only. Setups below 75/100 or missing mandatory rules never emit BUY/SELL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#06070A] rounded-lg border border-[#1E2633]">
            <button
              type="button"
              onClick={() => setViewMode('ict')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                viewMode === 'ict' ? 'bg-[#D4A843] text-[#06070A]' : 'text-[#8C99AC] hover:text-[#E6EDF3]'
              }`}
            >
              ICT Trade Cards ({scanResults.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('mtf')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                viewMode === 'mtf' ? 'bg-[#D4A843] text-[#06070A]' : 'text-[#8C99AC] hover:text-[#E6EDF3]'
              }`}
            >
              Classic MTF ({allSignals.length})
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'ict' ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All 12 Modules (${scanResults.length})` },
                { id: 'actionable', label: `Actionable ≥75 (${actionableCount})` },
                { id: 'watchlist', label: `Watchlist (${watchlist.length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  filterMode === f.id
                    ? 'bg-[#D4A843]/15 border-[#D4A843]/40 text-[#F2CF7E]'
                    : 'bg-[#0D1017] border-[#1E2633] text-[#8C99AC] hover:text-[#E6EDF3]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredIct.length === 0 ? (
            <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-10 text-center text-xs text-[#8C99AC]">
              {filterMode === 'actionable'
                ? 'No ICT strategy currently meets the ≥75/100 confluence threshold and all mandatory rules on closed bars. Stand aside and preserve capital.'
                : 'Your watchlist is empty. Bookmark any Trade Card to track it here.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5" data-testid="trade-cards-grid">
              {filteredIct.map((res) => {
                const isSaved = watchlist.includes(res.tradeId);
                const isCopied = copiedId === res.tradeId;
                const actionCls =
                  res.action === 'BUY'
                    ? 'text-[#10B981]'
                    : res.action === 'SELL'
                      ? 'text-[#EF4444]'
                      : res.action === 'WAIT'
                        ? 'text-[#D4A843]'
                        : 'text-[#8C99AC]';

                return (
                  <article
                    key={res.tradeId}
                    className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#64748B]" dir="ltr">
                            <span className="text-[#D4A843]">{res.tradeId}</span>
                            <span>·</span>
                            <span>{res.symbol} {res.timeframe}</span>
                            <span>·</span>
                            <span>{res.dataStatus}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2.5 mt-1">
                            <h2 className={`text-xl font-semibold ${actionCls}`}>{res.action}</h2>
                            <span className="text-xs font-medium text-[#E6EDF3]">{res.strategyName}</span>
                            {res.isCountertrend && (
                              <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/30">
                                Countertrend
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-end font-mono tabular-nums shrink-0">
                          <div className="text-[11px] font-sans text-[#64748B]">Score</div>
                          <div className="text-xl font-semibold text-[#F5E6B8]" dir="ltr">{res.score}/100</div>
                          <div className="text-[10px] text-[#8C99AC]">{res.lifecycle}</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 bg-[#06070A] border border-[#1E2633] rounded-lg p-3 text-xs font-mono tabular-nums">
                        <div className="sm:col-span-4">
                          <div className="text-[10px] font-sans text-[#64748B]">Entry Zone</div>
                          <div className="text-[#E6EDF3] mt-0.5 whitespace-nowrap" dir="ltr">
                            {res.entryLow.toFixed(precision)}–{res.entryHigh.toFixed(precision)}
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <div className="text-[10px] font-sans text-[#64748B]">Stop Loss</div>
                          <div className="text-[#EF4444] mt-0.5 whitespace-nowrap" dir="ltr">{res.stopLoss.toFixed(precision)}</div>
                        </div>
                        <div className="sm:col-span-2">
                          <div className="text-[10px] font-sans text-[#64748B]">R:R (TP2)</div>
                          <div className="text-[#D4A843] mt-0.5 whitespace-nowrap" dir="ltr">1:{res.riskReward}</div>
                        </div>
                        <div className="col-span-2 sm:col-span-4">
                          <div className="text-[10px] font-sans text-[#64748B]">TP1 / TP2 / TP3</div>
                          <div className="text-[#10B981] mt-0.5 text-[11px] flex flex-wrap gap-x-2" dir="ltr">
                            <span>{res.tp1.toFixed(precision)}</span>
                            <span>{res.tp2.toFixed(precision)}</span>
                            <span>{res.tp3.toFixed(precision)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <div className="bg-[#131720]/70 border border-[#1A202C] rounded px-2.5 py-1.5">
                          <span className="text-[#64748B] block text-[10px]">Session</span>
                          <span className="text-[#CBD5E1] truncate block">{res.sessionLabel}</span>
                        </div>
                        <div className="bg-[#131720]/70 border border-[#1A202C] rounded px-2.5 py-1.5">
                          <span className="text-[#64748B] block text-[10px]">Liquidity</span>
                          <span className="text-[#CBD5E1] truncate block" dir="ltr">{res.liquidityLevel}</span>
                        </div>
                        <div className="bg-[#131720]/70 border border-[#1A202C] rounded px-2.5 py-1.5">
                          <span className="text-[#64748B] block text-[10px]">FVG / OB</span>
                          <span className="text-[#CBD5E1] truncate block" dir="ltr">
                            {res.fvgZone !== '—' ? res.fvgZone : res.orderBlockZone}
                          </span>
                        </div>
                        <div className="bg-[#131720]/70 border border-[#1A202C] rounded px-2.5 py-1.5">
                          <span className="text-[#64748B] block text-[10px]">HTF Bias</span>
                          <span className="text-[#F2CF7E] font-medium block">{res.htfBias}</span>
                        </div>
                      </div>

                      <p className="text-xs text-[#CBD5E1] leading-relaxed" dir="ltr">{res.explanation}</p>

                      {/* Transparent 0–100 Rule Score Breakdown */}
                      <div className="space-y-1.5 pt-1 border-t border-[#1A202C]">
                        {res.scoreBreakdown.map((b) => (
                          <div key={b.factor} className="space-y-0.5">
                            <div className="flex justify-between gap-2 text-[10px]">
                              <span className="text-[#8C99AC]">{b.factor}</span>
                              <span className="font-mono tabular-nums text-[#CBD5E1]" dir="ltr">
                                {b.points}/{b.maxPoints}
                              </span>
                            </div>
                            <div className="h-1 bg-[#06070A] rounded-full overflow-hidden">
                              <div
                                className={b.passed ? 'h-full bg-[#D4A843]' : 'h-full bg-[#232936]'}
                                style={{ width: `${Math.min(100, (b.points / b.maxPoints) * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#1A202C]">
                      <button
                        type="button"
                        onClick={onViewOnChart}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-[#131720] hover:bg-[#1C2332] border border-[#232936] text-[#E6EDF3]"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#D4A843]" /> Chart
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyLevels(res)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-[#131720] hover:bg-[#1C2332] border border-[#232936] text-[#E6EDF3]"
                      >
                        {isCopied ? <Check className="h-3.5 w-3.5 text-[#10B981]" /> : <Copy className="h-3.5 w-3.5 text-[#8C99AC]" />}
                        {isCopied ? 'Copied' : 'Copy Levels'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleWatchlist(res.tradeId)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border ${
                          isSaved
                            ? 'bg-[#D4A843]/15 border-[#D4A843]/40 text-[#F2CF7E]'
                            : 'bg-[#131720] hover:bg-[#1C2332] border-[#232936] text-[#E6EDF3]'
                        }`}
                      >
                        {isSaved ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                        {isSaved ? 'Saved' : 'Watchlist'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSendIctToRisk(res)}
                        className="ms-auto px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[#D4A843] text-[#06070A] hover:bg-[#E1B95A]"
                      >
                        Risk
                      </button>
                      <button
                        type="button"
                        onClick={() => onLogIctToJournal(res)}
                        className="px-3 py-1.5 text-[11px] font-medium rounded-lg bg-[#131720] text-[#F2CF7E] hover:bg-[#1C2332] border border-[#232936]"
                      >
                        Save to Journal
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {allSignals.map((sig) => (
            <article
              key={sig.id}
              className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-[#64748B]" dir="ltr">
                      {sig.symbol} · {sig.timeframe} · {sig.provenance.status}
                    </div>
                    <h2
                      className={`text-2xl font-semibold mt-0.5 ${
                        sig.action === 'BUY'
                          ? 'text-[#10B981]'
                          : sig.action === 'SELL'
                            ? 'text-[#EF4444]'
                            : 'text-[#F59E0B]'
                      }`}
                    >
                      {term(sig.action)}
                    </h2>
                  </div>
                  <div className="text-end font-mono tabular-nums">
                    <div className="text-xs text-[#64748B] font-sans">{t('sig.confidence')}</div>
                    <div className="text-xl font-semibold text-[#E6EDF3]" dir="ltr">{sig.confidence}%</div>
                  </div>
                </div>
                <p className="text-xs text-[#CBD5E1] leading-relaxed" dir="ltr">{sig.rationale}</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#06070A] border border-[#1E2633] rounded-lg p-3 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-[11px] font-sans text-[#64748B]">{t('sig.entryZone')}</div>
                    <div className="text-[#E6EDF3] mt-0.5" dir="ltr">
                      {sig.entryLow.toFixed(precision)}–{sig.entryHigh.toFixed(precision)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-sans text-[#64748B]">{t('sig.stopLoss')}</div>
                    <div className="text-[#EF4444] mt-0.5" dir="ltr">{sig.stopLoss.toFixed(precision)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-sans text-[#64748B]">{t('sig.tp')}</div>
                    <div className="text-[#10B981] mt-0.5" dir="ltr">
                      {sig.tp1.toFixed(precision)} / {sig.tp2.toFixed(precision)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-sans text-[#64748B]">{t('sig.rr')}</div>
                    <div className="text-[#D4A843] mt-0.5" dir="ltr">
                      {sig.riskRewardTp1 > 0 ? `1:${sig.riskRewardTp1} / 1:${sig.riskRewardTp2}` : t('sig.standAside')}
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => onSendToRisk(sig)}
                  className="flex-1 py-2 px-3 text-xs font-medium rounded-lg bg-[#D4A843] text-[#06070A] hover:bg-[#E1B95A]"
                >
                  {t('sig.calcSize')}
                </button>
                <button
                  type="button"
                  onClick={() => onLogToJournal(sig)}
                  className="flex-1 py-2 px-3 text-xs font-medium rounded-lg bg-[#131720] text-[#E6EDF3] hover:bg-[#1C2332] border border-[#232936]"
                >
                  {t('sig.draftJournal')}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
