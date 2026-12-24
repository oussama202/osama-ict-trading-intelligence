import { calculateATR, roundPrice } from './indicators';
import type { Candle } from './types';

export type IctSessionId =
  | 'asian'
  | 'london'
  | 'london_kz'
  | 'ny_am_kz'
  | 'ny_pm'
  | 'london_close';

export interface IctSessionConfig {
  id: IctSessionId;
  name: string;
  startHourUtc: number; // Winter baseline reference when DST is handled via IANA zone
  endHourUtc: number;
  anchorZone: 'UTC' | 'Europe/London' | 'America/New_York';
  anchorStartHour: number;
  anchorEndHour: number;
  volatility: 'Low' | 'High' | 'Peak';
  description: string;
  enabled: boolean;
}

export interface IctSessionStatus {
  id: IctSessionId;
  name: string;
  active: boolean;
  localRangeLabel: string; // e.g. "08:00 – 11:00" in Africa/Casablanca
  displayTimezone: string;
  volatility: 'Low' | 'High' | 'Peak';
  description: string;
  high: number | null;
  low: number | null;
  range: number | null;
  midpoint: number | null;
  liquiditySwept: 'BSL' | 'SSL' | 'Both' | 'None';
  volatilityRatio: number | null;
}

export interface SessionPerformanceStat {
  sessionId: IctSessionId;
  sessionName: string;
  bars: number;
  avgRange: number;
  bullishBarsPct: number;
}

export const DEFAULT_DISPLAY_TIMEZONE = 'Africa/Casablanca';

export const DEFAULT_SESSION_CONFIGS: IctSessionConfig[] = [
  {
    id: 'asian',
    name: 'Asian Session',
    startHourUtc: 0,
    endHourUtc: 7,
    anchorZone: 'UTC',
    anchorStartHour: 0,
    anchorEndHour: 7,
    volatility: 'Low',
    description: 'Accumulation range building BSL/SSL boundaries prior to London expansion.',
    enabled: true,
  },
  {
    id: 'london',
    name: 'London Session',
    startHourUtc: 7,
    endHourUtc: 16,
    anchorZone: 'Europe/London',
    anchorStartHour: 7,
    anchorEndHour: 16,
    volatility: 'High',
    description: 'Primary European liquidity delivery and expansion from the Asian range.',
    enabled: true,
  },
  {
    id: 'london_kz',
    name: 'London Kill Zone',
    startHourUtc: 7,
    endHourUtc: 10,
    anchorZone: 'Europe/London',
    anchorStartHour: 7,
    anchorEndHour: 10,
    volatility: 'Peak',
    description: 'High-probability Judas Swing & Asian range sweep window (London DST-aware).',
    enabled: true,
  },
  {
    id: 'ny_am_kz',
    name: 'New York AM Kill Zone',
    startHourUtc: 12,
    endHourUtc: 15,
    anchorZone: 'America/New_York',
    anchorStartHour: 7,
    anchorEndHour: 10,
    volatility: 'Peak',
    description: 'COMEX gold open, US macro releases, and Silver Bullet displacement window (NY DST-aware).',
    enabled: true,
  },
  {
    id: 'ny_pm',
    name: 'New York PM Session',
    startHourUtc: 18,
    endHourUtc: 21,
    anchorZone: 'America/New_York',
    anchorStartHour: 13,
    anchorEndHour: 16,
    volatility: 'High',
    description: 'Afternoon continuation or daily-range reversal after London Close.',
    enabled: true,
  },
  {
    id: 'london_close',
    name: 'London Close',
    startHourUtc: 15,
    endHourUtc: 17,
    anchorZone: 'Europe/London',
    anchorStartHour: 15,
    anchorEndHour: 17,
    volatility: 'High',
    description: 'Institutional profit-taking and daily high/low retracement window.',
    enabled: true,
  },
];

/**
 * Extracts wall-clock hour and minute (0..23.999) in any IANA timezone (DST-safe).
 */
export function getZonedHourDecimal(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(date);
  const hRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const h = hRaw === 24 ? 0 : hRaw;
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return h + m / 60;
}

/**
 * Formats a Date into HH:MM in the specified IANA timezone.
 */
export function formatZonedTime(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'UTC',
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
}

/**
 * Formats the local date key (YYYY-MM-DD) in an IANA timezone for accurate day boundaries.
 */
export function getZonedDateKey(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Converts an anchor-timezone wall-clock hour today into a UTC timestamp (DST-aware).
 * Uses iterative offset refinement so DST transitions are handled accurately without fixed offsets.
 */
export function anchorHourToUtcDate(referenceDate: Date, anchorZone: string, anchorHour: number): Date {
  const dateKey = getZonedDateKey(referenceDate, anchorZone);
  const [year, month, day] = dateKey.split('-').map(Number);
  const wholeHour = Math.floor(anchorHour);
  const mins = Math.round((anchorHour - wholeHour) * 60);
  let guess = Date.UTC(year, month - 1, day, wholeHour, mins, 0);

  for (let pass = 0; pass < 2; pass++) {
    const zonedH = getZonedHourDecimal(new Date(guess), anchorZone);
    const diffHours = anchorHour - zonedH;
    // Wrap diff across midnight cleanly
    const wrapped = diffHours > 12 ? diffHours - 24 : diffHours < -12 ? diffHours + 24 : diffHours;
    guess += Math.round(wrapped * 3600_000);
  }
  return new Date(guess);
}

export function isTimeInSession(date: Date, cfg: IctSessionConfig): boolean {
  const h = getZonedHourDecimal(date, cfg.anchorZone);
  if (cfg.anchorStartHour < cfg.anchorEndHour) {
    return h >= cfg.anchorStartHour && h < cfg.anchorEndHour;
  }
  // Overnight wrap
  return h >= cfg.anchorStartHour || h < cfg.anchorEndHour;
}

export function getSessionLocalLabel(referenceDate: Date, cfg: IctSessionConfig, displayTimezone: string): string {
  const startUtc = anchorHourToUtcDate(referenceDate, cfg.anchorZone, cfg.anchorStartHour);
  const endUtc = anchorHourToUtcDate(referenceDate, cfg.anchorZone, cfg.anchorEndHour);
  return `${formatZonedTime(startUtc, displayTimezone)} – ${formatZonedTime(endUtc, displayTimezone)}`;
}

export function computeIctSessions(
  candles: Candle[],
  now = new Date(),
  displayTimezone = DEFAULT_DISPLAY_TIMEZONE,
  configs: IctSessionConfig[] = DEFAULT_SESSION_CONFIGS,
): {
  displayTimezone: string;
  currentClock: string;
  currentTzOffsetLabel: string;
  sessions: IctSessionStatus[];
  activeSession: IctSessionStatus | null;
  activeKillZone: IctSessionStatus | null;
  inAnyKillZone: boolean;
  sessionPerformance: SessionPerformanceStat[];
} {
  let tzOffsetLabel = displayTimezone;
  try {
    const part = new Intl.DateTimeFormat('en-GB', {
      timeZone: displayTimezone,
      timeZoneName: 'shortOffset',
    })
      .formatToParts(now)
      .find((p) => p.type === 'timeZoneName')?.value;
    if (part) tzOffsetLabel = `${displayTimezone} (${part})`;
  } catch {
    tzOffsetLabel = 'UTC';
  }

  const atrArr = calculateATR(candles, 14);
  const atrVal = atrArr.length > 0 ? atrArr[atrArr.length - 1].value : 1;

  // Group recent bars by display date for per-session stats
  const latestDayKey =
    candles.length > 0
      ? getZonedDateKey(new Date(candles[candles.length - 1].time * 1000), displayTimezone)
      : getZonedDateKey(now, displayTimezone);

  const recentBars = candles.slice(-Math.min(candles.length, 240));
  const todayBars = recentBars.filter(
    (c) => getZonedDateKey(new Date(c.time * 1000), displayTimezone) === latestDayKey,
  );
  const prevBars = recentBars.filter(
    (c) => getZonedDateKey(new Date(c.time * 1000), displayTimezone) !== latestDayKey,
  );
  const refHigh = prevBars.length > 0 ? Math.max(...prevBars.slice(-24).map((c) => c.high)) : null;
  const refLow = prevBars.length > 0 ? Math.min(...prevBars.slice(-24).map((c) => c.low)) : null;

  const sessions: IctSessionStatus[] = configs
    .filter((c) => c.enabled)
    .map((cfg) => {
      const barsToday = todayBars.filter((c) => isTimeInSession(new Date(c.time * 1000), cfg));
      const pool = barsToday.length > 0 ? barsToday : recentBars.filter((c) => isTimeInSession(new Date(c.time * 1000), cfg)).slice(-8);

      let high: number | null = null;
      let low: number | null = null;
      let range: number | null = null;
      let midpoint: number | null = null;
      let volatilityRatio: number | null = null;
      let liquiditySwept: IctSessionStatus['liquiditySwept'] = 'None';

      if (pool.length > 0) {
        high = roundPrice(Math.max(...pool.map((c) => c.high)));
        low = roundPrice(Math.min(...pool.map((c) => c.low)));
        range = roundPrice(high - low);
        midpoint = roundPrice((high + low) / 2);
        volatilityRatio = Math.round((range / Math.max(0.01, atrVal)) * 100) / 100;

        if (refHigh !== null && refLow !== null) {
          const sweptBsl = high > refHigh;
          const sweptSsl = low < refLow;
          liquiditySwept = sweptBsl && sweptSsl ? 'Both' : sweptBsl ? 'BSL' : sweptSsl ? 'SSL' : 'None';
        }
      }

      return {
        id: cfg.id,
        name: cfg.name,
        active: isTimeInSession(now, cfg),
        localRangeLabel: getSessionLocalLabel(now, cfg, displayTimezone),
        displayTimezone,
        volatility: cfg.volatility,
        description: cfg.description,
        high,
        low,
        range,
        midpoint,
        liquiditySwept,
        volatilityRatio,
      };
    });

  const activeKillZone =
    sessions.find((s) => (s.id === 'london_kz' || s.id === 'ny_am_kz' || s.id === 'london_close') && s.active) ??
    null;
  const activeSession =
    activeKillZone ?? sessions.find((s) => s.active) ?? null;

  // Historical session performance across recent bars
  const sessionPerformance: SessionPerformanceStat[] = configs.map((cfg) => {
    const matched = candles.filter((c) => isTimeInSession(new Date(c.time * 1000), cfg));
    const avgRange =
      matched.length > 0
        ? roundPrice(matched.reduce((acc, c) => acc + (c.high - c.low), 0) / matched.length)
        : 0;
    const bullCount = matched.filter((c) => c.close >= c.open).length;
    return {
      sessionId: cfg.id,
      sessionName: cfg.name,
      bars: matched.length,
      avgRange,
      bullishBarsPct: matched.length > 0 ? Math.round((bullCount / matched.length) * 100) : 50,
    };
  });

  return {
    displayTimezone,
    currentClock: formatZonedTime(now, displayTimezone),
    currentTzOffsetLabel: tzOffsetLabel,
    sessions,
    activeSession,
    activeKillZone,
    inAnyKillZone: Boolean(activeKillZone),
    sessionPerformance,
  };
}
