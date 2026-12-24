import { useState, type FormEvent } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type { AdvancedIctAnalysis } from '../lib/ictAdvanced';
import type { IctStrategyScanResult } from '../lib/ictStrategies';
import type {
  AiAnalysisReport,
  DataProvenance,
  ElliottWaveAnalysis,
  IctAnalysis,
  MacroTicker,
  MtfRow,
  SmcAnalysis,
  SymbolId,
  TechnicalSummary,
  Timeframe,
} from '../lib/types';

interface Props {
  symbol: SymbolId;
  timeframe: Timeframe;
  currentPrice: number;
  provenance: DataProvenance | null;
  technical: TechnicalSummary;
  smc: SmcAnalysis;
  ict: IctAnalysis;
  adv: AdvancedIctAnalysis;
  sessionClockLabel: string;
  scanResults: IctStrategyScanResult[];
  elliott: ElliottWaveAnalysis;
  mtfRows: MtfRow[];
  macroTickers: MacroTicker[];
  history: AiAnalysisReport[];
  onSaveReport: (report: AiAnalysisReport) => Promise<void>;
  onDeleteReport: (id: string) => Promise<void>;
}

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

export function AiAnalystPage({
  symbol,
  timeframe,
  currentPrice,
  provenance,
  technical,
  smc,
  ict,
  adv,
  sessionClockLabel,
  scanResults,
  elliott,
  mtfRows,
  macroTickers,
  history,
  onSaveReport,
  onDeleteReport,
}: Props) {
  const { language, t, term } = useLanguage();
  const [activeReport, setActiveReport] = useState<AiAnalysisReport | null>(history[0] ?? null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [draft, setDraft] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const buildSnapshot = () => ({
    symbol,
    timeframe,
    currentPrice,
    sessionClock: sessionClockLabel,
    dataStatus: provenance?.status ?? 'unavailable',
    provider: provenance?.provider ?? 'Unknown',
    indicators: technical.latest,
    fibonacci: technical.fibs.levels.slice(0, 8),
    volumeProfile: { poc: technical.volumeProfile.poc, vah: technical.volumeProfile.vah, val: technical.volumeProfile.val },
    smc: {
      bias: smc.bias,
      dealingRange: smc.dealingRange,
      recentEvents: smc.structureEvents.slice(-5),
      freshOrderBlocks: smc.orderBlocks.filter((o) => !o.mitigated).slice(-4),
      openFvgs: smc.fairValueGaps.filter((f) => !f.mitigated).slice(-4),
      liquidityPools: smc.liquidityLevels.slice(-6),
    },
    ict: {
      currentSession: ict.currentSession.name,
      asianRange: ict.asianRange,
      pdh: adv.benchmarks.pdh,
      pdl: adv.benchmarks.pdl,
      pwh: adv.benchmarks.pwh,
      pwl: adv.benchmarks.pwl,
      pmh: adv.benchmarks.pmh,
      pml: adv.benchmarks.pml,
      internalBias: adv.internalStructureBias,
      externalBias: adv.externalStructureBias,
      mssCount: adv.mssEvents.length,
      inverseFvgs: adv.inverseFvgs.slice(-3),
      balancedPriceRanges: adv.balancedPriceRanges.slice(-3),
      breakerBlocks: adv.breakerBlocks.slice(-3),
      rejectionBlocks: adv.rejectionBlocks.slice(-3),
      oteZone: adv.ote,
      judasSwing: ict.judasSwing,
      silverBullet: ict.silverBullet,
    },
    scannerTopSetups: scanResults
      .slice()
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((r) => ({
        strategy: r.strategyName,
        action: r.action,
        score: r.score,
        lifecycle: r.lifecycle,
        entry: `${r.entryLow}-${r.entryHigh}`,
        sl: r.stopLoss,
        tp2: r.tp2,
      })),
    elliott: {
      primary: elliott.primaryCount
        ? { title: elliott.primaryCount.title, confidence: elliott.primaryCount.confidence, invalidAt: elliott.primaryCount.invalidAt }
        : null,
      alternative: elliott.alternativeCount
        ? { title: elliott.alternativeCount.title, confidence: elliott.alternativeCount.confidence }
        : null,
    },
    mtf: mtfRows.map((r) => ({ tf: r.timeframe, bias: r.bias, structure: r.structure, rsi: r.rsi, signal: r.signal })),
    macro: macroTickers.map((t) => ({ label: t.label, price: t.price, changePct: t.changePct })),
  });

  const handleGenerate = async () => {
    setGenerating(true);
    setGenError(null);
    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          timeframe,
          currentPrice,
          dataStatus: provenance?.status ?? 'unavailable',
          provider: provenance?.provider ?? 'Unknown',
          language,
          marketSnapshot: buildSnapshot(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Analysis generation failed.');
      const report = data as AiAnalysisReport;
      setActiveReport(report);
      await onSaveReport(report);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Unable to generate AI analysis.');
    } finally {
      setGenerating(false);
    }
  };

  const handleChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || chatLoading) return;
    setChatError(null);
    const nextMessages: ChatMsg[] = [...messages, { role: 'user', content: text }];
    setMessages(nextMessages);
    setDraft('');
    setChatLoading(true);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          language,
          history: messages.slice(-8),
          marketSnapshot: buildSnapshot(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Analyst reply failed.');
      setMessages([...nextMessages, { role: 'assistant', content: data.reply }]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to reach analyst.');
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-[#11161F] border border-[#1E2633] rounded-xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-base font-semibold text-[#E6EDF3]">
            {t('ai.title')} · <span dir="ltr">{symbol} ({timeframe})</span>
          </h1>
          <p className="text-xs text-[#94A3B8] mt-1">{t('ai.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating || currentPrice <= 0}
          className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#D4A843] text-[#0B0E14] hover:bg-[#E1B95A] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          {generating ? t('ai.generating') : t('ai.generateBtn')}
        </button>
      </section>

      {genError && (
        <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#FCA5A5]">
          {genError}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Structured 12-Point Report */}
        <section className="xl:col-span-8 bg-[#11161F] border border-[#1E2633] rounded-xl p-5 space-y-5">
          {!activeReport ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-sm text-[#E6EDF3] font-medium">{t('ai.emptyTitle')}</p>
              <p className="text-xs text-[#64748B] max-w-md mx-auto">{t('ai.emptySub')}</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1E2633] pb-4">
                <div>
                  <div className="text-xs text-[#64748B]">
                    {activeReport.symbol} · {activeReport.timeframe} · Snapshot {activeReport.currentPrice.toFixed(2)} ({activeReport.dataStatus})
                  </div>
                  <h2
                    className={`text-xl font-semibold mt-1 ${
                      activeReport.overallBias === 'Bullish'
                        ? 'text-[#10B981]'
                        : activeReport.overallBias === 'Bearish'
                          ? 'text-[#EF4444]'
                          : 'text-[#F59E0B]'
                    }`}
                  >
                    {term(activeReport.overallBias)} · {activeReport.confidenceLabel}
                  </h2>
                </div>
                <span className="font-mono text-xs text-[#94A3B8]">
                  {new Date(activeReport.createdAt).toISOString().slice(0, 16).replace('T', ' ')} UTC
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1">
                  <div className="text-[#64748B] font-medium">{t('ai.htfTrend')}</div>
                  <p className="text-[#CBD5E1] leading-relaxed">{activeReport.higherTimeframeTrend}</p>
                </div>
                <div className="space-y-1">
                  <div className="text-[#64748B] font-medium">{t('ai.ltfConfirm')}</div>
                  <p className="text-[#CBD5E1] leading-relaxed">{activeReport.lowerTimeframeConfirmation}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-y border-[#1E2633] py-4 text-xs">
                <div>
                  <div className="text-[#64748B] font-medium mb-1.5">{t('ai.keySupport')}</div>
                  <ul className="space-y-1 font-mono text-[#10B981]" dir="ltr">
                    {activeReport.keySupport.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
                <div>
                  <div className="text-[#64748B] font-medium mb-1.5">{t('ai.keyResistance')}</div>
                  <ul className="space-y-1 font-mono text-[#EF4444]" dir="ltr">
                    {activeReport.keyResistance.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
                <div>
                  <div className="text-[#64748B] font-medium mb-1.5">{t('ai.liquidityLevels')}</div>
                  <ul className="space-y-1 font-mono text-[#D4A843]" dir="ltr">
                    {activeReport.liquidityLevels.map((l, i) => <li key={i}>{l}</li>)}
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="rounded-lg bg-[#06070A] border border-[#10B981]/25 p-3 space-y-1">
                  <div className="text-[#10B981] font-medium">{t('ai.bullScenario')}</div>
                  <p className="text-[#CBD5E1] leading-relaxed">{activeReport.bullishScenario}</p>
                </div>
                <div className="rounded-lg bg-[#06070A] border border-[#EF4444]/25 p-3 space-y-1">
                  <div className="text-[#EF4444] font-medium">{t('ai.bearScenario')}</div>
                  <p className="text-[#CBD5E1] leading-relaxed">{activeReport.bearishScenario}</p>
                </div>
                <div className="rounded-lg bg-[#06070A] border border-[#D4A843]/30 p-3 space-y-1">
                  <div className="text-[#D4A843] font-medium">No-Trade Scenario</div>
                  <p className="text-[#CBD5E1] leading-relaxed">
                    {activeReport.noTradeScenario || 'Stand aside when price sits mid-range between opposing liquidity pools without displacement.'}
                  </p>
                  {activeReport.whyWait && (
                    <p className="text-[11px] text-[#94A3B8] pt-1 border-t border-[#1E2633]">
                      Why wait: {activeReport.whyWait}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#0B0E14] border border-[#1E2633] rounded-lg p-4 text-xs">
                <div>
                  <div className="text-[#64748B]">{t('ai.entryZone')}</div>
                  <div className="font-mono text-[#E6EDF3] mt-1" dir="ltr">{activeReport.potentialEntryZone}</div>
                </div>
                <div>
                  <div className="text-[#64748B]">{t('ai.stopLoss')}</div>
                  <div className="font-mono text-[#EF4444] mt-1" dir="ltr">{activeReport.stopLoss}</div>
                </div>
                <div>
                  <div className="text-[#64748B]">{t('ai.tpLevels')}</div>
                  <div className="font-mono text-[#10B981] mt-1" dir="ltr">{activeReport.takeProfitLevels.join(' · ')}</div>
                </div>
                <div>
                  <div className="text-[#64748B]">{t('ai.riskReward')}</div>
                  <div className="font-mono text-[#D4A843] mt-1" dir="ltr">{activeReport.riskRewardRatio}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="text-[#64748B] font-medium mb-1">{t('ai.confluenceSummary')}</div>
                  <p className="text-[#CBD5E1] leading-relaxed">{activeReport.confluenceSummary}</p>
                </div>
                <div>
                  <div className="text-[#64748B] font-medium mb-1">{t('ai.macroImpact')}</div>
                  <p className="text-[#CBD5E1] leading-relaxed">{activeReport.macroNewsImpact}</p>
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="text-[#EF4444] font-medium">{t('ai.invalidation')}</div>
                <ul className="list-disc ps-4 space-y-1 text-[#CBD5E1]">
                  {activeReport.invalidationConditions.map((c, i) => <li key={i}>{c}</li>)}
                </ul>
              </div>

              <p className="text-[11px] text-[#64748B] border-t border-[#1E2633] pt-3">{activeReport.caveat}</p>
            </div>
          )}
        </section>

        {/* Follow-up Chat & Archive */}
        <div className="xl:col-span-4 space-y-5">
          <section className="bg-[#11161F] border border-[#1E2633] rounded-xl p-4 flex flex-col h-[380px]">
            <h2 className="text-sm font-semibold text-[#E6EDF3] mb-3">{t('ai.askTitle')}</h2>
            <div className="flex-1 overflow-y-auto space-y-3 pe-1 text-xs">
              {messages.length === 0 ? (
                <p className="text-[#64748B] leading-relaxed">{t('ai.askEmpty')}</p>
              ) : (
                messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`rounded-lg px-3 py-2 leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#D4A843]/15 text-[#F5DFA0] ms-6'
                        : 'bg-[#0B0E14] text-[#CBD5E1] me-4 border border-[#1E2633]'
                    }`}
                  >
                    {m.content}
                  </div>
                ))
              )}
              {chatLoading && <div className="text-[#64748B]">{t('ai.analyzing')}</div>}
              {chatError && <div className="text-[#FCA5A5]">{chatError}</div>}
            </div>
            <form onSubmit={handleChatSubmit} className="mt-3 flex gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t('ai.placeholder')}
                aria-label={t('ai.askTitle')}
                className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg bg-[#0B0E14] border border-[#2A3548] text-[#E6EDF3] placeholder:text-[#64748B] focus:outline-none focus:border-[#D4A843]"
              />
              <button
                type="submit"
                disabled={chatLoading || !draft.trim()}
                aria-label={t('ai.sendAria')}
                className="px-3 py-2 rounded-lg bg-[#D4A843] text-[#0B0E14] hover:bg-[#E1B95A] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </section>

          <section className="bg-[#11161F] border border-[#1E2633] rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[#E6EDF3]">
              {t('ai.savedBriefs')} ({history.length})
            </h2>
            {history.length === 0 ? (
              <p className="text-xs text-[#64748B]">{t('ai.savedEmpty')}</p>
            ) : (
              <div className="divide-y divide-[#1E2633] max-h-56 overflow-y-auto">
                {history.map((item) => {
                  const itemId = item.id ?? item.createdAt;
                  return (
                    <div key={itemId} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setActiveReport(item)}
                        className="text-left min-w-0 flex-1 hover:text-[#D4A843]"
                      >
                        <div className="font-medium text-[#E6EDF3] truncate">
                          {item.symbol} {item.timeframe} · {item.overallBias}
                        </div>
                        <div className="text-[11px] font-mono text-[#64748B]">
                          {new Date(item.createdAt).toISOString().slice(0, 16).replace('T', ' ')}
                        </div>
                      </button>
                      {item.id && (
                        <button
                          type="button"
                          onClick={() => onDeleteReport(item.id!)}
                          aria-label={`Delete brief ${item.symbol} ${item.timeframe}`}
                          className="p-1.5 text-[#64748B] hover:text-[#EF4444]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
