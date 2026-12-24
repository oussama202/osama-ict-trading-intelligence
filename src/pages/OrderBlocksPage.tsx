import { useState } from 'react';
import { CandlestickChart } from '../components/CandlestickChart';
import type { AdvancedIctAnalysis, ExtendedOrderBlock } from '../lib/ictAdvanced';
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

type ObTab = 'ob' | 'breaker' | 'mitigation' | 'rejection';

export function OrderBlocksPage({
  candles,
  smc,
  adv,
  precision,
  liveActive,
  tickDirection,
  tickCount,
  chartResetKey,
}: Props) {
  const [tab, setTab] = useState<ObTab>('ob');

  const rows: ExtendedOrderBlock[] =
    tab === 'ob'
      ? [...adv.orderBlocks].reverse()
      : tab === 'breaker'
        ? [...adv.breakerBlocks].reverse()
        : tab === 'mitigation'
          ? [...adv.mitigationBlocks].reverse()
          : [...adv.rejectionBlocks].reverse();

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Order Blocks</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#E6EDF3] mt-1">
            {adv.orderBlocks.length}
          </div>
          <div className="text-[11px] text-[#8C99AC] mt-0.5">
            {adv.orderBlocks.filter((o) => o.statusLabel === 'Fresh').length} fresh institutional
          </div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Breaker Blocks</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#D4A843] mt-1">
            {adv.breakerBlocks.length}
          </div>
          <div className="text-[11px] text-[#8C99AC] mt-0.5">Invalidated & flipped OBs</div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Mitigation Blocks</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#10B981] mt-1">
            {adv.mitigationBlocks.length}
          </div>
          <div className="text-[11px] text-[#8C99AC] mt-0.5">Failed-swing retracement</div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Rejection Blocks</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#F2CF7E] mt-1">
            {adv.rejectionBlocks.length}
          </div>
          <div className="text-[11px] text-[#8C99AC] mt-0.5">≥55% wick extremes</div>
        </div>
      </section>

      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4 space-y-3">
        <div>
          <h1 className="text-sm font-semibold text-[#F5E6B8]">Institutional Order Block Zones</h1>
          <p className="text-xs text-[#8C99AC] mt-0.5">
            Active and historical supply/demand footprints before displacement legs.
          </p>
        </div>
        <div className="rounded-lg overflow-hidden border border-[#1E2633]">
          <CandlestickChart
            candles={candles}
            height={360}
            smc={smc}
            overlays={{ smcOrderBlocks: true }}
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
          <h2 className="text-sm font-semibold text-[#E6EDF3]">Block Taxonomy</h2>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#06070A] rounded-lg border border-[#1E2633]">
            {(
              [
                { id: 'ob', label: `OB (${adv.orderBlocks.length})` },
                { id: 'breaker', label: `Breaker (${adv.breakerBlocks.length})` },
                { id: 'mitigation', label: `Mitigation (${adv.mitigationBlocks.length})` },
                { id: 'rejection', label: `Rejection (${adv.rejectionBlocks.length})` },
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
                <th className="py-2 pe-3 text-start font-medium">Block</th>
                <th className="py-2 px-3 text-start font-medium">Bias</th>
                <th className="py-2 px-3 text-end font-medium">Zone (Low – High)</th>
                <th className="py-2 px-3 text-end font-medium">Mean Threshold</th>
                <th className="py-2 ps-3 text-end font-medium">Lifecycle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A202C]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#64748B]">
                    No {tab} blocks detected on current candles.
                  </td>
                </tr>
              ) : (
                rows.map((ob) => (
                  <tr key={ob.id} className="hover:bg-[#131720]/50">
                    <td className="py-2.5 pe-3 font-medium text-[#E6EDF3]">{ob.label}</td>
                    <td
                      className={`py-2.5 px-3 capitalize font-medium ${
                        ob.direction === 'bullish' ? 'text-[#10B981]' : 'text-[#EF4444]'
                      }`}
                    >
                      {ob.direction}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#CBD5E1]" dir="ltr">
                      {ob.bottom.toFixed(precision)} – {ob.top.toFixed(precision)}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#D4A843]" dir="ltr">
                      {ob.midpoint.toFixed(precision)}
                    </td>
                    <td
                      className={`py-2.5 ps-3 text-end font-medium ${
                        ob.statusLabel === 'Fresh'
                          ? 'text-[#10B981]'
                          : ob.statusLabel === 'Flipped'
                            ? 'text-[#D4A843]'
                            : ob.statusLabel === 'Invalidated'
                              ? 'text-[#EF4444]'
                              : 'text-[#8C99AC]'
                      }`}
                    >
                      {ob.statusLabel}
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
