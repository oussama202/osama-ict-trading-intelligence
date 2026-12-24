import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeReconnectDelayMs,
  computeTickDirection,
  isMarketClosedForSymbol,
  mergeLiveTickIntoCandles,
  timeframeToSeconds,
} from './liveCandle';
import type { Candle } from './types';

const sampleCandles: Candle[] = [
  { time: 1_700_000_000, open: 2650, high: 2655, low: 2648, close: 2652, volume: 100 },
  { time: 1_700_003_600, open: 2652, high: 2656, low: 2650, close: 2654, volume: 120 },
];

test('timeframeToSeconds returns expected interval durations', () => {
  assert.equal(timeframeToSeconds('M1'), 60);
  assert.equal(timeframeToSeconds('M15'), 900);
  assert.equal(timeframeToSeconds('H1'), 3600);
  assert.equal(timeframeToSeconds('H4'), 14400);
  assert.equal(timeframeToSeconds('D1'), 86400);
});

test('computeTickDirection detects up, down, and flat ticks', () => {
  assert.equal(computeTickDirection(null, 2650), 'flat');
  assert.equal(computeTickDirection(2650, 2651.5), 'up');
  assert.equal(computeTickDirection(2651.5, 2650.25), 'down');
  assert.equal(computeTickDirection(2650, 2650), 'flat');
});

test('mergeLiveTickIntoCandles updates forming candle high, low, close, and volume', () => {
  const tickUp = mergeLiveTickIntoCandles(sampleCandles, 2660, 1_700_003_650, 'H1', {
    volumeDelta: 25,
  });
  assert.ok(tickUp);
  assert.equal(tickUp.isNewBar, false);
  assert.equal(tickUp.rejectedDuplicate, false);
  assert.equal(tickUp.rejectedOutOfOrder, false);
  assert.equal(tickUp.gapDetected, false);
  assert.equal(tickUp.updatedBar.high, 2660);
  assert.equal(tickUp.updatedBar.low, 2650);
  assert.equal(tickUp.updatedBar.close, 2660);
  assert.equal(tickUp.updatedBar.volume, 145);

  const tickDown = mergeLiveTickIntoCandles(tickUp.candles, 2645, 1_700_003_700, 'H1');
  assert.ok(tickDown);
  assert.equal(tickDown.isNewBar, false);
  assert.equal(tickDown.updatedBar.high, 2660);
  assert.equal(tickDown.updatedBar.low, 2645);
  assert.equal(tickDown.updatedBar.close, 2645);
});

test('mergeLiveTickIntoCandles rejects out-of-order and duplicate ticks', () => {
  const outOfOrder = mergeLiveTickIntoCandles(sampleCandles, 2658, 1_700_003_500, 'H1', {
    lastTickTimeSec: 1_700_003_650,
    lastTickPrice: 2654,
  });
  assert.ok(outOfOrder);
  assert.equal(outOfOrder.rejectedOutOfOrder, true);
  assert.equal(outOfOrder.candles, sampleCandles);

  const dup = mergeLiveTickIntoCandles(sampleCandles, 2654, 1_700_003_650, 'H1', {
    lastTickTimeSec: 1_700_003_650,
    lastTickPrice: 2654,
  });
  assert.ok(dup);
  assert.equal(dup.rejectedDuplicate, true);
  assert.equal(dup.candles, sampleCandles);
});

test('mergeLiveTickIntoCandles opens next candle and flags multi-bucket gaps', () => {
  const aligned: Candle[] = [
    { time: 1_700_002_800, open: 2650, high: 2655, low: 2648, close: 2652, volume: 100 },
  ];
  const next = mergeLiveTickIntoCandles(aligned, 2658, 1_700_006_410, 'H1');
  assert.ok(next);
  assert.equal(next.isNewBar, true);
  assert.equal(next.gapDetected, false);
  assert.equal(next.candles.length, 2);
  assert.equal(next.updatedBar.time, 1_700_006_400);
  assert.equal(next.updatedBar.open, 2652);

  const gap = mergeLiveTickIntoCandles(aligned, 2662, 1_700_013_610, 'H1');
  assert.ok(gap);
  assert.equal(gap.isNewBar, true);
  assert.equal(gap.gapDetected, true);
});

test('isMarketClosedForSymbol detects weekend close for gold/FX while keeping BTC open', () => {
  const satUtc = new Date('2026-12-26T12:00:00Z');
  const wedUtc = new Date('2026-12-23T14:00:00Z');
  const friLate = new Date('2026-12-25T23:00:00Z');
  const sunOpen = new Date('2026-12-27T22:05:00Z');

  assert.equal(isMarketClosedForSymbol('XAUUSD', satUtc), true);
  assert.equal(isMarketClosedForSymbol('XAUUSD', friLate), true);
  assert.equal(isMarketClosedForSymbol('XAUUSD', wedUtc), false);
  assert.equal(isMarketClosedForSymbol('XAUUSD', sunOpen), false);
  assert.equal(isMarketClosedForSymbol('BTCUSD', satUtc), false);
});

test('computeReconnectDelayMs applies bounded exponential backoff', () => {
  assert.equal(computeReconnectDelayMs(0, 1500, 30_000), 1500);
  assert.equal(computeReconnectDelayMs(1, 1500, 30_000), 3000);
  assert.equal(computeReconnectDelayMs(2, 1500, 30_000), 6000);
  assert.equal(computeReconnectDelayMs(8, 1500, 30_000), 30_000);
});
