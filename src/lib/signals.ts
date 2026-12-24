import { analyzeICT } from './ict';
import { computeTechnicalSummary, roundPrice } from './indicators';
import { analyzeSmartMoneyConcepts } from './smc';
import type {
  Candle,
  DataProvenance,
  SignalAction,
  SymbolId,
  Timeframe,
  TradingSignal,
} from './types';

export function generateTradingSignal(
  symbol: SymbolId,
  timeframe: Timeframe,
  candles: Candle[],
  provenance: DataProvenance,
): TradingSignal {
  const nowIso = new Date().toISOString();
  if (candles.length < 40) {
    const close = candles[candles.length - 1]?.close ?? 0;
    return {
      id: `sig-${symbol}-${timeframe}-${candles.length}`,
      symbol,
      timeframe,
      action: 'WAIT / NO TRADE',
      entryLow: close,
      entryHigh: close,
      stopLoss: close,
      tp1: close,
      tp2: close,
      tp3: close,
      riskRewardTp1: 0,
      riskRewardTp2: 0,
      confidence: 0,
      confidenceBreakdown: [],
      supportingIndicators: [],
      smcConfirmations: [],
      invalidationConditions: ['Insufficient historical candles to evaluate structure and indicators.'],
      rationale: 'Awaiting at least 40 closed bars for reliable multi-confluence scoring.',
      generatedAt: nowIso,
      provenance,
    };
  }

  const tech = computeTechnicalSummary(candles);
  const smc = analyzeSmartMoneyConcepts(candles, 3);
  const ict = analyzeICT(candles);
  const close = tech.latest.close;
  const atr = Math.max(0.5, tech.latest.atr ?? Math.abs(candles[candles.length - 1].high - candles[candles.length - 1].low));

  let bullPoints = 0;
  let bearPoints = 0;
  const breakdown: TradingSignal['confidenceBreakdown'] = [];
  const supportingIndicators: string[] = [];
  const smcConfirmations: string[] = [];

  // 1. Trend Alignment (25 pts)
  let trendScore = 0;
  if (tech.latest.ema20 !== null && tech.latest.ema50 !== null) {
    if (close > tech.latest.ema20 && tech.latest.ema20 > tech.latest.ema50) {
      trendScore = 18;
      bullPoints += 18;
      supportingIndicators.push(`Price (${close.toFixed(2)}) above EMA 20 (${tech.latest.ema20.toFixed(2)}) > EMA 50 (${tech.latest.ema50.toFixed(2)})`);
    } else if (close < tech.latest.ema20 && tech.latest.ema20 < tech.latest.ema50) {
      trendScore = 18;
      bearPoints += 18;
      supportingIndicators.push(`Price (${close.toFixed(2)}) below EMA 20 (${tech.latest.ema20.toFixed(2)}) < EMA 50 (${tech.latest.ema50.toFixed(2)})`);
    }
    if (tech.latest.ema200 !== null) {
      if (close > tech.latest.ema200) {
        bullPoints += 7;
        trendScore += 7;
        supportingIndicators.push(`Above long-term EMA 200 (${tech.latest.ema200.toFixed(2)})`);
      } else {
        bearPoints += 7;
        trendScore += 7;
        supportingIndicators.push(`Below long-term EMA 200 (${tech.latest.ema200.toFixed(2)})`);
      }
    }
  }
  breakdown.push({
    factor: 'EMA Trend Stack',
    score: Math.min(25, trendScore),
    maxScore: 25,
    note: tech.latest.trendBias,
  });

  // 2. Momentum (RSI + MACD) (20 pts)
  let momScore = 0;
  const rsi = tech.latest.rsi ?? 50;
  const hist = tech.latest.macdHistogram ?? 0;
  if (rsi >= 50 && rsi <= 72) {
    bullPoints += 10;
    momScore += 10;
    supportingIndicators.push(`RSI(14) bullish momentum at ${rsi.toFixed(1)}`);
  } else if (rsi <= 50 && rsi >= 28) {
    bearPoints += 10;
    momScore += 10;
    supportingIndicators.push(`RSI(14) bearish momentum at ${rsi.toFixed(1)}`);
  } else if (rsi > 75) {
    bearPoints += 6;
    momScore += 6;
    supportingIndicators.push(`RSI(14) overbought exhaustion warning (${rsi.toFixed(1)})`);
  } else if (rsi < 25) {
    bullPoints += 6;
    momScore += 6;
    supportingIndicators.push(`RSI(14) oversold exhaustion warning (${rsi.toFixed(1)})`);
  }
  if (hist > 0) {
    bullPoints += 10;
    momScore += 10;
    supportingIndicators.push(`MACD histogram positive (+${hist.toFixed(2)})`);
  } else if (hist < 0) {
    bearPoints += 10;
    momScore += 10;
    supportingIndicators.push(`MACD histogram negative (${hist.toFixed(2)})`);
  }
  breakdown.push({
    factor: 'RSI & MACD Momentum',
    score: Math.min(20, momScore),
    maxScore: 20,
    note: `RSI ${rsi.toFixed(1)} · Hist ${hist.toFixed(2)}`,
  });

  // 3. Smart Money Structure & Zones (30 pts)
  let smcScore = 0;
  if (smc.bias === 'Bullish') {
    bullPoints += 14;
    smcScore += 14;
    smcConfirmations.push('Market structure bias bullish (BOS/CHoCH)');
  } else if (smc.bias === 'Bearish') {
    bearPoints += 14;
    smcScore += 14;
    smcConfirmations.push('Market structure bias bearish (BOS/CHoCH)');
  }

  const activeBullOb = smc.orderBlocks.filter((o) => !o.mitigated && o.direction === 'bullish').slice(-1)[0];
  const activeBearOb = smc.orderBlocks.filter((o) => !o.mitigated && o.direction === 'bearish').slice(-1)[0];
  if (smc.dealingRange.zone === 'Discount') {
    bullPoints += 8;
    smcScore += 8;
    smcConfirmations.push(`Price in Discount zone (${smc.dealingRange.positionPct}% of dealing range)`);
  } else if (smc.dealingRange.zone === 'Premium') {
    bearPoints += 8;
    smcScore += 8;
    smcConfirmations.push(`Price in Premium zone (${smc.dealingRange.positionPct}% of dealing range)`);
  }

  const freshBullFvg = smc.fairValueGaps.filter((f) => !f.mitigated && f.direction === 'bullish').slice(-1)[0];
  const freshBearFvg = smc.fairValueGaps.filter((f) => !f.mitigated && f.direction === 'bearish').slice(-1)[0];
  if (freshBullFvg && Math.abs(close - freshBullFvg.midpoint) < atr * 4) {
    bullPoints += 8;
    smcScore += 8;
    smcConfirmations.push(`Unmitigated bullish FVG (${freshBullFvg.bottom.toFixed(2)}–${freshBullFvg.top.toFixed(2)})`);
  } else if (freshBearFvg && Math.abs(close - freshBearFvg.midpoint) < atr * 4) {
    bearPoints += 8;
    smcScore += 8;
    smcConfirmations.push(`Unmitigated bearish FVG (${freshBearFvg.bottom.toFixed(2)}–${freshBearFvg.top.toFixed(2)})`);
  }
  breakdown.push({
    factor: 'SMC Structure & Liquidity',
    score: Math.min(30, smcScore),
    maxScore: 30,
    note: `${smc.bias} · ${smc.dealingRange.zone}`,
  });

  // 4. ICT Session, Judas Swing, OTE & VWAP (25 pts)
  let ictScore = 0;
  if (ict.oteZone.inZone) {
    if (ict.oteZone.direction === 'bullish') bullPoints += 10;
    else bearPoints += 10;
    ictScore += 10;
    smcConfirmations.push(`Price inside ${ict.oteZone.direction} OTE zone (61.8–78.6%)`);
  }
  if (ict.judasSwing.detected) {
    if (ict.judasSwing.direction === 'bullish_sweep') {
      bullPoints += 9;
      smcConfirmations.push('Bullish Judas Swing swept Asian Low');
    } else if (ict.judasSwing.direction === 'bearish_sweep') {
      bearPoints += 9;
      smcConfirmations.push('Bearish Judas Swing swept Asian High');
    }
    ictScore += 9;
  }
  if (tech.latest.vwap !== null) {
    if (close > tech.latest.vwap) {
      bullPoints += 6;
      ictScore += 6;
      supportingIndicators.push(`Trading above session VWAP (${tech.latest.vwap.toFixed(2)})`);
    } else {
      bearPoints += 6;
      ictScore += 6;
      supportingIndicators.push(`Trading below session VWAP (${tech.latest.vwap.toFixed(2)})`);
    }
  }
  breakdown.push({
    factor: 'ICT Kill Zone & VWAP',
    score: Math.min(25, ictScore),
    maxScore: 25,
    note: ict.currentSession.name,
  });

  // Strict confluence quality threshold to prevent noisy over-trading
  const netDiff = bullPoints - bearPoints;
  const maxScore = Math.max(bullPoints, bearPoints);
  let action: SignalAction = 'WAIT / NO TRADE';
  if (netDiff >= 22 && maxScore >= 48) {
    action = 'BUY';
  } else if (netDiff <= -22 && maxScore >= 48) {
    action = 'SELL';
  }

  const confidence = Math.min(89, Math.max(20, Math.round((maxScore / 100) * 100)));

  let entryLow = roundPrice(close - atr * 0.25);
  let entryHigh = roundPrice(close + atr * 0.25);
  let stopLoss = roundPrice(close - atr * 1.6);
  let tp1 = roundPrice(close + atr * 2.2);
  let tp2 = roundPrice(close + atr * 3.6);
  let tp3 = roundPrice(close + atr * 5.2);

  if (action === 'BUY') {
    if (activeBullOb && activeBullOb.top < close && close - activeBullOb.midpoint < atr * 3.5) {
      entryLow = activeBullOb.bottom;
      entryHigh = activeBullOb.top;
      stopLoss = roundPrice(Math.min(activeBullOb.bottom - atr * 0.6, close - atr * 1.4));
    } else {
      entryLow = roundPrice(close - atr * 0.3);
      entryHigh = roundPrice(close + atr * 0.15);
      stopLoss = roundPrice(close - atr * 1.6);
    }
    const risk = Math.max(0.5, (entryLow + entryHigh) / 2 - stopLoss);
    tp1 = roundPrice((entryLow + entryHigh) / 2 + risk * 1.5);
    tp2 = roundPrice((entryLow + entryHigh) / 2 + risk * 2.5);
    tp3 = roundPrice((entryLow + entryHigh) / 2 + risk * 3.8);
  } else if (action === 'SELL') {
    if (activeBearOb && activeBearOb.bottom > close && activeBearOb.midpoint - close < atr * 3.5) {
      entryLow = activeBearOb.bottom;
      entryHigh = activeBearOb.top;
      stopLoss = roundPrice(Math.max(activeBearOb.top + atr * 0.6, close + atr * 1.4));
    } else {
      entryLow = roundPrice(close - atr * 0.15);
      entryHigh = roundPrice(close + atr * 0.3);
      stopLoss = roundPrice(close + atr * 1.6);
    }
    const risk = Math.max(0.5, stopLoss - (entryLow + entryHigh) / 2);
    tp1 = roundPrice((entryLow + entryHigh) / 2 - risk * 1.5);
    tp2 = roundPrice((entryLow + entryHigh) / 2 - risk * 2.5);
    tp3 = roundPrice((entryLow + entryHigh) / 2 - risk * 3.8);
  } else {
    // Neutral / Wait reference boundaries
    entryLow = roundPrice(smc.dealingRange.low);
    entryHigh = roundPrice(smc.dealingRange.high);
    stopLoss = roundPrice(close - atr * 1.5);
    tp1 = roundPrice(smc.dealingRange.equilibrium);
    tp2 = roundPrice(smc.dealingRange.high);
    tp3 = roundPrice(smc.dealingRange.high + atr * 1.5);
  }

  const midEntry = (entryLow + entryHigh) / 2;
  const riskDist = Math.abs(midEntry - stopLoss);
  const rr1 = action === 'WAIT / NO TRADE' ? 0 : Math.round((Math.abs(tp1 - midEntry) / Math.max(0.01, riskDist)) * 100) / 100;
  const rr2 = action === 'WAIT / NO TRADE' ? 0 : Math.round((Math.abs(tp2 - midEntry) / Math.max(0.01, riskDist)) * 100) / 100;

  const invalidationConditions =
    action === 'BUY'
      ? [
          `Candle close decisively below stop loss (${stopLoss.toFixed(2)}) invalidating the demand zone.`,
          `Bearish CHoCH / MSS printed below the most recent swing low.`,
          'Sharp DXY rally or spike in US 10Y yields pressuring spot gold.',
        ]
      : action === 'SELL'
        ? [
            `Candle close decisively above stop loss (${stopLoss.toFixed(2)}) invalidating supply.`,
            `Bullish CHoCH / MSS reclaiming the prior dealing range high.`,
            'Surprise dovish Fed repricing or safe-haven demand surge.',
          ]
        : [
            `Wait for clear displacement out of the ${smc.dealingRange.low.toFixed(2)}–${smc.dealingRange.high.toFixed(2)} dealing range.`,
            'Requires higher confluence spread (bull vs bear score gap ≥ 22 pts) before executing.',
          ];

  const rationale =
    action === 'BUY'
      ? `Bullish confluence (${bullPoints} vs ${bearPoints} bear pts) aligns EMA trend, momentum, and smart money positioning. Prioritize scaled entries inside the demand zone.`
      : action === 'SELL'
        ? `Bearish confluence (${bearPoints} vs ${bullPoints} bull pts) favors downside liquidity sweeps. Wait for mitigation into supply before risking capital.`
        : `Mixed signals (bull ${bullPoints} vs bear ${bearPoints} pts). Capital preservation is preferred until higher-probability BOS/MSS confirmation forms.`;

  return {
    id: `sig-${symbol}-${timeframe}-${candles[candles.length - 1].time}`,
    symbol,
    timeframe,
    action,
    entryLow,
    entryHigh,
    stopLoss,
    tp1,
    tp2,
    tp3,
    riskRewardTp1: rr1,
    riskRewardTp2: rr2,
    confidence,
    confidenceBreakdown: breakdown,
    supportingIndicators,
    smcConfirmations,
    invalidationConditions,
    rationale,
    generatedAt: nowIso,
    provenance,
  };
}
