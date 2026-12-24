import { useState } from 'react';
import { CandlestickChart } from '../components/CandlestickChart';
import { useLanguage } from '../context/LanguageContext';
import type { TickDirection } from '../lib/liveCandle';
import type { Candle, ElliottWaveAnalysis } from '../lib/types';

interface Props {
  candles: Candle[];
  elliott: ElliottWaveAnalysis;
  precision: number;
  liveActive?: boolean;
  tickDirection?: TickDirection;
  tickCount?: number;
  chartResetKey?: number;
}

export function ElliottPage({
  candles,
  elliott,
  precision,
  liveActive = false,
  tickDirection = 'flat',
  tickCount = 0,
  chartResetKey = 0,
}: Props) {
  const { t } = useLanguage();
  const [showPrimary, setShowPrimary] = useState(true);
  const [showAlt, setShowAlt] = useState(true);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/8 px-4 py-3 text-xs text-[#FCD34D] leading-relaxed">
        {elliott.disclaimer}
      </div>

      <section className="bg-[#11161F] border border-[#1E2633] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1E2633] flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-sm font-semibold text-[#E6EDF3]">{t('ew.chartTitle')}</h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPrimary((v) => !v)}
              className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors ${
                showPrimary
                  ? 'bg-[#D4A843]/15 text-[#F2CF7E] border-[#D4A843]/45'
                  : 'bg-[#0B0E14] text-[#94A3B8] border-[#1E2633]'
              }`}
            >
              {t('ew.primaryBtn')}
            </button>
            <button
              type="button"
              onClick={() => setShowAlt((v) => !v)}
              className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors ${
                showAlt
                  ? 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/45'
                  : 'bg-[#0B0E14] text-[#94A3B8] border-[#1E2633]'
              }`}
            >
              {t('ew.altBtn')}
            </button>
          </div>
        </div>
        <CandlestickChart
          candles={candles}
          height={440}
          elliott={elliott}
          overlays={{ elliottPrimary: showPrimary, elliottAlternative: showAlt }}
          precision={precision}
          liveActive={liveActive}
          tickDirection={tickDirection}
          tickCount={tickCount}
          resetKey={chartResetKey}
        />
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {[elliott.primaryCount, elliott.alternativeCount].map((count, idx) => (
          <section key={idx} className="bg-[#11161F] border border-[#1E2633] rounded-xl p-5 space-y-4">
            {count ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-[#64748B]">
                      {idx === 0 ? t('ew.primaryCount') : t('ew.altCount')}
                    </div>
                    <h2 className="text-base font-semibold text-[#E6EDF3] mt-0.5">{count.title}</h2>
                  </div>
                  <div className="text-end font-mono tabular-nums">
                    <div className="text-xs text-[#64748B] font-sans">{t('ew.criteriaFit')}</div>
                    <div className="text-lg font-semibold text-[#D4A843]" dir="ltr">{count.confidence}%</div>
                  </div>
                </div>

                <p className="text-xs text-[#94A3B8] leading-relaxed" dir="ltr">{count.summary}</p>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start border-collapse">
                    <thead>
                      <tr className="border-b border-[#1E2633] text-[#64748B]">
                        <th className="py-2 pe-2 font-medium text-start">{t('ew.colLeg')}</th>
                        <th className="py-2 px-2 font-medium text-end">{t('ew.colStartEnd')}</th>
                        <th className="py-2 px-2 font-medium text-end">{t('ew.colMove')}</th>
                        <th className="py-2 ps-2 font-medium text-end">{t('ew.colFib')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2633]">
                      {count.legs.map((leg) => (
                        <tr key={leg.label}>
                          <td className="py-2 pe-2 font-medium text-[#E6EDF3]" dir="ltr">{leg.label}</td>
                          <td className="py-2 px-2 text-end font-mono tabular-nums text-[#94A3B8]" dir="ltr">
                            {leg.startPrice.toFixed(precision)} → {leg.endPrice.toFixed(precision)}
                          </td>
                          <td className={`py-2 px-2 text-end font-mono tabular-nums ${leg.delta >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`} dir="ltr">
                            {leg.delta >= 0 ? '+' : ''}
                            {leg.delta.toFixed(precision)}
                          </td>
                          <td className="py-2 ps-2 text-end text-[#D4A843]" dir="ltr">{leg.fibNote}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="border-t border-[#1E2633] pt-3 space-y-2">
                  <div className="text-xs font-medium text-[#E6EDF3]">{t('ew.ruleChecks')}</div>
                  {count.criteria.map((c) => (
                    <div key={c.label} className="flex items-start justify-between gap-3 text-xs">
                      <span className="text-[#94A3B8]" dir="ltr">{c.label} — {c.detail}</span>
                      <span className={`font-medium shrink-0 ${c.passed ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
                        {c.passed ? t('ew.pass') : t('ew.weak')}
                      </span>
                    </div>
                  ))}
                  <div className="pt-2 flex flex-wrap justify-between gap-2 text-xs font-mono tabular-nums text-[#94A3B8]">
                    <span>
                      {t('ew.invalidation')}: <span className="text-[#EF4444]" dir="ltr">{count.invalidAt.toFixed(precision)}</span>
                    </span>
                    <span>
                      {t('ew.projection')}:{' '}
                      <span className="text-[#10B981]" dir="ltr">
                        {count.targetZone.low.toFixed(precision)} – {count.targetZone.high.toFixed(precision)}
                      </span>
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-[#64748B]">{t('ew.insufficient')}</p>
            )}
          </section>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-[#11161F] border border-[#1E2633] rounded-xl p-5 space-y-2">
          <h3 className="text-sm font-semibold text-[#10B981]">{t('ew.bullScenario')}</h3>
          <p className="text-xs text-[#CBD5E1] leading-relaxed" dir="ltr">{elliott.bullishScenario}</p>
        </section>
        <section className="bg-[#11161F] border border-[#1E2633] rounded-xl p-5 space-y-2">
          <h3 className="text-sm font-semibold text-[#EF4444]">{t('ew.bearScenario')}</h3>
          <p className="text-xs text-[#CBD5E1] leading-relaxed" dir="ltr">{elliott.bearishScenario}</p>
        </section>
      </div>
    </div>
  );
}
