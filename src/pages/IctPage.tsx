import { CandlestickChart } from '../components/CandlestickChart';
import { useLanguage } from '../context/LanguageContext';
import type { TickDirection } from '../lib/liveCandle';
import type { Candle, IctAnalysis } from '../lib/types';

interface Props {
  candles: Candle[];
  ict: IctAnalysis;
  precision: number;
  liveActive?: boolean;
  tickDirection?: TickDirection;
  tickCount?: number;
  chartResetKey?: number;
}

export function IctPage({
  candles,
  ict,
  precision,
  liveActive = false,
  tickDirection = 'flat',
  tickCount = 0,
  chartResetKey = 0,
}: Props) {
  const { t, term } = useLanguage();

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#11161F] border border-[#1E2633] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">{t('ict.activeSession')}</div>
          <div className="text-lg font-semibold text-[#E6EDF3] mt-1">{ict.currentSession.name}</div>
          <div className="text-[11px] font-mono text-[#D4A843] mt-1" dir="ltr">{ict.currentSession.hoursUtc}</div>
        </div>

        <div className="bg-[#11161F] border border-[#1E2633] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">{t('ict.asianRange')}</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-[#E6EDF3] mt-1" dir="ltr">
            {ict.asianRange ? `${ict.asianRange.low.toFixed(precision)} – ${ict.asianRange.high.toFixed(precision)}` : 'N/A'}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-1 font-mono tabular-nums">
            {t('ict.mid')}: <span dir="ltr">{ict.asianRange ? ict.asianRange.midpoint.toFixed(precision) : '—'}</span>
          </div>
        </div>

        <div className="bg-[#11161F] border border-[#1E2633] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">
            {t('ict.oteZone')} ({term(ict.oteZone.direction)})
          </div>
          <div className="text-lg font-semibold font-mono tabular-nums text-[#D4A843] mt-1" dir="ltr">
            {ict.oteZone.fib705.toFixed(precision)}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-1 font-mono tabular-nums">
            <span dir="ltr">
              {Math.min(ict.oteZone.fib618, ict.oteZone.fib786).toFixed(precision)} –{' '}
              {Math.max(ict.oteZone.fib618, ict.oteZone.fib786).toFixed(precision)}
            </span>{' '}
            · {ict.oteZone.inZone ? t('ict.priceInside') : t('ict.outside')}
          </div>
        </div>

        <div className="bg-[#11161F] border border-[#1E2633] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">{t('ict.silverBullet')}</div>
          <div className={`text-lg font-semibold mt-1 ${ict.silverBullet.setupReady ? 'text-[#10B981]' : 'text-[#F59E0B]'}`}>
            {ict.silverBullet.setupReady ? `${t('ict.setupReady')} (${term(ict.silverBullet.direction)})` : t('ict.awaitingFvg')}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-1">
            {t('ict.nextWindow')}: <span dir="ltr">{ict.silverBullet.nextWindowUtc}</span>
          </div>
        </div>
      </section>

      <section className="bg-[#11161F] border border-[#1E2633] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1E2633] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#E6EDF3]">{t('ict.chartTitle')}</h2>
          <span className="text-xs text-[#64748B]" dir="ltr">
            PDH/PDL · PWH/PWL · Asian Range · Optimal Trade Entry · Judas Swing
          </span>
        </div>
        <CandlestickChart
          candles={candles}
          height={440}
          ict={ict}
          overlays={{ ictLevels: true, ictAsian: true, ictOte: true }}
          precision={precision}
          liveActive={liveActive}
          tickDirection={tickDirection}
          tickCount={tickCount}
          resetKey={chartResetKey}
        />
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-6 bg-[#11161F] border border-[#1E2633] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#E6EDF3]">{t('ict.benchmarks')}</h2>
          <div className="divide-y divide-[#1E2633] text-xs font-mono tabular-nums">
            <div className="py-2.5 flex justify-between gap-2">
              <span className="font-sans text-[#94A3B8]">{t('ict.pdh')}</span>
              <span className="text-[#E6EDF3]" dir="ltr">{ict.pdh?.toFixed(precision) ?? '—'}</span>
            </div>
            <div className="py-2.5 flex justify-between gap-2">
              <span className="font-sans text-[#94A3B8]">{t('ict.pdl')}</span>
              <span className="text-[#E6EDF3]" dir="ltr">{ict.pdl?.toFixed(precision) ?? '—'}</span>
            </div>
            <div className="py-2.5 flex justify-between gap-2">
              <span className="font-sans text-[#94A3B8]">{t('ict.pwh')}</span>
              <span className="text-[#D4A843]" dir="ltr">{ict.pwh?.toFixed(precision) ?? '—'}</span>
            </div>
            <div className="py-2.5 flex justify-between gap-2">
              <span className="font-sans text-[#94A3B8]">{t('ict.pwl')}</span>
              <span className="text-[#D4A843]" dir="ltr">{ict.pwl?.toFixed(precision) ?? '—'}</span>
            </div>
            <div className="py-2.5 flex justify-between gap-2">
              <span className="font-sans text-[#94A3B8]">{ict.openingRange?.label ?? 'Opening Range'}</span>
              <span className="text-[#E6EDF3]" dir="ltr">
                {ict.openingRange
                  ? `${ict.openingRange.low.toFixed(precision)} – ${ict.openingRange.high.toFixed(precision)}`
                  : '—'}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-[#1E2633] space-y-2 text-xs">
            <div className="font-medium text-[#E6EDF3]">{t('ict.judasMonitor')}</div>
            <p className="text-[#94A3B8] leading-relaxed" dir="ltr">{ict.judasSwing.description}</p>
            <div className="font-medium text-[#E6EDF3] pt-2">{t('ict.silverStatus')}</div>
            <p className="text-[#94A3B8] leading-relaxed" dir="ltr">{ict.silverBullet.note}</p>
          </div>
        </section>

        <section className="xl:col-span-6 bg-[#11161F] border border-[#1E2633] rounded-xl p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-[#E6EDF3] mb-3">{t('ict.killZones')}</h2>
            <div className="divide-y divide-[#1E2633] text-xs">
              {ict.killZones.map((kz) => (
                <div key={kz.name} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[#E6EDF3] font-medium">{kz.name}</div>
                    <div className="font-mono text-[#64748B] text-[11px]" dir="ltr">{kz.hoursUtc}</div>
                  </div>
                  <span className={kz.active ? 'text-[#10B981] font-medium' : 'text-[#64748B]'}>
                    {kz.active ? t('ict.activeNow') : t('ict.inactive')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-[#E6EDF3] mb-2">{t('ict.displacements')}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start border-collapse">
                <thead>
                  <tr className="border-b border-[#1E2633] text-[#64748B]">
                    <th className="py-2 pe-2 font-medium text-start">{t('ict.colTime')}</th>
                    <th className="py-2 px-2 font-medium text-start">{t('ict.colDirection')}</th>
                    <th className="py-2 px-2 font-medium text-end">{t('ict.colBody')}</th>
                    <th className="py-2 ps-2 font-medium text-end">{t('ict.colAtrRatio')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2633]">
                  {ict.displacements.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-4 text-center text-[#64748B]">
                        {t('ict.noDisp')}
                      </td>
                    </tr>
                  ) : (
                    [...ict.displacements].reverse().slice(0, 5).map((d, idx) => (
                      <tr key={`${d.time}-${idx}`}>
                        <td className="py-2 pe-2 font-mono text-[#94A3B8]" dir="ltr">
                          {new Date(d.time * 1000).toISOString().slice(5, 16).replace('T', ' ')}
                        </td>
                        <td className={`py-2 px-2 ${d.direction === 'bullish' ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
                          {term(d.direction)}
                        </td>
                        <td className="py-2 px-2 text-end font-mono tabular-nums text-[#E6EDF3]" dir="ltr">
                          ${d.bodySize.toFixed(precision)}
                        </td>
                        <td className="py-2 ps-2 text-end font-mono tabular-nums text-[#D4A843]" dir="ltr">
                          {d.atrRatio.toFixed(2)}×
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
