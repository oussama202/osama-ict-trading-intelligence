import { roundPrice } from './indicators';
import { detectSwings } from './smc';
import type { Candle, ElliottWaveAnalysis, SwingPoint, WaveCount, WaveLeg } from './types';

function alternatePivots(swings: SwingPoint[]): SwingPoint[] {
  const out: SwingPoint[] = [];
  for (const s of swings) {
    if (out.length === 0) {
      out.push(s);
      continue;
    }
    const prev = out[out.length - 1];
    if (prev.type === s.type) {
      if (s.type === 'high' && s.price > prev.price) out[out.length - 1] = s;
      if (s.type === 'low' && s.price < prev.price) out[out.length - 1] = s;
    } else {
      out.push(s);
    }
  }
  return out;
}

function buildImpulseCount(pivots: SwingPoint[], id: string): WaveCount | null {
  if (pivots.length < 6) return null;
  const seg = pivots.slice(-6);
  const [p0, p1, p2, p3, p4, p5] = seg;
  const isBull = p0.type === 'low' && p1.price > p0.price;
  const isBear = p0.type === 'high' && p1.price < p0.price;
  if (!isBull && !isBear) return null;

  const sign = isBull ? 1 : -1;
  const w1 = Math.abs(p1.price - p0.price);
  const w2 = Math.abs(p2.price - p1.price);
  const w3 = Math.abs(p3.price - p2.price);
  const w4 = Math.abs(p4.price - p3.price);
  const w5 = Math.abs(p5.price - p4.price);

  const w2Ratio = w1 > 0 ? w2 / w1 : 0;
  const w3Ext = w1 > 0 ? w3 / w1 : 0;
  const w4Ratio = w3 > 0 ? w4 / w3 : 0;
  const w5Ratio = w1 > 0 ? w5 / w1 : 0;

  const ruleW2 = w2Ratio > 0.1 && w2Ratio < 1.0;
  const ruleW3NotShortest = w3 >= w1 || w3 >= w5;
  const ruleW4NoOverlap = isBull ? p4.price > p1.price : p4.price < p1.price;
  const fibW2Ideal = w2Ratio >= 0.382 && w2Ratio <= 0.786;
  const fibW3Ideal = w3Ext >= 1.2;
  const fibW4Ideal = w4Ratio >= 0.236 && w4Ratio <= 0.618;

  const criteria = [
    {
      label: 'Wave 2 Retracement Limit',
      passed: ruleW2,
      detail: `W2 retraced ${(w2Ratio * 100).toFixed(1)}% of W1 (rule: < 100%)`,
    },
    {
      label: 'Wave 3 Not Shortest',
      passed: ruleW3NotShortest,
      detail: `W3 = ${w3.toFixed(2)} vs W1 = ${w1.toFixed(2)}, W5 = ${w5.toFixed(2)}`,
    },
    {
      label: 'Wave 4 Territory Rule',
      passed: ruleW4NoOverlap,
      detail: ruleW4NoOverlap
        ? `W4 (${p4.price.toFixed(2)}) respected W1 extreme (${p1.price.toFixed(2)})`
        : `W4 overlapped W1 extreme (${p1.price.toFixed(2)}) — diagonal or invalid count`,
    },
    {
      label: 'Wave 2 Fib Confluence',
      passed: fibW2Ideal,
      detail: `Ideal 38.2–78.6%; measured ${(w2Ratio * 100).toFixed(1)}%`,
    },
    {
      label: 'Wave 3 Extension',
      passed: fibW3Ideal,
      detail: `W3/W1 ratio = ${w3Ext.toFixed(2)}× (ideal ≥ 1.618×)`,
    },
    {
      label: 'Wave 4 Shallow Retrace',
      passed: fibW4Ideal,
      detail: `W4/W3 ratio = ${(w4Ratio * 100).toFixed(1)}% (ideal 23.6–50%)`,
    },
  ];

  const weights = [20, 22, 20, 14, 14, 10];
  const score = criteria.reduce((acc, c, idx) => acc + (c.passed ? weights[idx] : Math.round(weights[idx] * 0.25)), 0);

  const legs: WaveLeg[] = [
    {
      label: 'Wave 1',
      startTime: p0.time,
      endTime: p1.time,
      startPrice: p0.price,
      endPrice: p1.price,
      delta: roundPrice(p1.price - p0.price),
      fibRatio: null,
      fibNote: 'Initial motive leg',
    },
    {
      label: 'Wave 2',
      startTime: p1.time,
      endTime: p2.time,
      startPrice: p1.price,
      endPrice: p2.price,
      delta: roundPrice(p2.price - p1.price),
      fibRatio: Math.round(w2Ratio * 1000) / 1000,
      fibNote: `${(w2Ratio * 100).toFixed(1)}% of W1`,
    },
    {
      label: 'Wave 3',
      startTime: p2.time,
      endTime: p3.time,
      startPrice: p2.price,
      endPrice: p3.price,
      delta: roundPrice(p3.price - p2.price),
      fibRatio: Math.round(w3Ext * 1000) / 1000,
      fibNote: `${w3Ext.toFixed(2)}× W1`,
    },
    {
      label: 'Wave 4',
      startTime: p3.time,
      endTime: p4.time,
      startPrice: p3.price,
      endPrice: p4.price,
      delta: roundPrice(p4.price - p3.price),
      fibRatio: Math.round(w4Ratio * 1000) / 1000,
      fibNote: `${(w4Ratio * 100).toFixed(1)}% of W3`,
    },
    {
      label: 'Wave 5',
      startTime: p4.time,
      endTime: p5.time,
      startPrice: p4.price,
      endPrice: p5.price,
      delta: roundPrice(p5.price - p4.price),
      fibRatio: Math.round(w5Ratio * 1000) / 1000,
      fibNote: `${w5Ratio.toFixed(2)}× W1`,
    },
  ];

  // Expected ABC correction target after wave 5 completion
  const targetLow = roundPrice(isBull ? p5.price - (p5.price - p0.price) * 0.5 : p5.price + (p0.price - p5.price) * 0.382);
  const targetHigh = roundPrice(isBull ? p5.price - (p5.price - p0.price) * 0.382 : p5.price + (p0.price - p5.price) * 0.5);

  return {
    id,
    kind: 'impulse',
    direction: isBull ? 'bullish' : 'bearish',
    title: isBull ? 'Candidate Bullish Impulse (1–5)' : 'Candidate Bearish Impulse (1–5)',
    legs,
    confidence: Math.min(84, Math.max(22, score)),
    criteria,
    invalidAt: roundPrice(p0.price),
    targetZone: {
      low: Math.min(targetLow, targetHigh),
      high: Math.max(targetLow, targetHigh),
    },
    summary: isBull
      ? `5-wave bullish structure from ${p0.price.toFixed(2)} to ${p5.price.toFixed(2)}. If Wave 5 concludes near ${p5.price.toFixed(2)}, monitor for an A–B–C corrective pullback toward ${(targetLow + targetHigh) / 2 > 0 ? Math.min(targetLow, targetHigh).toFixed(2) : p4.price.toFixed(2)}.`
      : `5-wave bearish structure from ${p0.price.toFixed(2)} to ${p5.price.toFixed(2)}. A relief A–B–C bounce toward ${Math.min(targetLow, targetHigh).toFixed(2)}–${Math.max(targetLow, targetHigh).toFixed(2)} becomes probable on structure shift. (${sign > 0 ? 'up' : 'down'})`,
  };
}

function buildCorrectiveCount(pivots: SwingPoint[], id: string): WaveCount | null {
  if (pivots.length < 4) return null;
  const seg = pivots.slice(-4);
  const [pa, pA, pB, pC] = seg;
  const isBull = pa.type === 'low' && pA.price > pa.price;
  const wA = Math.abs(pA.price - pa.price);
  const wB = Math.abs(pB.price - pA.price);
  const wC = Math.abs(pC.price - pB.price);

  const bRatio = wA > 0 ? wB / wA : 0;
  const cRatio = wA > 0 ? wC / wA : 0;

  const bValid = bRatio >= 0.3 && bRatio <= 0.886;
  const cEquality = cRatio >= 0.618 && cRatio <= 1.618;

  const criteria = [
    {
      label: 'Wave B Retrace Depth',
      passed: bValid,
      detail: `Wave B retraced ${(bRatio * 100).toFixed(1)}% of A (typical zigzag 38.2–78.6%)`,
    },
    {
      label: 'Wave C / A Proportion',
      passed: cEquality,
      detail: `Wave C = ${cRatio.toFixed(2)}× Wave A (ideal 1.00× or 1.272×)`,
    },
  ];

  const legs: WaveLeg[] = [
    {
      label: 'Wave A',
      startTime: pa.time,
      endTime: pA.time,
      startPrice: pa.price,
      endPrice: pA.price,
      delta: roundPrice(pA.price - pa.price),
      fibRatio: null,
      fibNote: 'Initial corrective impulse',
    },
    {
      label: 'Wave B',
      startTime: pA.time,
      endTime: pB.time,
      startPrice: pA.price,
      endPrice: pB.price,
      delta: roundPrice(pB.price - pA.price),
      fibRatio: Math.round(bRatio * 1000) / 1000,
      fibNote: `${(bRatio * 100).toFixed(1)}% of A`,
    },
    {
      label: 'Wave C',
      startTime: pB.time,
      endTime: pC.time,
      startPrice: pB.price,
      endPrice: pC.price,
      delta: roundPrice(pC.price - pB.price),
      fibRatio: Math.round(cRatio * 1000) / 1000,
      fibNote: `${cRatio.toFixed(2)}× A`,
    },
  ];

  const targetA = roundPrice(isBull ? pC.price + wA * 0.618 : pC.price - wA * 0.618);
  const targetB = roundPrice(isBull ? pC.price + wA * 1.0 : pC.price - wA * 1.0);
  const conf = (bValid ? 35 : 18) + (cEquality ? 37 : 20);

  return {
    id,
    kind: 'corrective',
    direction: isBull ? 'bullish' : 'bearish',
    title: isBull ? 'Alternative Bullish Zigzag (A–B–C)' : 'Alternative Bearish Correction (A–B–C)',
    legs,
    confidence: Math.min(78, Math.max(25, conf)),
    criteria,
    invalidAt: roundPrice(pa.price),
    targetZone: {
      low: Math.min(targetA, targetB),
      high: Math.max(targetA, targetB),
    },
    summary: `Corrective A–B–C leg from ${pa.price.toFixed(2)} to ${pC.price.toFixed(2)}. Once Wave C exhausts with momentum divergence, price may project toward ${Math.min(targetA, targetB).toFixed(2)}–${Math.max(targetA, targetB).toFixed(2)}.`,
  };
}

export function analyzeElliottWaves(candles: Candle[]): ElliottWaveAnalysis {
  const rawSwings = detectSwings(candles, 3);
  const pivots = alternatePivots(rawSwings);

  const primaryCount = buildImpulseCount(pivots, 'ew-primary');
  const alternativeCount = buildCorrectiveCount(pivots, 'ew-alternative');
  const lastClose = candles[candles.length - 1]?.close ?? 0;

  const bullishScenario =
    primaryCount?.direction === 'bullish'
      ? `Continuation holds if price remains above Wave 4 / structural support around ${primaryCount.legs[3]?.endPrice.toFixed(2) ?? (lastClose * 0.99).toFixed(2)}, extending upside momentum.`
      : `A bullish reversal scenario activates if price reclaims the Wave B pivot (${alternativeCount?.legs[1]?.endPrice.toFixed(2) ?? (lastClose * 1.005).toFixed(2)}) with strong displacement, negating immediate downside pressure.`;

  const bearishScenario =
    primaryCount?.direction === 'bearish'
      ? `Bearish wave progression remains valid below ${primaryCount.legs[3]?.endPrice.toFixed(2) ?? (lastClose * 1.01).toFixed(2)}, targeting lower Fibonacci extensions.`
      : `If ${primaryCount?.legs[3]?.endPrice.toFixed(2) ?? (lastClose * 0.99).toFixed(2)} breaks decisively, expect a deeper corrective sequence into the ${primaryCount ? `${primaryCount.targetZone.low.toFixed(2)}–${primaryCount.targetZone.high.toFixed(2)}` : '38.2%–61.8% Fib'} demand zone.`;

  return {
    primaryCount,
    alternativeCount,
    bullishScenario,
    bearishScenario,
    pivots: pivots.slice(-12),
    disclaimer:
      'Automated Elliott Wave labeling is heuristic and probabilistic, never guaranteed or objectively certain. Wave counts evolve as new pivots print and should be combined with market structure, liquidity, and strict invalidation levels.',
  };
}
