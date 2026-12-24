import { useState } from 'react';
import { CandlestickChart } from '../components/CandlestickChart';
import { useLanguage } from '../context/LanguageContext';
import type { TickDirection } from '../lib/liveCandle';
import type { Candle, SmcAnalysis } from '../lib/types';

interface Props {
  candles: Candle[];
  smc: SmcAnalysis;
  precision: number;
  liveActive?: boolean;
  tickDirection?: TickDirection;
  tickCount?: number;
  chartResetKey?: number;
}

export function SmcPage({
  candles,
  smc,
  precision,
  liveActive = false,
  tickDirection = 'flat',
  tickCount = 0,
  chartResetKey = 0,
}: Props) {
  const { t, term } = useLanguage();
  const [zoneTab, setZoneTab] = useState<'ob' | 'fvg' | 'liq' | 'structure'>('ob');

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#11161F] border border-[#1E2633] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">{t('smc.marketStructure')}</div>
          <div
            className={`text-xl font-semibold mt-1 ${
              smc.bias === 'Bullish'
                ? 'text-[#10B981]'
                : smc.bias === 'Bearish'
                  ? 'text-[#EF4444]'
                  : 'text-[#F59E0B]'
            }`}
          >
            {term(smc.bias)}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-1 font-mono tabular-nums">
            {smc.structureEvents.length} {t('smc.events')}
          </div>
        </div>

        <div className="bg-[#11161F] border border-[#1E2633] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">{t('smc.dealingRangeZone')}</div>
          <div className="text-xl font-semibold text-[#D4A843] mt-1">{term(smc.dealingRange.zone)}</div>
          <div className="text-[11px] text-[#94A3B8] mt-1 font-mono tabular-nums" dir="ltr">
            {smc.dealingRange.positionPct}% · EQ {smc.dealingRange.equilibrium.toFixed(precision)}
          </div>
        </div>

        <div className="bg-[#11161F] border border-[#1E2633] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">{t('smc.activeObs')}</div>
          <div className="text-xl font-semibold text-[#E6EDF3] mt-1 font-mono tabular-nums">
            {smc.orderBlocks.filter((o) => !o.mitigated).length}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-1">
            {smc.mitigationBlocks.length} {t('smc.mitigationBlocks')}
          </div>
        </div>

        <div className="bg-[#11161F] border border-[#1E2633] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">{t('smc.unmitigatedFvg')}</div>
          <div className="text-xl font-semibold text-[#E6EDF3] mt-1 font-mono tabular-nums" dir="ltr">
            {smc.fairValueGaps.filter((f) => !f.mitigated).length} / {smc.liquiditySweeps.length}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-1">
            {smc.liquidityLevels.length} {t('smc.totalPools')}
          </div>
        </div>
      </section>

      {/* Premium / Discount Meter */}
      <section className="bg-[#11161F] border border-[#1E2633] rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2 font-mono tabular-nums">
          <span className="text-[#10B981]">
            {t('smc.discountLow')} <span dir="ltr">{smc.dealingRange.low.toFixed(precision)}</span>
          </span>
          <span className="text-[#D4A843]">
            {t('smc.equilibrium')} (<span dir="ltr">{smc.dealingRange.equilibrium.toFixed(precision)}</span>)
          </span>
          <span className="text-[#EF4444]">
            {t('smc.premiumHigh')} <span dir="ltr">{smc.dealingRange.high.toFixed(precision)}</span>
          </span>
        </div>
        <div className="relative h-2.5 rounded-full bg-gradient-to-r from-[#10B981]/35 via-[#D4A843]/30 to-[#EF4444]/35 border border-[#1E2633]" dir="ltr">
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-4 w-1.5 rounded-xs bg-[#E6EDF3]"
            style={{ left: `${smc.dealingRange.positionPct}%` }}
            title={`Current position: ${smc.dealingRange.positionPct}%`}
          />
        </div>
      </section>

      {/* SMC Chart */}
      <section className="bg-[#11161F] border border-[#1E2633] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1E2633] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#E6EDF3]">{t('smc.chartTitle')}</h2>
          <span className="text-xs text-[#64748B]" dir="ltr">
            BOS/CHoCH · Order Blocks · FVGs · BSL/SSL · Premium/Discount
          </span>
        </div>
        <CandlestickChart
          candles={candles}
          height={450}
          smc={smc}
          overlays={{
            smcStructure: true,
            smcOrderBlocks: true,
            smcFvg: true,
            smcLiquidity: true,
            smcPremiumDiscount: true,
          }}
          precision={precision}
          liveActive={liveActive}
          tickDirection={tickDirection}
          tickCount={tickCount}
          resetKey={chartResetKey}
        />
      </section>

      {/* Filterable Zone Inspector */}
      <section className="bg-[#11161F] border border-[#1E2633] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-sm font-semibold text-[#E6EDF3]">{t('smc.detectedTitle')}</h2>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0E14] rounded-lg border border-[#1E2633]">
            {[
              { id: 'ob' as const, label: t('smc.tabOb') },
              { id: 'fvg' as const, label: t('smc.tabFvg') },
              { id: 'liq' as const, label: t('smc.tabLiq') },
              { id: 'structure' as const, label: t('smc.tabStructure') },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setZoneTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  zoneTab === tab.id ? 'bg-[#D4A843] text-[#0B0E14]' : 'text-[#94A3B8] hover:text-[#E6EDF3]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          {zoneTab === 'ob' && (
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-[#1E2633] text-[#64748B]">
                  <th className="py-2 pe-3 font-medium text-start">{t('smc.colZone')}</th>
                  <th className="py-2 px-3 font-medium text-start">{t('smc.colDirection')}</th>
                  <th className="py-2 px-3 font-medium text-end">{t('smc.colRange')}</th>
                  <th className="py-2 px-3 font-medium text-end">{t('smc.colMidpoint')}</th>
                  <th className="py-2 ps-3 font-medium text-end">{t('smc.colStatus')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2633]">
                {[...smc.orderBlocks, ...smc.mitigationBlocks].slice(-12).reverse().map((z) => (
                  <tr key={z.id}>
                    <td className="py-2.5 pe-3 text-[#E6EDF3] font-medium" dir="ltr">{z.label}</td>
                    <td className={`py-2.5 px-3 ${z.direction === 'bullish' ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
                      {term(z.direction)}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#CBD5E1]" dir="ltr">
                      {z.bottom.toFixed(precision)} – {z.top.toFixed(precision)}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#D4A843]" dir="ltr">
                      {z.midpoint.toFixed(precision)}
                    </td>
                    <td className={`py-2.5 ps-3 text-end ${z.mitigated ? 'text-[#64748B]' : 'text-[#10B981]'}`}>
                      {z.mitigated ? t('smc.mitigated') : t('smc.fresh')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {zoneTab === 'fvg' && (
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-[#1E2633] text-[#64748B]">
                  <th className="py-2 pe-3 font-medium text-start">{t('smc.colZone')}</th>
                  <th className="py-2 px-3 font-medium text-start">{t('smc.colDirection')}</th>
                  <th className="py-2 px-3 font-medium text-end">{t('smc.colRange')}</th>
                  <th className="py-2 px-3 font-medium text-end">CE (50%)</th>
                  <th className="py-2 ps-3 font-medium text-end">{t('smc.colStatus')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2633]">
                {[...smc.fairValueGaps].reverse().map((f) => (
                  <tr key={f.id}>
                    <td className="py-2.5 pe-3 text-[#E6EDF3] font-medium" dir="ltr">{f.label}</td>
                    <td className={`py-2.5 px-3 ${f.direction === 'bullish' ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
                      {term(f.direction)}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#CBD5E1]" dir="ltr">
                      {f.bottom.toFixed(precision)} – {f.top.toFixed(precision)}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#D4A843]" dir="ltr">
                      {f.midpoint.toFixed(precision)}
                    </td>
                    <td className={`py-2.5 ps-3 text-end ${f.mitigated ? 'text-[#64748B]' : 'text-[#10B981]'}`}>
                      {f.mitigated ? t('smc.filled') : t('smc.open')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {zoneTab === 'liq' && (
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-[#1E2633] text-[#64748B]">
                  <th className="py-2 pe-3 font-medium text-start">{t('smc.colPool')}</th>
                  <th className="py-2 px-3 font-medium text-start">{t('smc.colType')}</th>
                  <th className="py-2 px-3 font-medium text-end">{t('smc.colLevel')}</th>
                  <th className="py-2 px-3 font-medium text-end">{t('smc.colTouches')}</th>
                  <th className="py-2 ps-3 font-medium text-end">{t('smc.colSweep')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2633]">
                {[...smc.liquidityLevels].reverse().map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 pe-3 text-[#E6EDF3] font-medium" dir="ltr">{l.label}</td>
                    <td className="py-2.5 px-3 text-[#94A3B8] font-mono">{l.type}</td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#D4A843]" dir="ltr">
                      {l.price.toFixed(precision)}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#CBD5E1]">{l.touches}</td>
                    <td className={`py-2.5 ps-3 text-end ${l.swept ? 'text-[#F59E0B]' : 'text-[#94A3B8]'}`}>
                      {l.swept ? t('smc.swept') : t('smc.resting')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {zoneTab === 'structure' && (
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-[#1E2633] text-[#64748B]">
                  <th className="py-2 pe-3 font-medium text-start">{t('smc.colEvent')}</th>
                  <th className="py-2 px-3 font-medium text-start">{t('smc.colDirection')}</th>
                  <th className="py-2 px-3 font-medium text-end">{t('smc.colBroken')}</th>
                  <th className="py-2 ps-3 font-medium text-end">{t('smc.colTime')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2633]">
                {[...smc.structureEvents].reverse().map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2.5 pe-3 font-mono font-semibold text-[#E6EDF3]">{ev.type}</td>
                    <td className={`py-2.5 px-3 ${ev.direction === 'bullish' ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
                      {term(ev.direction)}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#D4A843]" dir="ltr">
                      {ev.price.toFixed(precision)}
                    </td>
                    <td className="py-2.5 ps-3 text-end font-mono text-[#94A3B8]" dir="ltr">
                      {new Date(ev.time * 1000).toISOString().slice(0, 16).replace('T', ' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
