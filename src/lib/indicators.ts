import type {
  BollingerPoint,
  Candle,
  FibLevel,
  IchimokuPoint,
  IndicatorParams,
  MacdPoint,
  TechnicalSummary,
  TimeValue,
  VolumeProfileBin,
} from './types';

export const DEFAULT_INDICATOR_PARAMS: IndicatorParams = {
  rsiPeriod: 14,
  macdFast: 12,
  macdSlow: 26,
  macdSignal: 9,
  smaPeriod: 50,
  bbPeriod: 20,
  bbStdDev: 2,
  atrPeriod: 14,
  ichimokuTenkan: 9,
  ichimokuKijun: 26,
  ichimokuSenkouB: 52,
  volumeProfileBins: 18,
};

export function calculateSMA(candles: Candle[], period: number): TimeValue[] {
  const safePeriod = Math.max(1, Math.floor(period));
  const out: TimeValue[] = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= safePeriod) {
      sum -= candles[i - safePeriod].close;
    }
    if (i >= safePeriod - 1) {
      out.push({ time: candles[i].time, value: roundPrice(sum / safePeriod) });
    }
  }
  return out;
}

export function calculateEMAFromValues(values: number[], period: number): (number | null)[] {
  const safePeriod = Math.max(1, Math.floor(period));
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < safePeriod) return out;
  const k = 2 / (safePeriod + 1);
  let seed = 0;
  for (let i = 0; i < safePeriod; i++) seed += values[i];
  let prev = seed / safePeriod;
  out[safePeriod - 1] = prev;
  for (let i = safePeriod; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export function calculateEMA(candles: Candle[], period: number): TimeValue[] {
  const closes = candles.map((c) => c.close);
  const raw = calculateEMAFromValues(closes, period);
  const out: TimeValue[] = [];
  for (let i = 0; i < candles.length; i++) {
    const val = raw[i];
    if (val !== null) {
      out.push({ time: candles[i].time, value: roundPrice(val) });
    }
  }
  return out;
}

export function calculateRSI(candles: Candle[], period = 14): TimeValue[] {
  const safePeriod = Math.max(2, Math.floor(period));
  if (candles.length <= safePeriod) return [];
  const out: TimeValue[] = [];
  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i <= safePeriod; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) avgGain += diff;
    else avgLoss += Math.abs(diff);
  }
  avgGain /= safePeriod;
  avgLoss /= safePeriod;

  const firstRs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  out.push({
    time: candles[safePeriod].time,
    value: round2(avgLoss === 0 ? 100 : 100 - 100 / (1 + firstRs)),
  });

  for (let i = safePeriod + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (safePeriod - 1) + gain) / safePeriod;
    avgLoss = (avgLoss * (safePeriod - 1) + loss) / safePeriod;
    const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    out.push({ time: candles[i].time, value: round2(Math.min(100, Math.max(0, rsi))) });
  }
  return out;
}

export function calculateMACD(
  candles: Candle[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): MacdPoint[] {
  const closes = candles.map((c) => c.close);
  const fastEma = calculateEMAFromValues(closes, fast);
  const slowEma = calculateEMAFromValues(closes, slow);

  const macdLine: number[] = [];
  const macdIndices: number[] = [];

  for (let i = 0; i < candles.length; i++) {
    if (fastEma[i] !== null && slowEma[i] !== null) {
      macdLine.push((fastEma[i] as number) - (slowEma[i] as number));
      macdIndices.push(i);
    }
  }

  const signalRaw = calculateEMAFromValues(macdLine, signalPeriod);
  const out: MacdPoint[] = [];

  for (let j = 0; j < macdLine.length; j++) {
    const sig = signalRaw[j];
    if (sig !== null) {
      const m = macdLine[j];
      out.push({
        time: candles[macdIndices[j]].time,
        macd: roundPrice(m),
        signal: roundPrice(sig),
        histogram: roundPrice(m - sig),
      });
    }
  }
  return out;
}

export function calculateBollingerBands(
  candles: Candle[],
  period = 20,
  stdDevMult = 2,
): BollingerPoint[] {
  const safePeriod = Math.max(2, Math.floor(period));
  const out: BollingerPoint[] = [];
  for (let i = safePeriod - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - safePeriod + 1; j <= i; j++) sum += candles[j].close;
    const mean = sum / safePeriod;
    let sq = 0;
    for (let j = i - safePeriod + 1; j <= i; j++) {
      const d = candles[j].close - mean;
      sq += d * d;
    }
    const sd = Math.sqrt(sq / safePeriod);
    out.push({
      time: candles[i].time,
      upper: roundPrice(mean + stdDevMult * sd),
      middle: roundPrice(mean),
      lower: roundPrice(mean - stdDevMult * sd),
    });
  }
  return out;
}

export function calculateATR(candles: Candle[], period = 14): TimeValue[] {
  const safePeriod = Math.max(2, Math.floor(period));
  if (candles.length < safePeriod + 1) return [];
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prev = candles[i - 1].close;
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - prev), Math.abs(c.low - prev)));
  }

  let atr = 0;
  for (let i = 0; i < safePeriod; i++) atr += trs[i];
  atr /= safePeriod;

  const out: TimeValue[] = [{ time: candles[safePeriod].time, value: roundPrice(atr) }];
  for (let i = safePeriod; i < trs.length; i++) {
    atr = (atr * (safePeriod - 1) + trs[i]) / safePeriod;
    out.push({ time: candles[i + 1].time, value: roundPrice(atr) });
  }
  return out;
}

export function calculateVWAP(candles: Candle[]): TimeValue[] {
  const out: TimeValue[] = [];
  let cumPV = 0;
  let cumV = 0;
  let currentDay = '';

  for (const c of candles) {
    const dayKey = new Date(c.time * 1000).toISOString().slice(0, 10);
    if (dayKey !== currentDay) {
      currentDay = dayKey;
      cumPV = 0;
      cumV = 0;
    }
    const typical = (c.high + c.low + c.close) / 3;
    const vol = c.volume > 0 ? c.volume : 1;
    cumPV += typical * vol;
    cumV += vol;
    out.push({ time: c.time, value: roundPrice(cumPV / cumV) });
  }
  return out;
}

export function calculateIchimoku(
  candles: Candle[],
  tenkanPeriod = 9,
  kijunPeriod = 26,
  senkouBPeriod = 52,
): IchimokuPoint[] {
  const midpoint = (endIdx: number, len: number): number | null => {
    if (endIdx < len - 1) return null;
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = endIdx - len + 1; j <= endIdx; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low < lo) lo = candles[j].low;
    }
    return roundPrice((hi + lo) / 2);
  };

  const out: IchimokuPoint[] = [];
  for (let i = 0; i < candles.length; i++) {
    const tenkan = midpoint(i, tenkanPeriod);
    const kijun = midpoint(i, kijunPeriod);
    const senkouA = tenkan !== null && kijun !== null ? roundPrice((tenkan + kijun) / 2) : null;
    const senkouB = midpoint(i, senkouBPeriod);
    const chikouIdx = i + kijunPeriod;
    const chikou = chikouIdx < candles.length ? roundPrice(candles[chikouIdx].close) : null;
    out.push({
      time: candles[i].time,
      tenkan,
      kijun,
      senkouA,
      senkouB,
      chikou,
    });
  }
  return out;
}

export function calculateFibonacci(candles: Candle[], lookback = 80): TechnicalSummary['fibs'] {
  const slice = candles.slice(-Math.min(candles.length, lookback));
  if (slice.length === 0) {
    return { swingHigh: 0, swingLow: 0, direction: 'bullish', levels: [] };
  }
  let highIdx = 0;
  let lowIdx = 0;
  for (let i = 1; i < slice.length; i++) {
    if (slice[i].high > slice[highIdx].high) highIdx = i;
    if (slice[i].low < slice[lowIdx].low) lowIdx = i;
  }
  const swingHigh = slice[highIdx].high;
  const swingLow = slice[lowIdx].low;
  const range = Math.max(0.01, swingHigh - swingLow);
  const direction: 'bullish' | 'bearish' = lowIdx < highIdx ? 'bullish' : 'bearish';

  const retRatios = [0, 0.236, 0.382, 0.5, 0.618, 0.705, 0.786, 1];
  const extRatios = [1.272, 1.414, 1.618, 2.0];
  const levels: FibLevel[] = [];

  for (const r of retRatios) {
    const price = direction === 'bullish' ? swingHigh - range * r : swingLow + range * r;
    levels.push({
      ratio: r,
      label: `${(r * 100).toFixed(1)}%${r === 0.705 ? ' (OTE)' : ''}`,
      price: roundPrice(price),
      kind: 'retracement',
    });
  }
  for (const r of extRatios) {
    const price = direction === 'bullish' ? swingLow + range * r : swingHigh - range * r;
    levels.push({
      ratio: r,
      label: `${(r * 100).toFixed(1)}% Ext`,
      price: roundPrice(price),
      kind: 'extension',
    });
  }
  return {
    swingHigh: roundPrice(swingHigh),
    swingLow: roundPrice(swingLow),
    direction,
    levels,
  };
}

export function calculateVolumeProfile(
  candles: Candle[],
  numBins = 18,
  lookback = 120,
): TechnicalSummary['volumeProfile'] {
  const slice = candles.slice(-Math.min(candles.length, lookback));
  if (slice.length === 0) {
    return { bins: [], poc: 0, vah: 0, val: 0 };
  }
  let minP = Infinity;
  let maxP = -Infinity;
  for (const c of slice) {
    if (c.low < minP) minP = c.low;
    if (c.high > maxP) maxP = c.high;
  }
  const span = Math.max(0.01, maxP - minP);
  const safeBins = Math.max(6, Math.min(40, Math.floor(numBins)));
  const step = span / safeBins;

  const bins: VolumeProfileBin[] = Array.from({ length: safeBins }, (_, i) => ({
    priceLow: roundPrice(minP + i * step),
    priceHigh: roundPrice(minP + (i + 1) * step),
    priceMid: roundPrice(minP + (i + 0.5) * step),
    volume: 0,
    buyVolume: 0,
    sellVolume: 0,
    isPoc: false,
    inValueArea: false,
  }));

  let totalVol = 0;
  for (const c of slice) {
    const vol = c.volume > 0 ? c.volume : Math.max(1, (c.high - c.low) * 100);
    const isBull = c.close >= c.open;
    const lowBin = Math.min(safeBins - 1, Math.max(0, Math.floor((c.low - minP) / step)));
    const highBin = Math.min(safeBins - 1, Math.max(0, Math.floor((c.high - minP) / step)));
    const count = highBin - lowBin + 1;
    const portion = vol / count;
    for (let b = lowBin; b <= highBin; b++) {
      bins[b].volume += portion;
      if (isBull) bins[b].buyVolume += portion;
      else bins[b].sellVolume += portion;
    }
    totalVol += vol;
  }

  let pocIdx = 0;
  for (let i = 1; i < bins.length; i++) {
    if (bins[i].volume > bins[pocIdx].volume) pocIdx = i;
  }
  bins[pocIdx].isPoc = true;

  // Value Area: 70% around POC
  let covered = bins[pocIdx].volume;
  bins[pocIdx].inValueArea = true;
  let lo = pocIdx;
  let hi = pocIdx;
  const target = totalVol * 0.7;

  while (covered < target && (lo > 0 || hi < bins.length - 1)) {
    const downVol = lo > 0 ? bins[lo - 1].volume : -1;
    const upVol = hi < bins.length - 1 ? bins[hi + 1].volume : -1;
    if (upVol >= downVol && hi < bins.length - 1) {
      hi++;
      bins[hi].inValueArea = true;
      covered += bins[hi].volume;
    } else if (lo > 0) {
      lo--;
      bins[lo].inValueArea = true;
      covered += bins[lo].volume;
    } else {
      break;
    }
  }

  return {
    bins: bins.map((b) => ({
      ...b,
      volume: Math.round(b.volume),
      buyVolume: Math.round(b.buyVolume),
      sellVolume: Math.round(b.sellVolume),
    })),
    poc: bins[pocIdx].priceMid,
    vah: bins[hi].priceHigh,
    val: bins[lo].priceLow,
  };
}

export function computeTechnicalSummary(
  candles: Candle[],
  params: IndicatorParams = DEFAULT_INDICATOR_PARAMS,
): TechnicalSummary {
  const ema20 = calculateEMA(candles, 20);
  const ema50 = calculateEMA(candles, 50);
  const ema100 = calculateEMA(candles, 100);
  const ema200 = calculateEMA(candles, 200);
  const sma = calculateSMA(candles, params.smaPeriod);
  const rsi = calculateRSI(candles, params.rsiPeriod);
  const macd = calculateMACD(candles, params.macdFast, params.macdSlow, params.macdSignal);
  const bollinger = calculateBollingerBands(candles, params.bbPeriod, params.bbStdDev);
  const ichimoku = calculateIchimoku(
    candles,
    params.ichimokuTenkan,
    params.ichimokuKijun,
    params.ichimokuSenkouB,
  );
  const atr = calculateATR(candles, params.atrPeriod);
  const vwap = calculateVWAP(candles);
  const fibs = calculateFibonacci(candles, 90);
  const volumeProfile = calculateVolumeProfile(candles, params.volumeProfileBins, 120);

  const last = <T,>(arr: T[]): T | null => (arr.length > 0 ? arr[arr.length - 1] : null);
  const close = candles.length > 0 ? candles[candles.length - 1].close : 0;
  const lEma20 = last(ema20)?.value ?? null;
  const lEma50 = last(ema50)?.value ?? null;
  const lEma100 = last(ema100)?.value ?? null;
  const lEma200 = last(ema200)?.value ?? null;
  const lMacd = last(macd);
  const lBb = last(bollinger);
  const lIchi = last(ichimoku);
  const lRsi = last(rsi)?.value ?? null;

  let trendScore = 0;
  if (lEma20 !== null && close > lEma20) trendScore++;
  else if (lEma20 !== null) trendScore--;
  if (lEma50 !== null && close > lEma50) trendScore++;
  else if (lEma50 !== null) trendScore--;
  if (lEma20 !== null && lEma50 !== null) trendScore += lEma20 > lEma50 ? 1 : -1;
  if (lEma200 !== null) trendScore += close > lEma200 ? 1 : -1;
  if (lMacd !== null) trendScore += lMacd.histogram > 0 ? 1 : -1;

  const trendBias: 'Bullish' | 'Bearish' | 'Neutral' =
    trendScore >= 2 ? 'Bullish' : trendScore <= -2 ? 'Bearish' : 'Neutral';

  return {
    ema20,
    ema50,
    ema100,
    ema200,
    sma,
    rsi,
    macd,
    bollinger,
    ichimoku,
    atr,
    vwap,
    fibs,
    volumeProfile,
    latest: {
      close: roundPrice(close),
      ema20: lEma20,
      ema50: lEma50,
      ema100: lEma100,
      ema200: lEma200,
      sma: last(sma)?.value ?? null,
      rsi: lRsi,
      macd: lMacd?.macd ?? null,
      macdSignal: lMacd?.signal ?? null,
      macdHistogram: lMacd?.histogram ?? null,
      bbUpper: lBb?.upper ?? null,
      bbMiddle: lBb?.middle ?? null,
      bbLower: lBb?.lower ?? null,
      atr: last(atr)?.value ?? null,
      vwap: last(vwap)?.value ?? null,
      tenkan: lIchi?.tenkan ?? null,
      kijun: lIchi?.kijun ?? null,
      senkouA: lIchi?.senkouA ?? null,
      senkouB: lIchi?.senkouB ?? null,
      trendBias,
    },
  };
}

export function roundPrice(value: number): number {
  return Math.round(value * 100) / 100;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
