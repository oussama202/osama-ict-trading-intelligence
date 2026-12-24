import type { AdvancedIctAnalysis } from './ictAdvanced';
import type { IctStrategyScanResult } from './ictStrategies';
import type { EconomicEvent, SmcAnalysis } from './types';

export type AlertType =
  | 'liquidity_sweep'
  | 'mss_confirmed'
  | 'new_fvg'
  | 'valid_setup'
  | 'entry_triggered'
  | 'tp_reached'
  | 'sl_reached'
  | 'news_warning'
  | 'invalidated';

export interface NotificationPreferences {
  buySetup: boolean;
  sellSetup: boolean;
  liquiditySweep: boolean;
  bullMss: boolean;
  bearMss: boolean;
  fvgRetest: boolean;
  entryTriggered: boolean;
  tpReached: boolean;
  slReached: boolean;
  highImpactNews: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  buySetup: true,
  sellSetup: true,
  liquiditySweep: true,
  bullMss: true,
  bearMss: true,
  fvgRetest: true,
  entryTriggered: true,
  tpReached: true,
  slReached: true,
  highImpactNews: true,
};

const NOTIF_PREFS_KEY = 'osama_notif_prefs_v1';

export function loadNotificationPrefs(): NotificationPreferences {
  try {
    const raw = localStorage.getItem(NOTIF_PREFS_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
    return { ...DEFAULT_NOTIFICATION_PREFS, ...(JSON.parse(raw) as Partial<NotificationPreferences>) };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function saveNotificationPrefs(prefs: NotificationPreferences): void {
  try {
    localStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export interface PlatformAlert {
  id: string;
  dedupKey: string;
  type: AlertType;
  severity: 'info' | 'gold' | 'bull' | 'bear';
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
}

/**
 * Generates deduplicated ICT intelligence alerts from closed-bar engine outputs,
 * respecting user notification preferences.
 */
export function buildDeduplicatedAlerts(
  existingKeys: Set<string>,
  opts: {
    symbol: string;
    smc: SmcAnalysis;
    adv: AdvancedIctAnalysis;
    scanResults: IctStrategyScanResult[];
    events: EconomicEvent[];
    newsBlockMinutes?: number;
    prefs?: NotificationPreferences;
  },
): PlatformAlert[] {
  const prefs = opts.prefs ?? DEFAULT_NOTIFICATION_PREFS;
  const fresh: PlatformAlert[] = [];
  const nowIso = new Date().toISOString();

  const pushUnique = (
    dedupKey: string,
    alert: Omit<PlatformAlert, 'id' | 'dedupKey' | 'createdAt' | 'read'>,
  ) => {
    if (existingKeys.has(dedupKey)) return;
    existingKeys.add(dedupKey);
    fresh.push({
      id: `alt_${Date.now()}_${fresh.length}`,
      dedupKey,
      createdAt: nowIso,
      read: false,
      ...alert,
    });
  };

  // Latest Liquidity Sweep
  const lastSweep = opts.smc.liquiditySweeps.slice(-1)[0];
  if (lastSweep && prefs.liquiditySweep) {
    pushUnique(`sweep:${opts.symbol}:${lastSweep.id}:${lastSweep.sweepTime ?? 0}`, {
      type: 'liquidity_sweep',
      severity: 'gold',
      title: `Liquidity Sweep (${lastSweep.type})`,
      message: `${opts.symbol} swept ${lastSweep.type} near ${lastSweep.price.toFixed(2)}.`,
    });
  }

  // Latest MSS
  const lastMss = opts.adv.mssEvents.slice(-1)[0];
  if (lastMss) {
    const allowed = lastMss.direction === 'bullish' ? prefs.bullMss : prefs.bearMss;
    if (allowed) {
      pushUnique(`mss:${opts.symbol}:${lastMss.id}`, {
        type: 'mss_confirmed',
        severity: lastMss.direction === 'bullish' ? 'bull' : 'bear',
        title: `MSS Confirmed (${lastMss.direction})`,
        message: `${opts.symbol} printed ${lastMss.direction} Market Structure Shift at ${lastMss.price.toFixed(2)}.`,
      });
    }
  }

  // Latest Active FVG
  const lastFvg = opts.adv.fvgs.filter((f) => f.statusLabel === 'Active').slice(-1)[0];
  if (lastFvg && prefs.fvgRetest) {
    pushUnique(`fvg:${opts.symbol}:${lastFvg.id}`, {
      type: 'new_fvg',
      severity: 'info',
      title: `${lastFvg.label}`,
      message: `${opts.symbol} open FVG ${lastFvg.bottom.toFixed(2)}–${lastFvg.top.toFixed(2)} (CE ${lastFvg.ce.toFixed(2)}).`,
    });
  }

  // Actionable ICT setups (score >= 75), Entry Triggered, TP/SL lifecycle
  for (const res of opts.scanResults) {
    if (res.action === 'BUY' || res.action === 'SELL') {
      const dirAllowed = res.action === 'BUY' ? prefs.buySetup : prefs.sellSetup;
      const isEntry = res.lifecycle === 'Entry triggered';
      if (isEntry && !prefs.entryTriggered) continue;
      if (!isEntry && !dirAllowed) continue;

      pushUnique(`setup:${res.strategyId}:${res.timeframe}:${res.action}:${res.entryPrice}`, {
        type: isEntry ? 'entry_triggered' : 'valid_setup',
        severity: res.action === 'BUY' ? 'bull' : 'bear',
        title: `${isEntry ? 'Entry Triggered' : 'Valid Setup'}: ${res.strategyName}`,
        message: `${res.symbol} ${res.action} (${res.score}/100) · Entry ${res.entryLow.toFixed(2)}–${res.entryHigh.toFixed(2)} · SL ${res.stopLoss.toFixed(2)}.`,
      });
    }
  }

  // High-impact news alert
  const highEvent = opts.events.find((e) => e.impact === 'High' && !e.actual);
  if (highEvent && prefs.highImpactNews) {
    pushUnique(`news:${highEvent.id}:${highEvent.dateUtc}`, {
      type: 'news_warning',
      severity: 'gold',
      title: `High-Impact Catalyst: ${highEvent.category}`,
      message: `${highEvent.title} (${highEvent.dateUtc} ${highEvent.timeUtc}). Avoid new entries during the ${opts.newsBlockMinutes ?? 30}m volatility window.`,
    });
  }

  return fresh;
}
