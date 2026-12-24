import { CandlestickChart } from '../components/CandlestickChart';
import type { AdvancedIctAnalysis } from '../lib/ictAdvanced';
import type { TickDirection } from '../lib/liveCandle';
import type { Candle, IctAnalysis, SmcAnalysis } from '../lib/types';

interface Props {
  candles: Candle[];
  smc: SmcAnalysis;
  ict: IctAnalysis;
  adv: AdvancedIctAnalysis;
  precision: number;
  liveActive: boolean;
  tickDirection: TickDirection;
  tickCount: number;
  chartResetKey: number;
}

export function LiquidityPage({
  candles,
  smc,
  ict,
  adv,
  precision,
  liveActive,
  tickDirection,
  tickCount,
  chartResetKey,
}: Props) {
  const { pdh, pdl, pwh, pwl, pmh, pml, asianHigh, asianLow } = adv.benchmarks;
  const fmt = (v: number | null) => (v !== null ? v.toFixed(precision) : '—');

  const benchmarkCards = [
    { label: 'PDH / PDL (Prev Day)', hi: fmt(pdh), lo: fmt(pdl) },
    { label: 'PWH / PWL (Prev Week)', hi: fmt(pwh), lo: fmt(pwl) },
    { label: 'PMH / PML (Prev Month)', hi: fmt(pmh), lo: fmt(pml) },
    { label: 'Asian Range High / Low', hi: fmt(asianHigh), lo: fmt(asianLow) },
  ];

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {benchmarkCards.map((b) => (
          <div key={b.label} className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4 space-y-2">
            <div className="text-[11px] uppercase tracking-wider text-[#64748B]">{b.label}</div>
            <div className="flex items-center justify-between font-mono tabular-nums text-sm" dir="ltr">
              <span className="text-[#EF4444]">H {b.hi}</span>
              <span className="text-[#10B981]">L {b.lo}</span>
            </div>
          </div>
        ))}
      </section>

      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-sm font-semibold text-[#F5E6B8]">Liquidity Pools, Sweeps & Key Benchmarks</h1>
            <p className="text-xs text-[#8C99AC] mt-0.5">
              Buy-Side Liquidity (BSL), Sell-Side Liquidity (SSL), EQH/EQL clusters, Inducement, and swept extremes.
            </p>
          </div>
          <div className="text-xs font-mono text-[#D4A843]" dir="ltr">
            Active Pools: {smc.liquidityLevels.filter((l) => !l.swept).length} · Swept: {smc.liquiditySweeps.length}
          </div>
        </div>
        <div className="rounded-lg overflow-hidden border border-[#1E2633]">
          <CandlestickChart
            candles={candles}
            height={380}
            smc={smc}
            ict={ict}
            overlays={{ smcLiquidity: true, ictLevels: true, ictAsian: true }}
            precision={precision}
            liveActive={liveActive}
            tickDirection={tickDirection}
            tickCount={tickCount}
            resetKey={chartResetKey}
          />
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#E6EDF3] mb-3">Liquidity Pools (BSL / SSL / EQH / EQL / IDM)</h2>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#1E2633] text-[#64748B]">
                  <th className="py-2 pe-2 text-start font-medium">Type</th>
                  <th className="py-2 px-2 text-start font-medium">Label</th>
                  <th className="py-2 px-2 text-end font-medium">Touches</th>
                  <th className="py-2 px-2 text-end font-medium">Price</th>
                  <th className="py-2 ps-2 text-end font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A202C]">
                {smc.liquidityLevels.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[#64748B]">No liquidity levels detected.</td>
                  </tr>
                ) : (
                  [...smc.liquidityLevels].reverse().slice(0, 24).map((lvl) => (
                    <tr key={lvl.id}>
                      <td
                        className={`py-2 pe-2 font-mono font-semibold ${
                          lvl.type === 'BSL' || lvl.type === 'EQH'
                            ? 'text-[#EF4444]'
                            : lvl.type === 'SSL' || lvl.type === 'EQL'
                              ? 'text-[#10B981]'
                              : 'text-[#D4A843]'
                        }`}
                      >
                        {lvl.type}
                      </td>
                      <td className="py-2 px-2 text-[#CBD5E1]">{lvl.label}</td>
                      <td className="py-2 px-2 text-end font-mono tabular-nums text-[#8C99AC]">{lvl.touches}</td>
                      <td className="py-2 px-2 text-end font-mono tabular-nums text-[#E6EDF3]" dir="ltr">
                        {lvl.price.toFixed(precision)}
                      </td>
                      <td
                        className={`py-2 ps-2 text-end font-medium ${
                          lvl.swept ? 'text-[#D4A843]' : 'text-[#8C99AC]'
                        }`}
                      >
                        {lvl.swept ? 'Swept' : 'Resting'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-5 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#E6EDF3] mb-3">Confirmed Liquidity Sweeps</h2>
          <div className="divide-y divide-[#1A202C] max-h-80 overflow-y-auto text-xs">
            {smc.liquiditySweeps.length === 0 ? (
              <div className="py-6 text-center text-[#64748B]">No recent sweeps recorded.</div>
            ) : (
              [...smc.liquiditySweeps].reverse().map((sw) => (
                <div key={`sw-${sw.id}`} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-[#F5E6B8]">{sw.type} Raid · {sw.label}</div>
                    <div className="text-[11px] font-mono text-[#64748B]" dir="ltr">
                      {sw.sweepTime ? new Date(sw.sweepTime * 1000).toISOString().slice(5, 16).replace('T', ' ') : '—'} UTC
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-[#D4A843]" dir="ltr">
                    {sw.price.toFixed(precision)}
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
