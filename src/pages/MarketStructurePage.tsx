import { CandlestickChart } from '../components/CandlestickChart';
import type { AdvancedIctAnalysis } from '../lib/ictAdvanced';
import type { TickDirection } from '../lib/liveCandle';
import type { Candle, SmcAnalysis } from '../lib/types';

interface Props {
  candles: Candle[];
  smc: SmcAnalysis;
  adv: AdvancedIctAnalysis;
  precision: number;
  liveActive: boolean;
  tickDirection: TickDirection;
  tickCount: number;
  chartResetKey: number;
}

export function MarketStructurePage({
  candles,
  smc,
  adv,
  precision,
  liveActive,
  tickDirection,
  tickCount,
  chartResetKey,
}: Props) {
  const biasColor = (b: string) =>
    b === 'Bullish' ? 'text-[#10B981]' : b === 'Bearish' ? 'text-[#EF4444]' : 'text-[#F59E0B]';

  const recentSwings = [...adv.labeledSwings].slice(-20).reverse();
  const structureLog = [...adv.mssEvents, ...adv.bosEvents, ...adv.chochEvents]
    .sort((a, b) => b.time - a.time)
    .slice(0, 18);

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">External Structure</div>
          <div className={`text-xl font-semibold mt-1 ${biasColor(adv.externalStructureBias)}`}>
            {adv.externalStructureBias}
          </div>
          <div className="text-[11px] text-[#8C99AC] mt-0.5">5-bar major swings</div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Internal Structure</div>
          <div className={`text-xl font-semibold mt-1 ${biasColor(adv.internalStructureBias)}`}>
            {adv.internalStructureBias}
          </div>
          <div className="text-[11px] text-[#8C99AC] mt-0.5">2-bar intraday swings</div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Confirmed MSS</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#D4A843] mt-1">
            {adv.mssEvents.length}
          </div>
          <div className="text-[11px] text-[#8C99AC] mt-0.5">CHoCH + displacement</div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Displacements</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#E6EDF3] mt-1">
            {adv.displacements.length}
          </div>
          <div className="text-[11px] text-[#8C99AC] mt-0.5">Body ≥ 1.5× ATR(14)</div>
        </div>
      </section>

      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-sm font-semibold text-[#F5E6B8]">ICT Market Structure Map</h1>
            <p className="text-xs text-[#8C99AC] mt-0.5">
              HH / HL / LH / LL swings with BOS, CHoCH, MSS, and Dealing Range ({adv.dealingRange.zone} · {adv.dealingRange.positionPct}%)
            </p>
          </div>
          <div className="text-xs font-mono text-[#D4A843]" dir="ltr">
            EQ {adv.dealingRange.equilibrium.toFixed(precision)}
          </div>
        </div>
        <div className="rounded-lg overflow-hidden border border-[#1E2633]">
          <CandlestickChart
            candles={candles}
            height={380}
            smc={smc}
            overlays={{ smcStructure: true, smcPremiumDiscount: true }}
            precision={precision}
            liveActive={liveActive}
            tickDirection={tickDirection}
            tickCount={tickCount}
            resetKey={chartResetKey}
          />
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-5 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#E6EDF3] mb-3">BOS / CHoCH / MSS Events</h2>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#1E2633] text-[#64748B]">
                  <th className="py-2 pe-2 text-start font-medium">Event</th>
                  <th className="py-2 px-2 text-start font-medium">Direction</th>
                  <th className="py-2 px-2 text-end font-medium">Level</th>
                  <th className="py-2 ps-2 text-end font-medium">Time (UTC)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A202C]">
                {structureLog.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-[#64748B]">
                      No structural breaks detected in current window.
                    </td>
                  </tr>
                ) : (
                  structureLog.map((ev) => (
                    <tr key={`${ev.type}-${ev.id}`}>
                      <td className="py-2 pe-2 font-mono font-semibold text-[#D4A843]">{ev.type}</td>
                      <td
                        className={`py-2 px-2 capitalize font-medium ${
                          ev.direction === 'bullish' ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                      >
                        {ev.direction}
                      </td>
                      <td className="py-2 px-2 text-end font-mono tabular-nums text-[#E6EDF3]" dir="ltr">
                        {ev.price.toFixed(precision)}
                      </td>
                      <td className="py-2 ps-2 text-end font-mono text-[#8C99AC]" dir="ltr">
                        {new Date(ev.time * 1000).toISOString().slice(5, 16).replace('T', ' ')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-4 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#E6EDF3] mb-3">Labeled Swings (HH / HL / LH / LL)</h2>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#1E2633] text-[#64748B]">
                  <th className="py-2 pe-2 text-start font-medium">Label</th>
                  <th className="py-2 px-2 text-start font-medium">Tier</th>
                  <th className="py-2 ps-2 text-end font-medium">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A202C]">
                {recentSwings.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-[#64748B]">Awaiting swings.</td>
                  </tr>
                ) : (
                  recentSwings.map((sw, idx) => (
                    <tr key={`${sw.tier}-${sw.index}-${idx}`}>
                      <td
                        className={`py-2 pe-2 font-mono font-semibold ${
                          sw.structureLabel === 'HH' || sw.structureLabel === 'HL'
                            ? 'text-[#10B981]'
                            : 'text-[#EF4444]'
                        }`}
                      >
                        {sw.structureLabel}
                      </td>
                      <td className="py-2 px-2 capitalize text-[#8C99AC]">{sw.tier}</td>
                      <td className="py-2 ps-2 text-end font-mono tabular-nums text-[#E6EDF3]" dir="ltr">
                        {sw.price.toFixed(precision)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-3 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#E6EDF3] mb-3">Displacement Candles</h2>
          <div className="divide-y divide-[#1A202C] max-h-80 overflow-y-auto text-xs">
            {adv.displacements.length === 0 ? (
              <div className="py-6 text-center text-[#64748B]">No ≥1.5× ATR displacements.</div>
            ) : (
              [...adv.displacements].reverse().map((d) => (
                <div key={`${d.time}-${d.index}`} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div
                      className={`font-medium capitalize ${
                        d.direction === 'bullish' ? 'text-[#10B981]' : 'text-[#EF4444]'
                      }`}
                    >
                      {d.direction}
                    </div>
                    <div className="text-[11px] font-mono text-[#64748B]" dir="ltr">
                      {new Date(d.time * 1000).toISOString().slice(5, 16).replace('T', ' ')}
                    </div>
                  </div>
                  <div className="text-end font-mono tabular-nums" dir="ltr">
                    <div className="text-[#D4A843] font-semibold">{d.atrRatio.toFixed(2)}× ATR</div>
                    <div className="text-[11px] text-[#8C99AC]">${d.bodySize.toFixed(2)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
