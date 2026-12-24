import type { Candle, Timeframe } from './types';

export type TickDirection = 'up' | 'down' | 'flat';

export type ConnectionState = 'LIVE' | 'DELAYED' | 'DISCONNECTED' | 'RECONNECTING' | 'MARKET CLOSED';

export type DataProviderPreference = 'auto' | 'goldapi' | 'twelvedata' | 'yahoo';

const TF_SECONDS: Record<Timeframe, number> = {
  M1: 60,
  M5: 300,
  M15: 900,
  M30: 1800,
  H1: 3600,
  H4: 14400,
  D1: 86400,
  W1: 604800,
};

export function timeframeToSeconds(tf: Timeframe): number {
  return TF_SECONDS[tf] ?? 3600;
}

export function computeTickDirection(prevPrice: number | null, nextPrice: number): TickDirection {
  if (prevPrice === null || !Number.isFinite(prevPrice)) return 'flat';
  if (nextPrice > prevPrice) return 'up';
  if (nextPrice < prevPrice) return 'down';
  return 'flat';
}

/**
 * Returns true when traditional FX/metals/futures markets are closed for the weekend
 * (Friday 22:00 UTC through Sunday 22:00 UTC). Crypto (BTCUSD) trades 24/7.
 */
export function isMarketClosedForSymbol(symbol: string, now: Date = new Date()): boolean {
  if (symbol.toUpperCase() === 'BTCUSD') return false;
  const day = now.getUTCDay(); // 0=Sun, 5=Fri, 6=Sat
  const hour = now.getUTCHours();
  if (day === 6) return true;
  if (day === 5 && hour >= 22) return true;
  if (day === 0 && hour < 22) return true;
  return false;
}

/**
 * Bounded exponential backoff delay for automatic WebSocket reconnection.
 */
export function computeReconnectDelayMs(attempt: number, baseMs = 1500, maxMs = 30_000): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  return Math.min(maxMs, baseMs * 2 ** safeAttempt);
}

export interface LiveCandleMergeOptions {
  maxBars?: number;
  volumeDelta?: number;
  lastTickTimeSec?: number | null;
  lastTickPrice?: number | null;
}

export interface LiveCandleMergeResult {
  candles: Candle[];
  updatedBar: Candle;
  isNewBar: boolean;
  rejectedDuplicate: boolean;
  rejectedOutOfOrder: boolean;
  gapDetected: boolean;
}

/**
 * Merges a real incoming price tick into an ordered OHLCV candle array.
 * - Rejects out-of-order ticks older than `lastTickTimeSec`.
 * - Suppresses exact duplicate ticks (`price === lastTickPrice && tickTimeSec === lastTickTimeSec`).
 * - Updates forming candle (high/low/close/volume) inside the current timeframe bucket.
 * - Opens a new candle bar when crossing into the next timeframe interval.
 * - Flags `gapDetected` when one or more full candle buckets were skipped so the caller can resync history.
 */
export function mergeLiveTickIntoCandles(
  candles: Candle[],
  price: number,
  tickTimeSec: number,
  timeframe: Timeframe,
  maxBarsOrOptions: number | LiveCandleMergeOptions = 320,
): LiveCandleMergeResult | null {
  if (!Number.isFinite(price) || price <= 0 || candles.length === 0) return null;

  const opts: LiveCandleMergeOptions =
    typeof maxBarsOrOptions === 'number' ? { maxBars: maxBarsOrOptions } : maxBarsOrOptions;
  const maxBars = opts.maxBars ?? 320;
  const volumeDelta = Number.isFinite(opts.volumeDelta) && (opts.volumeDelta ?? 0) > 0 ? opts.volumeDelta! : 0;

  const last = candles[candles.length - 1];
  const step = timeframeToSeconds(timeframe);
  const safeTime =
    Number.isFinite(tickTimeSec) && tickTimeSec > 0 ? Math.floor(tickTimeSec) : last.time;

  // Reject out-of-order ticks arriving older than the most recently accepted tick
  if (
    opts.lastTickTimeSec != null &&
    Number.isFinite(opts.lastTickTimeSec) &&
    safeTime < Math.floor(opts.lastTickTimeSec)
  ) {
    return {
      candles,
      updatedBar: last,
      isNewBar: false,
      rejectedDuplicate: false,
      rejectedOutOfOrder: true,
      gapDetected: false,
    };
  }

  // Suppress exact duplicate ticks
  if (
    opts.lastTickTimeSec != null &&
    opts.lastTickPrice != null &&
    safeTime === Math.floor(opts.lastTickTimeSec) &&
    price === opts.lastTickPrice
  ) {
    return {
      candles,
      updatedBar: last,
      isNewBar: false,
      rejectedDuplicate: true,
      rejectedOutOfOrder: false,
      gapDetected: false,
    };
  }

  const bucketStart = Math.floor(safeTime / step) * step;
  const gapBuckets = Math.floor((bucketStart - last.time) / step);

  // Flag multi-bucket data gap so the hook can trigger automatic historical recovery
  if (gapBuckets > 1) {
    const newBar: Candle = {
      time: bucketStart,
      open: last.close,
      high: Math.max(last.close, price),
      low: Math.min(last.close, price),
      close: price,
      volume: volumeDelta > 0 ? volumeDelta : 1,
    };
    const next = [...candles, newBar];
    const trimmed = next.length > maxBars ? next.slice(next.length - maxBars) : next;
    return {
      candles: trimmed,
      updatedBar: newBar,
      isNewBar: true,
      rejectedDuplicate: false,
      rejectedOutOfOrder: false,
      gapDetected: true,
    };
  }

  // Open next timeframe candle cleanly
  if (gapBuckets === 1) {
    const newBar: Candle = {
      time: bucketStart,
      open: last.close,
      high: Math.max(last.close, price),
      low: Math.min(last.close, price),
      close: price,
      volume: volumeDelta > 0 ? volumeDelta : 1,
    };
    const next = [...candles, newBar];
    const trimmed = next.length > maxBars ? next.slice(next.length - maxBars) : next;
    return {
      candles: trimmed,
      updatedBar: newBar,
      isNewBar: true,
      rejectedDuplicate: false,
      rejectedOutOfOrder: false,
      gapDetected: false,
    };
  }

  // Update forming/latest candle in place
  const updatedBar: Candle = {
    time: last.time,
    open: last.open,
    high: Math.max(last.high, price),
    low: Math.min(last.low, price),
    close: price,
    volume: Math.max(0, last.volume) + volumeDelta,
  };

  if (
    updatedBar.close === last.close &&
    updatedBar.high === last.high &&
    updatedBar.low === last.low &&
    updatedBar.volume === last.volume
  ) {
    return {
      candles,
      updatedBar,
      isNewBar: false,
      rejectedDuplicate: true,
      rejectedOutOfOrder: false,
      gapDetected: false,
    };
  }

  const next = candles.slice(0, -1);
  next.push(updatedBar);
  return {
    candles: next,
    updatedBar,
    isNewBar: false,
    rejectedDuplicate: false,
    rejectedOutOfOrder: false,
    gapDetected: false,
  };
}
