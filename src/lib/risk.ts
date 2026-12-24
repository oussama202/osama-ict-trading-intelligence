import type { RiskInputs, RiskOutputs } from './types';

export const DEFAULT_RISK_INPUTS: RiskInputs = {
  accountBalance: 10000,
  accountCurrency: 'USD',
  riskPct: 1.0,
  entryPrice: 2650,
  stopLoss: 2640,
  takeProfit: 2675,
  contractSize: 100, // Standard XAUUSD lot = 100 troy oz
  tickSize: 0.01,
  tickValue: 1.0, // $1.00 per $0.01 move on 100 oz lot
  leverage: 100,
  commissionPerLot: 7.0,
  maxDailyLossPct: 3.0,
  maxDrawdownPct: 10.0,
};

export function calculatePositionRisk(inputs: RiskInputs): RiskOutputs {
  const balance = Math.max(0, Number(inputs.accountBalance) || 0);
  const riskPct = Math.max(0, Math.min(100, Number(inputs.riskPct) || 0));
  const entry = Number(inputs.entryPrice) || 0;
  const sl = Number(inputs.stopLoss) || 0;
  const tp = Number(inputs.takeProfit) || 0;
  const contractSize = Math.max(1, Number(inputs.contractSize) || 100);
  const leverage = Math.max(1, Number(inputs.leverage) || 100);
  const commissionPerLot = Math.max(0, Number(inputs.commissionPerLot) || 0);
  const maxDailyLossPct = Math.max(0, Number(inputs.maxDailyLossPct) || 0);
  const maxDrawdownPct = Math.max(0, Number(inputs.maxDrawdownPct) || 0);

  const stopDistance = Math.abs(entry - sl);
  const targetDistance = Math.abs(tp - entry);
  const warnings: string[] = [];

  let direction: RiskOutputs['direction'] = 'INVALID';
  if (entry > 0 && sl > 0 && stopDistance > 0) {
    direction = sl < entry ? 'LONG' : 'SHORT';
  }

  if (direction === 'LONG' && tp > 0 && tp <= entry) {
    warnings.push('Take profit is at or below entry price for a LONG trade.');
  } else if (direction === 'SHORT' && tp > 0 && tp >= entry) {
    warnings.push('Take profit is at or above entry price for a SHORT trade.');
  }

  const maxFinancialRisk = balance * (riskPct / 100);
  const lossPerLot = stopDistance * contractSize;
  const rawLots = lossPerLot > 0 ? maxFinancialRisk / lossPerLot : 0;
  const recommendedLots = Math.max(0, Math.floor(rawLots * 100) / 100);
  const ouncesExposure = recommendedLots * contractSize;
  const notionalExposure = ouncesExposure * entry;
  const commissionCost = recommendedLots * commissionPerLot;
  const actualStopRisk = recommendedLots * lossPerLot;
  const totalRiskWithCosts = actualStopRisk + commissionCost;
  const potentialProfit = recommendedLots * targetDistance * contractSize;
  const netProfitAfterCosts = potentialProfit - commissionCost;
  const riskRewardRatio = stopDistance > 0 && targetDistance > 0 ? targetDistance / stopDistance : 0;

  const requiredMargin = notionalExposure / leverage;
  const marginUtilizationPct = balance > 0 ? (requiredMargin / balance) * 100 : 0;

  const maxDailyLossAmount = balance * (maxDailyLossPct / 100);
  const maxDrawdownAmount = balance * (maxDrawdownPct / 100);
  const tradesBeforeDailyLimit =
    totalRiskWithCosts > 0 ? Math.floor(maxDailyLossAmount / totalRiskWithCosts) : 0;
  const tradesBeforeMaxDrawdown =
    totalRiskWithCosts > 0 ? Math.floor(maxDrawdownAmount / totalRiskWithCosts) : 0;

  if (riskPct > 2) {
    warnings.push('Risk per trade exceeds 2% institutional discipline guideline.');
  }
  if (marginUtilizationPct > 50) {
    warnings.push('Required margin exceeds 50% of account balance — high leverage exposure.');
  }
  if (riskRewardRatio > 0 && riskRewardRatio < 1.5) {
    warnings.push('Risk/reward ratio is below 1:1.5 minimum threshold.');
  }
  if (rawLots > 0 && recommendedLots < 0.01) {
    warnings.push('Stop distance or risk % yields less than 0.01 micro-lot; widen balance or tighten stop.');
  }

  return {
    direction,
    stopDistance: round(stopDistance, 2),
    targetDistance: round(targetDistance, 2),
    recommendedLots,
    ouncesExposure: round(ouncesExposure, 2),
    notionalExposure: round(notionalExposure, 2),
    maxFinancialRisk: round(actualStopRisk || maxFinancialRisk, 2),
    commissionCost: round(commissionCost, 2),
    totalRiskWithCosts: round(totalRiskWithCosts, 2),
    potentialProfit: round(potentialProfit, 2),
    netProfitAfterCosts: round(netProfitAfterCosts, 2),
    riskRewardRatio: round(riskRewardRatio, 2),
    requiredMargin: round(requiredMargin, 2),
    marginUtilizationPct: round(marginUtilizationPct, 2),
    maxDailyLossAmount: round(maxDailyLossAmount, 2),
    maxDrawdownAmount: round(maxDrawdownAmount, 2),
    tradesBeforeDailyLimit,
    tradesBeforeMaxDrawdown,
    warnings,
  };
}

function round(v: number, digits = 2): number {
  const p = 10 ** digits;
  return Math.round(v * p) / p;
}
