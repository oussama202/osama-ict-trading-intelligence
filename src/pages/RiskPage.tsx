import { useLanguage } from '../context/LanguageContext';
import { calculatePositionRisk } from '../lib/risk';
import type { RiskInputs } from '../lib/types';

interface Props {
  inputs: RiskInputs;
  onChange: (next: RiskInputs) => void;
  currentPrice: number;
  onUseCurrentPrice: () => void;
}

export function RiskPage({ inputs, onChange, currentPrice, onUseCurrentPrice }: Props) {
  const { t, term } = useLanguage();
  const out = calculatePositionRisk(inputs);

  const setNum = (key: keyof RiskInputs, raw: string) => {
    const val = Number(raw);
    onChange({ ...inputs, [key]: Number.isFinite(val) ? val : 0 });
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#11161F] border border-[#1E2633] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold text-[#E6EDF3]">{t('risk.title')}</h1>
          <p className="text-xs text-[#94A3B8] mt-0.5">{t('risk.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={onUseCurrentPrice}
          className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[#161D29] text-[#D4A843] border border-[#D4A843]/35 hover:bg-[#1E2838] transition-colors whitespace-nowrap shrink-0"
        >
          {t('risk.snapBtn')} (<span dir="ltr">{currentPrice.toFixed(2)}</span>)
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-6 bg-[#11161F] border border-[#1E2633] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#E6EDF3]">{t('risk.inputsTitle')}</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="block space-y-1.5">
              <span className="text-[#94A3B8]">{t('risk.accountBalance')}</span>
              <input
                type="number"
                dir="ltr"
                min={0}
                step={100}
                value={inputs.accountBalance}
                onChange={(e) => setNum('accountBalance', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3548] font-mono tabular-nums text-[#E6EDF3] focus:outline-none focus:border-[#D4A843]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[#94A3B8]">{t('risk.accountCurrency')}</span>
              <select
                dir="ltr"
                value={inputs.accountCurrency}
                onChange={(e) => onChange({ ...inputs, accountCurrency: e.target.value as RiskInputs['accountCurrency'] })}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3548] text-[#E6EDF3] focus:outline-none focus:border-[#D4A843]"
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="CHF">CHF</option>
                <option value="JPY">JPY</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-[#94A3B8]">{t('risk.riskPct')}</span>
              <input
                type="number"
                dir="ltr"
                min={0.1}
                max={20}
                step={0.1}
                value={inputs.riskPct}
                onChange={(e) => setNum('riskPct', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3548] font-mono tabular-nums text-[#E6EDF3] focus:outline-none focus:border-[#D4A843]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[#94A3B8]">{t('risk.entryPrice')}</span>
              <input
                type="number"
                dir="ltr"
                step={0.1}
                value={inputs.entryPrice}
                onChange={(e) => setNum('entryPrice', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3548] font-mono tabular-nums text-[#E6EDF3] focus:outline-none focus:border-[#D4A843]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[#94A3B8]">{t('risk.stopLoss')}</span>
              <input
                type="number"
                dir="ltr"
                step={0.1}
                value={inputs.stopLoss}
                onChange={(e) => setNum('stopLoss', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3548] font-mono tabular-nums text-[#EF4444] focus:outline-none focus:border-[#D4A843]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[#94A3B8]">{t('risk.takeProfit')}</span>
              <input
                type="number"
                dir="ltr"
                step={0.1}
                value={inputs.takeProfit}
                onChange={(e) => setNum('takeProfit', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3548] font-mono tabular-nums text-[#10B981] focus:outline-none focus:border-[#D4A843]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[#94A3B8]">{t('risk.contractSize')}</span>
              <input
                type="number"
                dir="ltr"
                min={1}
                value={inputs.contractSize}
                onChange={(e) => setNum('contractSize', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3548] font-mono tabular-nums text-[#E6EDF3] focus:outline-none focus:border-[#D4A843]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[#94A3B8]">{t('risk.leverage')}</span>
              <input
                type="number"
                dir="ltr"
                min={1}
                value={inputs.leverage}
                onChange={(e) => setNum('leverage', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3548] font-mono tabular-nums text-[#E6EDF3] focus:outline-none focus:border-[#D4A843]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[#94A3B8]">
                {t('risk.commission')} ({inputs.accountCurrency})
              </span>
              <input
                type="number"
                dir="ltr"
                min={0}
                step={0.5}
                value={inputs.commissionPerLot}
                onChange={(e) => setNum('commissionPerLot', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3548] font-mono tabular-nums text-[#E6EDF3] focus:outline-none focus:border-[#D4A843]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[#94A3B8]">{t('risk.tickValue')}</span>
              <input
                type="number"
                dir="ltr"
                min={0.01}
                step={0.1}
                value={inputs.tickValue}
                onChange={(e) => setNum('tickValue', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3548] font-mono tabular-nums text-[#E6EDF3] focus:outline-none focus:border-[#D4A843]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[#94A3B8]">{t('risk.maxDaily')}</span>
              <input
                type="number"
                dir="ltr"
                min={0.5}
                max={100}
                step={0.5}
                value={inputs.maxDailyLossPct}
                onChange={(e) => setNum('maxDailyLossPct', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3548] font-mono tabular-nums text-[#E6EDF3] focus:outline-none focus:border-[#D4A843]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[#94A3B8]">{t('risk.maxDd')}</span>
              <input
                type="number"
                dir="ltr"
                min={1}
                max={100}
                step={0.5}
                value={inputs.maxDrawdownPct}
                onChange={(e) => setNum('maxDrawdownPct', e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3548] font-mono tabular-nums text-[#E6EDF3] focus:outline-none focus:border-[#D4A843]"
              />
            </label>
          </div>
        </section>

        <section className="xl:col-span-6 bg-[#11161F] border border-[#1E2633] rounded-xl p-5 flex flex-col justify-between gap-5">
          <div className="space-y-5">
            <div className="flex items-end justify-between border-b border-[#1E2633] pb-4">
              <div>
                <div className="text-xs text-[#64748B]">
                  {t('risk.recommendedLots')} ({term(out.direction)})
                </div>
                <div
                  className="text-4xl font-mono font-semibold tabular-nums text-[#D4A843] mt-1"
                  data-testid="recommended-lots"
                  dir="ltr"
                >
                  {out.recommendedLots.toFixed(2)} {t('risk.lots')}
                </div>
              </div>
              <div className="text-end font-mono tabular-nums">
                <div className="text-xs font-sans text-[#64748B]">{t('risk.rr')}</div>
                <div className="text-2xl font-semibold text-[#10B981]" dir="ltr">
                  1:{out.riskRewardRatio.toFixed(2)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs font-mono tabular-nums">
              <div>
                <div className="font-sans text-[#64748B]">{t('risk.maxFinancialRisk')}</div>
                <div className="text-base font-semibold text-[#EF4444] mt-0.5" dir="ltr">
                  {inputs.accountCurrency} {out.totalRiskWithCosts.toFixed(2)}
                </div>
                <div className="text-[11px] font-sans text-[#64748B]">
                  {t('risk.inclComm', { curr: inputs.accountCurrency, amt: out.commissionCost.toFixed(2) })}
                </div>
              </div>
              <div>
                <div className="font-sans text-[#64748B]">{t('risk.netProfit')}</div>
                <div className="text-base font-semibold text-[#10B981] mt-0.5" dir="ltr">
                  {inputs.accountCurrency} {out.netProfitAfterCosts.toFixed(2)}
                </div>
                <div className="text-[11px] font-sans text-[#64748B]">
                  {t('risk.targetMove', { amt: out.targetDistance.toFixed(2) })}
                </div>
              </div>
              <div>
                <div className="font-sans text-[#64748B]">{t('risk.exposure')}</div>
                <div className="text-sm font-semibold text-[#E6EDF3] mt-0.5" dir="ltr">
                  {out.ouncesExposure.toFixed(1)} oz (${out.notionalExposure.toLocaleString()})
                </div>
              </div>
              <div>
                <div className="font-sans text-[#64748B]">{t('risk.margin')}</div>
                <div className="text-sm font-semibold text-[#E6EDF3] mt-0.5" dir="ltr">
                  {inputs.accountCurrency} {out.requiredMargin.toLocaleString()} ({out.marginUtilizationPct.toFixed(1)}%)
                </div>
              </div>
              <div>
                <div className="font-sans text-[#64748B]">{t('risk.maxDailyOut')}</div>
                <div className="text-sm font-semibold text-[#E6EDF3] mt-0.5">
                  <span dir="ltr">{inputs.accountCurrency} {out.maxDailyLossAmount.toLocaleString()}</span> ({out.tradesBeforeDailyLimit} {t('risk.losses')})
                </div>
              </div>
              <div>
                <div className="font-sans text-[#64748B]">{t('risk.maxDdOut')}</div>
                <div className="text-sm font-semibold text-[#E6EDF3] mt-0.5">
                  <span dir="ltr">{inputs.accountCurrency} {out.maxDrawdownAmount.toLocaleString()}</span> ({out.tradesBeforeMaxDrawdown} {t('risk.losses')})
                </div>
              </div>
            </div>
          </div>

          {out.warnings.length > 0 && (
            <div className="rounded-lg border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3 space-y-1 text-xs text-[#FCD34D]">
              {out.warnings.map((w, i) => (
                <div key={i} dir="ltr">• {w}</div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
