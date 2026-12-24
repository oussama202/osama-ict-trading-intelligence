import { MacdChart, RsiChart } from '../components/SubCharts';
import { useLanguage } from '../context/LanguageContext';
import type { IndicatorParams, TechnicalSummary } from '../lib/types';

interface Props {
  technical: TechnicalSummary;
  params: IndicatorParams;
  onChangeParams: (next: IndicatorParams) => void;
  precision: number;
}

export function TechnicalPage({ technical, params, onChangeParams, precision }: Props) {
  const { t, term } = useLanguage();
  const { latest, fibs, volumeProfile } = technical;

  const update = (key: keyof IndicatorParams, value: number) => {
    if (!Number.isFinite(value)) return;
    onChangeParams({ ...params, [key]: value });
  };

  const maxBinVol = Math.max(1, ...volumeProfile.bins.map((b) => b.volume));

  const readings = [
    { name: 'EMA 20', value: latest.ema20, note: latest.ema20 ? (latest.close > latest.ema20 ? 'Above (Bullish)' : 'Below (Bearish)') : 'Insufficient bars' },
    { name: 'EMA 50', value: latest.ema50, note: latest.ema50 ? (latest.close > latest.ema50 ? 'Above (Bullish)' : 'Below (Bearish)') : 'Insufficient bars' },
    { name: 'EMA 100', value: latest.ema100, note: latest.ema100 ? (latest.close > latest.ema100 ? 'Above (Bullish)' : 'Below (Bearish)') : 'Insufficient bars' },
    { name: 'EMA 200', value: latest.ema200, note: latest.ema200 ? (latest.close > latest.ema200 ? 'Above (Bullish)' : 'Below (Bearish)') : 'Insufficient bars' },
    { name: `SMA (${params.smaPeriod})`, value: latest.sma, note: latest.sma ? (latest.close > latest.sma ? 'Bullish bias' : 'Bearish bias') : 'Insufficient bars' },
    { name: `RSI (${params.rsiPeriod})`, value: latest.rsi, note: latest.rsi !== null ? (latest.rsi > 70 ? 'Overbought' : latest.rsi < 30 ? 'Oversold' : latest.rsi >= 50 ? 'Bullish momentum' : 'Bearish momentum') : '—' },
    { name: `MACD (${params.macdFast},${params.macdSlow},${params.macdSignal})`, value: latest.macd, note: latest.macdHistogram !== null ? (latest.macdHistogram > 0 ? 'Expanding positive' : 'Expanding negative') : '—' },
    { name: `Bollinger (${params.bbPeriod},${params.bbStdDev})`, value: latest.bbMiddle, note: latest.bbUpper && latest.bbLower ? `${latest.bbLower.toFixed(precision)} – ${latest.bbUpper.toFixed(precision)}` : '—' },
    { name: 'Ichimoku Tenkan / Kijun', value: latest.tenkan, note: latest.kijun ? `Kijun ${latest.kijun.toFixed(precision)}` : '—' },
    { name: `ATR (${params.atrPeriod})`, value: latest.atr, note: 'Average bar volatility' },
    { name: 'Session VWAP', value: latest.vwap, note: latest.vwap ? (latest.close > latest.vwap ? 'Trading above fair value' : 'Trading below fair value') : '—' },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-[#11161F] border border-[#1E2633] rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h1 className="text-base font-semibold text-[#E6EDF3]">{t('tech.title')}</h1>
            <p className="text-xs text-[#64748B] mt-0.5">{t('tech.subtitle')}</p>
          </div>
          <span className={`text-xs font-medium ${latest.trendBias === 'Bullish' ? 'text-[#10B981]' : latest.trendBias === 'Bearish' ? 'text-[#EF4444]' : 'text-[#F59E0B]'}`}>
            {t('tech.compositeBias')}: {term(latest.trendBias)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          {[
            { label: t('tech.rsiPeriod'), key: 'rsiPeriod' as const, min: 4, max: 50 },
            { label: t('tech.macdFast'), key: 'macdFast' as const, min: 4, max: 40 },
            { label: t('tech.macdSlow'), key: 'macdSlow' as const, min: 10, max: 80 },
            { label: t('tech.smaPeriod'), key: 'smaPeriod' as const, min: 5, max: 200 },
            { label: t('tech.bbPeriod'), key: 'bbPeriod' as const, min: 5, max: 60 },
            { label: t('tech.atrPeriod'), key: 'atrPeriod' as const, min: 5, max: 50 },
          ].map((f) => (
            <label key={f.key} className="block space-y-1">
              <span className="text-[#94A3B8]">{f.label}</span>
              <input
                type="number"
                min={f.min}
                max={f.max}
                value={params[f.key]}
                onChange={(e) => update(f.key, Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-lg bg-[#0B0E14] border border-[#2A3548] font-mono tabular-nums text-[#E6EDF3] focus:outline-none focus:border-[#D4A843]"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Oscillators */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <section className="bg-[#11161F] border border-[#1E2633] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#E6EDF3]">RSI ({params.rsiPeriod})</h2>
            <span className="font-mono text-xs tabular-nums text-[#D4A843]">
              {latest.rsi !== null ? latest.rsi.toFixed(2) : '—'}
            </span>
          </div>
          <div className="rounded-lg overflow-hidden border border-[#1E2633]" dir="ltr">
            <RsiChart data={technical.rsi} height={180} />
          </div>
        </section>

        <section className="bg-[#11161F] border border-[#1E2633] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#E6EDF3]" dir="ltr">
              MACD ({params.macdFast}, {params.macdSlow}, {params.macdSignal})
            </h2>
            <span className={`font-mono text-xs tabular-nums ${(latest.macdHistogram ?? 0) >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`} dir="ltr">
              Hist {latest.macdHistogram !== null ? latest.macdHistogram.toFixed(2) : '—'}
            </span>
          </div>
          <div className="rounded-lg overflow-hidden border border-[#1E2633]" dir="ltr">
            <MacdChart data={technical.macd} height={180} />
          </div>
        </section>
      </div>

      {/* Readings Table + Volume Profile */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 bg-[#11161F] border border-[#1E2633] rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#E6EDF3] mb-3">{t('tech.matrixTitle')}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-[#1E2633] text-[#64748B]">
                  <th className="py-2 pe-3 font-medium text-start">{t('tech.colIndicator')}</th>
                  <th className="py-2 px-3 font-medium text-end">{t('tech.colValue')}</th>
                  <th className="py-2 ps-3 font-medium text-end">{t('tech.colInterp')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2633]">
                {readings.map((r) => (
                  <tr key={r.name}>
                    <td className="py-2.5 pe-3 font-medium text-[#E6EDF3] whitespace-nowrap" dir="ltr">{r.name}</td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#D4A843]" dir="ltr">
                      {r.value !== null ? r.value.toFixed(precision) : '—'}
                    </td>
                    <td className="py-2.5 ps-3 text-end text-[#94A3B8] whitespace-nowrap" dir="ltr">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-5 bg-[#11161F] border border-[#1E2633] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#E6EDF3]">{t('tech.volProfile')}</h2>
              <p className="text-[11px] text-[#64748B] font-mono tabular-nums mt-0.5" dir="ltr">
                POC {volumeProfile.poc.toFixed(precision)} · VAL {volumeProfile.val.toFixed(precision)} · VAH {volumeProfile.vah.toFixed(precision)}
              </p>
            </div>
          </div>
          <div className="space-y-1.5 pt-1">
            {[...volumeProfile.bins].reverse().map((bin) => {
              const pct = (bin.volume / maxBinVol) * 100;
              return (
                <div key={bin.priceMid} className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                  <span className={`w-16 text-right shrink-0 ${bin.isPoc ? 'text-[#D4A843] font-semibold' : 'text-[#94A3B8]'}`}>
                    {bin.priceMid.toFixed(precision)}
                  </span>
                  <div className="flex-1 h-3.5 bg-[#0B0E14] rounded-xs overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        bin.isPoc
                          ? 'bg-[#D4A843]'
                          : bin.inValueArea
                            ? 'bg-[#38BDF8]/55'
                            : 'bg-[#334155]/60'
                      }`}
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                  <span className="w-12 text-right text-[#64748B] shrink-0">
                    {bin.volume >= 1000 ? `${(bin.volume / 1000).toFixed(1)}k` : bin.volume}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Fibonacci Table */}
      <section className="bg-[#11161F] border border-[#1E2633] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-[#E6EDF3]">
            {t('tech.fibTitle')} ({fibs.direction === 'bullish' ? t('tech.bullishLeg') : t('tech.bearishLeg')})
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#94A3B8]" dir="ltr">
            {t('tech.low')} {fibs.swingLow.toFixed(precision)} → {t('tech.high')} {fibs.swingHigh.toFixed(precision)}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {fibs.levels.map((lvl) => (
            <div key={lvl.label} className="bg-[#0B0E14] border border-[#1E2633] rounded-lg px-3 py-2.5">
              <div className="text-[11px] text-[#64748B]">{lvl.label}</div>
              <div
                className={`font-mono text-sm font-medium tabular-nums mt-0.5 ${
                  lvl.ratio === 0.618 || lvl.ratio === 0.705
                    ? 'text-[#D4A843]'
                    : lvl.kind === 'extension'
                      ? 'text-[#10B981]'
                      : 'text-[#E6EDF3]'
                }`}
              >
                {lvl.price.toFixed(precision)}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
