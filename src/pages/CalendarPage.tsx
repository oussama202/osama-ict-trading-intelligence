import { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import type { EconomicEvent, MacroTicker } from '../lib/types';

interface Props {
  events: EconomicEvent[];
  sourceLabel: string;
  macroTickers: MacroTicker[];
}

export function CalendarPage({ events, sourceLabel, macroTickers }: Props) {
  const { t, term } = useLanguage();
  const [impactFilter, setImpactFilter] = useState<'All' | 'High' | 'Medium'>('All');
  const [queryText, setQueryText] = useState('');

  const filtered = events.filter((e) => {
    if (impactFilter !== 'All' && e.impact !== impactFilter) return false;
    if (queryText.trim()) {
      const q = queryText.toLowerCase();
      return (
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.explanation.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="bg-[#11161F] border border-[#1E2633] rounded-xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold text-[#E6EDF3]">{t('cal.title')}</h1>
          <p className="text-xs text-[#94A3B8] mt-0.5" dir="ltr">{sourceLabel}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={t('cal.searchPlaceholder')}
            aria-label={t('cal.searchPlaceholder')}
            className="px-3 py-1.5 text-xs rounded-lg bg-[#0B0E14] border border-[#2A3548] text-[#E6EDF3] placeholder:text-[#64748B] focus:outline-none focus:border-[#D4A843]"
          />
          <div className="flex items-center gap-1 p-1 bg-[#0B0E14] rounded-lg border border-[#1E2633]">
            {(['All', 'High', 'Medium'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setImpactFilter(lvl)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                  impactFilter === lvl ? 'bg-[#D4A843] text-[#0B0E14]' : 'text-[#94A3B8] hover:text-[#E6EDF3]'
                }`}
              >
                {lvl === 'All' ? t('cal.all') : lvl === 'High' ? t('cal.high') : t('cal.medium')}
              </button>
            ))}
          </div>
        </div>
      </div>

      {macroTickers.length > 0 && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {macroTickers.map((tk) => (
            <div key={tk.symbol} className="bg-[#11161F] border border-[#1E2633] rounded-xl px-4 py-3">
              <div className="text-xs text-[#94A3B8] truncate" dir="ltr">{tk.label}</div>
              <div className="flex items-baseline justify-between mt-1 font-mono tabular-nums" dir="ltr">
                <span className="text-lg font-semibold text-[#E6EDF3]">
                  {tk.price !== null ? tk.price.toFixed(tk.symbol === '^TNX' ? 3 : 2) : t('dash.unavailable')}
                </span>
                {tk.changePct !== null && (
                  <span className={`text-xs ${(tk.changePct ?? 0) >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
                    {tk.changePct >= 0 ? '+' : ''}
                    {tk.changePct.toFixed(2)}%
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[#64748B] mt-0.5">{t(`prov.${tk.provenance.status}` as 'prov.delayed')}</div>
            </div>
          ))}
        </section>
      )}

      <section className="bg-[#11161F] border border-[#1E2633] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start border-collapse">
            <thead>
              <tr className="border-b border-[#1E2633] text-[#64748B] bg-[#0E131B]">
                <th className="py-3 px-4 font-medium text-start">{t('cal.colSchedule')}</th>
                <th className="py-3 px-4 font-medium text-start">{t('cal.colEvent')}</th>
                <th className="py-3 px-4 font-medium text-start">{t('cal.colImpact')}</th>
                <th className="py-3 px-4 font-medium text-end">{t('cal.colActual')}</th>
                <th className="py-3 px-4 font-medium text-end">{t('cal.colForecast')}</th>
                <th className="py-3 px-4 font-medium text-end">{t('cal.colPrev')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2633]">
              {filtered.map((ev) => (
                <tr key={ev.id} className="align-top hover:bg-[#161D29]/60">
                  <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[#94A3B8]" dir="ltr">
                    <div>{ev.dateUtc}</div>
                    <div className="text-[11px] text-[#64748B]">{ev.timeUtc}</div>
                  </td>
                  <td className="py-3.5 px-4 max-w-xl">
                    <div className="text-[#E6EDF3] font-medium" dir="ltr">
                      {ev.title} <span className="text-[#64748B] font-normal">· {ev.category} · {ev.goldImpactBias}</span>
                    </div>
                    <p className="text-[11px] text-[#94A3B8] mt-1 leading-relaxed" dir="ltr">{ev.explanation}</p>
                  </td>
                  <td className={`py-3.5 px-4 font-medium whitespace-nowrap ${ev.impact === 'High' ? 'text-[#EF4444]' : 'text-[#F59E0B]'}`}>
                    {term(ev.impact)}
                  </td>
                  <td className="py-3.5 px-4 text-end font-mono tabular-nums text-[#E6EDF3] whitespace-nowrap" dir="ltr">
                    {ev.actual ?? t('cal.pending')}
                  </td>
                  <td className="py-3.5 px-4 text-end font-mono tabular-nums text-[#D4A843] whitespace-nowrap" dir="ltr">
                    {ev.forecast}
                  </td>
                  <td className="py-3.5 px-4 text-end font-mono tabular-nums text-[#94A3B8] whitespace-nowrap" dir="ltr">
                    {ev.previous}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
