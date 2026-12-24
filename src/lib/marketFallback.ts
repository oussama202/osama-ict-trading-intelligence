import type { Candle, SymbolId, Timeframe } from './types';

const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  M1: 60,
  M5: 300,
  M15: 900,
  M30: 1800,
  H1: 3600,
  H4: 14400,
  D1: 86400,
  W1: 604800,
};

const BASE_PRICES: Record<SymbolId, number> = {
  XAUUSD: 2662.4,
  EURUSD: 1.0415,
  GBPUSD: 1.253,
  NAS100: 21420,
  BTCUSD: 96450,
};

const VOLATILITY: Record<SymbolId, number> = {
  XAUUSD: 4.8,
  EURUSD: 0.0014,
  GBPUSD: 0.0018,
  NAS100: 42,
  BTCUSD: 420,
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a deterministic reference dataset ONLY used when upstream live market
 * APIs are unreachable or blocked. Always tagged with provenance.status = 'simulated'.
 */
export function buildSimulatedReferenceCandles(
  symbol: SymbolId,
  timeframe: Timeframe,
  count = 240,
): Candle[] {
  const step = TIMEFRAME_SECONDS[timeframe];
  const scaleFactor = Math.sqrt(step / 3600);
  const seed = symbol.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 17) + step;
  const rng = mulberry32(seed);
  const nowSec = Math.floor(Date.now() / 1000);
  const alignedEnd = Math.floor(nowSec / step) * step;

  const candles: Candle[] = [];
  let price = BASE_PRICES[symbol];
  const sigma = VOLATILITY[symbol] * scaleFactor;

  for (let i = count - 1; i >= 0; i--) {
    const t = alignedEnd - i * step;
    const wave = Math.sin(i * 0.09) * sigma * 0.35 + Math.cos(i * 0.21) * sigma * 0.2;
    const drift = (rng() - 0.485) * sigma * 1.4 + wave;
    const open = price;
    const close = Math.max(open * 0.5, open + drift);
    const wickUp = Math.abs(rng() * sigma * 0.85);
    const wickDown = Math.abs(rng() * sigma * 0.85);
    const high = Math.max(open, close) + wickUp;
    const low = Math.min(open, close) - wickDown;
    const volume = Math.round(450 + rng() * 1900 + Math.abs(drift / Math.max(0.0001, sigma)) * 1200);
    const dec = symbol === 'EURUSD' || symbol === 'GBPUSD' ? 5 : 2;
    const r = (v: number) => Math.round(v * 10 ** dec) / 10 ** dec;

    candles.push({
      time: t,
      open: r(open),
      high: r(high),
      low: r(low),
      close: r(close),
      volume,
    });
    price = close;
  }
  return candles;
}
