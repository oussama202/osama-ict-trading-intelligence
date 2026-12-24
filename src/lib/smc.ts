import { calculateATR, roundPrice } from './indicators';
import type {
  Candle,
  LiquidityLevel,
  PriceZone,
  SmcAnalysis,
  StructureEvent,
  SwingPoint,
} from './types';

export function detectSwings(candles: Candle[], leftRight = 3): SwingPoint[] {
  const swings: SwingPoint[] = [];
  if (candles.length < leftRight * 2 + 1) return swings;

  for (let i = leftRight; i < candles.length - leftRight; i++) {
    let isHigh = true;
    let isLow = true;
    const h = candles[i].high;
    const l = candles[i].low;

    for (let j = i - leftRight; j <= i + leftRight; j++) {
      if (j === i) continue;
      if (candles[j].high >= h) isHigh = false;
      if (candles[j].low <= l) isLow = false;
    }

    if (isHigh) {
      swings.push({ index: i, time: candles[i].time, price: roundPrice(h), type: 'high' });
    }
    if (isLow) {
      swings.push({ index: i, time: candles[i].time, price: roundPrice(l), type: 'low' });
    }
  }
  return swings;
}

export function analyzeSmartMoneyConcepts(candles: Candle[], pivotStrength = 3): SmcAnalysis {
  if (candles.length < 20) {
    const lastPrice = candles[candles.length - 1]?.close ?? 0;
    return {
      bias: 'Ranging',
      swings: [],
      structureEvents: [],
      orderBlocks: [],
      fairValueGaps: [],
      mitigationBlocks: [],
      liquidityLevels: [],
      liquiditySweeps: [],
      dealingRange: {
        high: lastPrice,
        low: lastPrice,
        equilibrium: lastPrice,
        zone: 'Equilibrium',
        positionPct: 50,
      },
    };
  }

  const swings = detectSwings(candles, pivotStrength);
  const atrSeries = calculateATR(candles, 14);
  const avgAtr =
    atrSeries.length > 0
      ? atrSeries[atrSeries.length - 1].value
      : Math.max(0.5, (candles[candles.length - 1].high - candles[candles.length - 1].low) * 1.2);

  // Market structure: BOS / CHoCH + Order Blocks + Mitigation Blocks
  const structureEvents: StructureEvent[] = [];
  const orderBlocks: PriceZone[] = [];
  const mitigationBlocks: PriceZone[] = [];

  let activeHigh: SwingPoint | null = null;
  let activeLow: SwingPoint | null = null;
  let trend: 'bullish' | 'bearish' | 'ranging' = 'ranging';
  let swingCursor = 0;

  const lastTime = candles[candles.length - 1].time;

  for (let i = 0; i < candles.length; i++) {
    while (swingCursor < swings.length && swings[swingCursor].index + pivotStrength <= i) {
      const s = swings[swingCursor];
      if (s.type === 'high') activeHigh = s;
      else activeLow = s;
      swingCursor++;
    }

    const c = candles[i];

    // Bullish break above swing high
    if (activeHigh && c.close > activeHigh.price) {
      const isChoch = trend === 'bearish';
      const eventType: StructureEvent['type'] = isChoch ? 'CHoCH' : 'BOS';
      structureEvents.push({
        id: `struct-${eventType}-bull-${i}`,
        type: eventType,
        direction: 'bullish',
        time: c.time,
        price: activeHigh.price,
        brokenIndex: i,
        originTime: activeHigh.time,
      });

      // Find last bearish candle before the impulse leg as Bullish Order Block
      const startScan = Math.max(0, activeLow ? activeLow.index : i - 10);
      for (let k = i - 1; k >= startScan; k--) {
        if (candles[k].close < candles[k].open) {
          const obTop = roundPrice(Math.max(candles[k].open, candles[k].high));
          const obBottom = roundPrice(candles[k].low);
          let mitigated = false;
          for (let m = i + 1; m < candles.length; m++) {
            if (candles[m].low <= obTop && candles[m].close >= obBottom) {
              mitigated = true;
              break;
            }
          }
          const zone: PriceZone = {
            id: `${isChoch ? 'mb' : 'ob'}-bull-${k}-${i}`,
            kind: isChoch ? 'Mitigation' : 'OB',
            direction: 'bullish',
            startTime: candles[k].time,
            endTime: lastTime,
            top: obTop,
            bottom: obBottom,
            midpoint: roundPrice((obTop + obBottom) / 2),
            mitigated,
            label: isChoch ? 'Bullish Mitigation Block' : 'Bullish Order Block',
          };
          if (isChoch) mitigationBlocks.push(zone);
          else orderBlocks.push(zone);
          break;
        }
      }

      trend = 'bullish';
      activeHigh = null;
    }

    // Bearish break below swing low
    if (activeLow && c.close < activeLow.price) {
      const isChoch = trend === 'bullish';
      const eventType: StructureEvent['type'] = isChoch ? 'CHoCH' : 'BOS';
      structureEvents.push({
        id: `struct-${eventType}-bear-${i}`,
        type: eventType,
        direction: 'bearish',
        time: c.time,
        price: activeLow.price,
        brokenIndex: i,
        originTime: activeLow.time,
      });

      const startScan = Math.max(0, activeHigh ? activeHigh.index : i - 10);
      for (let k = i - 1; k >= startScan; k--) {
        if (candles[k].close > candles[k].open) {
          const obTop = roundPrice(candles[k].high);
          const obBottom = roundPrice(Math.min(candles[k].open, candles[k].low));
          let mitigated = false;
          for (let m = i + 1; m < candles.length; m++) {
            if (candles[m].high >= obBottom && candles[m].close <= obTop) {
              mitigated = true;
              break;
            }
          }
          const zone: PriceZone = {
            id: `${isChoch ? 'mb' : 'ob'}-bear-${k}-${i}`,
            kind: isChoch ? 'Mitigation' : 'OB',
            direction: 'bearish',
            startTime: candles[k].time,
            endTime: lastTime,
            top: obTop,
            bottom: obBottom,
            midpoint: roundPrice((obTop + obBottom) / 2),
            mitigated,
            label: isChoch ? 'Bearish Mitigation Block' : 'Bearish Order Block',
          };
          if (isChoch) mitigationBlocks.push(zone);
          else orderBlocks.push(zone);
          break;
        }
      }

      trend = 'bearish';
      activeLow = null;
    }
  }

  // Fair Value Gaps (3-candle imbalance)
  const fairValueGaps: PriceZone[] = [];
  const minGap = avgAtr * 0.12;
  for (let i = 2; i < candles.length; i++) {
    const c1 = candles[i - 2];
    const c3 = candles[i];

    // Bullish FVG: c1 high < c3 low
    if (c3.low - c1.high > minGap) {
      let mitigated = false;
      for (let m = i + 1; m < candles.length; m++) {
        if (candles[m].low <= c1.high) {
          mitigated = true;
          break;
        }
      }
      fairValueGaps.push({
        id: `fvg-bull-${i}`,
        kind: 'FVG',
        direction: 'bullish',
        startTime: candles[i - 1].time,
        endTime: lastTime,
        top: roundPrice(c3.low),
        bottom: roundPrice(c1.high),
        midpoint: roundPrice((c3.low + c1.high) / 2),
        mitigated,
        label: 'Bullish FVG',
      });
    }

    // Bearish FVG: c1 low > c3 high
    if (c1.low - c3.high > minGap) {
      let mitigated = false;
      for (let m = i + 1; m < candles.length; m++) {
        if (candles[m].high >= c1.low) {
          mitigated = true;
          break;
        }
      }
      fairValueGaps.push({
        id: `fvg-bear-${i}`,
        kind: 'FVG',
        direction: 'bearish',
        startTime: candles[i - 1].time,
        endTime: lastTime,
        top: roundPrice(c1.low),
        bottom: roundPrice(c3.high),
        midpoint: roundPrice((c1.low + c3.high) / 2),
        mitigated,
        label: 'Bearish FVG',
      });
    }
  }

  // Liquidity Pools: BSL, SSL, EQH, EQL, Inducement, and Sweeps
  const liquidityLevels: LiquidityLevel[] = [];
  const liquiditySweeps: LiquidityLevel[] = [];
  const tol = avgAtr * 0.25;

  const highSwings = swings.filter((s) => s.type === 'high');
  const lowSwings = swings.filter((s) => s.type === 'low');

  // Equal Highs
  const usedHighs = new Set<number>();
  for (let i = 0; i < highSwings.length; i++) {
    if (usedHighs.has(i)) continue;
    let touches = 1;
    let priceSum = highSwings[i].price;
    for (let j = i + 1; j < highSwings.length; j++) {
      if (Math.abs(highSwings[j].price - highSwings[i].price) <= tol) {
        touches++;
        priceSum += highSwings[j].price;
        usedHighs.add(j);
      }
    }
    const levelPrice = roundPrice(priceSum / touches);
    let swept = false;
    let sweepTime: number | undefined;
    for (let m = highSwings[i].index + 1; m < candles.length; m++) {
      if (candles[m].high > levelPrice && candles[m].close < levelPrice) {
        swept = true;
        sweepTime = candles[m].time;
        break;
      }
    }
    const lvl: LiquidityLevel = {
      id: `liq-h-${highSwings[i].index}`,
      type: touches >= 2 ? 'EQH' : 'BSL',
      price: levelPrice,
      time: highSwings[i].time,
      swept,
      sweepTime,
      touches,
      label: touches >= 2 ? `EQH (${touches}×)` : 'Buy Side Liquidity (BSL)',
    };
    liquidityLevels.push(lvl);
    if (swept) liquiditySweeps.push(lvl);
  }

  // Equal Lows
  const usedLows = new Set<number>();
  for (let i = 0; i < lowSwings.length; i++) {
    if (usedLows.has(i)) continue;
    let touches = 1;
    let priceSum = lowSwings[i].price;
    for (let j = i + 1; j < lowSwings.length; j++) {
      if (Math.abs(lowSwings[j].price - lowSwings[i].price) <= tol) {
        touches++;
        priceSum += lowSwings[j].price;
        usedLows.add(j);
      }
    }
    const levelPrice = roundPrice(priceSum / touches);
    let swept = false;
    let sweepTime: number | undefined;
    for (let m = lowSwings[i].index + 1; m < candles.length; m++) {
      if (candles[m].low < levelPrice && candles[m].close > levelPrice) {
        swept = true;
        sweepTime = candles[m].time;
        break;
      }
    }
    const lvl: LiquidityLevel = {
      id: `liq-l-${lowSwings[i].index}`,
      type: touches >= 2 ? 'EQL' : 'SSL',
      price: levelPrice,
      time: lowSwings[i].time,
      swept,
      sweepTime,
      touches,
      label: touches >= 2 ? `EQL (${touches}×)` : 'Sell Side Liquidity (SSL)',
    };
    liquidityLevels.push(lvl);
    if (swept) liquiditySweeps.push(lvl);
  }

  // Inducement: nearest internal minor swing before the current extreme
  if (trend === 'bullish' && lowSwings.length >= 2) {
    const idm = lowSwings[lowSwings.length - 1];
    liquidityLevels.push({
      id: `idm-${idm.index}`,
      type: 'Inducement',
      price: idm.price,
      time: idm.time,
      swept: false,
      touches: 1,
      label: 'Inducement (IDM Low)',
    });
  } else if (trend === 'bearish' && highSwings.length >= 2) {
    const idm = highSwings[highSwings.length - 1];
    liquidityLevels.push({
      id: `idm-${idm.index}`,
      type: 'Inducement',
      price: idm.price,
      time: idm.time,
      swept: false,
      touches: 1,
      label: 'Inducement (IDM High)',
    });
  }

  // Dealing range (last 80 bars)
  const rangeSlice = candles.slice(-Math.min(candles.length, 80));
  let rangeHigh = -Infinity;
  let rangeLow = Infinity;
  for (const c of rangeSlice) {
    if (c.high > rangeHigh) rangeHigh = c.high;
    if (c.low < rangeLow) rangeLow = c.low;
  }
  const equilibrium = roundPrice((rangeHigh + rangeLow) / 2);
  const currentClose = candles[candles.length - 1].close;
  const span = Math.max(0.01, rangeHigh - rangeLow);
  const positionPct = Math.round(((currentClose - rangeLow) / span) * 100);
  const zone: 'Premium' | 'Discount' | 'Equilibrium' =
    positionPct > 55 ? 'Premium' : positionPct < 45 ? 'Discount' : 'Equilibrium';

  return {
    bias: trend === 'bullish' ? 'Bullish' : trend === 'bearish' ? 'Bearish' : 'Ranging',
    swings: swings.slice(-24),
    structureEvents: structureEvents.slice(-14),
    orderBlocks: orderBlocks.slice(-8),
    fairValueGaps: fairValueGaps.slice(-10),
    mitigationBlocks: mitigationBlocks.slice(-6),
    liquidityLevels: liquidityLevels.slice(-14),
    liquiditySweeps: liquiditySweeps.slice(-8),
    dealingRange: {
      high: roundPrice(rangeHigh),
      low: roundPrice(rangeLow),
      equilibrium,
      zone,
      positionPct: Math.min(100, Math.max(0, positionPct)),
    },
  };
}
