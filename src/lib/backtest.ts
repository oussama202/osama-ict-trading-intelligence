import {
  calculateATR,
  calculateBollingerBands,
  calculateEMAFromValues,
  calculateMACD,
  calculateRSI,
} from './indicators';
import type {
  BacktestConfig,
  BacktestResult,
  BacktestStrategyId,
  BacktestTrade,
  Candle,
  TimeValue,
} from './types';

export const STRATEGY_META: Record<
  BacktestStrategyId,
  { name: string; description: string }
> = {
  ema_rsi_trend: {
    name: 'EMA 20/50 Cross + RSI Filter',
    description: 'Trend-following crossover requiring RSI confirmation above/below 50.',
  },
  smc_ob_fvg: {
    name: 'Displacement + FVG Continuation',
    description: 'Enters on pullback after strong ATR-expanded imbalance (Fair Value Gap).',
  },
  bollinger_mean_rev: {
    name: 'Bollinger Band Mean Reversion',
    description: 'Fades extremes outside 2σ bands with RSI overbought/oversold confirmation.',
  },
  macd_atr_momentum: {
    name: 'MACD Histogram Momentum',
    description: 'Trades zero-line histogram flips aligned with EMA 50 directional bias.',
  },
};

export function runBacktest(candles: Candle[], config: BacktestConfig): BacktestResult {
  const initialCapital = Math.max(100, config.initialCapital);
  const riskPct = Math.max(0.1, Math.min(10, config.riskPerTradePct));
  const spread = Math.max(0, config.spreadDollars);
  const slippage = Math.max(0, config.slippageDollars);
  const commissionPerLot = Math.max(0, config.commissionPerLot);
  const contractSize = 100; // XAUUSD standard lot

  if (candles.length < 60) {
    return emptyResult(config, candles[0]?.time ?? Math.floor(Date.now() / 1000));
  }

  const closes = candles.map((c) => c.close);
  const ema20 = calculateEMAFromValues(closes, 20);
  const ema50 = calculateEMAFromValues(closes, 50);
  const rsiArr = calculateRSI(candles, 14);
  const atrArr = calculateATR(candles, 14);
  const bbArr = calculateBollingerBands(candles, 20, 2);
  const macdArr = calculateMACD(candles, 12, 26, 9);

  const rsiMap = new Map(rsiArr.map((p) => [p.time, p.value]));
  const atrMap = new Map(atrArr.map((p) => [p.time, p.value]));
  const bbMap = new Map(bbArr.map((p) => [p.time, p]));
  const macdMap = new Map(macdArr.map((p) => [p.time, p]));

  let equity = initialCapital;
  let peakEquity = initialCapital;
  let maxDdDollars = 0;
  let maxDdPct = 0;
  let totalCosts = 0;

  const equityCurve: TimeValue[] = [{ time: candles[50].time, value: round2(equity) }];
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
  let tradeId = 1;

  for (let i = 52; i < candles.length; i++) {
    const c = candles[i];
    const prev = candles[i - 1];
    const atr = atrMap.get(prev.time) ?? Math.max(1, prev.high - prev.low);

    // Check exit for open position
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

        if (equity > peakEquity) peakEquity = equity;
        const dd = peakEquity - equity;
        const ddPct = peakEquity > 0 ? (dd / peakEquity) * 100 : 0;
        if (dd > maxDdDollars) maxDdDollars = dd;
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

    // Evaluate entry signal on closed bar `i - 1`
    let signal: 'LONG' | 'SHORT' | null = null;
    const e20 = ema20[i - 1];
    const e20Prev = ema20[i - 2];
    const e50 = ema50[i - 1];
    const e50Prev = ema50[i - 2];
    const rsi = rsiMap.get(prev.time);

    if (config.strategy === 'ema_rsi_trend') {
      if (e20 !== null && e50 !== null && e20Prev !== null && e50Prev !== null && rsi !== undefined) {
        if (e20Prev <= e50Prev && e20 > e50 && rsi >= 48 && rsi <= 72) signal = 'LONG';
        else if (e20Prev >= e50Prev && e20 < e50 && rsi <= 52 && rsi >= 28) signal = 'SHORT';
      }
    } else if (config.strategy === 'smc_ob_fvg') {
      const c1 = candles[i - 3];
      const c2 = candles[i - 2];
      const c3 = candles[i - 1];
      const bullFvg = c3.low > c1.high + atr * 0.15 && Math.abs(c2.close - c2.open) > atr * 0.9;
      const bearFvg = c3.high < c1.low - atr * 0.15 && Math.abs(c2.close - c2.open) > atr * 0.9;
      if (bullFvg) signal = 'LONG';
      else if (bearFvg) signal = 'SHORT';
    } else if (config.strategy === 'bollinger_mean_rev') {
      const bb = bbMap.get(prev.time);
      if (bb && rsi !== undefined) {
        if (prev.close < bb.lower && rsi < 34) signal = 'LONG';
        else if (prev.close > bb.upper && rsi > 66) signal = 'SHORT';
      }
    } else if (config.strategy === 'macd_atr_momentum') {
      const mNow = macdMap.get(prev.time);
      const mOld = macdMap.get(candles[i - 2].time);
      if (mNow && mOld && e50 !== null) {
        if (mOld.histogram <= 0 && mNow.histogram > 0 && prev.close > e50) signal = 'LONG';
        else if (mOld.histogram >= 0 && mNow.histogram < 0 && prev.close < e50) signal = 'SHORT';
      }
    }

    if (signal && equity > 50) {
      const halfSpread = spread / 2;
      const entryPrice = signal === 'LONG' ? c.open + halfSpread + slippage : c.open - halfSpread - slippage;
      const stopDist = Math.max(1.0, atr * config.stopAtrMultiplier);
      const targetDist = stopDist * config.takeProfitR;
      const riskDollars = equity * (riskPct / 100);
      const rawLots = riskDollars / (stopDist * contractSize);
      const lots = Math.max(0.01, Math.min(20, Math.round(rawLots * 100) / 100));
      const entryCost = commissionPerLot * lots;

      open = {
        id: tradeId++,
        direction: signal,
        entryTime: c.time,
        entryPrice,
        stopLoss: signal === 'LONG' ? entryPrice - stopDist : entryPrice + stopDist,
        takeProfit: signal === 'LONG' ? entryPrice + targetDist : entryPrice - targetDist,
        lots,
        riskDollars: lots * stopDist * contractSize,
        entryCost,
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

  // Sharpe estimate on trade R-multiples
  let sharpeEstimate = 0;
  if (trades.length >= 3) {
    const mean = avgR;
    const variance = trades.reduce((s, t) => s + (t.rMultiple - mean) ** 2, 0) / trades.length;
    const std = Math.sqrt(variance);
    sharpeEstimate = std > 0 ? (mean / std) * Math.sqrt(Math.min(52, trades.length)) : 0;
  }

  return {
    config,
    totalTrades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRatePct: round2(winRatePct),
    profitFactor: round2(profitFactor),
    netProfit: round2(netProfit),
    netReturnPct: round2((netProfit / initialCapital) * 100),
    maxDrawdownDollars: round2(maxDdDollars),
    maxDrawdownPct: round2(maxDdPct),
    averageRR: round2(avgR),
    sharpeEstimate: round2(sharpeEstimate),
    expectancy: round2(expectancy),
    totalCosts: round2(totalCosts),
    equityCurve,
    trades: trades.slice(-100),
  };
}

function emptyResult(config: BacktestConfig, time: number): BacktestResult {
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
    averageRR: 0,
    sharpeEstimate: 0,
    expectancy: 0,
    totalCosts: 0,
    equityCurve: [{ time, value: config.initialCapital }],
    trades: [],
  };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
