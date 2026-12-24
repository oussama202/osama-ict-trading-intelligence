import { useMemo } from 'react';
import { EquityCurveChart } from '../components/SubCharts';
import type { JournalEntry, TimeValue } from '../lib/types';

interface Props {
  entries: JournalEntry[];
  initialCapital: number;
}

export function AnalyticsPage({ entries, initialCapital }: Props) {
  const stats = useMemo(() => {
    const closed = entries.filter((e) => e.status === 'WIN' || e.status === 'LOSS' || e.status === 'BREAKEVEN');
    const wins = closed.filter((e) => e.status === 'WIN');
    const losses = closed.filter((e) => e.status === 'LOSS');
    const netPnl = closed.reduce((s, e) => s + (e.pnl ?? 0), 0);
    const grossWin = wins.reduce((s, e) => s + Math.max(0, e.pnl ?? 0), 0);
    const grossLoss = Math.abs(losses.reduce((s, e) => s + Math.min(0, e.pnl ?? 0), 0));
    const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99 : 0;
    const avgR =
      closed.length > 0
        ? closed.reduce((s, e) => s + (e.rMultiple ?? 0), 0) / closed.length
        : 0;
    const avgDiscipline =
      closed.filter((e) => e.disciplineRating).length > 0
        ? closed.reduce((s, e) => s + (e.disciplineRating ?? 0), 0) /
          closed.filter((e) => e.disciplineRating).length
        : null;

    // Group by Strategy
    const byStrat = new Map<string, JournalEntry[]>();
    for (const e of closed) {
      const k = (e.strategy && e.strategy.trim()) || e.setupTag || 'Unspecified';
      const arr = byStrat.get(k) ?? [];
      arr.push(e);
      byStrat.set(k, arr);
    }
    const strategyRows = Array.from(byStrat.entries())
      .map(([name, list]) => {
        const w = list.filter((e) => e.status === 'WIN').length;
        const pnl = list.reduce((s, e) => s + (e.pnl ?? 0), 0);
        return {
          name,
          trades: list.length,
          winRate: (w / list.length) * 100,
          pnl,
          avgR: list.reduce((s, e) => s + (e.rMultiple ?? 0), 0) / list.length,
        };
      })
      .sort((a, b) => b.pnl - a.pnl);

    // Group by Session
    const bySession = new Map<string, JournalEntry[]>();
    for (const e of closed) {
      const k = (e.session && e.session.trim()) || 'Unspecified';
      const arr = bySession.get(k) ?? [];
      arr.push(e);
      bySession.set(k, arr);
    }
    const sessionRows = Array.from(bySession.entries()).map(([name, list]) => {
      const w = list.filter((e) => e.status === 'WIN').length;
      const pnl = list.reduce((s, e) => s + (e.pnl ?? 0), 0);
      return { name, trades: list.length, winRate: (w / list.length) * 100, pnl };
    });

    // Equity curve
    const sorted = [...closed].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    let running = initialCapital;
    const baseTime =
      sorted.length > 0
        ? Math.floor(new Date(sorted[0].createdAt).getTime() / 1000) - 3600
        : Math.floor(Date.now() / 1000);
    const equityCurve: TimeValue[] = [{ time: baseTime, value: running }];
    sorted.forEach((tr, i) => {
      running += tr.pnl ?? 0;
      const ts = Math.floor(new Date(tr.createdAt).getTime() / 1000);
      const prev = equityCurve[equityCurve.length - 1].time;
      equityCurve.push({ time: ts > prev ? ts : prev + 60 + i, value: Math.round(running * 100) / 100 });
    });

    return {
      closedCount: closed.length,
      winRate: closed.length > 0 ? (wins.length / closed.length) * 100 : 0,
      netPnl,
      profitFactor,
      avgR,
      avgDiscipline,
      strategyRows,
      sessionRows,
      equityCurve,
    };
  }, [entries, initialCapital]);

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Closed Trades</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#E6EDF3] mt-1">{stats.closedCount}</div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Win Rate</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#D4A843] mt-1" dir="ltr">
            {stats.winRate.toFixed(1)}%
          </div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Profit Factor</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#10B981] mt-1" dir="ltr">
            {stats.profitFactor.toFixed(2)}
          </div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Average R</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#F2CF7E] mt-1" dir="ltr">
            {stats.avgR.toFixed(2)}R
          </div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#64748B]">Discipline Avg</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#E6EDF3] mt-1" dir="ltr">
            {stats.avgDiscipline !== null ? `${stats.avgDiscipline.toFixed(1)}/5` : '—'}
          </div>
        </div>
      </section>

      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-sm font-semibold text-[#F5E6B8]">Realized Journal Equity Curve</h1>
            <p className="text-xs text-[#8C99AC] mt-0.5">
              Calculated strictly from closed trades logged in your OSAMA Trading Journal.
            </p>
          </div>
          <div
            className={`font-mono text-base font-semibold tabular-nums ${
              stats.netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
            dir="ltr"
          >
            {stats.netPnl >= 0 ? '+' : ''}${stats.netPnl.toFixed(2)}
          </div>
        </div>
        <div className="rounded-lg overflow-hidden border border-[#1E2633]" dir="ltr">
          <EquityCurveChart data={stats.equityCurve} initialCapital={initialCapital} height={260} />
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#E6EDF3] mb-3">Performance by ICT Strategy</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#1E2633] text-[#64748B]">
                  <th className="py-2 pe-3 text-start font-medium">Strategy</th>
                  <th className="py-2 px-3 text-end font-medium">Trades</th>
                  <th className="py-2 px-3 text-end font-medium">Win Rate</th>
                  <th className="py-2 px-3 text-end font-medium">Avg R</th>
                  <th className="py-2 ps-3 text-end font-medium">Net PnL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A202C]">
                {stats.strategyRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#64748B]">
                      Close trades in your journal to unlock strategy attribution.
                    </td>
                  </tr>
                ) : (
                  stats.strategyRows.map((row) => (
                    <tr key={row.name}>
                      <td className="py-2.5 pe-3 font-medium text-[#E6EDF3]">{row.name}</td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#94A3B8]">{row.trades}</td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#D4A843]" dir="ltr">
                        {row.winRate.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#CBD5E1]" dir="ltr">
                        {row.avgR.toFixed(2)}R
                      </td>
                      <td
                        className={`py-2.5 ps-3 text-end font-mono tabular-nums font-medium ${
                          row.pnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                        dir="ltr"
                      >
                        ${row.pnl.toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-5 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#E6EDF3] mb-3">Performance by Session</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#1E2633] text-[#64748B]">
                  <th className="py-2 pe-3 text-start font-medium">Session</th>
                  <th className="py-2 px-3 text-end font-medium">Trades</th>
                  <th className="py-2 px-3 text-end font-medium">Win Rate</th>
                  <th className="py-2 ps-3 text-end font-medium">Net PnL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A202C]">
                {stats.sessionRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[#64748B]">
                      No closed journal entries yet.
                    </td>
                  </tr>
                ) : (
                  stats.sessionRows.map((row) => (
                    <tr key={row.name}>
                      <td className="py-2.5 pe-3 font-medium text-[#E6EDF3]">{row.name}</td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#94A3B8]">{row.trades}</td>
                      <td className="py-2.5 px-3 text-end font-mono tabular-nums text-[#D4A843]" dir="ltr">
                        {row.winRate.toFixed(1)}%
                      </td>
                      <td
                        className={`py-2.5 ps-3 text-end font-mono tabular-nums font-medium ${
                          row.pnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                        dir="ltr"
                      >
                        ${row.pnl.toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
