import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateATR,
  calculateBollingerBands,
  calculateEMA,
  calculateFibonacci,
  calculateMACD,
  calculateRSI,
  calculateSMA,
  calculateVolumeProfile,
  calculateVWAP,
} from './indicators';
import { analyzeSmartMoneyConcepts } from './smc';
import { analyzeICT } from './ict';
import { analyzeElliottWaves } from './elliott';
import { calculatePositionRisk, DEFAULT_RISK_INPUTS } from './risk';
import { runBacktest } from './backtest';
import { generateTradingSignal } from './signals';
import { buildSimulatedReferenceCandles } from './marketFallback';
import type { DataProvenance } from './types';

const sampleCandles = buildSimulatedReferenceCandles('XAUUSD', 'H1', 200);
const testProv: DataProvenance = {
  status: 'simulated',
  provider: 'Unit Test Dataset',
  symbol: 'XAUUSD',
  delayNote: 'Test fixture',
  fetchedAt: new Date().toISOString(),
};

test('technical indicators compute accurate shapes and bounds', () => {
  const sma = calculateSMA(sampleCandles, 20);
  const ema = calculateEMA(sampleCandles, 20);
  const rsi = calculateRSI(sampleCandles, 14);
  const macd = calculateMACD(sampleCandles, 12, 26, 9);
  const bb = calculateBollingerBands(sampleCandles, 20, 2);
  const atr = calculateATR(sampleCandles, 14);
  const vwap = calculateVWAP(sampleCandles);
  const fib = calculateFibonacci(sampleCandles, 80);
  const vp = calculateVolumeProfile(sampleCandles, 12, 100);

  assert.equal(sma.length, sampleCandles.length - 19);
  assert.equal(ema.length, sampleCandles.length - 19);
  assert.ok(rsi.every((p) => p.value >= 0 && p.value <= 100));
  assert.ok(macd.length > 100);
  assert.ok(bb.every((p) => p.upper >= p.middle && p.middle >= p.lower));
  assert.ok(atr.every((p) => p.value > 0));
  assert.equal(vwap.length, sampleCandles.length);
  assert.ok(fib.swingHigh >= fib.swingLow);
  assert.ok(vp.vah >= vp.val && vp.poc >= vp.val && vp.poc <= vp.vah);
});

test('SMC engine outputs valid bias, dealing range equilibrium, and detections', () => {
  const smc = analyzeSmartMoneyConcepts(sampleCandles, 3);
  assert.ok(['Bullish', 'Bearish', 'Ranging'].includes(smc.bias));
  assert.ok(smc.dealingRange.high >= smc.dealingRange.equilibrium);
  assert.ok(smc.dealingRange.equilibrium >= smc.dealingRange.low);
  assert.ok(smc.dealingRange.positionPct >= 0 && smc.dealingRange.positionPct <= 100);
  assert.ok(Array.isArray(smc.orderBlocks));
  assert.ok(Array.isArray(smc.fairValueGaps));
});

test('ICT engine returns sessions, kill zones, Asian range, and OTE boundaries', () => {
  const ict = analyzeICT(sampleCandles, new Date('2026-12-24T13:30:00Z'));
  assert.equal(ict.sessions.length, 4);
  assert.ok(ict.killZones.some((k) => k.name.includes('New York') && k.active));
  assert.ok(ict.oteZone.swingHigh >= ict.oteZone.swingLow);
  assert.ok(ict.asianRange !== null);
  assert.ok((ict.asianRange?.high ?? 0) >= (ict.asianRange?.low ?? 0));
});

test('Elliott Wave module provides disclaimer and probabilistic counts', () => {
  const ew = analyzeElliottWaves(sampleCandles);
  assert.ok(ew.disclaimer.toLowerCase().includes('probabilistic'));
  if (ew.primaryCount) {
    assert.ok(ew.primaryCount.confidence >= 20 && ew.primaryCount.confidence <= 90);
    assert.equal(ew.primaryCount.legs.length, 5);
  }
});

test('Risk calculator computes exact XAUUSD lot sizing and R:R ratio', () => {
  const out = calculatePositionRisk({
    ...DEFAULT_RISK_INPUTS,
    accountBalance: 10000,
    riskPct: 1,
    entryPrice: 2650,
    stopLoss: 2640, // $10 stop
    takeProfit: 2680, // $30 target -> 3:1 R:R
    contractSize: 100,
    commissionPerLot: 7,
  });
  assert.equal(out.direction, 'LONG');
  assert.equal(out.recommendedLots, 0.1);
  assert.equal(out.maxFinancialRisk, 100);
  assert.equal(out.riskRewardRatio, 3);
  assert.equal(out.commissionCost, 0.7);
});

test('Backtester incorporates realistic spread, commission, and slippage costs', () => {
  const zeroCost = runBacktest(sampleCandles, {
    strategy: 'smc_ob_fvg',
    timeframe: 'H1',
    initialCapital: 10000,
    riskPerTradePct: 1,
    stopAtrMultiplier: 1.5,
    takeProfitR: 2,
    spreadDollars: 0,
    commissionPerLot: 0,
    slippageDollars: 0,
  });
  const withCost = runBacktest(sampleCandles, {
    strategy: 'smc_ob_fvg',
    timeframe: 'H1',
    initialCapital: 10000,
    riskPerTradePct: 1,
    stopAtrMultiplier: 1.5,
    takeProfitR: 2,
    spreadDollars: 0.35,
    commissionPerLot: 7,
    slippageDollars: 0.1,
  });
  assert.ok(zeroCost.equityCurve.length >= 1);
  assert.ok(withCost.totalCosts >= 0);
  if (withCost.totalTrades > 0) {
    assert.ok(withCost.netProfit <= zeroCost.netProfit);
  }
});

test('Signal engine outputs structured BUY/SELL/WAIT with transparent breakdown', () => {
  const sig = generateTradingSignal('XAUUSD', 'H1', sampleCandles, testProv);
  assert.ok(['BUY', 'SELL', 'WAIT / NO TRADE'].includes(sig.action));
  assert.ok(sig.confidenceBreakdown.length === 4);
  assert.ok(sig.invalidationConditions.length >= 1);
});
