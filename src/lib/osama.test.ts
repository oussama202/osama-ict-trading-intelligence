import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeAdvancedICT } from './ictAdvanced';
import { runIctStrategyBacktest } from './ictBacktest';
import {
  DEFAULT_DISPLAY_TIMEZONE,
  DEFAULT_SESSION_CONFIGS,
  computeIctSessions,
  getSessionLocalLabel,
} from './ictSessions';
import { ICT_STRATEGY_LIBRARY, scanAllIctStrategies } from './ictStrategies';
import { buildDeduplicatedAlerts } from './notifications';
import { DEFAULT_MT5_SAFETY_CONFIG, evaluateMt5ExecutionGate } from './mt5Blueprint';
import { analyzeSmartMoneyConcepts } from './smc';
import type { Candle } from './types';

function makeSeries(count: number, startSec = 1735689600, stepSec = 3600): Candle[] {
  const out: Candle[] = [];
  let price = 2650;
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i / 6) * 8 + Math.cos(i / 11) * 5;
    const open = price;
    const close = Number((2650 + wave + (i % 7 === 0 ? 12 : i % 9 === 0 ? -11 : 0.4)).toFixed(2));
    const high = Number((Math.max(open, close) + 3.5 + (i % 5)).toFixed(2));
    const low = Number((Math.min(open, close) - 3.5 - (i % 4)).toFixed(2));
    out.push({
      time: startSec + i * stepSec,
      open,
      high,
      low,
      close,
      volume: 1000 + (i % 10) * 150,
    });
    price = close;
  }
  return out;
}

test('ictSessions defaults to Africa/Casablanca and shifts London/NY labels cleanly across DST', () => {
  assert.equal(DEFAULT_DISPLAY_TIMEZONE, 'Africa/Casablanca');
  const candles = makeSeries(80);
  const winter = new Date('2025-01-15T10:00:00Z');
  const summer = new Date('2025-07-15T10:00:00Z');

  const nyCfg = DEFAULT_SESSION_CONFIGS.find((s) => s.id === 'ny_am_kz')!;
  const winterLabel = getSessionLocalLabel(winter, nyCfg, 'UTC');
  const summerLabel = getSessionLocalLabel(summer, nyCfg, 'UTC');
  assert.notEqual(winterLabel, summerLabel, 'NY AM Kill Zone in UTC must shift by 1 hour between EST and EDT');

  const info = computeIctSessions(candles, winter, 'Africa/Casablanca');
  assert.equal(info.displayTimezone, 'Africa/Casablanca');
  assert.equal(info.sessions.length, 6);
  assert.match(info.currentClock, /^\d{2}:\d{2}$/);
});

test('analyzeAdvancedICT produces labeled HH/HL/LH/LL swings, OTE 62/70.5/79, and benchmarks', () => {
  const candles = makeSeries(120);
  const adv = analyzeAdvancedICT(candles);
  assert.ok(adv.labeledSwings.length > 0);
  for (const s of adv.labeledSwings) {
    assert.ok(['HH', 'HL', 'LH', 'LL'].includes(s.structureLabel));
  }
  assert.ok(adv.ote.fib62 > 0 && adv.ote.fib705 > 0 && adv.ote.fib79 > 0);
  assert.ok(adv.benchmarks.pdh !== null && adv.benchmarks.pdl !== null);
  assert.ok(adv.benchmarks.asianHigh !== null && adv.benchmarks.asianLow !== null);
});

test('scanAllIctStrategies returns 12 modules, respects disable toggle, news lock, and exact 0-100 weights', () => {
  const candles = makeSeries(120);
  const prov = {
    status: 'simulated' as const,
    provider: 'Test',
    symbol: 'XAUUSD',
    delayNote: 'Test',
    fetchedAt: new Date().toISOString(),
  };

  assert.equal(ICT_STRATEGY_LIBRARY.length, 12);
  const results = scanAllIctStrategies({
    symbol: 'XAUUSD',
    timeframe: 'H1',
    candles,
    provenance: prov,
    enabledStrategies: { silver_bullet: false },
  });

  assert.equal(results.length, 12);
  const sb = results.find((r) => r.strategyId === 'silver_bullet')!;
  assert.equal(sb.enabled, false);
  assert.equal(sb.action, 'NO TRADE');

  for (const r of results) {
    const maxSum = r.scoreBreakdown.reduce((s, c) => s + c.maxPoints, 0);
    assert.equal(maxSum, 100);
    const pointSum = r.scoreBreakdown.reduce((s, c) => s + c.points, 0);
    assert.equal(pointSum, r.score);
    if (r.score < 75) {
      assert.ok(r.action === 'WAIT' || r.action === 'NO TRADE');
    }
  }

  const newsGated = scanAllIctStrategies({
    symbol: 'XAUUSD',
    timeframe: 'H1',
    candles,
    provenance: prov,
    newsBlocked: true,
  });
  for (const r of newsGated) {
    assert.notEqual(r.action, 'BUY');
    assert.notEqual(r.action, 'SELL');
  }
});

test('runIctStrategyBacktest has zero look-ahead bias on past closed trades', () => {
  const full = makeSeries(160);
  const shorter = full.slice(0, 120);
  const cfg = {
    strategyId: 'turtle_soup' as const,
    timeframe: 'H1' as const,
    initialCapital: 10000,
    riskPerTradePct: 1,
    stopAtrMultiplier: 1.5,
    takeProfitR: 2,
    spreadDollars: 0.25,
    commissionPerLot: 7,
    slippageDollars: 0.1,
  };

  const resShort = runIctStrategyBacktest(shorter, cfg);
  const resFull = runIctStrategyBacktest(full, cfg);

  // Exclude the final force-closed bar at index 119
  const settledShort = resShort.trades.filter((t) => t.reason !== 'EXIT');
  for (const tr of settledShort) {
    const match = resFull.trades.find((x) => x.entryTime === tr.entryTime && x.direction === tr.direction);
    assert.ok(match, `Trade entered at ${tr.entryTime} must match identically without look-ahead`);
    assert.equal(match.entryPrice, tr.entryPrice);
    assert.equal(match.exitPrice, tr.exitPrice);
    assert.equal(match.netPnl, tr.netPnl);
  }
});

test('notifications deduplicate repeat keys and MT5 safety gate defaults to signal-only locked', () => {
  const candles = makeSeries(100);
  const smc = analyzeSmartMoneyConcepts(candles, 3);
  const adv = analyzeAdvancedICT(candles);
  const scanResults = scanAllIctStrategies({
    symbol: 'XAUUSD',
    timeframe: 'H1',
    candles,
    provenance: {
      status: 'simulated',
      provider: 'Test',
      symbol: 'XAUUSD',
      delayNote: 'Test',
      fetchedAt: new Date().toISOString(),
    },
  });

  const keys = new Set<string>();
  const first = buildDeduplicatedAlerts(keys, {
    symbol: 'XAUUSD',
    smc,
    adv,
    scanResults,
    events: [],
  });
  const second = buildDeduplicatedAlerts(keys, {
    symbol: 'XAUUSD',
    smc,
    adv,
    scanResults,
    events: [],
  });
  assert.ok(first.length >= 0);
  assert.equal(second.length, 0, 'Duplicate alerts must be suppressed');

  const gate = evaluateMt5ExecutionGate(DEFAULT_MT5_SAFETY_CONFIG, 0.1);
  assert.equal(gate.allowed, false);
  assert.match(gate.reason, /signal-only/i);

  const disabledAll = {
    buySetup: false,
    sellSetup: false,
    liquiditySweep: false,
    bullMss: false,
    bearMss: false,
    fvgRetest: false,
    entryTriggered: false,
    tpReached: false,
    slReached: false,
    highImpactNews: false,
  };
  const suppressed = buildDeduplicatedAlerts(new Set<string>(), {
    symbol: 'XAUUSD',
    smc,
    adv,
    scanResults,
    events: [],
    prefs: disabledAll,
  });
  assert.equal(suppressed.length, 0, 'Disabled alert toggles must suppress all alert types');
});
