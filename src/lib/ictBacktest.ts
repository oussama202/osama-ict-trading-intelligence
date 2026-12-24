import { getZonedHourDecimal } from './ictSessions';
import { calculateATR } from './indicators';
import type { IctStrategyId } from './ictStrategies';
import type { BacktestTrade, Candle, Timeframe, TimeValue } from './types';

export interface IctBacktestConfig {
  strategyId: IctStrategyId;
  timeframe: Timeframe;
  initialCapital: number;
  riskPerTradePct: number;
  stopAtrMultiplier: number;
  takeProfitR: number;
  spreadDollars: number;
  commissionPerLot: number;
  slippageDollars: number;
}

export interface MonthlyPerf {
  month: string;
  trades: number;
  netPnl: number;
  winRatePct: number;
}

export interface SessionPerf {
  session: 'Asian' | 'London' | 'New York';
  trades: number;
  netPnl: number;
  winRatePct: number;
}

export interface IctBacktestResult {
  config: IctBacktestConfig;
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  profitFactor: number;
  netProfit: number;
  netReturnPct: number;
  maxDrawdownDollars: number;
  maxDrawdownPct: number;
  averageR: number;
  expectancy: number;
  consecutiveWins: number;
  consecutiveLosses: number;
  totalCosts: number;
  equityCurve: TimeValue[];
  sessionPerformance: SessionPerf[];
  monthlyPerformance: MonthlyPerf[];
  trades: BacktestTrade[];
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function classifySession(unixSec: number): 'Asian' | 'London' | 'New York' {
  const h = getZonedHourDecimal(new Date(unixSec * 1000), 'UTC');
  if (h >= 0 && h < 7) return 'Asian';
  if (h >= 7 && h < 12) return 'London';
  return 'New York';
}

/**
 * Strict NO-LOOK-AHEAD historical backtester evaluating each of the 12 ICT strategies.
 * Decisions at bar `i` only inspect CLOSED bars `<= i - 1`, never future candles.
 * Entries execute on bar `i` open +/- spread/slippage.
 */
export function runIctStrategyBacktest(candles: Candle[], config: IctBacktestConfig): IctBacktestResult {
  const initialCapital = Math.max(100, config.initialCapital);
  const riskPct = Math.max(0.1, Math.min(5, config.riskPerTradePct));
  const spread = Math.max(0, config.spreadDollars);
  const slippage = Math.max(0, config.slippageDollars);
  const commPerLot = Math.max(0, config.commissionPerLot);
  const contractSize = 100;

  if (candles.length < 60) {
    return {
      config,
      totalTrades: 0,
      wins: 0,
      losses: 0,
      winRatePct: 0,
      profitFactor: 0,
      netProfit: 0,
      netReturnPct: 0,
      maxDrawdownDollars: 0,
      maxDrawdownPct: 0,
      averageR: 0,
      expectancy: 0,
      consecutiveWins: 0,
      consecutiveLosses: 0,
      totalCosts: 0,
      equityCurve: [{ time: candles[0]?.time ?? Math.floor(Date.now() / 1000), value: initialCapital }],
      sessionPerformance: [],
      monthlyPerformance: [],
      trades: [],
    };
  }

  const atrArr = calculateATR(candles, 14);
  const atrMap = new Map(atrArr.map((p) => [p.time, p.value]));

  let equity = initialCapital;
  let peak = initialCapital;
  let maxDd = 0;
  let maxDdPct = 0;
  let totalCosts = 0;
  let tradeId = 1;
  const equityCurve: TimeValue[] = [{ time: candles[35].time, value: round2(equity) }];
  const trades: BacktestTrade[] = [];

  interface OpenPos {
    id: number;
    direction: 'LONG' | 'SHORT';
    entryTime: number;
    entryPrice: number;
    stopLoss: number;
    takeProfit: number;
    lots: number;
    riskDollars: number;
    entryCost: number;
  }
  let open: OpenPos | null = null;

  for (let i = 35; i < candles.length; i++) {
    const c = candles[i];
    const prev = candles[i - 1];
    const atr = Math.max(0.5, atrMap.get(prev.time) ?? prev.high - prev.low);

    if (open) {
      let exitPrice: number | null = null;
      let reason: BacktestTrade['reason'] = 'EXIT';
      if (open.direction === 'LONG') {
        if (c.low <= open.stopLoss) {
          exitPrice = open.stopLoss - slippage;
          reason = 'SL';
        } else if (c.high >= open.takeProfit) {
          exitPrice = open.takeProfit - slippage;
          reason = 'TP';
        }
      } else {
        if (c.high >= open.stopLoss) {
          exitPrice = open.stopLoss + slippage;
          reason = 'SL';
        } else if (c.low <= open.takeProfit) {
          exitPrice = open.takeProfit + slippage;
          reason = 'TP';
        }
      }
      if (i === candles.length - 1 && exitPrice === null) {
        exitPrice = c.close;
        reason = 'EXIT';
      }
      if (exitPrice !== null) {
        const diff = open.direction === 'LONG' ? exitPrice - open.entryPrice : open.entryPrice - exitPrice;
        const grossPnl = diff * open.lots * contractSize;
        const costs = open.entryCost + (spread / 2) * open.lots * contractSize;
        const netPnl = grossPnl - costs;
        equity += netPnl;
        totalCosts += costs;
        if (equity > peak) peak = equity;
        const dd = peak - equity;
        const ddPct = peak > 0 ? (dd / peak) * 100 : 0;
        if (dd > maxDd) maxDd = dd;
        if (ddPct > maxDdPct) maxDdPct = ddPct;

        trades.push({
          id: open.id,
          entryTime: open.entryTime,
          exitTime: c.time,
          direction: open.direction,
          entryPrice: round2(open.entryPrice),
          exitPrice: round2(exitPrice),
          stopLoss: round2(open.stopLoss),
          takeProfit: round2(open.takeProfit),
          lots: open.lots,
          grossPnl: round2(grossPnl),
          costs: round2(costs),
          netPnl: round2(netPnl),
          rMultiple: open.riskDollars > 0 ? round2(netPnl / open.riskDollars) : 0,
          reason,
        });
        equityCurve.push({ time: c.time, value: round2(equity) });
        open = null;
      }
      continue;
    }

    // Strict closed-bar window [i-25 .. i-1] — zero look-ahead bias
    const c1 = candles[i - 3];
    const c2 = candles[i - 2];
    const c3 = prev;
    const prior = candles.slice(i - 22, i - 2);
    const priorHigh = Math.max(...prior.map((b) => b.high));
    const priorLow = Math.min(...prior.map((b) => b.low));
    const bullFvg = c3.low > c1.high + atr * 0.1;
    const bearFvg = c3.high < c1.low - atr * 0.1;
    const bodyDisp = Math.abs(c2.close - c2.open) >= atr * 1.1;
    const sweptLow = c3.low < priorLow && c3.close > priorLow;
    const sweptHigh = c3.high > priorHigh && c3.close < priorHigh;
    const hUtc = new Date(c3.time * 1000).getUTCHours();
    const inLondon = hUtc >= 7 && hUtc < 11;
    const inNy = hUtc >= 12 && hUtc < 17;
    const rng = Math.max(0.01, priorHigh - priorLow);
    const pos = (c3.close - priorLow) / rng;

    let signal: 'LONG' | 'SHORT' | null = null;
    switch (config.strategyId) {
      case 'silver_bullet':
        if (bodyDisp && bullFvg && (inLondon || inNy)) signal = 'LONG';
        else if (bodyDisp && bearFvg && (inLondon || inNy)) signal = 'SHORT';
        break;
      case 'judas_swing':
        if (sweptLow && inLondon) signal = 'LONG';
        else if (sweptHigh && inLondon) signal = 'SHORT';
        break;
      case 'ict_2022':
      case 'sweep_mss_fvg':
        if ((sweptLow || c2.low < priorLow) && bullFvg && bodyDisp) signal = 'LONG';
        else if ((sweptHigh || c2.high > priorHigh) && bearFvg && bodyDisp) signal = 'SHORT';
        break;
      case 'unicorn':
      case 'breaker_block':
        if (bullFvg && c3.close > (priorHigh + priorLow) / 2 && c2.close > c2.open) signal = 'LONG';
        else if (bearFvg && c3.close < (priorHigh + priorLow) / 2 && c2.close < c2.open) signal = 'SHORT';
        break;
      case 'ote_setup':
        if (pos >= 0.21 && pos <= 0.38 && c3.close > c3.open) signal = 'LONG';
        else if (pos >= 0.62 && pos <= 0.79 && c3.close < c3.open) signal = 'SHORT';
        break;
      case 'power_of_three':
      case 'asian_manipulation':
        if (sweptLow && (inLondon || hUtc >= 12 && hUtc < 14)) signal = 'LONG';
        else if (sweptHigh && (inLondon || hUtc >= 12 && hUtc < 14)) signal = 'SHORT';
        break;
      case 'turtle_soup':
        if (sweptLow) signal = 'LONG';
        else if (sweptHigh) signal = 'SHORT';
        break;
      case 'ny_reversal':
        if (sweptLow && inNy) signal = 'LONG';
        else if (sweptHigh && inNy) signal = 'SHORT';
        break;
      case 'london_reversal':
        if (sweptLow && inLondon) signal = 'LONG';
        else if (sweptHigh && inLondon) signal = 'SHORT';
        break;
    }

    if (signal && equity > 50) {
      const halfSpread = spread / 2;
      const entryPrice = signal === 'LONG' ? c.open + halfSpread + slippage : c.open - halfSpread - slippage;
      const stopDist = Math.max(1.0, atr * config.stopAtrMultiplier);
      const targetDist = stopDist * config.takeProfitR;
      const riskDollars = equity * (riskPct / 100);
      const lots = Math.max(0.01, Math.min(20, Math.round((riskDollars / (stopDist * contractSize)) * 100) / 100));
      open = {
        id: tradeId++,
        direction: signal,
        entryTime: c.time,
        entryPrice,
        stopLoss: signal === 'LONG' ? entryPrice - stopDist : entryPrice + stopDist,
        takeProfit: signal === 'LONG' ? entryPrice + targetDist : entryPrice - targetDist,
        lots,
        riskDollars: lots * stopDist * contractSize,
        entryCost: commPerLot * lots,
      };
    }
  }

  const wins = trades.filter((t) => t.netPnl > 0);
  const losses = trades.filter((t) => t.netPnl <= 0);
  const grossWin = wins.reduce((s, t) => s + t.netPnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.netPnl, 0));
  const netProfit = equity - initialCapital;
  const winRatePct = trades.length > 0 ? (wins.length / trades.length) * 100 : 0;
  const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99 : 0;
  const avgR = trades.length > 0 ? trades.reduce((s, t) => s + t.rMultiple, 0) / trades.length : 0;
  const expectancy = trades.length > 0 ? netProfit / trades.length : 0;

  let maxConsecW = 0;
  let maxConsecL = 0;
  let curW = 0;
  let curL = 0;
  for (const t of trades) {
    if (t.netPnl > 0) {
      curW++;
      curL = 0;
      if (curW > maxConsecW) maxConsecW = curW;
    } else {
      curL++;
      curW = 0;
      if (curL > maxConsecL) maxConsecL = curL;
    }
  }

  // Session performance
  const sessionPerformance: SessionPerf[] = (['Asian', 'London', 'New York'] as const).map((sess) => {
    const group = trades.filter((t) => classifySession(t.entryTime) === sess);
    const gWins = group.filter((t) => t.netPnl > 0).length;
    return {
      session: sess,
      trades: group.length,
      netPnl: round2(group.reduce((s, t) => s + t.netPnl, 0)),
      winRatePct: group.length > 0 ? round2((gWins / group.length) * 100) : 0,
    };
  });

  // Monthly performance
  const byMonth = new Map<string, BacktestTrade[]>();
  for (const t of trades) {
    const m = new Date(t.entryTime * 1000).toISOString().slice(0, 7);
    const list = byMonth.get(m) ?? [];
    list.push(t);
    byMonth.set(m, list);
  }
  const monthlyPerformance: MonthlyPerf[] = Array.from(byMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, list]) => ({
      month,
      trades: list.length,
      netPnl: round2(list.reduce((s, t) => s + t.netPnl, 0)),
      winRatePct: round2((list.filter((t) => t.netPnl > 0).length / list.length) * 100),
    }));

  return {
    config,
    totalTrades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRatePct: round2(winRatePct),
    profitFactor: round2(profitFactor),
    netProfit: round2(netProfit),
    netReturnPct: round2((netProfit / initialCapital) * 100),
    maxDrawdownDollars: round2(maxDd),
    maxDrawdownPct: round2(maxDdPct),
    averageR: round2(avgR),
    expectancy: round2(expectancy),
    consecutiveWins: maxConsecW,
    consecutiveLosses: maxConsecL,
    totalCosts: round2(totalCosts),
    equityCurve,
    sessionPerformance,
    monthlyPerformance,
    trades: trades.slice(-120),
  };
}
