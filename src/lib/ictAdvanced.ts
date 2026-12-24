import { calculateATR, roundPrice } from './indicators';
import { analyzeSmartMoneyConcepts, detectSwings } from './smc';
import type { Candle, PriceZone, StructureEvent, SwingPoint } from './types';

export type SwingLabel = 'HH' | 'HL' | 'LH' | 'LL';

export interface LabeledSwing extends SwingPoint {
  structureLabel: SwingLabel;
  tier: 'external' | 'internal';
}

export interface ExtendedFvg extends PriceZone {
  fvgKind: 'FVG' | 'IFVG' | 'BPR';
  ce: number; // Consequent Encroachment (50% midpoint)
  invalidated: boolean;
  statusLabel: 'Active' | 'Mitigated' | 'Inverted' | 'Invalidated';
}

export interface ExtendedOrderBlock extends PriceZone {
  obKind: 'OB' | 'Breaker' | 'Mitigation' | 'Rejection';
  invalidated: boolean;
  statusLabel: 'Fresh' | 'Mitigated' | 'Flipped' | 'Invalidated';
}

export interface KeyLiquidityBenchmarks {
  pdh: number | null;
  pdl: number | null;
  pwh: number | null;
  pwl: number | null;
  pmh: number | null;
  pml: number | null;
  asianHigh: number | null;
  asianLow: number | null;
}

export interface AdvancedIctAnalysis {
  labeledSwings: LabeledSwing[];
  internalStructureBias: 'Bullish' | 'Bearish' | 'Ranging';
  externalStructureBias: 'Bullish' | 'Bearish' | 'Ranging';
  bosEvents: StructureEvent[];
  mssEvents: StructureEvent[];
  chochEvents: StructureEvent[];
  displacements: {
    time: number;
    index: number;
    direction: 'bullish' | 'bearish';
    bodySize: number;
    atrRatio: number;
  }[];
  fvgs: ExtendedFvg[];
  inverseFvgs: ExtendedFvg[];
  balancedPriceRanges: ExtendedFvg[];
  orderBlocks: ExtendedOrderBlock[];
  breakerBlocks: ExtendedOrderBlock[];
  mitigationBlocks: ExtendedOrderBlock[];
  rejectionBlocks: ExtendedOrderBlock[];
  benchmarks: KeyLiquidityBenchmarks;
  ote: {
    direction: 'bullish' | 'bearish';
    swingHigh: number;
    swingLow: number;
    fib62: number;
    fib705: number;
    fib79: number;
    inOteZone: boolean;
  };
  dealingRange: {
    high: number;
    low: number;
    equilibrium: number;
    zone: 'Premium' | 'Discount' | 'Equilibrium';
    positionPct: number;
  };
}

/**
 * Classifies swing points as HH / HL / LH / LL.
 */
export function labelSwings(swings: SwingPoint[], tier: 'external' | 'internal'): LabeledSwing[] {
  let prevHigh: number | null = null;
  let prevLow: number | null = null;
  const out: LabeledSwing[] = [];

  for (const s of swings) {
    if (s.type === 'high') {
      const lbl: SwingLabel = prevHigh === null || s.price >= prevHigh ? 'HH' : 'LH';
      prevHigh = s.price;
      out.push({ ...s, structureLabel: lbl, tier });
    } else {
      const lbl: SwingLabel = prevLow === null || s.price >= prevLow ? 'HL' : 'LL';
      prevLow = s.price;
      out.push({ ...s, structureLabel: lbl, tier });
    }
  }
  return out;
}

function inferBias(swings: LabeledSwing[]): 'Bullish' | 'Bearish' | 'Ranging' {
  const recent = swings.slice(-4);
  if (recent.length < 2) return 'Ranging';
  const bulls = recent.filter((s) => s.structureLabel === 'HH' || s.structureLabel === 'HL').length;
  const bears = recent.filter((s) => s.structureLabel === 'LH' || s.structureLabel === 'LL').length;
  if (bulls > bears) return 'Bullish';
  if (bears > bulls) return 'Bearish';
  return 'Ranging';
}

/**
 * Computes institutional ICT market structure, imbalances (FVG/IFVG/BPR),
 * order block taxonomy (OB/Breaker/Mitigation/Rejection), benchmarks (PDH/PDL/PWH/PWL/PMH/PML),
 * and OTE 62% / 70.5% / 79% purely from closed OHLC candles.
 */
export function analyzeAdvancedICT(candles: Candle[]): AdvancedIctAnalysis {
  if (candles.length < 20) {
    const p = candles[candles.length - 1]?.close ?? 0;
    return {
      labeledSwings: [],
      internalStructureBias: 'Ranging',
      externalStructureBias: 'Ranging',
      bosEvents: [],
      mssEvents: [],
      chochEvents: [],
      displacements: [],
      fvgs: [],
      inverseFvgs: [],
      balancedPriceRanges: [],
      orderBlocks: [],
      breakerBlocks: [],
      mitigationBlocks: [],
      rejectionBlocks: [],
      benchmarks: {
        pdh: null,
        pdl: null,
        pwh: null,
        pwl: null,
        pmh: null,
        pml: null,
        asianHigh: null,
        asianLow: null,
      },
      ote: {
        direction: 'bullish',
        swingHigh: p,
        swingLow: p,
        fib62: p,
        fib705: p,
        fib79: p,
        inOteZone: false,
      },
      dealingRange: {
        high: p,
        low: p,
        equilibrium: p,
        zone: 'Equilibrium',
        positionPct: 50,
      },
    };
  }

  const smc = analyzeSmartMoneyConcepts(candles, 3);
  const internalSwings = labelSwings(detectSwings(candles, 2), 'internal');
  const externalSwings = labelSwings(detectSwings(candles, 5), 'external');
  const labeledSwings = [...externalSwings.slice(-14), ...internalSwings.slice(-18)].sort(
    (a, b) => a.index - b.index,
  );

  const atrArr = calculateATR(candles, 14);
  const avgAtr =
    atrArr.length > 0
      ? atrArr[atrArr.length - 1].value
      : Math.max(0.5, candles[candles.length - 1].high - candles[candles.length - 1].low);

  // Displacements (body >= 1.5x ATR)
  const displacements: AdvancedIctAnalysis['displacements'] = [];
  for (let i = Math.max(0, candles.length - 100); i < candles.length; i++) {
    const c = candles[i];
    const body = Math.abs(c.close - c.open);
    const ratio = body / Math.max(0.01, avgAtr);
    if (ratio >= 1.5) {
      displacements.push({
        time: c.time,
        index: i,
        direction: c.close > c.open ? 'bullish' : 'bearish',
        bodySize: roundPrice(body),
        atrRatio: Math.round(ratio * 100) / 100,
      });
    }
  }

  const bosEvents = smc.structureEvents.filter((e) => e.type === 'BOS');
  const chochEvents = smc.structureEvents.filter((e) => e.type === 'CHoCH');
  // True MSS requires CHoCH accompanied by recent displacement candle
  const mssEvents: StructureEvent[] = chochEvents
    .filter((ev) => displacements.some((d) => d.direction === ev.direction && Math.abs(d.index - ev.brokenIndex) <= 3))
    .map((ev) => ({ ...ev, type: 'MSS' as const }));

  // Enhanced FVGs + Inverse FVGs (IFVG) + Balanced Price Ranges (BPR)
  const minGap = avgAtr * 0.1;
  const lastTime = candles[candles.length - 1].time;
  const fvgs: ExtendedFvg[] = [];
  const inverseFvgs: ExtendedFvg[] = [];

  for (let i = 2; i < candles.length; i++) {
    const c1 = candles[i - 2];
    const c3 = candles[i];

    // Bullish FVG
    if (c3.low - c1.high > minGap) {
      const top = roundPrice(c3.low);
      const bottom = roundPrice(c1.high);
      const ce = roundPrice((top + bottom) / 2);
      let mitigated = false;
      let invalidated = false;
      let inverted = false;

      for (let m = i + 1; m < candles.length; m++) {
        if (candles[m].low <= ce) mitigated = true;
        if (candles[m].close < bottom) {
          invalidated = true;
          inverted = true;
          break;
        }
      }

      const fvg: ExtendedFvg = {
        id: `ext-fvg-bull-${i}`,
        kind: 'FVG',
        fvgKind: 'FVG',
        direction: 'bullish',
        startTime: candles[i - 1].time,
        endTime: lastTime,
        top,
        bottom,
        midpoint: ce,
        ce,
        mitigated,
        invalidated,
        label: 'Bullish FVG',
        statusLabel: invalidated ? 'Invalidated' : mitigated ? 'Mitigated' : 'Active',
      };
      fvgs.push(fvg);

      if (inverted) {
        inverseFvgs.push({
          ...fvg,
          id: `ifvg-bear-${i}`,
          fvgKind: 'IFVG',
          direction: 'bearish',
          invalidated: false,
          mitigated: false,
          label: 'Bearish IFVG',
          statusLabel: 'Inverted',
        });
      }
    }

    // Bearish FVG
    if (c1.low - c3.high > minGap) {
      const top = roundPrice(c1.low);
      const bottom = roundPrice(c3.high);
      const ce = roundPrice((top + bottom) / 2);
      let mitigated = false;
      let invalidated = false;
      let inverted = false;

      for (let m = i + 1; m < candles.length; m++) {
        if (candles[m].high >= ce) mitigated = true;
        if (candles[m].close > top) {
          invalidated = true;
          inverted = true;
          break;
        }
      }

      const fvg: ExtendedFvg = {
        id: `ext-fvg-bear-${i}`,
        kind: 'FVG',
        fvgKind: 'FVG',
        direction: 'bearish',
        startTime: candles[i - 1].time,
        endTime: lastTime,
        top,
        bottom,
        midpoint: ce,
        ce,
        mitigated,
        invalidated,
        label: 'Bearish FVG',
        statusLabel: invalidated ? 'Invalidated' : mitigated ? 'Mitigated' : 'Active',
      };
      fvgs.push(fvg);

      if (inverted) {
        inverseFvgs.push({
          ...fvg,
          id: `ifvg-bull-${i}`,
          fvgKind: 'IFVG',
          direction: 'bullish',
          invalidated: false,
          mitigated: false,
          label: 'Bullish IFVG',
          statusLabel: 'Inverted',
        });
      }
    }
  }

  // Balanced Price Range (BPR): overlap of recent opposing Bullish & Bearish FVGs
  const balancedPriceRanges: ExtendedFvg[] = [];
  const recentFvgs = fvgs.slice(-24);
  const bulls = recentFvgs.filter((f) => f.direction === 'bullish');
  const bears = recentFvgs.filter((f) => f.direction === 'bearish');
  for (const b of bulls) {
    for (const s of bears) {
      if (Math.abs(b.startTime - s.startTime) > 86400 * 3) continue;
      const overlapBottom = Math.max(b.bottom, s.bottom);
      const overlapTop = Math.min(b.top, s.top);
      if (overlapTop - overlapBottom > minGap * 0.5) {
        const ce = roundPrice((overlapTop + overlapBottom) / 2);
        const dir: 'bullish' | 'bearish' = b.startTime > s.startTime ? 'bullish' : 'bearish';
        balancedPriceRanges.push({
          id: `bpr-${b.startTime}-${s.startTime}`,
          kind: 'FVG',
          fvgKind: 'BPR',
          direction: dir,
          startTime: Math.max(b.startTime, s.startTime),
          endTime: lastTime,
          top: roundPrice(overlapTop),
          bottom: roundPrice(overlapBottom),
          midpoint: ce,
          ce,
          mitigated: false,
          invalidated: false,
          label: `${dir === 'bullish' ? 'Bullish' : 'Bearish'} BPR`,
          statusLabel: 'Active',
        });
      }
    }
  }

  // Order Block Taxonomy: OB, Breaker Blocks (invalidated OB flipped), Mitigation, Rejection Blocks
  const orderBlocks: ExtendedOrderBlock[] = [];
  const breakerBlocks: ExtendedOrderBlock[] = [];
  for (const ob of smc.orderBlocks) {
    let invalidated = false;
    for (let m = 0; m < candles.length; m++) {
      if (candles[m].time <= ob.startTime) continue;
      if (ob.direction === 'bullish' && candles[m].close < ob.bottom) {
        invalidated = true;
        break;
      }
      if (ob.direction === 'bearish' && candles[m].close > ob.top) {
        invalidated = true;
        break;
      }
    }
    const extOb: ExtendedOrderBlock = {
      ...ob,
      obKind: 'OB',
      invalidated,
      statusLabel: invalidated ? 'Invalidated' : ob.mitigated ? 'Mitigated' : 'Fresh',
    };
    orderBlocks.push(extOb);

    if (invalidated) {
      const flippedDir: 'bullish' | 'bearish' = ob.direction === 'bullish' ? 'bearish' : 'bullish';
      breakerBlocks.push({
        ...ob,
        id: `brk-${ob.id}`,
        obKind: 'Breaker',
        direction: flippedDir,
        invalidated: false,
        mitigated: false,
        label: flippedDir === 'bullish' ? 'Bullish Breaker Block' : 'Bearish Breaker Block',
        statusLabel: 'Flipped',
      });
    }
  }

  const mitigationBlocks: ExtendedOrderBlock[] = smc.mitigationBlocks.map((mb) => ({
    ...mb,
    obKind: 'Mitigation',
    invalidated: false,
    statusLabel: mb.mitigated ? 'Mitigated' : 'Fresh',
  }));

  // Rejection Blocks: candles with pronounced long wicks (>= 55% of total range & >= 0.8x ATR) at extremes
  const rejectionBlocks: ExtendedOrderBlock[] = [];
  for (let i = Math.max(2, candles.length - 60); i < candles.length; i++) {
    const c = candles[i];
    const range = c.high - c.low;
    if (range < avgAtr * 0.8) continue;
    const upperWick = c.high - Math.max(c.open, c.close);
    const lowerWick = Math.min(c.open, c.close) - c.low;
    if (lowerWick / range >= 0.55) {
      const top = roundPrice(Math.min(c.open, c.close));
      const bottom = roundPrice(c.low);
      rejectionBlocks.push({
        id: `rej-bull-${i}`,
        kind: 'OB',
        obKind: 'Rejection',
        direction: 'bullish',
        startTime: c.time,
        endTime: lastTime,
        top,
        bottom,
        midpoint: roundPrice((top + bottom) / 2),
        mitigated: false,
        invalidated: false,
        label: 'Bullish Rejection Block',
        statusLabel: 'Fresh',
      });
    } else if (upperWick / range >= 0.55) {
      const top = roundPrice(c.high);
      const bottom = roundPrice(Math.max(c.open, c.close));
      rejectionBlocks.push({
        id: `rej-bear-${i}`,
        kind: 'OB',
        obKind: 'Rejection',
        direction: 'bearish',
        startTime: c.time,
        endTime: lastTime,
        top,
        bottom,
        midpoint: roundPrice((top + bottom) / 2),
        mitigated: false,
        invalidated: false,
        label: 'Bearish Rejection Block',
        statusLabel: 'Fresh',
      });
    }
  }

  // Benchmarks: PDH/PDL, PWH/PWL, PMH/PML, Asian H/L
  const byDay = new Map<string, Candle[]>();
  const byMonth = new Map<string, Candle[]>();
  for (const c of candles) {
    const iso = new Date(c.time * 1000).toISOString();
    const dKey = iso.slice(0, 10);
    const mKey = iso.slice(0, 7);
    const dList = byDay.get(dKey) ?? [];
    dList.push(c);
    byDay.set(dKey, dList);
    const mList = byMonth.get(mKey) ?? [];
    mList.push(c);
    byMonth.set(mKey, mList);
  }
  const dayKeys = Array.from(byDay.keys()).sort();
  const monthKeys = Array.from(byMonth.keys()).sort();

  let pdh: number | null = null;
  let pdl: number | null = null;
  if (dayKeys.length >= 2) {
    const prevDay = byDay.get(dayKeys[dayKeys.length - 2])!;
    pdh = roundPrice(Math.max(...prevDay.map((c) => c.high)));
    pdl = roundPrice(Math.min(...prevDay.map((c) => c.low)));
  }

  const latestTime = candles[candles.length - 1].time;
  const prevWeekBars = candles.filter((c) => c.time >= latestTime - 14 * 86400 && c.time < latestTime - 7 * 86400);
  const pwh = prevWeekBars.length >= 2 ? roundPrice(Math.max(...prevWeekBars.map((c) => c.high))) : null;
  const pwl = prevWeekBars.length >= 2 ? roundPrice(Math.min(...prevWeekBars.map((c) => c.low))) : null;

  let pmh: number | null = null;
  let pml: number | null = null;
  if (monthKeys.length >= 2) {
    const prevMonth = byMonth.get(monthKeys[monthKeys.length - 2])!;
    pmh = roundPrice(Math.max(...prevMonth.map((c) => c.high)));
    pml = roundPrice(Math.min(...prevMonth.map((c) => c.low)));
  } else if (candles.length >= 30) {
    pmh = roundPrice(Math.max(...candles.map((c) => c.high)));
    pml = roundPrice(Math.min(...candles.map((c) => c.low)));
  }

  let asianHigh: number | null = null;
  let asianLow: number | null = null;
  if (dayKeys.length > 0) {
    const today = byDay.get(dayKeys[dayKeys.length - 1])!;
    const asianBars = today.filter((c) => {
      const h = new Date(c.time * 1000).getUTCHours();
      return h >= 0 && h < 7;
    });
    const src = asianBars.length >= 2 ? asianBars : today.slice(0, Math.min(6, today.length));
    if (src.length > 0) {
      asianHigh = roundPrice(Math.max(...src.map((c) => c.high)));
      asianLow = roundPrice(Math.min(...src.map((c) => c.low)));
    }
  }

  // OTE (62% / 70.5% / 79%)
  const recent = candles.slice(-Math.min(candles.length, 60));
  let hiIdx = 0;
  let loIdx = 0;
  for (let i = 1; i < recent.length; i++) {
    if (recent[i].high > recent[hiIdx].high) hiIdx = i;
    if (recent[i].low < recent[loIdx].low) loIdx = i;
  }
  const swingHigh = recent[hiIdx].high;
  const swingLow = recent[loIdx].low;
  const span = Math.max(0.01, swingHigh - swingLow);
  const oteDirection: 'bullish' | 'bearish' = loIdx < hiIdx ? 'bullish' : 'bearish';
  const fib62 = roundPrice(oteDirection === 'bullish' ? swingHigh - span * 0.62 : swingLow + span * 0.62);
  const fib705 = roundPrice(oteDirection === 'bullish' ? swingHigh - span * 0.705 : swingLow + span * 0.705);
  const fib79 = roundPrice(oteDirection === 'bullish' ? swingHigh - span * 0.79 : swingLow + span * 0.79);
  const lastClose = candles[candles.length - 1].close;
  const inOteZone = lastClose >= Math.min(fib62, fib79) && lastClose <= Math.max(fib62, fib79);

  return {
    labeledSwings,
    internalStructureBias: inferBias(internalSwings),
    externalStructureBias: inferBias(externalSwings),
    bosEvents,
    mssEvents,
    chochEvents,
    displacements: displacements.slice(-16),
    fvgs: fvgs.slice(-24),
    inverseFvgs: inverseFvgs.slice(-12),
    balancedPriceRanges: balancedPriceRanges.slice(-8),
    orderBlocks: orderBlocks.slice(-16),
    breakerBlocks: breakerBlocks.slice(-10),
    mitigationBlocks: mitigationBlocks.slice(-8),
    rejectionBlocks: rejectionBlocks.slice(-10),
    benchmarks: { pdh, pdl, pwh, pwl, pmh, pml, asianHigh, asianLow },
    ote: {
      direction: oteDirection,
      swingHigh: roundPrice(swingHigh),
      swingLow: roundPrice(swingLow),
      fib62,
      fib705,
      fib79,
      inOteZone,
    },
    dealingRange: smc.dealingRange,
  };
}
