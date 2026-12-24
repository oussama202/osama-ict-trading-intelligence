import { calculateATR, roundPrice } from './indicators';
import { analyzeSmartMoneyConcepts } from './smc';
import type { Candle, IctAnalysis, SessionWindow } from './types';

export function getMarketSessions(now = new Date()): SessionWindow[] {
  const hour = now.getUTCHours() + now.getUTCMinutes() / 60;
  const asianActive = hour >= 0 && hour < 8;
  const londonActive = hour >= 7 && hour < 16;
  const nyActive = hour >= 12 && hour < 21;
  const overlapActive = hour >= 12 && hour < 16;

  return [
    {
      id: 'asian',
      name: 'Asian Session',
      hoursUtc: '00:00 – 08:00 UTC',
      active: asianActive,
      volatility: 'Low',
      description: 'Accumulation and tight range building; sets initial BSL/SSL liquidity boundaries.',
    },
    {
      id: 'london',
      name: 'London Session',
      hoursUtc: '07:00 – 16:00 UTC',
      active: londonActive,
      volatility: 'High',
      description: 'Primary liquidity sweep window and Judas Swing expansion out of the Asian range.',
    },
    {
      id: 'overlap',
      name: 'London / NY Overlap',
      hoursUtc: '12:00 – 16:00 UTC',
      active: overlapActive,
      volatility: 'Peak',
      description: 'Deepest institutional XAUUSD liquidity, macro releases, and strongest displacement.',
    },
    {
      id: 'new_york',
      name: 'New York Session',
      hoursUtc: '12:00 – 21:00 UTC',
      active: nyActive,
      volatility: 'High',
      description: 'COMEX gold open, US Treasury/DXY flows, Silver Bullet setup windows, and daily close.',
    },
  ];
}

export function analyzeICT(candles: Candle[], now = new Date()): IctAnalysis {
  const sessions = getMarketSessions(now);
  const currentSession =
    sessions.find((s) => s.id === 'overlap' && s.active) ??
    sessions.find((s) => s.active) ?? {
      id: 'asian',
      name: 'After-Hours / Rollover',
      hoursUtc: '21:00 – 00:00 UTC',
      active: false,
      volatility: 'Low',
      description: 'Low-liquidity rollover period with wider spreads; wait for Asian range formation.',
    };

  const hour = now.getUTCHours() + now.getUTCMinutes() / 60;
  const killZones = [
    {
      name: 'Asian Range Window',
      hoursUtc: '00:00 – 05:00 UTC',
      active: hour >= 0 && hour < 5,
    },
    {
      name: 'London Kill Zone',
      hoursUtc: '07:00 – 10:00 UTC',
      active: hour >= 7 && hour < 10,
    },
    {
      name: 'New York AM Kill Zone',
      hoursUtc: '12:00 – 15:00 UTC',
      active: hour >= 12 && hour < 15,
    },
    {
      name: 'London Close Kill Zone',
      hoursUtc: '15:00 – 17:00 UTC',
      active: hour >= 15 && hour < 17,
    },
  ];

  // Group candles by UTC day for PDH/PDL and Asian Range
  const byDay = new Map<string, Candle[]>();
  for (const c of candles) {
    const key = new Date(c.time * 1000).toISOString().slice(0, 10);
    const list = byDay.get(key) ?? [];
    list.push(c);
    byDay.set(key, list);
  }
  const dayKeys = Array.from(byDay.keys()).sort();

  let pdh: number | null = null;
  let pdl: number | null = null;
  if (dayKeys.length >= 2) {
    const prevDay = byDay.get(dayKeys[dayKeys.length - 2])!;
    pdh = roundPrice(Math.max(...prevDay.map((c) => c.high)));
    pdl = roundPrice(Math.min(...prevDay.map((c) => c.low)));
  }

  // Group by ISO week proxy (7-day bucket relative to latest bar) for PWH/PWL
  let pwh: number | null = null;
  let pwl: number | null = null;
  if (candles.length >= 10) {
    const latestTime = candles[candles.length - 1].time;
    const weekStart = latestTime - 7 * 86400;
    const prevWeekStart = latestTime - 14 * 86400;
    const prevWeekBars = candles.filter((c) => c.time >= prevWeekStart && c.time < weekStart);
    if (prevWeekBars.length >= 3) {
      pwh = roundPrice(Math.max(...prevWeekBars.map((c) => c.high)));
      pwl = roundPrice(Math.min(...prevWeekBars.map((c) => c.low)));
    } else {
      const earlier = candles.slice(0, Math.floor(candles.length / 2));
      pwh = roundPrice(Math.max(...earlier.map((c) => c.high)));
      pwl = roundPrice(Math.min(...earlier.map((c) => c.low)));
    }
  }

  // Asian Range: 00:00–05:00 UTC bars from latest available day (fallback to recent session slice)
  let asianRange: IctAnalysis['asianRange'] = null;
  if (dayKeys.length > 0) {
    const latestDayBars = byDay.get(dayKeys[dayKeys.length - 1])!;
    const asianBars = latestDayBars.filter((c) => {
      const h = new Date(c.time * 1000).getUTCHours();
      return h >= 0 && h < 5;
    });
    const sourceBars = asianBars.length >= 2 ? asianBars : latestDayBars.slice(0, Math.min(6, latestDayBars.length));
    if (sourceBars.length > 0) {
      const hi = roundPrice(Math.max(...sourceBars.map((c) => c.high)));
      const lo = roundPrice(Math.min(...sourceBars.map((c) => c.low)));
      asianRange = {
        high: hi,
        low: lo,
        midpoint: roundPrice((hi + lo) / 2),
        startTime: sourceBars[0].time,
        endTime: sourceBars[sourceBars.length - 1].time,
      };
    }
  }

  // Opening Range: first 2 bars of NY or London in latest day
  let openingRange: IctAnalysis['openingRange'] = null;
  if (dayKeys.length > 0) {
    const latestDayBars = byDay.get(dayKeys[dayKeys.length - 1])!;
    const nyOpenBars = latestDayBars.filter((c) => {
      const h = new Date(c.time * 1000).getUTCHours();
      return h >= 12 && h < 14;
    });
    const target = nyOpenBars.length >= 1 ? nyOpenBars : latestDayBars.slice(-4, -2);
    if (target.length >= 1) {
      openingRange = {
        high: roundPrice(Math.max(...target.map((c) => c.high))),
        low: roundPrice(Math.min(...target.map((c) => c.low))),
        label: nyOpenBars.length >= 1 ? 'NY Opening Range (12–14 UTC)' : 'Recent Session Opening Range',
      };
    }
  }

  // Optimal Trade Entry (OTE): 0.618 – 0.786 retracement of recent swing leg
  const recent = candles.slice(-Math.min(candles.length, 60));
  let hiIdx = 0;
  let loIdx = 0;
  for (let i = 1; i < recent.length; i++) {
    if (recent[i].high > recent[hiIdx].high) hiIdx = i;
    if (recent[i].low < recent[loIdx].low) loIdx = i;
  }
  const swingHigh = recent[hiIdx]?.high ?? 0;
  const swingLow = recent[loIdx]?.low ?? 0;
  const range = Math.max(0.01, swingHigh - swingLow);
  const oteDirection: 'bullish' | 'bearish' = loIdx < hiIdx ? 'bullish' : 'bearish';
  const fib618 = roundPrice(oteDirection === 'bullish' ? swingHigh - range * 0.618 : swingLow + range * 0.618);
  const fib705 = roundPrice(oteDirection === 'bullish' ? swingHigh - range * 0.705 : swingLow + range * 0.705);
  const fib786 = roundPrice(oteDirection === 'bullish' ? swingHigh - range * 0.786 : swingLow + range * 0.786);
  const currentPrice = candles[candles.length - 1]?.close ?? 0;
  const zoneLow = Math.min(fib618, fib786);
  const zoneHigh = Math.max(fib618, fib786);

  // Displacements: body > 1.7x ATR
  const atrSeries = calculateATR(candles, 14);
  const atrVal = atrSeries.length > 0 ? atrSeries[atrSeries.length - 1].value : 1;
  const displacements: IctAnalysis['displacements'] = [];
  for (let i = Math.max(0, candles.length - 80); i < candles.length; i++) {
    const c = candles[i];
    const body = Math.abs(c.close - c.open);
    const ratio = body / Math.max(0.01, atrVal);
    if (ratio >= 1.7) {
      displacements.push({
        time: c.time,
        direction: c.close > c.open ? 'bullish' : 'bearish',
        bodySize: roundPrice(body),
        atrRatio: Math.round(ratio * 100) / 100,
      });
    }
  }

  // Judas Swing detection: sweep of Asian range high/low followed by reversal close inside
  let judasSwing: IctAnalysis['judasSwing'] = {
    detected: false,
    direction: 'none',
    description: 'No confirmed Asian range sweep and reversal detected in recent bars.',
  };
  if (asianRange) {
    const postAsian = candles.filter((c) => c.time > asianRange!.endTime).slice(-24);
    for (let i = postAsian.length - 1; i >= 0; i--) {
      const c = postAsian[i];
      if (c.high > asianRange.high && c.close < asianRange.high) {
        judasSwing = {
          detected: true,
          direction: 'bearish_sweep',
          description: `Bearish Judas Swing swept Asian High (${asianRange.high.toFixed(2)}) and closed back inside the range.`,
          price: roundPrice(c.high),
          time: c.time,
        };
        break;
      }
      if (c.low < asianRange.low && c.close > asianRange.low) {
        judasSwing = {
          detected: true,
          direction: 'bullish_sweep',
          description: `Bullish Judas Swing swept Asian Low (${asianRange.low.toFixed(2)}) and closed back inside the range.`,
          price: roundPrice(c.low),
          time: c.time,
        };
        break;
      }
    }
  }

  // Silver Bullet windows (London 08–09 UTC, NY AM 15–16 UTC, NY PM 19–20 UTC)
  const smc = analyzeSmartMoneyConcepts(candles, 3);
  const inLondonSb = hour >= 8 && hour < 9;
  const inNyAmSb = hour >= 15 && hour < 16;
  const inNyPmSb = hour >= 19 && hour < 20;
  const sbActive = inLondonSb || inNyAmSb || inNyPmSb;
  const activeWindowName = inLondonSb
    ? 'London Silver Bullet (08:00–09:00 UTC)'
    : inNyAmSb
      ? 'NY AM Silver Bullet (15:00–16:00 UTC)'
      : inNyPmSb
        ? 'NY PM Silver Bullet (19:00–20:00 UTC)'
        : 'Outside Silver Bullet Window';
  const nextWindowUtc =
    hour < 8 ? '08:00 UTC' : hour < 15 ? '15:00 UTC' : hour < 19 ? '19:00 UTC' : '08:00 UTC (Next Day)';

  const freshFvg = smc.fairValueGaps.filter((f) => !f.mitigated).slice(-1)[0];
  const recentDisp = displacements.slice(-1)[0];
  const setupReady = Boolean(freshFvg && recentDisp);
  const sbDirection: 'bullish' | 'bearish' | 'none' =
    setupReady && freshFvg ? freshFvg.direction : 'none';

  const mssEvents = smc.structureEvents
    .filter((e) => e.type === 'CHoCH')
    .map((e) => ({ ...e, type: 'MSS' as const }));

  return {
    currentSession,
    sessions,
    asianRange,
    killZones,
    pdh,
    pdl,
    pwh,
    pwl,
    openingRange,
    oteZone: {
      direction: oteDirection,
      fib618,
      fib705,
      fib786,
      swingHigh: roundPrice(swingHigh),
      swingLow: roundPrice(swingLow),
      inZone: currentPrice >= zoneLow && currentPrice <= zoneHigh,
    },
    displacements: displacements.slice(-10),
    judasSwing,
    silverBullet: {
      windowActive: sbActive,
      activeWindowName,
      nextWindowUtc,
      setupReady,
      direction: sbDirection,
      note: setupReady
        ? `Unmitigated ${freshFvg?.direction} FVG aligns with recent displacement (${recentDisp?.atrRatio}× ATR). Monitor execution during ${activeWindowName === 'Outside Silver Bullet Window' ? nextWindowUtc : activeWindowName}.`
        : 'Awaiting fresh displacement + unmitigated Fair Value Gap alignment inside a Silver Bullet hour.',
    },
    mssEvents,
  };
}
