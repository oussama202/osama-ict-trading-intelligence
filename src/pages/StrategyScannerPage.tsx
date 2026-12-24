import { AlertTriangle, CheckCircle2, Clock, Power, XCircle } from 'lucide-react';
import { ICT_STRATEGY_LIBRARY, type IctStrategyId, type IctStrategyScanResult } from '../lib/ictStrategies';

interface Props {
  scanResults: IctStrategyScanResult[];
  enabledStrategies: Record<string, boolean>;
  precision: number;
  newsBlocked: boolean;
  onToggleStrategy: (id: IctStrategyId, enabled: boolean) => void;
  onViewOnChart: () => void;
  onSendToRisk: (res: IctStrategyScanResult) => void;
  onDraftToJournal: (res: IctStrategyScanResult) => void;
}

export function StrategyScannerPage({
  scanResults,
  enabledStrategies,
  precision,
  newsBlocked,
  onToggleStrategy,
  onViewOnChart,
  onSendToRisk,
  onDraftToJournal,
}: Props) {
  const actionableCount = scanResults.filter((r) => r.action === 'BUY' || r.action === 'SELL').length;
  const waitCount = scanResults.filter((r) => r.action === 'WAIT').length;
  const enabledCount = ICT_STRATEGY_LIBRARY.filter((m) => enabledStrategies[m.id] !== false).length;

  return (
    <div className="space-y-6">
      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-base font-semibold text-[#F5E6B8]">ICT Strategy Scanner (12 Independent Modules)</h1>
          <p className="text-xs text-[#8C99AC] mt-1">
            Evaluated strictly on closed candles to prevent repainting. Minimum threshold: 75/100 confluence score plus mandatory strategy rules.
          </p>
        </div>
        <div className="flex flex-wrap gap-4 font-mono tabular-nums text-xs">
          <div>
            <div className="text-[#64748B] font-sans">Enabled</div>
            <div className="text-base font-semibold text-[#E6EDF3]">{enabledCount}/12</div>
          </div>
          <div>
            <div className="text-[#64748B] font-sans">Actionable (≥75)</div>
            <div className="text-base font-semibold text-[#10B981]">{actionableCount}</div>
          </div>
          <div>
            <div className="text-[#64748B] font-sans">Waiting</div>
            <div className="text-base font-semibold text-[#D4A843]">{waitCount}</div>
          </div>
        </div>
      </section>

      {newsBlocked && (
        <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 text-xs text-[#FCD34D] flex items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>High-impact macro news protection window is active. New actionable signals are gated to WAIT.</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5" data-testid="scanner-grid">
        {ICT_STRATEGY_LIBRARY.map((meta) => {
          const res = scanResults.find((r) => r.strategyId === meta.id);
          const isEnabled = enabledStrategies[meta.id] !== false;
          const action = res?.action ?? 'NO TRADE';
          const score = res?.score ?? 0;

          const actionCls =
            action === 'BUY'
              ? 'text-[#10B981] bg-[#10B981]/10 border-[#10B981]/30'
              : action === 'SELL'
                ? 'text-[#EF4444] bg-[#EF4444]/10 border-[#EF4444]/30'
                : action === 'WAIT'
                  ? 'text-[#D4A843] bg-[#D4A843]/10 border-[#D4A843]/30'
                  : 'text-[#8C99AC] bg-[#131720] border-[#232936]';

          return (
            <article
              key={meta.id}
              data-testid={`strategy-card-${meta.id}`}
              className={`bg-[#0D1017] border rounded-xl p-5 flex flex-col justify-between gap-4 transition-opacity ${
                isEnabled ? 'border-[#1E2633]' : 'border-[#1A202C] opacity-60'
              }`}
            >
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-[#E6EDF3]">{meta.name}</h2>
                      <span className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded border ${actionCls}`}>
                        {action}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8C99AC] mt-1 leading-relaxed">{meta.shortDesc}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleStrategy(meta.id, !isEnabled)}
                    data-testid={`toggle-${meta.id}`}
                    aria-label={`${isEnabled ? 'Disable' : 'Enable'} ${meta.name}`}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border shrink-0 transition-colors ${
                      isEnabled
                        ? 'bg-[#D4A843]/15 border-[#D4A843]/40 text-[#F2CF7E]'
                        : 'bg-[#131720] border-[#232936] text-[#64748B]'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{isEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                </div>

                {/* Score bar & lifecycle */}
                <div className="space-y-1.5 bg-[#06070A] border border-[#1A202C] rounded-lg p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#8C99AC]">{res?.lifecycle ?? 'Potential setup'}</span>
                    <span className="font-mono tabular-nums font-semibold text-[#F5E6B8]" dir="ltr">
                      {score}/100 · {res?.scoreCategory ?? 'No actionable signal'}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#131720] overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        score >= 90
                          ? 'bg-[#10B981]'
                          : score >= 75
                            ? 'bg-[#D4A843]'
                            : score >= 55
                              ? 'bg-[#F59E0B]'
                              : 'bg-[#475569]'
                      }`}
                      style={{ width: `${Math.min(100, score)}%` }}
                    />
                  </div>
                  {res && (
                    <div className="grid grid-cols-7 gap-1 pt-1 text-[9px] font-mono text-center">
                      {res.scoreBreakdown.map((c) => {
                        const shortLbl =
                          c.factor === 'Liquidity Sweep'
                            ? 'SWP'
                            : c.factor === 'MSS'
                              ? 'MSS'
                              : c.factor === 'Displacement'
                                ? 'DSP'
                                : c.factor === 'FVG'
                                  ? 'FVG'
                                  : c.factor === 'Higher Timeframe Alignment'
                                    ? 'HTF'
                                    : c.factor === 'Kill Zone'
                                      ? 'KZ'
                                      : 'OTE';
                        return (
                          <div
                            key={c.factor}
                            title={`${c.factor}: ${c.points}/${c.maxPoints} (${c.reason})`}
                            className={`rounded py-1 border leading-tight ${
                              c.passed
                                ? 'bg-[#10B981]/12 border-[#10B981]/30 text-[#10B981]'
                                : 'bg-[#131720] border-[#1E2633] text-[#556072]'
                            }`}
                          >
                            <div className="text-[8px] opacity-80">{shortLbl}</div>
                            <div className="font-semibold">{c.points}</div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Mandatory rules + Time window */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                  <div className="space-y-1">
                    <div className="text-[#64748B] font-medium flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3 text-[#D4A843]" /> Mandatory Rules
                    </div>
                    <ul className="space-y-0.5 text-[#CBD5E1]">
                      {meta.mandatoryRules.map((r) => (
                        <li key={r}>• {r}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[#64748B] font-medium flex items-center gap-1">
                      <Clock className="h-3 w-3 text-[#D4A843]" /> Session Window
                    </div>
                    <p className="text-[#94A3B8] leading-relaxed">{meta.timeRestriction}</p>
                    <p className="text-[#64748B] font-mono">TF: {meta.preferredTimeframes.join(' / ')}</p>
                  </div>
                </div>

                {res && res.missingConditions.length > 0 && action !== 'BUY' && action !== 'SELL' && (
                  <div className="text-[11px] text-[#94A3B8] bg-[#131720]/60 border border-[#1E2633] rounded-lg px-3 py-2 flex items-start gap-2">
                    <XCircle className="h-3.5 w-3.5 text-[#64748B] shrink-0 mt-0.5" />
                    <span>{res.missingConditions.join(' · ')}</span>
                  </div>
                )}

                {res && (action === 'BUY' || action === 'SELL') && (
                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums bg-[#06070A] border border-[#1E2633] rounded-lg p-2.5" dir="ltr">
                    <div>
                      <span className="text-[#64748B] font-sans block">Entry</span>
                      <span className="text-[#E6EDF3]">{res.entryLow.toFixed(precision)}–{res.entryHigh.toFixed(precision)}</span>
                    </div>
                    <div>
                      <span className="text-[#64748B] font-sans block">SL</span>
                      <span className="text-[#EF4444]">{res.stopLoss.toFixed(precision)}</span>
                    </div>
                    <div>
                      <span className="text-[#64748B] font-sans block">TP2</span>
                      <span className="text-[#10B981]">{res.tp2.toFixed(precision)}</span>
                    </div>
                  </div>
                )}
              </div>

              {res && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#1A202C]">
                  <button
                    type="button"
                    onClick={onViewOnChart}
                    className="flex-1 py-1.5 px-2.5 text-[11px] font-medium rounded-lg bg-[#131720] hover:bg-[#1C2332] border border-[#232936] text-[#E6EDF3]"
                  >
                    Chart
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendToRisk(res)}
                    className="flex-1 py-1.5 px-2.5 text-[11px] font-medium rounded-lg bg-[#D4A843] text-[#06070A] hover:bg-[#E1B95A]"
                  >
                    Risk Calc
                  </button>
                  <button
                    type="button"
                    onClick={() => onDraftToJournal(res)}
                    className="flex-1 py-1.5 px-2.5 text-[11px] font-medium rounded-lg bg-[#131720] hover:bg-[#1C2332] border border-[#232936] text-[#F2CF7E]"
                  >
                    Journal
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
