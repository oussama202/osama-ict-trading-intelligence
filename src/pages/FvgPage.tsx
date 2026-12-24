import { useState } from 'react';
import { CandlestickChart } from '../components/CandlestickChart';
import type { AdvancedIctAnalysis, ExtendedFvg } from '../lib/ictAdvanced';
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

type TabKey = 'fvg' | 'ifvg' | 'bpr';

export function FvgPage({
  candles,
  smc,
  adv,
  precision,
  liveActive,
  tickDirection,
  tickCount,
  chartResetKey,
}: Props) {
  const [tab, setTab] = useState<TabKey>('fvg');
  const activeCount = adv.fvgs.filter((f) => f.statusLabel === 'Active').length;
  const mitigatedCount = adv.fvgs.filter((f) => f.statusLabel === 'Mitigated').length;

  const rows: ExtendedFvg[] =
    tab === 'fvg'
      ? [...adv.fvgs].reverse()
      : tab === 'ifvg'
        ? [...adv.inverseFvgs].reverse()
        : [...adv.balancedPriceRanges].reverse();

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Active FVGs</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#10B981] mt-1">{activeCount}</div>
          <div className="text-[11px] text-[#8C99AC] mt-0.5">Unmitigated imbalances</div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Mitigated FVGs</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#D4A843] mt-1">{mitigatedCount}</div>
          <div className="text-[11px] text-[#8C99AC] mt-0.5">Tested 50% CE</div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Inverse FVGs (IFVG)</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#E6EDF3] mt-1">
            {adv.inverseFvgs.length}
          </div>
          <div className="text-[11px] text-[#8C99AC] mt-0.5">Closed-through flips</div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Balanced Price Ranges</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#F2CF7E] mt-1">
            {adv.balancedPriceRanges.length}
          </div>
          <div className="text-[11px] text-[#8C99AC] mt-0.5">Overlapping dual FVGs</div>
        </div>
      </section>

      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4 space-y-3">
        <div>
          <h1 className="text-sm font-semibold text-[#F5E6B8]">Fair Value Gap & Imbalance Chart</h1>
          <p className="text-xs text-[#8C99AC] mt-0.5">
            Institutional 3-candle price inefficiencies with Consequent Encroachment (50% CE) equilibrium levels.
          </p>
        </div>
        <div className="rounded-lg overflow-hidden border border-[#1E2633]">
          <CandlestickChart
            candles={candles}
            height={360}
            smc={smc}
            overlays={{ smcFvg: true }}
            precision={precision}
            liveActive={liveActive}
            tickDirection={tickDirection}
            tickCount={tickCount}
            resetKey={chartResetKey}
          />
        </div>
      </section>

      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#E6EDF3]">Imbalance Taxonomy</h2>
          <div className="flex items-center gap-1 p-1 bg-[#06070A] rounded-lg border border-[#1E2633]">
            {(
              [
                { id: 'fvg', label: `FVG (${adv.fvgs.length})` },
                { id: 'ifvg', label: `IFVG (${adv.inverseFvgs.length})` },
                { id: 'bpr', label: `BPR (${adv.balancedPriceRanges.length})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  tab === item.id ? 'bg-[#D4A843] text-[#06070A]' : 'text-[#8C99AC] hover:text-[#E6EDF3]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#1E2633] text-[#64748B]">
                <th className="py-2 pe-3 text-start font-medium">Zone</th>
                <th className="py-2 px-3 text-start font-medium">Direction</th>
                <th className="py-2 px-3 text-end font-medium">Bounds (Low – High)</th>
                <th className="py-2 px-3 text-end font-medium">CE (50%)</th>
                <th className="py-2 px-3 text-end font-medium">Gap Size</th>
                <th className="py-2 ps-3 text-end font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A202C]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#64748B]">
                    No {tab.toUpperCase()} zones found on the active timeframe.
                  </td>
                </tr>
              ) : (
                rows.map((z) => (
                  <tr key={z.id} className="hover:bg-[#131720]/50">
                    <td className="py-2.5 pe-3 font-medium text-[#E6EDF3]">{z.label}</td>
                    <td
                      className={`py-2.5 px-3 capitalize font-medium ${
                        z.direction === 'bullish' ? 'text-[#10B981]' : 'text-[#EF4444]'
                      }`}
                    >
                      {z.direction}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#CBD5E1]" dir="ltr">
                      {z.bottom.toFixed(precision)} – {z.top.toFixed(precision)}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#D4A843]" dir="ltr">
                      {z.ce.toFixed(precision)}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#8C99AC]" dir="ltr">
                      {(z.top - z.bottom).toFixed(precision)}
                    </td>
                    <td
                      className={`py-2.5 ps-3 text-end font-medium ${
                        z.statusLabel === 'Active'
                          ? 'text-[#10B981]'
                          : z.statusLabel === 'Inverted'
                            ? 'text-[#D4A843]'
                            : z.statusLabel === 'Invalidated'
                              ? 'text-[#EF4444]'
                              : 'text-[#8C99AC]'
                      }`}
                    >
                      {z.statusLabel}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
